import { prisma } from '../utils/prisma';
import { config } from '../config';
import { autoMerge } from './foreshadowingMergeService';
import { markChaptersAnalysis } from '../utils/analysisStatus';

async function getUserAIConfig(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { apiKey: '', baseUrl: config.defaultLLM.baseUrl, model: config.defaultLLM.model };
  const aiConfig = user.aiConfig as unknown as { apiKey: string; baseUrl: string; model: string } || {};
  return { apiKey: aiConfig.apiKey || '', baseUrl: aiConfig.baseUrl || config.defaultLLM.baseUrl, model: aiConfig.model || config.defaultLLM.model };
}

function toStr(v: any): string | null {
  if (!v) return null;
  if (Array.isArray(v)) return v.join('、');
  return String(v);
}

/**
 * Process a single chapter for foreshadowing detection.
 * First-time analysis uses the full scan prompt.
 * Iterative updates check existing foreshadowings against new chapter content.
 */
export async function detectForeshadowings(projectId: string, userId: string, chapterIds?: string[]) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new Error('Project not found');

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return { message: '请先配置 AI API Key', created: 0, fulfilled: 0 };

  const chapters = await prisma.chapter.findMany({
    where: chapterIds?.length ? { id: { in: chapterIds }, projectId } : { projectId, status: 'finalized' },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, title: true, content: true },
  });

  const existingForeshadowings = await prisma.foreshadowing.findMany({
    where: { projectId, status: { not: 'fulfilled' } },
    select: { id: true, title: true, type: true, status: true },
  });

  let created = 0, fulfilled = 0, partiallyRevealed = 0;
  const BATCH_SIZE = 5;

  const existingJson = JSON.stringify(existingForeshadowings.map((f) => ({
    id: f.id, title: f.title, type: f.type, status: f.status,
  })));

  for (let batchStart = 0; batchStart < chapters.length; batchStart += BATCH_SIZE) {
    const batch = chapters.slice(batchStart, batchStart + BATCH_SIZE);
    const batchEnd = Math.min(batchStart + BATCH_SIZE, chapters.length);
    const batchText = batch.map((c) => `第${chapters.indexOf(c) + 1}章 ${c.title}\n${(c.content || '').replace(/<[^>]*>/g, '').trim()}`).join('\n\n---\n\n');
    const firstChapterId = batch[0]?.id;

    const prompt = `你是一位资深网文编辑，对伏笔标准极其严格，宁缺毋滥。

## 已有伏笔记录
${existingJson}

## 章节内容（第${batchStart + 1}-${batchEnd}章）
${batchText}

## 核心原则
只有满足以下**全部条件**的才算有效伏笔：
1. 与全书主线、人物核心秘密、势力阴谋、终极悬念、阶段高潮直接相关
2. 未来一定有回收、有反转、有明确的剧情收益
3. 多条同类型小暗示合并为一条主级伏笔，不要分散列出

### 以下一律无效，自动过滤，不要列出：
- 日常对话、普通动作描写、场景铺陈
- 人物临时情绪、普通性格表现
- 与当前大纲剧情无关的零碎细节
- 一眼能看到结局的简单情节

## type 分类（三选一）
- 核心主线伏笔：影响全书走向的重大线索
- 阶段剧情伏笔：当前剧情阶段的局部悬念
- 本章有效钩子：本章结尾的追读悬念

## attractionLevel 分类（三选一）
- 重点保留：必须回收的核心线索
- 本篇闭环：在本阶段内会收束
- 追读悬念：吸引读者追更的钩子

## 数量要求
每10章新增伏笔不超过5个，宁缺毋滥。优先与已有伏笔融合，能不新增就不新增。

## 核对往期伏笔
逐条检查在本文中是否有进展。已回收的注明原文回收方式。

## 输出格式（严格按此JSON，不要其他文字）
{
  "newForeshadowings": [
    {
      "description": "一句话描述",
      "type": "核心主线伏笔/阶段剧情伏笔/本章有效钩子",
      "attractionLevel": "重点保留/本篇闭环/追读悬念",
      "purpose": "伏笔作用说明",
      "futureResolution": "未来回收方向",
      "relatedPlotNode": "关联主线节点"
    }
  ],
  "existingUpdates": [
    {
      "id": "已有伏笔ID",
      "status": "fulfilled/partially_revealed/deprecated",
      "actualResolution": "原文中如何回收的（仅fulfilled时填写）"
    }
  ],
  "summary": "本次更新要点"
}`;

    const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
    });

    if (!response.ok) continue;

    const data = (await response.json()) as { choices: { message: { content: string } }[] };
    const text = data.choices?.[0]?.message?.content || '{}';
    let parsed: any = {};
    try { parsed = JSON.parse(text.replace(/```json|```/g, '').trim()); } catch { continue; }

    // Auto-merge: check new items against existing before creating
    if (Array.isArray(parsed.newForeshadowings)) {
      const newItems = parsed.newForeshadowings.filter((f: any) => f.description);
      const existingForMerge = await prisma.foreshadowing.findMany({
        where: { projectId, status: { not: 'fulfilled' } },
        select: { id: true, title: true, description: true, type: true },
      });

      const { toCreate, mergeSummary } = await autoMerge(
        projectId, userId,
        newItems.map((f: any) => ({ description: f.description, type: f.type })),
        existingForMerge
      );

      for (const f of toCreate) {
        if (!f.description) continue;
        const orig = parsed.newForeshadowings.find((o: any) => o.description === f.description);
        await prisma.foreshadowing.create({
          data: {
            title: f.description.slice(0, 200),
            description: f.description,
            type: orig?.type || null,
            attractionLevel: orig?.attractionLevel || null,
            purpose: orig?.purpose || null,
            futureResolution: orig?.futureResolution || null,
            relatedPlotNode: orig?.relatedPlotNode || null,
            status: 'pending',
            chapterId: firstChapterId,
            projectId, userId,
          },
        });
        created++;
      }
    }

    // Update existing foreshadowings
    if (Array.isArray(parsed.existingUpdates)) {
      for (const u of parsed.existingUpdates) {
        const exists = existingForeshadowings.find((e) => e.id === u.id);
        if (!exists) continue;

        const updateData: any = { status: u.status };
        if (u.status === 'fulfilled') {
          updateData.resolvedInChapterId = firstChapterId;
          if (u.actualResolution) updateData.actualResolution = u.actualResolution;
        }
        if (u.logicIssues) updateData.logicIssues = u.logicIssues;
        if (u.deprecationReason) updateData.deprecationReason = u.deprecationReason;

        await prisma.foreshadowing.update({ where: { id: u.id }, data: updateData });
        if (u.status === 'fulfilled') fulfilled++;
        if (u.status === 'partially_revealed') partiallyRevealed++;
      }
    }
  }

  // Mark chapters as analyzed for foreshadowings
  const analyzedIds = chapterIds?.length ? chapterIds : chapters.map((c) => c.id);
  try { await markChaptersAnalysis(analyzedIds, 'foreshadowings'); } catch { /* non-critical */ }

  const parts = [];
  if (created > 0) parts.push(`新增 ${created} 个`);
  if (fulfilled > 0) parts.push(`兑现 ${fulfilled} 个`);
  if (partiallyRevealed > 0) parts.push(`部分揭示 ${partiallyRevealed} 个`);
  return { message: parts.length > 0 ? parts.join('，') : '未发现新的伏笔', created, fulfilled };
}
