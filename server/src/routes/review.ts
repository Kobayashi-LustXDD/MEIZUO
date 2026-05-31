import { Router, Response } from 'express';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { reviewChapter } from '../services/reviewService';

const router = Router();
router.use(authRequired);

// POST /api/v1/chapters/:id/review
router.post('/chapters/:id/review', async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;
  const result = await reviewChapter(id, req.userId as string);
  res.json(result);
});

export default router;
