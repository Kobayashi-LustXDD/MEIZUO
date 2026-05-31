import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { extractCharactersFromSingleChapter } from '../services/timelineEngine';
import { detectForeshadowings } from '../services/foreshadowAI';
import { reindexChapter } from '../services/ragService';

const router = Router();

router.use(authRequired);

// GET /api/v1/projects/:projectId/chapters
router.get('/projects/:projectId/chapters', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;

  const project = await prisma.project.findFirst({
    where: { id: projectId, userId: req.userId as string },
  });
  if (!project) {
    throw new AppError('Project not found', 404);
  }

  const chapters = await prisma.chapter.findMany({
    where: { projectId },
    orderBy: { sortOrder: 'asc' },
    select: {
      id: true,
      title: true,
      sortOrder: true,
      status: true,
      wordCount: true,
      analysisStatus: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  res.json({ chapters });
});

// POST /api/v1/projects/:projectId/chapters
router.post('/projects/:projectId/chapters', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const { title, content } = req.body;

  const project = await prisma.project.findFirst({
    where: { id: projectId, userId: req.userId as string },
  });
  if (!project) {
    throw new AppError('Project not found', 404);
  }

  const lastChapter = await prisma.chapter.findFirst({
    where: { projectId },
    orderBy: { sortOrder: 'desc' },
  });

  const chapter = await prisma.chapter.create({
    data: {
      title: title || '未命名章节',
      content: content || '',
      sortOrder: (lastChapter?.sortOrder ?? -1) + 1,
      projectId,
    },
  });
  res.status(201).json({ chapter });
});

// GET /api/v1/chapters/:id
router.get('/chapters/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const chapter = await prisma.chapter.findFirst({
    where: { id },
    include: { project: { select: { userId: true } } },
  });
  if (!chapter || chapter.project.userId !== req.userId) {
    throw new AppError('Chapter not found', 404);
  }
  res.json({ chapter });
});

// PUT /api/v1/chapters/:id
router.put('/chapters/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const chapter = await prisma.chapter.findFirst({
    where: { id },
    include: { project: { select: { userId: true } } },
  });
  if (!chapter || chapter.project.userId !== req.userId) {
    throw new AppError('Chapter not found', 404);
  }

  const { title, content, status, sortOrder } = req.body;
  const wordCount = content ? content.replace(/\s/g, '').length : chapter.wordCount;

  const updated = await prisma.chapter.update({
    where: { id },
    data: {
      ...(title !== undefined && { title }),
      ...(content !== undefined && { content, wordCount, version: { increment: 1 } }),
      ...(status !== undefined && { status }),
      ...(sortOrder !== undefined && { sortOrder }),
    },
  });

  // When finalized, reset analysis status (re-finalize = re-run analysis)
  if (status === 'finalized') {
    try { await prisma.chapter.update({ where: { id }, data: { analysisStatus: {} } }); } catch {}
  }

  res.json({ chapter: updated });
});

// DELETE /api/v1/chapters/:id
router.delete('/chapters/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const chapter = await prisma.chapter.findFirst({
    where: { id },
    include: { project: { select: { userId: true } } },
  });
  if (!chapter || chapter.project.userId !== req.userId) {
    throw new AppError('Chapter not found', 404);
  }

  await prisma.chapter.delete({ where: { id } });

  // Reassign sortOrder for remaining chapters to eliminate gaps
  const remaining = await prisma.chapter.findMany({ where: { projectId: chapter.projectId }, orderBy: { sortOrder: 'asc' }, select: { id: true } });
  for (let i = 0; i < remaining.length; i++) {
    await prisma.chapter.update({ where: { id: remaining[i].id }, data: { sortOrder: i } });
  }

  res.json({ message: 'Chapter deleted' });
});

// POST /api/v1/projects/:projectId/chapters/reorder
router.post('/projects/:projectId/chapters/reorder', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const { order } = req.body; // [{id, sortOrder}]
  if (!Array.isArray(order)) { res.status(400).json({ error: 'Order array required' }); return; }
  for (const item of order) {
    await prisma.chapter.updateMany({ where: { id: item.id, projectId }, data: { sortOrder: item.sortOrder } }).catch(() => {});
  }
  res.json({ message: '排序已保存' });
});

export default router;
