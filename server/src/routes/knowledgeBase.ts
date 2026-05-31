import { Router, Response } from 'express';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { queryKnowledge, getQueryHistory } from '../services/knowledgeService';

const router = Router();
router.use(authRequired);

// POST /api/v1/knowledge/query
router.post('/query', async (req: AuthRequest, res: Response) => {
  const { question } = req.body;
  if (!question || typeof question !== 'string') throw new AppError('Question is required');
  const result = await queryKnowledge(question, req.userId as string);
  res.json(result);
});

// GET /api/v1/knowledge/history
router.get('/history', async (req: AuthRequest, res: Response) => {
  const history = getQueryHistory(req.userId as string);
  res.json({ history });
});

export default router;
