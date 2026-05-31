import { config } from '../config';
import { prisma } from '../utils/prisma';
import { AppError } from '../middleware/errorHandler';

interface AIConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}

async function getUserAIConfig(userId: string): Promise<AIConfig> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    return {
      provider: config.defaultLLM.provider,
      apiKey: '',
      model: config.defaultLLM.model,
      baseUrl: config.defaultLLM.baseUrl,
    };
  }
  return (user.aiConfig as unknown as AIConfig) || {
    provider: config.defaultLLM.provider,
    apiKey: '',
    model: config.defaultLLM.model,
    baseUrl: config.defaultLLM.baseUrl,
  };
}

/**
 * Generate embeddings for a batch of texts using DeepSeek-compatible API.
 * Max 20 texts per batch.
 */
export async function embedTexts(
  texts: string[],
  userId: string
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const aiConfig = await getUserAIConfig(userId);
  const apiKey = aiConfig.apiKey || process.env.DEFAULT_LLM_API_KEY || '';
  const baseUrl = aiConfig.baseUrl || config.defaultLLM.baseUrl;

  if (!apiKey) {
    throw new AppError('请先在设置中配置 AI API Key');
  }

  const model = 'deepseek-embedding';

  const allEmbeddings: number[][] = [];

  // Process in batches of 20
  for (let i = 0; i < texts.length; i += 20) {
    const batch = texts.slice(i, i + 20);

    const response = await fetch(`${baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        input: batch,
      }),
    });

    if (!response.ok) {
      throw new Error(`Embedding API error: ${response.status} ${await response.text()}`);
    }

    const data = (await response.json()) as {
      data: { embedding: number[] }[];
    };

    const embeddings = data.data.map((d) => d.embedding);
    allEmbeddings.push(...embeddings);
  }

  return allEmbeddings;
}

/**
 * Generate a single embedding for a text string.
 */
export async function embedText(text: string, userId: string): Promise<number[]> {
  const embeddings = await embedTexts([text], userId);
  return embeddings[0];
}
