import { prisma } from '../utils/prisma';
import { chunkText } from './chunkingService';
import { addChunks, queryCollection, deleteCollection } from './chromaClient';
import { markChapterAnalysis } from '../utils/analysisStatus';
import { config } from '../config';
import { getStyleContext } from './styleInjector';

interface AIConfig {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
}

async function getUserAIConfig(userId: string): Promise<AIConfig> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    return { provider: config.defaultLLM.provider, apiKey: '', model: config.defaultLLM.model, baseUrl: config.defaultLLM.baseUrl };
  }
  return (user.aiConfig as unknown as AIConfig) || { provider: config.defaultLLM.provider, apiKey: '', model: config.defaultLLM.model, baseUrl: config.defaultLLM.baseUrl };
}

/**
 * Reindex a single chapter: chunk → store in Chroma (server-side embedding) + Prisma
 */
export async function reindexChapter(chapterId: string, userId: string) {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { project: { select: { id: true, userId: true } } },
  });

  if (!chapter || chapter.project.userId !== userId) {
    throw new Error('Chapter not found');
  }

  const projectId = chapter.project.id;
  const content = chapter.content || '';

  if (!content.trim()) {
    return { chunksCount: 0, message: 'Chapter is empty' };
  }

  // Remove HTML tags for clean text
  const plainText = content.replace(/<[^>]*>/g, '');

  // Chunk
  const chunks = chunkText(plainText);

  if (chunks.length === 0) {
    return { chunksCount: 0, message: 'No content to chunk' };
  }

  // Delete existing chunks for this chapter from DB
  await prisma.textChunk.deleteMany({ where: { chapterId } });

  // Store in Chroma (server-side embedding using built-in model)
  const chromaChunks = chunks.map((c, i) => ({
    id: `chunk_${chapterId}_${i}`,
    text: c.text,
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    chunkIndex: c.chunkIndex,
  }));
  await addChunks(projectId, chromaChunks);

  // Store in Prisma
  await prisma.textChunk.createMany({
    data: chunks.map((c, i) => ({
      content: c.text,
      chunkIndex: c.chunkIndex,
      chapterId: chapter.id,
      projectId,
    })),
  });

  await markChapterAnalysis(chapterId, 'indexed');
  return { chunksCount: chunks.length, message: `Indexed ${chunks.length} chunks` };
}

/**
 * Answer a question based on project knowledge base.
 */
export async function answerQuestion(
  projectId: string,
  question: string,
  userId: string
): Promise<{ answer: string; sources: { chapterId: string; title: string; excerpt: string; score: number }[] }> {
  // Verify project ownership
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
  });
  if (!project) {
    throw new Error('Project not found');
  }

  // Query Chroma by text (server-side embedding)
  const result = await queryCollection(projectId, question, 5);

  const documents: string[] = ((result.documents?.[0] || []) as (string | null)[]).filter((d): d is string => d !== null);
  const metadatas = result.metadatas?.[0] || [];
  const distances = result.distances?.[0] || [];

  if (!documents.length) {
    return { answer: '知识库中暂无相关内容。请先对章节建立索引。', sources: [] };
  }

  // Build sources
  const sources = documents.map((doc: string, i: number) => ({
    chapterId: (metadatas[i] as any)?.chapterId || '',
    title: (metadatas[i] as any)?.chapterTitle || '未知章节',
    excerpt: doc.slice(0, 200),
    score: 1 - (distances[i] || 0),
  }));

  // Build context
  const context = documents
    .map((doc: string, i: number) => `[来源${i + 1}: ${(metadatas[i] as any)?.chapterTitle}]\n${doc}`)
    .join('\n\n---\n\n');

  // Call LLM to generate answer
  const aiConfig = await getUserAIConfig(userId);
  const apiKey = aiConfig.apiKey || '';
  const baseUrl = aiConfig.baseUrl || config.defaultLLM.baseUrl;
  const model = aiConfig.model || config.defaultLLM.model;

  if (!apiKey) {
    // Fallback: return raw context without LLM
    const answer = sources
      .map((s, i) => `根据[来源${i + 1}: ${s.title}]：\n${s.excerpt}`)
      .join('\n\n');
    return { answer: `以下是从小说中找到的相关内容：\n\n${answer}\n\n（请在设置中配置 AI API Key 以获得智能回答）`, sources };
  }

  const styleContext = await getStyleContext(projectId);
  const systemPrompt = `你是一个小说问答助手。根据提供的上下文内容回答用户问题。
${styleContext ? `\n${styleContext}` : ''}
要求：
1. 只基于上下文内容回答
2. 如果上下文中没有相关信息，回答"小说中尚未交代"
3. 在回答中标注信息来源，如[来源1]
4. 使用中文回答`;

  const userPrompt = `上下文内容：\n${context}\n\n---\n\n问题：${question}`;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      stream: false,
    }),
  });

  if (!response.ok) {
    throw new Error(`Chat API error: ${response.status} ${await response.text()}`);
  }

  const data = (await response.json()) as {
    choices: { message: { content: string } }[];
  };

  const answer = data.choices?.[0]?.message?.content || '生成回答失败';

  return { answer, sources };
}

/**
 * Get knowledge base status for a project.
 */
export async function getKnowledgeBaseStatus(projectId: string, userId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
  });
  if (!project) {
    throw new Error('Project not found');
  }

  const chunkCount = await prisma.textChunk.count({ where: { projectId } });
  const indexedChapters = await prisma.textChunk.findMany({
    where: { projectId },
    select: { chapterId: true },
    distinct: ['chapterId'],
  });

  const totalChapters = await prisma.chapter.count({ where: { projectId } });

  return {
    chunkCount,
    indexedChapterCount: indexedChapters.length,
    indexedChapterIds: indexedChapters.map((c) => c.chapterId),
    totalChapters,
    isIndexed: chunkCount > 0,
  };
}

/**
 * Reindex all chapters in a project.
 */
export async function reindexAllChapters(projectId: string, userId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
  });
  if (!project) {
    throw new Error('Project not found');
  }

  const chapters = await prisma.chapter.findMany({
    where: { projectId },
    orderBy: { sortOrder: 'asc' },
  });

  let totalChunks = 0;
  const results: { chapterId: string; title: string; chunksCount: number }[] = [];

  for (const chapter of chapters) {
    try {
      const result = await reindexChapter(chapter.id, userId);
      totalChunks += result.chunksCount;
      results.push({ chapterId: chapter.id, title: chapter.title, chunksCount: result.chunksCount });
    } catch (err) {
      console.error(`Failed to reindex chapter ${chapter.id}:`, err);
      results.push({ chapterId: chapter.id, title: chapter.title, chunksCount: 0 });
    }
  }

  return { totalChapters: chapters.length, totalChunks, results };
}

/**
 * Delete entire knowledge base for a project.
 */
export async function deleteKnowledgeBase(projectId: string, userId: string) {
  const project = await prisma.project.findFirst({
    where: { id: projectId, userId },
  });
  if (!project) {
    throw new Error('Project not found');
  }

  await prisma.textChunk.deleteMany({ where: { projectId } });
  await deleteCollection(projectId);

  return { message: 'Knowledge base deleted' };
}
