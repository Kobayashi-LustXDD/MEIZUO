import { prisma } from '../utils/prisma';
import { config } from '../config';
import { markChaptersAnalysis } from '../utils/analysisStatus';

interface AIConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}

async function getUserAIConfig(userId: string): Promise<AIConfig> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { provider: config.defaultLLM.provider, apiKey: '', model: config.defaultLLM.model, baseUrl: config.defaultLLM.baseUrl };
  return (user.aiConfig as unknown as AIConfig) || { provider: config.defaultLLM.provider, apiKey: '', model: config.defaultLLM.model, baseUrl: config.defaultLLM.baseUrl };
}

/**
 * Extract characters from chapter content using LLM.
 * Creates new characters or updates existing ones.
 */
export async function extractCharactersFromChapters(projectId: string, userId: string, chapterIds?: string[]) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new Error('Project not found');

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return { message: '请先配置 AI API Key' };

  const chapters = await prisma.chapter.findMany({
    where: chapterIds?.length ? { id: { in: chapterIds }, projectId } : { projectId, status: 'finalized' },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, title: true, content: true },
  });

  if (!chapters.length) return { message: '无极定稿章节可分析' };

  const toStr = (v: any): string | null => {
    if (!v) return null;
    if (Array.isArray(v)) return v.join('、');
    return String(v);
  };

  const BATCH_SIZE = 5;
  const existingSceneTypes: string[] = (await prisma.character.findMany({ where: { projectId }, select: { sceneType: true }, distinct: ['sceneType'] })).map((c: any) => c.sceneType).filter(Boolean);
  let allExtracted: any[] = [];
  let totalCreated = 0, totalUpdated = 0;
  let summaries: string[] = [];

  for (let batchStart = 0; batchStart < chapters.length; batchStart += BATCH_SIZE) {
    const batch = chapters.slice(batchStart, batchStart + BATCH_SIZE);
    const batchEnd = Math.min(batchStart + BATCH_SIZE, chapters.length);
    const batchText = batch.map((c) => `第${chapters.indexOf(c) + 1}章 ${c.title}\n${(c.content || '').replace(/<[^>]*>/g, '').trim()}`).join('\n\n---\n\n');

    const existingChars = await prisma.character.findMany({ where: { projectId } });
    const existingInfo = existingChars.map((c) => `${c.name}(${c.description || ''} 性格:${c.traits || ''}${c.sceneType ? ' 分类:' + c.sceneType : ''})`).join('；');

    const prompt = `你是专业小说人物管理师。分析以下${batch.length}章内容，识别有足够戏份的人物。

## 已有的人物档案
${existingInfo || '（暂无）'}

## 已有的场景分类参考（请沿用相同的分类名称）
${existingSceneTypes.length > 0 ? existingSceneTypes.join("、") : "（暂无）"}

## 章节内容（${batchStart + 1} - ${batchEnd}章）
${batchText}

## 输出要求
输出JSON对象，格式：
{
  "characters": [
    {
      "name": "规范全名",
      "age": 28,
      "description": "身份背景（不超过35字）",
      "traits": "性格特质（不超过10字）",
      "role": "protagonist或supporting或antagonist",
      "arc": "当前人物弧光（不超过25字）",
      "presence": "戏份权重1-10",
      "appearance": "外貌特征（不超过10字）",
      "abilities": "能力与弱点（不超过25字）",
      "sceneType": "根据剧情作用归纳的场景分类名称"
    }
  ],
  "timeElapsed": 0.0
}

## 规则
1. 优先在"已有的人物档案"中查找匹配的角色。如果找到（同名或明显是同一人），则更新该角色的信息，不要新增。**人物名称必须使用已有档案中的名称，不得改动。**
2. 只输出新人物或根据新章节内容有信息更新的人物。年龄除外——该批章节中出场的人物都要输出（用于更新年龄）。
3. 每个输出一条，不要合并多个角色为一条。
4. age：根据剧情推断。未明确时根据上下文合理估计。
5. presence：10=核心 7-9=重要 4-6=有出场 1-3=仅提及
6. sceneType：参考已有的人物档案中的分类，尽量归入已有分类。如果不满足再创建新分类，新分类名不宜过细，同类角色用统一名称。
7. timeElapsed：本次分析章节覆盖的剧情时间跨度（年为单位，可保留两位小数，无法判断则为0）。

只返回JSON对象，不要其他文字。`;

    const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
    });
    if (!response.ok) continue;

    const data = (await response.json()) as { choices: { message: { content: string } }[] };
    const text = data.choices?.[0]?.message?.content || '{}';
    let parsed: { characters: any[]; timeElapsed: number } = { characters: [], timeElapsed: 0 };
    try {
      parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
      if (!Array.isArray(parsed.characters)) parsed.characters = [];
      if (typeof parsed.timeElapsed !== 'number' || isNaN(parsed.timeElapsed)) parsed.timeElapsed = 0;
    } catch { continue; }

    const extracted = parsed.characters;
    const timeElapsed = parsed.timeElapsed;

    // Pre-load all existing characters for matching
    const allExistingChars = await prisma.character.findMany({ where: { projectId } });
    const nameMap = new Map(allExistingChars.map((c) => [c.name, c]));
    const updatedCharIds = new Set<string>();

    // Save characters from this batch
    for (const ch of extracted) {
      if (!ch.name) continue;
      if (/[、，,、]/.test(ch.name)) continue;

      const desc = toStr(ch.description);
      const traits = toStr(ch.traits);
      const arc = toStr(ch.arc);
      const appearance = toStr(ch.appearance);
      const abilities = toStr(ch.abilities);

      // Exact match, then fuzzy match fallback
      let matched = nameMap.get(ch.name);
      if (!matched) {
        matched = allExistingChars.find((c) =>
          c.name.includes(ch.name) || ch.name.includes(c.name)
        ) as typeof allExistingChars[number] | undefined;
      }

      if (matched) {
        const updateData: any = {};
        if (desc) updateData.description = desc;
        if (traits) updateData.traits = traits;
        if (ch.role) updateData.role = ch.role;
        if (arc) updateData.arc = arc;
        if (ch.age != null) updateData.age = ch.age;
        if (appearance) updateData.appearance = appearance;
        if (abilities) updateData.abilities = abilities;
        if (ch.sceneType) updateData.sceneType = ch.sceneType;

        if (Object.keys(updateData).length > 0) { await prisma.character.update({ where: { id: matched.id }, data: updateData }); totalUpdated++; }
        updatedCharIds.add(matched.id);
      } else {
        await prisma.character.create({ data: { name: ch.name, age: ch.age ?? null, description: desc, traits, role: ch.role || 'supporting', arc, appearance, abilities, sceneType: ch.sceneType || null, projectId, userId } });
        totalCreated++;
      }

      if (ch.presence != null) {
        const target = nameMap.get(ch.name) || allExistingChars.find((c) => c.name === ch.name);
        if (target) await prisma.character.update({ where: { id: target.id }, data: { mentionCount: ch.presence } });
      }
    }

    // Sync age for characters NOT output by AI using timeElapsed
    if (timeElapsed > 0) {
      for (const c of allExistingChars) {
        if (!updatedCharIds.has(c.id) && c.age != null) {
          await prisma.character.update({ where: { id: c.id }, data: { age: c.age + timeElapsed } });
        }
      }
    }
    allExtracted.push(...extracted);
    summaries.push(`第${batchStart + 1}-${batchEnd}章: ${extracted.length}人`);
  }

  // Post-processing
  try { await mergeDuplicateCharacters(projectId); } catch { /* non-critical */ }

  // Mark chapters as analyzed for characters
  const processedIds = chapterIds?.length ? chapterIds : chapters.map((c) => c.id);
  try { await markChaptersAnalysis(processedIds, 'characters'); } catch { /* non-critical */ }

  return {
    message: `共${chapters.length}章，新增 ${totalCreated} 个，更新 ${totalUpdated} 个`,
    summary: summaries.join('，'),
    extracted: allExtracted.length, created: totalCreated, updated: totalUpdated,
  };
}

export async function extractCharactersFromSingleChapter(chapterId: string, projectId: string, userId: string) {
  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return;

  const chapter = await prisma.chapter.findUnique({ where: { id: chapterId } });
  if (!chapter) return;

  const plainText = (chapter.content || '').replace(/<[^>]*>/g, '').trim();
  if (!plainText) return;

  const existingChars = await prisma.character.findMany({ where: { projectId } });
  const existingInfo = existingChars.map((c) => `${c.name}(现设定:${c.description || ''} 性格:${c.traits || ''})`).join('；');
  const existingSceneTypes: string[] = existingChars.map((c: any) => c.sceneType).filter(Boolean).filter((v, i, a) => a.indexOf(v) === i);

  const prompt = `你是专业小说人物管理师。

## 已有的人物档案
${existingInfo || '（暂无）'}

## 已有的场景分类参考（请沿用相同的分类名称）
${existingSceneTypes.length > 0 ? existingSceneTypes.join('、') : '（暂无）'}

## 最新章节
章节：${chapter.title}
正文：${plainText}

## 任务
识别本章有出场的人物，对比已有档案更新或新增。输出JSON对象：
{
  "characters": [
    {
      "name": "规范全名",
      "age": 25,
      "description": "身份背景（不超过35字）",
      "traits": "性格特质（不超过10字）",
      "role": "protagonist或supporting或antagonist",
      "arc": "当前弧光（不超过25字）",
      "presence": 5,
      "appearance": "外貌特征（不超过10字）",
      "abilities": "能力与弱点（不超过25字）"
    }
  ],
  "timeElapsed": 0.0
}

## 规则
1. 优先在"已有的人物档案"中查找匹配的角色。如果找到（同名或明显是同一人），则更新该角色的信息，不要新增。**人物名称必须使用已有档案中的名称，不得改动。**
2. 只有确定是全新角色（与已有档案都不匹配）时，才作为新角色输出。
3. 只更新不推翻，无新变化则保留原样。
4. 戏份太少只是被提及的暂不列出。
5. age：根据剧情推断。未明确说明时根据上下文（结婚年份、孩子年龄、称呼等）合理估计。
6. presence：10=核心 7-9=重要 4-6=有出场 1-3=仅提及
7. timeElapsed：本章覆盖的剧情时间跨度（年为单位，可保留两位小数，无法判断则为0）。

只返回JSON对象，不要其他文字。`;

  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
    body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
  });
  if (!response.ok) return;

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const text = data.choices?.[0]?.message?.content || '{}';
  let parsed: { characters: any[]; timeElapsed: number } = { characters: [], timeElapsed: 0 };
  try {
    parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
    if (!Array.isArray(parsed.characters)) parsed.characters = [];
  } catch { return; }

  const extracted = parsed.characters;

  // Helper to convert LLM array fields to strings
  const toStr = (v: any): string | null => {
    if (!v) return null;
    if (Array.isArray(v)) return v.join('、');
    return String(v);
  };

  // Pre-load existing characters for matching
  const allExistingChars = await prisma.character.findMany({ where: { projectId } });
  const nameMap = new Map(allExistingChars.map((c) => [c.name, c]));

  for (const ch of extracted) {
    if (!ch.name) continue;
    if (/[、，,、]/.test(ch.name)) continue;

    const desc = toStr(ch.description);
    const traits = toStr(ch.traits);
    const arc = toStr(ch.arc);
    const appearance = toStr(ch.appearance);
    const abilities = toStr(ch.abilities);

    // Exact match, then fuzzy fallback
    let matched = nameMap.get(ch.name);
    if (!matched) {
      matched = allExistingChars.find((c) =>
        c.name.includes(ch.name) || ch.name.includes(c.name)
      ) as typeof allExistingChars[number] | undefined;
    }

    if (matched) {
      const updateData: any = {};
      if (desc) updateData.description = desc;
      if (traits) updateData.traits = traits;
      if (ch.role) updateData.role = ch.role;
      if (arc) updateData.arc = arc;
      if (ch.age != null) updateData.age = ch.age;
      if (appearance) updateData.appearance = appearance;
      if (abilities) updateData.abilities = abilities;
      if (ch.sceneType) updateData.sceneType = ch.sceneType;

      if (Object.keys(updateData).length) await prisma.character.update({ where: { id: matched.id }, data: updateData });
      if (ch.presence != null) await prisma.character.update({ where: { id: matched.id }, data: { mentionCount: ch.presence } });
    } else {
      await prisma.character.create({ data: { name: ch.name, age: ch.age ?? null, description: desc, traits, role: ch.role || 'supporting', arc, appearance, abilities, sceneType: ch.sceneType || null, projectId, userId } });
    }
  }
  try { await mergeDuplicateCharacters(projectId); } catch { /* non-critical */ }
}

/**
 * Merge duplicate characters where one name is a substring/strongly similar to another.
 * e.g., "林老太" and "林老太（苏氏）", "张氏" and "大张氏", "章大娘" and "稳婆章大娘"
 */
async function mergeDuplicateCharacters(projectId: string) {
  const allChars = await prisma.character.findMany({ where: { projectId } });
  const norm = (n: string) => n.replace(/[（(].*[）)]/g, '').trim();

  for (let i = 0; i < allChars.length; i++) {
    for (let j = i + 1; j < allChars.length; j++) {
      const a = allChars[i], b = allChars[j];
      const baseA = norm(a.name), baseB = norm(b.name);

      if (baseA === baseB || a.name.includes(b.name) || b.name.includes(a.name) || baseA.includes(baseB) || baseB.includes(baseA)) {
        const keep = a.name.length >= b.name.length ? a : b;
        const remove = a.name.length >= b.name.length ? b : a;

        const updateData: any = {};
        if (!keep.description && remove.description) updateData.description = remove.description;
        if (!keep.traits && remove.traits) updateData.traits = remove.traits;
        if (!keep.role && remove.role) updateData.role = remove.role;
        if (!keep.arc && remove.arc) updateData.arc = remove.arc;
        if ((remove.mentionCount || 0) > (keep.mentionCount || 0)) updateData.mentionCount = remove.mentionCount;

        if (Object.keys(updateData).length > 0) {
          await prisma.character.update({ where: { id: keep.id }, data: updateData });
        }

        await prisma.character.delete({ where: { id: remove.id } }).catch(() => {});
        break;
      }
    }
  }
}
