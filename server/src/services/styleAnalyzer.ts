import { prisma } from '../utils/prisma';
import { config } from '../config';

interface StyleSummary {
  avgSentenceLength: number;
  dialogueRatio: number;
  descriptionRatio: number;
  exclamationFrequency: number;
  questionFrequency: number;
  commonPhrases: string[];
  idiomDensity: number;
  summary: string;
}

async function getUserAIConfig(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { apiKey: '', baseUrl: config.defaultLLM.baseUrl, model: config.defaultLLM.model };
  const aiConfig = user.aiConfig as unknown as { apiKey: string; baseUrl: string; model: string } || {};
  return { apiKey: aiConfig.apiKey || '', baseUrl: aiConfig.baseUrl || config.defaultLLM.baseUrl, model: aiConfig.model || config.defaultLLM.model };
}

/**
 * Rule-based text statistics.
 */
function analyzeStats(texts: string[]): StyleSummary {
  const all = texts.join('\n');
  const sentences = all.split(/[。！？\n]+/).filter(Boolean);
  const avgSentenceLength = sentences.length > 0 ? Math.round(all.length / sentences.length) : 0;

  // Dialogue ratio (text between quotes)
  const dialogueMatches = all.match(/["""「」『』](.*?)["""「」『』]/g);
  const dialogueChars = dialogueMatches ? dialogueMatches.join('').length : 0;
  const dialogueRatio = all.length > 0 ? Math.round((dialogueChars / all.length) * 100) : 0;

  // Punctuation frequency
  const exclamationCount = (all.match(/！/g) || []).length;
  const questionCount = (all.match(/[？?]/g) || []).length;
  const totalChars = all.length;

  // Idiom density (rough: count 4-char idioms via common patterns)
  const idiomPattern = /[一-龥]{4}/g;
  const idiomMatches = all.match(idiomPattern);
  const idiomDensity = totalChars > 0 ? Math.round(((idiomMatches?.length || 0) * 4 / totalChars) * 1000) / 10 : 0;

  // Top common bigrams
  const chars = all.replace(/[\s""]/g, '');
  const bigramCount: Record<string, number> = {};
  for (let i = 0; i < chars.length - 1; i++) {
    const bigram = chars.slice(i, i + 2);
    bigramCount[bigram] = (bigramCount[bigram] || 0) + 1;
  }
  const sortedBigrams = Object.entries(bigramCount)
    .sort((a, b) => b[1] - a[1])
    .filter(([_, count]) => count > 1)
    .slice(0, 10)
    .map(([bigram]) => bigram);

  return {
    avgSentenceLength,
    dialogueRatio,
    descriptionRatio: 100 - dialogueRatio,
    exclamationFrequency: totalChars > 0 ? Math.round((exclamationCount / totalChars) * 1000) / 10 : 0,
    questionFrequency: totalChars > 0 ? Math.round((questionCount / totalChars) * 1000) / 10 : 0,
    commonPhrases: sortedBigrams,
    idiomDensity,
    summary: '',
  };
}

/**
 * Get LLM-generated style summary text for prompt injection.
 */
async function getStyleSummary(userId: string, projectId: string): Promise<string> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  // styleInstruction takes priority
  if (project?.styleInstruction) return project.styleInstruction;

  // Try to get existing style profile
  const profile = await prisma.styleProfile.findFirst({
    where: { projectId, isDefault: true },
    orderBy: { updatedAt: 'desc' },
  });
  if (profile?.summary) return profile.summary;
  if (profile?.description) return profile.description;

  return '';
}

/**
 * Analyze chapter texts and generate/update style profile.
 */
export async function analyzeAndUpdateStyle(projectId: string, userId: string) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new Error('Project not found');

  const chapters = await prisma.chapter.findMany({
    where: { projectId },
    orderBy: { sortOrder: 'asc' },
    select: { content: true },
  });

  const texts = chapters.map((c) => (c.content || '').replace(/<[^>]*>/g, '').trim()).filter(Boolean);
  if (texts.length === 0) return { message: 'No chapters to analyze', summary: '' };

  // Rule-based stats
  const stats = analyzeStats(texts);

  // LLM-assisted summary
  const aiConfig = await getUserAIConfig(userId);
  let llmSummary = '';

  if (aiConfig.apiKey) {
    const sample = texts.join('\n').slice(0, 3000);
    const prompt = `分析以下小说文本的写作风格，用一段中文描述（100字以内），涵盖：句式特点、用词风格、对话描写比例、标点使用习惯等。

文本：
${sample}

只返回风格描述，不要其他文字。`;

    try {
      const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
        body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
      });
      if (response.ok) {
        const data = (await response.json()) as { choices: { message: { content: string } }[] };
        llmSummary = data.choices?.[0]?.message?.content || '';
      }
    } catch { /* use rule-based only */ }
  }

  // Build composite summary
  const compositeSummary = `平均句长${stats.avgSentenceLength}字，对话占比${stats.dialogueRatio}%，描述占比${stats.descriptionRatio}%，感叹号使用频率${stats.exclamationFrequency}‰，问号频率${stats.questionFrequency}‰，成语密度${stats.idiomDensity}‰。${llmSummary || ''}`;

  // Update or create StyleProfile
  const existing = await prisma.styleProfile.findFirst({
    where: { projectId, isDefault: true },
  });

  const profileData = {
    name: '默认风格档案',
    description: compositeSummary.slice(0, 500),
    summary: compositeSummary,
    settings: stats as any,
    isDefault: true,
    projectId,
    userId,
  };

  if (existing) {
    await prisma.styleProfile.update({ where: { id: existing.id }, data: profileData });
  } else {
    await prisma.styleProfile.create({ data: profileData });
  }

  return { message: 'Style profile updated', summary: compositeSummary, stats };
}
