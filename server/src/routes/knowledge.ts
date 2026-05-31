import { Router, Response, NextFunction } from 'express';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { reindexChapter, reindexAllChapters, answerQuestion, getKnowledgeBaseStatus, deleteKnowledgeBase } from '../services/ragService';
import { extractCharactersFromChapters } from '../services/timelineEngine';
import { detectForeshadowings } from '../services/foreshadowAI';
import { markChapterAnalysis, markChaptersAnalysis } from '../utils/analysisStatus';

import { analyzeAndUpdateStyle } from '../services/styleAnalyzer';
import { prisma } from '../utils/prisma';

const router = Router();

router.use(authRequired);

// Wrap async handlers to catch errors
function asyncHandler(fn: (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

// POST /api/v1/projects/:projectId/chapters/:chapterId/reindex
router.post('/projects/:projectId/chapters/:chapterId/reindex', asyncHandler(async (req, res) => {
  const chapterId = req.params.chapterId as string;
  const result = await reindexChapter(chapterId, req.userId as string);
  res.json(result);
}));

// POST /api/v1/projects/:projectId/reindex-all
router.post('/projects/:projectId/reindex-all', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const result = await reindexAllChapters(projectId, req.userId as string);
  res.json(result);
}));

// POST /api/v1/projects/:projectId/qa
router.post('/projects/:projectId/qa', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const { question } = req.body;
  if (!question || typeof question !== 'string') {
    throw new AppError('Question is required');
  }
  const result = await answerQuestion(projectId, question, req.userId as string);
  res.json(result);
}));

// GET /api/v1/projects/:projectId/knowledge-base/status
router.get('/projects/:projectId/knowledge-base/status', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const status = await getKnowledgeBaseStatus(projectId, req.userId as string);
  res.json(status);
}));

// POST /api/v1/projects/:projectId/characters/extract
router.post('/projects/:projectId/characters/extract', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const { chapterIds } = req.body || {};
  const result = await extractCharactersFromChapters(projectId, req.userId as string, chapterIds);
  res.json(result);
}));

// POST /api/v1/projects/:projectId/ai-detect-foreshadowings
router.post('/projects/:projectId/ai-detect-foreshadowings', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const { chapterIds } = req.body || {};
  const result = await detectForeshadowings(projectId, req.userId as string, chapterIds);
  res.json(result);
}));

// GET /api/v1/projects/:projectId/style-profile
router.get('/projects/:projectId/style-profile', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const profile = await prisma.styleProfile.findFirst({ where: { projectId, isDefault: true } });
  res.json({ styleProfile: profile, styleInstruction: project.styleInstruction });
}));

// POST /api/v1/projects/:projectId/style-profile/update
router.post('/projects/:projectId/style-profile/update', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const result = await analyzeAndUpdateStyle(projectId, req.userId as string);
  res.json(result);
}));

// POST /api/v1/projects/:projectId/foreshadowings/merge-check
// GET /api/v1/projects/:projectId/analysis-status
router.get('/projects/:projectId/analysis-status', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const chapters = await prisma.chapter.findMany({
    where: { projectId },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, title: true, sortOrder: true, status: true, analysisStatus: true },
  });

  const charCount = await prisma.character.count({ where: { projectId } });
  const foreshadowCount = await prisma.foreshadowing.count({ where: { projectId } });
  const outlineCount = await prisma.outline.count({ where: { projectId } });

  const result = chapters.map((ch) => {
    const as = (ch.analysisStatus as Record<string, boolean>) || {};
    return {
      id: ch.id,
      title: ch.title,
      sortOrder: ch.sortOrder,
      status: ch.status,
      indexed: ch.status === 'finalized' ? !!as.indexed : null,
      hasCharacterData: ch.status === 'finalized' ? !!as.characters : null,
      hasForeshadowingData: ch.status === 'finalized' ? !!as.foreshadowings : null,
      hasOutlineData: ch.status === 'finalized' ? !!as.outline : null,
    };
  });

  res.json({ chapters: result, characterCount: charCount, foreshadowingCount: foreshadowCount, outlineCount });
}));

// PUT /api/v1/projects/:projectId/style-instruction
router.put('/projects/:projectId/style-instruction', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const { styleInstruction } = req.body;
  await prisma.project.update({ where: { id: projectId }, data: { styleInstruction } });
  res.json({ styleInstruction });
}));

// DELETE /api/v1/projects/:projectId/knowledge-base
router.delete('/projects/:projectId/knowledge-base', asyncHandler(async (req, res) => {
  const projectId = req.params.projectId as string;
  const result = await deleteKnowledgeBase(projectId, req.userId as string);
  res.json(result);
}));

export default router;
