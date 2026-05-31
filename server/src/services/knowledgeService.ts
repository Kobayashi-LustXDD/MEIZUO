import { config } from '../config';

interface AIConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}

// In-memory query history (last 50 per user)
const historyStore = new Map<string, { question: string; answer: string; timestamp: Date }[]>();

function getUserAIConfig(): AIConfig {
  return {
    provider: config.defaultLLM.provider,
    apiKey: process.env.DEFAULT_LLM_API_KEY || '',
    model: config.defaultLLM.model,
    baseUrl: config.defaultLLM.baseUrl,
  };
}

export async function queryKnowledge(question: string, userId: string): Promise<{ answer: string }> {
  const aiConfig = getUserAIConfig();
  let apiKey = aiConfig.apiKey;

  // Try user's personal AI config if env var not set
  if (!apiKey) {
    const { prisma } = await import('../utils/prisma');
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (user) {
      const ua = user.aiConfig as unknown as { apiKey: string; baseUrl: string; model: string } || {};
      apiKey = ua.apiKey || '';
    }
  }

  if (!apiKey) {
    return { answer: '请先在设置中配置 AI API Key' };
  }

  const baseUrl = aiConfig.baseUrl;
  const model = aiConfig.model;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: '你是一个通用常识助手。请回答用户的问题，基于广泛知识，不涉及任何特定小说或写作项目内容。回答简洁准确。' },
        { role: 'user', content: question },
      ],
      temperature: 0.5,
      stream: false,
    }),
  });

  if (!response.ok) throw new Error(`API error: ${response.status}`);

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const answer = data.choices?.[0]?.message?.content || '无法获取回答';

  // Store history (last 50 per user)
  const history = historyStore.get(userId) || [];
  history.push({ question, answer, timestamp: new Date() });
  if (history.length > 50) history.shift();
  historyStore.set(userId, history);

  return { answer };
}

export function getQueryHistory(userId: string) {
  return (historyStore.get(userId) || []).slice(-50).reverse();
}
