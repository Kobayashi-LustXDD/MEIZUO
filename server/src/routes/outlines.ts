import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { generateOutlineFromChapters } from '../services/outlineGenerator';
import { generateInspirations, generateInspirationsWithPoints } from '../services/inspirationAI';

const router = Router();
router.use(authRequired);

// GET /api/v1/projects/:projectId/outlines
router.get('/projects/:projectId/outlines', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const outlines = await prisma.outline.findMany({
    where: { projectId },
    orderBy: { orderNum: 'asc' },
  });
  res.json({ outlines });
});

// GET /api/v1/projects/:projectId/outlines/context
router.get('/projects/:projectId/outlines/context', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const outlines = await prisma.outline.findMany({
    where: { projectId },
    orderBy: { orderNum: 'asc' },
  });
  res.json({ outlines });
});

// POST /api/v1/projects/:projectId/outlines/generate-from-chapters
router.post('/projects/:projectId/outlines/generate-from-chapters', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  try {
    const result = await generateOutlineFromChapters(projectId, req.userId as string, req.body?.chapterIds);
    res.json(result);
  } catch (err) {
    console.error('[generate-from-chapters]', err);
    res.status(500).json({ error: err instanceof Error ? err.message : '生成大纲失败' });
  }
});

// POST /api/v1/projects/:projectId/outlines/generate-draft-from-points
router.post('/projects/:projectId/outlines/generate-draft-from-points', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const { chapterId, points } = req.body;
  if (!chapterId || !Array.isArray(points) || points.length === 0) { res.json({ draft: null, message: '参数不足' }); return; }

  const user = await prisma.user.findUnique({ where: { id: req.userId as string } });
  const aiConfig = (user?.aiConfig || {}) as any;
  if (!aiConfig.apiKey) { res.json({ draft: null, message: '请配置 API Key' }); return; }

  // Get all outline summaries
  const outlines = await prisma.outline.findMany({
    where: { projectId, type: 'summary' },
    orderBy: { orderNum: 'asc' },
    select: { title: true, volumeName: true, orderNum: true },
  });
  const outlineText = outlines.map((o) => `第${o.orderNum}章 [${o.volumeName}] ${o.title}`).join('\n');

  // Get last 3 chapters (including current) for context
  const currentChapter = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { sortOrder: true } });
  const contextChapters = await prisma.chapter.findMany({
    where: { projectId, status: 'finalized', sortOrder: { lte: currentChapter?.sortOrder ?? 999 } },
    orderBy: { sortOrder: 'desc' },
    take: 3,
    select: { title: true, content: true, sortOrder: true },
  });
  const contextText = contextChapters.reverse().map((ch) =>
    `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 3000)}`
  ).join('\n\n---\n\n');

  const pointsText = points.map((p: string, i: number) => `${i + 1}. ${p}`).join('\n');

  // Main line setting
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { mainLineSetting: true } });
  const mainLineSection = project?.mainLineSetting ? `\n\n## 全书主线设定\n${project.mainLineSetting}` : '';

  const prompt = `你是一位番茄小说专业的章节大纲撰写助手。根据以下信息，生成连贯的本章大纲。

## 全书大纲
${outlineText || '（暂无）'}${mainLineSection}

## 最近章节内容
${contextText || '（暂无）'}

## 本章要点
${pointsText}

## 任务
将以上要点整合为一段600-800字的连贯本章细纲。要求：
1. 开头必须衔接最新章定稿结尾，且不能重复
2. 剧情紧凑，有冲突推进，可根据需要补充合理剧情细节
3. 语言流畅、逻辑连贯，不要分点罗列
4. 结合全书大纲和最近章节内容，确保剧情衔接
5. 覆盖所有要点，自然过渡
6. 此细纲将用于后续扩写为2500-3300字的正式章节正文，请确保细纲容量和节奏适合展开

直接输出细纲正文，不要其他文字。`;

  try {
    const r = await fetch(`${aiConfig.baseUrl || 'https://api.deepseek.com/v1'}/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model || 'deepseek-chat', messages: [{ role: 'user', content: prompt }], stream: false }),
    });
    if (!r.ok) { res.json({ draft: null, message: 'AI 服务暂时不可用' }); return; }
    const data = (await r.json()) as any;
    const draft = data.choices?.[0]?.message?.content?.trim() || '';
    res.json({ draft, message: draft ? '大纲已生成' : '生成失败' });
  } catch { res.json({ draft: null, message: 'AI 调用失败' }); }
});

// POST /api/v1/projects/:projectId/outlines/generate-inspirations-from-context
router.post('/projects/:projectId/outlines/generate-inspirations-from-context', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const { points } = req.body;

  try {
    if (Array.isArray(points) && points.length > 0) {
      const result = await generateInspirationsWithPoints(projectId, req.userId as string, points.join('\n'));
      res.json({ inspirations: result.suggestions, message: result.message });
    } else {
      const result = await generateInspirations(projectId, req.userId as string);
      res.json({ inspirations: result.suggestions, message: result.message });
    }
  } catch (err) {
    console.error('[generate-inspirations-from-context]', err);
    res.json({ inspirations: [], message: '生成失败' });
  }
});

export default router;
