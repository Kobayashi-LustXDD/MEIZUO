import { Router, Response } from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// All project routes require auth
router.use(authRequired);

// GET /api/v1/projects
router.get('/', async (req: AuthRequest, res: Response) => {
  const projects = await prisma.project.findMany({
    where: { userId: req.userId },
    orderBy: { updatedAt: 'desc' },
  });
  res.json({ projects });
});

// POST /api/v1/projects
router.post('/', async (req: AuthRequest, res: Response) => {
  const { name, description } = req.body;
  if (!name) {
    throw new AppError('Project name is required');
  }

  const project = await prisma.project.create({
    data: {
      name,
      description: description || null,
      userId: req.userId!,
    },
  });

  let localFolderCreated = false;
  let localFolderPath: string | null = null;

  // Detect client platform from header
  const platform = req.headers['x-client-platform'] || 'web';

  if (platform === 'web') {
    try {
      const desktopPath = path.join(os.homedir(), 'Desktop', 'MEIZUO', name);
      fs.mkdirSync(desktopPath, { recursive: true });
      localFolderPath = desktopPath;
      localFolderCreated = true;

      // Save folder path to project
      await prisma.project.update({
        where: { id: project.id },
        data: { localFolderPath: desktopPath },
      });
    } catch (err) {
      console.error('Failed to create desktop folder:', err);
      // Non-blocking: project still created
    }
  }

  res.status(201).json({
    project: {
      ...project,
      localFolderPath: localFolderPath || project.localFolderPath,
    },
    localFolderCreated,
  });
});

// GET /api/v1/projects/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  const project = await prisma.project.findFirst({
    where: { id: req.params.id as string, userId: req.userId },
  });
  if (!project) {
    throw new AppError('Project not found', 404);
  }
  res.json({ project });
});

// PUT /api/v1/projects/:id
router.put('/:id', async (req: AuthRequest, res: Response) => {
  const existing = await prisma.project.findFirst({
    where: { id: req.params.id as string, userId: req.userId },
  });
  if (!existing) {
    throw new AppError('Project not found', 404);
  }

  const { name, description, cover, status } = req.body;
  const project = await prisma.project.update({
    where: { id: req.params.id as string },
    data: {
      ...(name !== undefined && { name }),
      ...(description !== undefined && { description }),
      ...(cover !== undefined && { cover }),
      ...(status !== undefined && { status }),
    },
  });
  res.json({ project });
});

// DELETE /api/v1/projects/:id
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const existing = await prisma.project.findFirst({
    where: { id: req.params.id as string, userId: req.userId },
  });
  if (!existing) {
    throw new AppError('Project not found', 404);
  }

  await prisma.project.delete({ where: { id: req.params.id as string } });
  res.json({ message: 'Project deleted' });
});

// GET /api/v1/projects/:projectId/main-line
router.get('/:projectId/main-line', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);
  res.json({ content: project.mainLineSetting || '' });
});

// PUT /api/v1/projects/:projectId/main-line
router.put('/:projectId/main-line', async (req: AuthRequest, res: Response) => {
  const projectId = req.params.projectId as string;
  const project = await prisma.project.findFirst({ where: { id: projectId, userId: req.userId as string } });
  if (!project) throw new AppError('Project not found', 404);
  const { content } = req.body;
  await prisma.project.update({ where: { id: projectId }, data: { mainLineSetting: content || null } });
  res.json({ message: '已保存' });
});

export default router;
