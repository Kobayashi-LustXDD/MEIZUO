import { Router, Response } from 'express';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { config } from '../config';

const router = Router();

router.use(authRequired);

// GET /api/v1/user/ai-config
router.get('/ai-config', async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { aiConfig: true },
  });

  const aiConfig = user?.aiConfig as {
    provider: string;
    apiKey: string;
    model: string;
    baseUrl: string;
  } | null;

  // Mask apiKey for security
  const masked = aiConfig
    ? {
        ...aiConfig,
        apiKey: aiConfig.apiKey
          ? aiConfig.apiKey.slice(0, 4) + '****' + aiConfig.apiKey.slice(-4)
          : '',
      }
    : {
        provider: config.defaultLLM.provider,
        apiKey: '',
        model: config.defaultLLM.model,
        baseUrl: config.defaultLLM.baseUrl,
      };

  res.json({ aiConfig: masked });
});

// PUT /api/v1/user/ai-config
router.put('/ai-config', async (req: AuthRequest, res: Response) => {
  const { provider, apiKey, model, baseUrl } = req.body;

  const aiConfig = {
    provider: provider || config.defaultLLM.provider,
    apiKey: apiKey || '',
    model: model || config.defaultLLM.model,
    baseUrl: baseUrl || config.defaultLLM.baseUrl,
  };

  await prisma.user.update({
    where: { id: req.userId },
    data: { aiConfig },
  });

  res.json({
    aiConfig: {
      ...aiConfig,
      apiKey: apiKey ? apiKey.slice(0, 4) + '****' + apiKey.slice(-4) : '',
    },
  });
});

export default router;
