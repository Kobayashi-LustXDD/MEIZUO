import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { generateInspirations, generateInspirationsWithPoints } from '../services/inspirationAI';

const router = Router();
router.use(authRequired);

// GET /api/v1/projects/:projectId/inspirations?status=collected
router.get('/projects/:projectId/inspirations', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const status = req.query.status as string | undefined;
  const where: any = { projectId };
  if (status) where.status = status;

  const inspirations = await prisma.inspiration.findMany({ where, orderBy: { createdAt: 'desc' } });
  res.json({ inspirations });
});

// POST /api/v1/projects/:projectId/inspirations/generate
router.post('/projects/:projectId/inspirations/generate', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const result = await generateInspirations(projectId, req.userId as string);
  res.json(result);
});

// POST /api/v1/projects/:projectId/inspirations/generate-with-points
router.post('/projects/:projectId/inspirations/generate-with-points', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const { points } = req.body;
  if (!points || typeof points !== 'string' || !points.trim()) {
    res.json({ suggestions: [], message: '请输入要点' }); return;
  }

  const result = await generateInspirationsWithPoints(projectId, req.userId as string, points.trim());
  res.json(result);
});

// POST /api/v1/projects/:projectId/inspirations (manual create)
router.post('/projects/:projectId/inspirations', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);

  const { content, source, tags } = req.body;
  if (!content) throw new AppError('Content is required');

  const insp = await prisma.inspiration.create({
    data: { content, source, status: 'collected', projectId, userId: req.userId as string },
  });
  res.status(201).json({ inspiration: insp });
});

// PUT /api/v1/inspirations/:id
router.put('/inspirations/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.inspiration.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Inspiration not found', 404);

  const { content, source, tags, notes, status } = req.body;
  const updated = await prisma.inspiration.update({
    where: { id },
    data: { ...(content !== undefined && { content }), ...(source !== undefined && { source }), ...(tags !== undefined && { tags }), ...(notes !== undefined && { notes }), ...(status !== undefined && { status }) },
  });
  res.json({ inspiration: updated });
});

// DELETE /api/v1/inspirations/:id
router.delete('/inspirations/:id', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const existing = await prisma.inspiration.findFirst({ where: { id, userId: req.userId as string } });
  if (!existing) throw new AppError('Inspiration not found', 404);

  await prisma.inspiration.delete({ where: { id } });
  res.json({ message: 'Inspiration deleted' });
});

export default router;
