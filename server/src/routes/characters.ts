import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

// Helper: resolve character relationships from names to IDs
async function resolveRelationships(projectId: string) {
  const characters = await prisma.character.findMany({
    where: { projectId },
    select: { id: true, name: true, relationships: true },
  });
  const nameToId = new Map(characters.map((c) => [c.name, c.id]));
  for (const char of characters) {
    const rels: any[] = (char.relationships as any[]) || [];
    const updated: any[] = [];
    let changed = false;
    for (const rel of rels) {
      if (rel.targetName && !rel.characterId) {
        const targetId = nameToId.get(rel.targetName);
        if (targetId && targetId !== char.id) {
          updated.push({ characterId: targetId, type: rel.type || 'neutral', level: rel.level || 'general', description: rel.description || '' });
          changed = true;
        }
      } else if (rel.characterId) {
        updated.push(rel);
      }
    }
    if (changed) await prisma.character.update({ where: { id: char.id }, data: { relationships: updated } });
  }
}

const router = Router();
router.use(authRequired);

// GET /api/v1/projects/:projectId/characters?showHidden=true
router.get('/projects/:projectId/characters', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const showHidden = req.query.showHidden === 'true';
  const characters = await prisma.character.findMany({
    where: { projectId, ...(showHidden ? {} : { hidden: false }) },
    orderBy: [{ sortOrder: 'asc' }, { mentionCount: 'desc' }, { updatedAt: 'desc' }],
  });
  res.json({ characters });
});

// POST /api/v1/projects/:projectId/characters
router.post('/projects/:projectId/characters', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const { name, description, traits, arc, avatar, age, birthDate, gender, role } = req.body;
  if (!name) throw new AppError('Character name is required');

  const character = await prisma.character.create({
    data: { name, description, traits, arc, avatar, age, birthDate, gender, role, projectId, userId: req.userId as string },
  });
  res.status(201).json({ character });
});

// PUT /api/v1/characters/:id
router.put('/characters/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.character.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Character not found', 404);

  const { name, description, traits, arc, avatar, age, birthDate, gender, role, appearance, motivation, abilities, sceneType } = req.body;
  const character = await prisma.character.update({
    where: { id },
    data: { ...(name !== undefined && { name }), ...(description !== undefined && { description }), ...(traits !== undefined && { traits }), ...(arc !== undefined && { arc }), ...(avatar !== undefined && { avatar }), ...(age !== undefined && { age }), ...(birthDate !== undefined && { birthDate }), ...(gender !== undefined && { gender }), ...(role !== undefined && { role }), ...(appearance !== undefined && { appearance }), ...(motivation !== undefined && { motivation }), ...(abilities !== undefined && { abilities }), ...(sceneType !== undefined && { sceneType }) },
  });
  res.json({ character });
});

// PATCH /api/v1/characters/:id/hide
router.patch('/characters/:id/hide', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.character.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Character not found', 404);

  const { hidden } = req.body;
  const character = await prisma.character.update({ where: { id }, data: { hidden: hidden ?? !existing.hidden } });
  res.json({ character });
});

// DELETE /api/v1/characters/:id
router.delete('/characters/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.character.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Character not found', 404);

  await prisma.character.delete({ where: { id } });
  res.json({ message: 'Character deleted' });
});

// PATCH /api/v1/characters/:id/relationships
router.patch('/characters/:id/relationships', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.character.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Character not found', 404);

  const { relationships } = req.body;
  await prisma.character.update({ where: { id }, data: { relationships: relationships || [] } });
  res.json({ relationships });
});

// POST /api/v1/characters/:id/merge-preview
router.post('/characters/:id/merge-preview', async (req: AuthRequest, res: Response) => {
  const targetId = req.params.id as string;
  const target = await prisma.character.findFirst({ where: { id: targetId, userId: req.userId as string } });
  if (!target) throw new AppError('Target character not found', 404);
  const { sourceId } = req.body;
  const source = await prisma.character.findFirst({ where: { id: sourceId, userId: req.userId as string } });
  if (!source) throw new AppError('Source character not found', 404);
  if (sourceId === targetId) throw new AppError('Cannot merge a character with itself');

  const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
  const aiConfig = (user?.aiConfig || {}) as any;
  if (!aiConfig.apiKey) { res.json({ warning: false, merged: null, message: '请配置 API Key' }); return; }

  const prompt = `你是小说人物管理助手。判断以下两个角色是否可能是同一个人，以及是否应该合并。

角色A（保留）：
姓名：${target.name}
身份背景：${target.description || '无'}
性格特质：${target.traits || '无'}
外貌特征：${target.appearance || '无'}
动机/执念：${target.motivation || '无'}
能力与弱点：${target.abilities || '无'}

角色B（将被合并到A）：
姓名：${source.name}
身份背景：${source.description || '无'}
性格特质：${source.traits || '无'}
外貌特征：${source.appearance || '无'}
动机/执念：${source.motivation || '无'}
能力与弱点：${source.abilities || '无'}

输出JSON（严格按此格式，不要其他文字）：
{
  "isSamePerson": true/false,
  "confidence": "high|medium|low",
  "reason": "判断理由一句话",
  "mergedDescription": "合并后的身份背景",
  "mergedTraits": "合并后的性格特质",
  "mergedArc": "合并后的人物弧光",
  "mergedAppearance": "合并后的外貌特征",
  "mergedMotivation": "合并后的动机",
  "mergedAbilities": "合并后的能力"
}`;

  try {
    const r = await fetch(`${aiConfig.baseUrl || 'https://api.deepseek.com/v1'}/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model || 'deepseek-chat', messages: [{ role: 'user', content: prompt }], stream: false }),
    });
    if (!r.ok) { res.json({ warning: false, merged: null, message: 'AI 服务暂时不可用' }); return; }
    const data = (await r.json()) as any;
    const text = data.choices?.[0]?.message?.content || '{}';
    let result: any = {};
    try { result = JSON.parse(text.replace(/```json|```/g, '').trim()); } catch { result = { isSamePerson: true, confidence: 'low' }; }

    const warning = !result.isSamePerson || result.confidence === 'low';
    res.json({
      warning,
      merged: result,
      message: warning
        ? `AI 判断两者${result.isSamePerson ? '相似度较低' : '可能不是同一个人'}（${result.reason || ''}），是否确认合并？`
        : `AI 判断为同一个人（${result.reason || ''}）`,
    });
  } catch { res.json({ warning: false, merged: null, message: 'AI 分析失败，将执行基础合并' }); }
});

// POST /api/v1/characters/:id/merge
router.post('/characters/:id/merge', async (req: AuthRequest, res: Response) => {
  const targetId = req.params.id as string;
  const target = await prisma.character.findFirst({ where: { id: targetId, userId: req.userId as string } });
  if (!target) throw new AppError('Target character not found', 404);

  const { sourceId, mergedData } = req.body;
  const source = await prisma.character.findFirst({ where: { id: sourceId, userId: req.userId as string } });
  if (!source) throw new AppError('Source character not found', 404);
  if (sourceId === targetId) throw new AppError('Cannot merge a character with itself');

  // Merge foreshadowings
  await prisma.foreshadowing.updateMany({ where: { characterId: sourceId }, data: { characterId: targetId } });

  // Merge relationships
  const targetRels: any[] = (target.relationships as any[]) || [];
  const sourceRels: any[] = (source.relationships as any[]) || [];
  for (const rel of sourceRels) {
    if (!targetRels.find((r) => r.characterId === rel.characterId)) targetRels.push(rel);
  }

  // Apply AI-merged info if provided
  const updateData: any = { relationships: targetRels };
  if (mergedData) {
    if (mergedData.mergedDescription) updateData.description = mergedData.mergedDescription;
    if (mergedData.mergedTraits) updateData.traits = mergedData.mergedTraits;
    if (mergedData.mergedArc) updateData.arc = mergedData.mergedArc;
    if (mergedData.mergedAppearance) updateData.appearance = mergedData.mergedAppearance;
    if (mergedData.mergedMotivation) updateData.motivation = mergedData.mergedMotivation;
    if (mergedData.mergedAbilities) updateData.abilities = mergedData.mergedAbilities;
  }

  await prisma.character.update({ where: { id: targetId }, data: updateData });
  await prisma.character.delete({ where: { id: sourceId } });
  res.json({ message: `已将 ${source.name} 合并到 ${target.name}` });
});

// POST /api/v1/projects/:projectId/characters/resolve-relationships
router.post('/projects/:projectId/characters/resolve-relationships', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  await resolveRelationships(projectId);
  const chars = await prisma.character.findMany({
    where: { projectId },
    select: { id: true, name: true, relationships: true },
  });
  const withRels = chars.filter((c: any) => (c.relationships as any[])?.length > 0);
  res.json({ message: `已处理 ${chars.length} 个角色，${withRels.length} 个有关联数据`, characters: chars });
});

// POST /api/v1/projects/:projectId/characters/reorder
router.post('/projects/:projectId/characters/reorder', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const { order, categoryOrder } = req.body;
  if (Array.isArray(order)) {
    for (const item of order) {
      await prisma.character.updateMany({ where: { id: item.id, project: { userId: req.userId as string } }, data: { sortOrder: item.sortOrder } }).catch(() => {});
    }
  }
  if (Array.isArray(categoryOrder)) {
    await prisma.project.updateMany({ where: { id: projectId, userId: req.userId as string }, data: { styleInstruction: JSON.stringify({ categoryOrder }) } }).catch(() => {});
  }
  res.json({ message: '排序已保存' });
});

// POST /api/v1/projects/:projectId/characters/ai-generate
router.post('/projects/:projectId/characters/ai-generate', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const { name } = req.body;
  if (!name) { res.status(400).json({ error: 'Name is required' }); return; }

  const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
  const aiConfig = (user?.aiConfig || {}) as any;
  if (!aiConfig.apiKey) { res.json({ character: null, message: '请配置 API Key' }); return; }
  const chapters = await prisma.chapter.findMany({
    where: { projectId, status: 'finalized' },
    select: { title: true, content: true, sortOrder: true },
  });
  // Sort by mention count (desc), take top 20 most relevant chapters
  const nameCount = (content: string) => ((content || '').match(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
  const relevantChapters = chapters
    .filter((ch) => (ch.content || '').includes(name))
    .sort((a, b) => nameCount(b.content || '') - nameCount(a.content || ''))
    .slice(0, 20)
    .sort((a, b) => a.sortOrder - b.sortOrder) // restore chapter order for readability
    .map((ch) => `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 2000)}`)
    .join('\n\n---\n\n');

  const existingSceneTypes: string[] = (await prisma.character.findMany({
    where: { projectId }, select: { sceneType: true }, distinct: ['sceneType'],
  })).map((c: any) => c.sceneType).filter(Boolean);

  const prompt = `你是一位小说创作助手。根据小说原文内容，为角色生成完整的人物卡片信息。

## 小说原文中涉及该角色的章节
${relevantChapters || '（该角色暂未在正文中出现，请根据名称合理推测）'}

## 现有的场景分类（请归入合适的分类或新建）
${existingSceneTypes.length > 0 ? existingSceneTypes.join('、') : '（暂无）'}

## 任务
角色名：${name}

根据原文中该角色的言行、描写和剧情作用，生成以下JSON（只返回JSON，不要其他文字）：
{
  "description": "身份背景简介（基于原文信息）",
  "traits": "性格特质（逗号分隔，基于原文表现）",
  "role": "protagonist|supporting|antagonist",
  "arc": "当前人物弧光（基于剧情发展）",
  "appearance": "外貌特征（基于原文描写）",
  "motivation": "核心动机/秘密/执念",
  "abilities": "能力与弱点",
  "catchphrase": "口头禅或习惯动作（基于原文）",
  "presence": "戏份权重1-10（基于原文中的出场频率和重要性）",
  "sceneType": "归入现有分类或新建",
  "age": 年龄数字或null
}`;

  try {
    const r = await fetch(`${aiConfig.baseUrl || 'https://api.deepseek.com/v1'}/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model || 'deepseek-chat', messages: [{ role: 'user', content: prompt }], stream: false }),
    });
    if (!r.ok) { res.json({ character: null, message: 'AI 服务暂时不可用' }); return; }
    const data = (await r.json()) as any;
    const text = data.choices?.[0]?.message?.content || '{}';
    let info: any = {};
    try { info = JSON.parse(text.replace(/```json|```/g, '').trim()); } catch { info = {}; }

    const character = await prisma.character.create({
      data: {
        name, projectId, userId: req.userId as string,
        description: info.description || null,
        traits: info.traits || null,
        role: info.role || 'supporting',
        arc: info.arc || null,
        appearance: info.appearance || null,
        motivation: info.motivation || null,
        abilities: info.abilities || null,
        catchphrase: info.catchphrase || null,
        sceneType: info.sceneType || null,
        age: typeof info.age === 'number' ? info.age : null,
        mentionCount: typeof info.presence === 'number' ? info.presence : 0,
      },
    });
    res.json({ character, message: `已创建角色 ${name}` });
  } catch { res.json({ character: null, message: 'AI 生成失败' }); }
});

// POST /api/v1/characters/:id/analyze
router.post('/characters/:id/analyze', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.character.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Character not found', 404);

  const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
  const aiConfig = (user?.aiConfig || {}) as any;
  if (!aiConfig.apiKey) { res.json({ character: null, message: '请配置 API Key' }); return; }

  const chapters = await prisma.chapter.findMany({
    where: { projectId: existing.projectId, status: 'finalized' },
    select: { title: true, content: true, sortOrder: true },
  });
  const escaped = existing.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nameCount = (content: string) => ((content || '').match(new RegExp(escaped, 'g')) || []).length;
  const relevantChapters = chapters
    .filter((ch) => (ch.content || '').includes(existing.name))
    .sort((a, b) => nameCount(b.content || '') - nameCount(a.content || ''))
    .slice(0, 20)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((ch) => `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 2000)}`)
    .join('\n\n---\n\n');

  const existingSceneTypes: string[] = (await prisma.character.findMany({
    where: { projectId: existing.projectId }, select: { sceneType: true }, distinct: ['sceneType'],
  })).map((c: any) => c.sceneType).filter(Boolean);

  const prompt = `你是一位小说创作助手。根据小说原文内容，为角色生成完整的人物卡片信息。

## 小说原文中涉及该角色的章节
${relevantChapters || '（该角色暂未在正文中出现，请根据已有信息合理推断）'}

## 现有的场景分类（请归入合适的分类或新建）
${existingSceneTypes.length > 0 ? existingSceneTypes.join('、') : '（暂无）'}

## 任务
角色名：${existing.name}

根据原文中该角色的言行、描写和剧情作用，生成以下JSON（只返回JSON，不要其他文字）：
{
  "description": "身份背景简介（基于原文信息）",
  "traits": "性格特质（逗号分隔，基于原文表现）",
  "role": "protagonist|supporting|antagonist",
  "arc": "当前人物弧光（基于剧情发展）",
  "appearance": "外貌特征（基于原文描写）",
  "motivation": "核心动机/秘密/执念",
  "abilities": "能力与弱点",
  "presence": "戏份权重1-10（基于原文中的出场频率和重要性）",
  "sceneType": "归入现有分类或新建",
  "age": 年龄数字或null
}`;

  try {
    const r = await fetch(`${aiConfig.baseUrl || 'https://api.deepseek.com/v1'}/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model || 'deepseek-chat', messages: [{ role: 'user', content: prompt }], stream: false }),
    });
    if (!r.ok) { res.json({ character: null, message: 'AI 服务暂时不可用' }); return; }
    const data = (await r.json()) as any;
    const text = data.choices?.[0]?.message?.content || '{}';
    let info: any = {};
    try { info = JSON.parse(text.replace(/```json|```/g, '').trim()); } catch { info = {}; }

    const updated = await prisma.character.update({
      where: { id },
      data: {
        ...(info.description ? { description: info.description } : {}),
        ...(info.traits ? { traits: info.traits } : {}),
        ...(info.role ? { role: info.role } : {}),
        ...(info.arc ? { arc: info.arc } : {}),
        ...(info.appearance ? { appearance: info.appearance } : {}),
        ...(info.motivation ? { motivation: info.motivation } : {}),
        ...(info.abilities ? { abilities: info.abilities } : {}),
        ...(info.catchphrase ? { catchphrase: info.catchphrase } : {}),
        ...(info.sceneType ? { sceneType: info.sceneType } : {}),
        ...(typeof info.age === 'number' ? { age: info.age } : {}),
        ...(typeof info.presence === 'number' ? { mentionCount: info.presence } : {}),
      },
    });
    res.json({ character: updated, message: `已更新 ${updated.name} 的人物卡片` });
  } catch { res.json({ character: null, message: 'AI 分析失败' }); }
});

export default router;
