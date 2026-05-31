import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();
router.use(authRequired);

// GET /api/v1/projects/:projectId/foreshadowings
router.get('/projects/:projectId/foreshadowings', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const foreshadowings = await prisma.foreshadowing.findMany({
    where: { projectId },
    orderBy: { updatedAt: 'desc' },
    include: { chapter: { select: { id: true, title: true } }, character: { select: { id: true, name: true } } },
  });
  res.json({ foreshadowings });
});

// POST /api/v1/projects/:projectId/foreshadowings
router.post('/projects/:projectId/foreshadowings', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const { title, description, target, selectedText, position, chapterId, characterId } = req.body;
  if (!title) throw new AppError('Title is required');

  const foreshadowing = await prisma.foreshadowing.create({
    data: { title, description, target, selectedText, position: position || undefined, status: 'pending', chapterId, characterId, projectId, userId: req.userId as string },
  });
  res.status(201).json({ foreshadowing });
});

// PUT /api/v1/foreshadowings/:id
router.put('/foreshadowings/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.foreshadowing.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Foreshadowing not found', 404);

  const { title, description, type, attractionLevel, purpose, futureResolution, relatedPlotNode, logicIssues, actualResolution, status } = req.body;
  const updated = await prisma.foreshadowing.update({
    where: { id },
    data: { ...(title !== undefined && { title }), ...(description !== undefined && { description }), ...(type !== undefined && { type }), ...(attractionLevel !== undefined && { attractionLevel }), ...(purpose !== undefined && { purpose }), ...(futureResolution !== undefined && { futureResolution }), ...(relatedPlotNode !== undefined && { relatedPlotNode }), ...(logicIssues !== undefined && { logicIssues }), ...(actualResolution !== undefined && { actualResolution }), ...(status !== undefined && { status }) },
  });
  res.json({ foreshadowing: updated });
});

// DELETE /api/v1/foreshadowings/:id
router.delete('/foreshadowings/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.foreshadowing.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Foreshadowing not found', 404);

  await prisma.foreshadowing.delete({ where: { id } });
  res.json({ message: 'Foreshadowing deleted' });
});


// POST /api/v1/foreshadowings/:id/analyze
router.post('/foreshadowings/:id/analyze', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const f = await prisma.foreshadowing.findFirst({ where: { id, project: { userId: req.userId as string } } });
  if (!f) { res.status(404).json({ error: 'Foreshadowing not found' }); return; }

  const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
  const aiConfig = (user?.aiConfig || {}) as any;
  if (!aiConfig.apiKey) { res.json({ foreshadowing: null, message: '请配置 API Key' }); return; }

  // Search chapters containing foreshadowing keywords
  const keywords = [f.title, f.description].filter(Boolean).join(' ').split(/[，,。. ]/).filter((k) => k.length >= 2).slice(0, 5);
  const whereChapters: any = { projectId: f.projectId, status: 'finalized' };
  if (keywords.length > 0) {
    whereChapters.OR = keywords.map((k) => ({ content: { contains: k } }));
  }
  const relevantChapters = await prisma.chapter.findMany({
    where: whereChapters,
    orderBy: { sortOrder: 'asc' },
    select: { title: true, content: true, sortOrder: true },
    take: 20,
  });
  const relatedText = relevantChapters.map((ch) =>
    `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 2000)}`
  ).join('\n\n---\n\n');

  // Get outline context
  const outlines = await prisma.outline.findMany({
    where: { projectId: f.projectId, type: 'summary' },
    orderBy: { orderNum: 'asc' },
    select: { title: true, volumeName: true, orderNum: true },
  });
  const outlineText = outlines.map((o) => `第${o.orderNum}章 [${o.volumeName}] ${o.title}`).join('\n');

  const prompt = `你是一位资深网文编辑，擅长评估伏笔的回收状态。

## 伏笔信息
标题：${f.title}
描述：${f.description || '无'}
原始类型：${f.type || '未知'}
当前状态：${f.status}
回收方向推测：${f.futureResolution || '未指定'}

## 全书大纲概况
${outlineText || '（暂无）'}

## 包含该伏笔关键词的章节内容
${relatedText || '（未找到相关章节，请基于伏笔信息判断）'}

## 任务
根据以上信息判断该伏笔当前的回收状态。输出JSON对象：
{
  "status": "fulfilled|partially_revealed|pending|deprecated",
  "actualResolution": "如果已回收，请说明原文中如何回收的（引用相关章节内容）",
  "reason": "判断依据（一句话说明为什么得出这个结论）"
}

## 判断标准
- fulfilled：伏笔指向的秘密已被揭示、事件已发生、悬念已被解答
- partially_revealed：有进展但未完全揭示
- pending：没有新的揭示，伏笔仍在等待回收
- deprecated：剧情发展已绕过此伏笔，不再需要回收

只返回JSON对象，不要其他文字。`;

  try {
    const r = await fetch(`${aiConfig.baseUrl || 'https://api.deepseek.com/v1'}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model || 'deepseek-chat', messages: [{ role: 'user', content: prompt }], stream: false }),
    });
    if (!r.ok) { res.json({ foreshadowing: null, message: 'AI 服务暂时不可用' }); return; }
    const data = (await r.json()) as any;
    const text = data.choices?.[0]?.message?.content || '{}';
    let info: any = {};
    try { info = JSON.parse(text.replace(/```json|```/g, '').trim()); } catch { info = {}; }

    const updateData: any = {};
    if (info.status) updateData.status = info.status;
    if (info.actualResolution) updateData.actualResolution = info.actualResolution;

    const updated = await prisma.foreshadowing.update({ where: { id }, data: updateData });
    res.json({ foreshadowing: updated, message: `分析完成：${info.reason || '状态已更新'}` });
  } catch {
    res.json({ foreshadowing: null, message: 'AI 调用失败' });
  }
});

// POST /api/v1/foreshadowings/:id/generate-inspirations
router.post('/foreshadowings/:id/generate-inspirations', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const f = await prisma.foreshadowing.findFirst({ where: { id, project: { userId: req.userId as string } } });
  if (!f) { res.status(404).json({ error: 'Foreshadowing not found' }); return; }

  const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
  const aiConfig = (user?.aiConfig || {}) as any;
  if (!aiConfig.apiKey) { res.json({ inspirations: [], message: '请配置 API Key' }); return; }

  const chapterInfo = f.chapterId ? (await prisma.chapter.findUnique({ where: { id: f.chapterId }, select: { title: true, sortOrder: true } })) : null;

  const prompt = `你是一位小说创作助手。根据以下伏笔信息，生成 3-5 条围绕该伏笔的后续创作灵感。

伏笔：${f.title}${f.description ? '：' + f.description : ''}
出现位置：${chapterInfo ? '第' + (chapterInfo.sortOrder + 1) + '章 ' + chapterInfo.title : '未知'}
走向推测：${f.futureResolution || '待定'}

每条灵感应包含如何推进、回收、或深化该伏笔的具体建议。
输出JSON数组，每条包含 content 字段。
只返回JSON数组，不要其他文字。`;

  try {
    const res2 = await fetch(`${aiConfig.baseUrl || 'https://api.deepseek.com/v1'}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model || 'deepseek-chat', messages: [{ role: 'user', content: prompt }], stream: false }),
    });
    if (!res2.ok) { res.json({ inspirations: [], message: 'AI 服务暂时不可用' }); return; }
    const data = (await res2.json()) as any;
    const text = data.choices?.[0]?.message?.content || '[]';
    let inspirations: any[] = [];
    try {
      inspirations = JSON.parse(text.replace(/```json|```/g, '').trim());
      if (!Array.isArray(inspirations)) inspirations = [];
    } catch { inspirations = []; }

    const saved = [];
    for (const insp of inspirations) {
      if (!insp.content) continue;
      const created = await prisma.inspiration.create({
        data: { content: insp.content, source: '伏笔灵感', status: 'generated', projectId: f.projectId, userId: req.userId as string, relatedOutlineIds: f.relatedOutlineIds || [] },
      });
      saved.push(created);
    }
    res.json({ inspirations: saved, message: `生成了 ${saved.length} 条灵感` });
  } catch {
    res.json({ inspirations: [], message: '生成失败' });
  }
});

export default router;

