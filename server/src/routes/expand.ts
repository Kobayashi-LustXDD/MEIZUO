import { Router, Response } from 'express';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { expandOutline, splitChapter } from '../services/expandService';

const router = Router();
router.use(authRequired);

// POST /api/v1/projects/:projectId/chapters/:chapterId/expand
router.post('/projects/:projectId/chapters/:chapterId/expand', async (req: AuthRequest, res: Response) => {
  const chapterId = req.params.chapterId as string;
  const { outlinePoints, revisionNotes, originalContent } = req.body;
  if (!outlinePoints || !Array.isArray(outlinePoints) || outlinePoints.length < 1) {
    throw new AppError('Please provide at least 1 outline point');
  }
  const result = await expandOutline(chapterId, outlinePoints, req.userId as string, revisionNotes, originalContent);
  res.json(result);
});

// POST /api/v1/projects/:projectId/chapters/:chapterId/split
router.post('/projects/:projectId/chapters/:chapterId/split', async (req: AuthRequest, res: Response) => {
  const chapterId = req.params.chapterId as string;
  const { splitPosition } = req.body;
  if (typeof splitPosition !== 'number' || splitPosition <= 0) {
    throw new AppError('Invalid split position');
  }
  const result = await splitChapter(chapterId, splitPosition, req.userId as string);
  res.json(result);
});

export default router;
