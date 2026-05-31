import { prisma } from '../utils/prisma';
import { config } from '../config';
import { getStyleContext } from './styleInjector';

async function getUserAIConfig(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { apiKey: '', baseUrl: config.defaultLLM.baseUrl, model: config.defaultLLM.model };
  const aiConfig = user.aiConfig as unknown as { apiKey: string; baseUrl: string; model: string } || {};
  return { apiKey: aiConfig.apiKey || '', baseUrl: aiConfig.baseUrl || config.defaultLLM.baseUrl, model: aiConfig.model || config.defaultLLM.model };
}

/**
 * Expand outline points into full chapter text using RAG context + LLM.
 * If revisionNotes and originalContent are provided, the AI will revise the existing content.
 */
export async function expandOutline(chapterId: string, outlinePoints: string[], userId: string, revisionNotes?: string, originalContent?: string) {
  const chapter = await prisma.chapter.findUnique({ where: { id: chapterId }, include: { project: true } });
  if (!chapter || chapter.project.userId !== userId) throw new Error('Chapter not found');

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return { content: '', message: '请先配置 AI API Key' };

  // Gather RAG context
  const projectId = chapter.projectId;
  const characters = await prisma.character.findMany({ where: { projectId }, select: { name: true, traits: true, arc: true } });
  const foreshadowings = await prisma.foreshadowing.findMany({ where: { projectId, status: 'pending' }, select: { title: true, description: true } });

  // Last 3 finalized chapters for context
  const prevChapters = await prisma.chapter.findMany({
    where: { projectId, status: 'finalized', sortOrder: { lt: chapter.sortOrder } },
    orderBy: { sortOrder: 'desc' },
    take: 3,
    select: { title: true, content: true, sortOrder: true },
  });
  const prevChaptersText = prevChapters.reverse().map((ch) =>
    `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 3000)}`
  ).join('\n\n---\n\n');

  // Full outline
  const outlines = await prisma.outline.findMany({
    where: { projectId, type: 'summary' },
    orderBy: { orderNum: 'asc' },
    select: { title: true, volumeName: true, orderNum: true },
  });
  const outlineText = outlines.map((o) => `第${o.orderNum}章 [${o.volumeName}] ${o.title}`).join('\n');

  // Main line setting
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { mainLineSetting: true } });
  const mainLineSection = project?.mainLineSetting ? `\n\n## 全书主线设定\n${project.mainLineSetting}` : '';

  const charSummary = characters.map((c) => `${c.name}${c.traits ? `(${c.traits})` : ''}${c.arc ? `→${c.arc}` : ''}`).join('；');
  const foreshadowSummary = foreshadowings.map((f) => `${f.title}: ${f.description || ''}`).join('；');
  const styleContext = await getStyleContext(projectId);

  const revisionSection = revisionNotes && originalContent ? `
## 原文内容
${originalContent.slice(0, 5000)}

## 作者的修改意见
${revisionNotes}

请参考以上原文和修改意见重新生成，重点解决修改意见中指出的问题，同时保持原有好的部分。` : '';

  const prompt = `你是一位番茄小说金番写手。根据以下大纲要点、人物设定和伏笔信息，扩写为一篇连贯的正文。
${styleContext ? `\n${styleContext}` : ''}

章节标题：${chapter.title}
大纲要点：
${outlinePoints.map((p, i) => `${i + 1}. ${p}`).join('\n')}

人物设定：${charSummary || '无'}
未解伏笔：${foreshadowSummary || '无'}

## 前三章定稿原文
${prevChaptersText || '（无前文）'}

## 全书大纲
${outlineText || '（暂无）'}${mainLineSection}${revisionSection}

要求：
1. 开头必须衔接最新章定稿结尾，且不能重复
2. 按要点顺序展开，剧情丰满紧凑，有冲突
3. 章节末尾留悬念钩子，吸引读者追读
4. 适当运用描写、对话、心理活动，自然地融入人物性格和伏笔暗示
5. 每段用<p>标签包裹，段落间用换行分隔
6. 正文控制在2500-3300字左右
7. 只返回正文HTML，不要其他说明`;

  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
    body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
  });

  if (!response.ok) throw new Error(`LLM API error: ${response.status}`);

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const content = data.choices?.[0]?.message?.content || '';

  return { content, message: '扩写完成' };
}

/**
 * Smart chapter split: split at position, return remaining text + continuation suggestions.
 */
export async function splitChapter(chapterId: string, splitPosition: number, userId: string) {
  const chapter = await prisma.chapter.findUnique({ where: { id: chapterId }, include: { project: true } });
  if (!chapter || chapter.project.userId !== userId) throw new Error('Chapter not found');

  // Strip HTML for plain text position counting
  const plainText = (chapter.content || '').replace(/<[^>]*>/g, '');
  if (splitPosition <= 0 || splitPosition >= plainText.length) throw new Error('Invalid split position');

  // Find the nearest paragraph boundary near the split position
  const html = chapter.content || '';
  let adjustedPos = splitPosition;

  // Try to find a paragraph boundary in the plain text near the split point
  const searchStart = Math.max(0, splitPosition - 100);
  const searchEnd = Math.min(plainText.length, splitPosition + 100);
  const nearText = plainText.slice(searchStart, searchEnd);

  // Look for double newline or period-return sequences near the split
  let boundaryInSearch = nearText.lastIndexOf('\n\n');
  if (boundaryInSearch < 0) boundaryInSearch = nearText.lastIndexOf('。');
  if (boundaryInSearch >= 0) {
    adjustedPos = searchStart + boundaryInSearch + 1;
  }

  const beforeText = plainText.slice(0, adjustedPos);
  const remainingText = plainText.slice(adjustedPos);

  // Find cleaner HTML boundary
  const lastPClose = html.lastIndexOf('</p>', adjustedPos * 1.5);
  let cleanBefore = html;
  let cleanRemaining = '';

  if (lastPClose > 0 && lastPClose < html.length) {
    cleanBefore = html.slice(0, lastPClose + 4);
    cleanRemaining = html.slice(lastPClose + 4);
  } else {
    cleanBefore = beforeText;
    cleanRemaining = remainingText;
  }

  // Generate continuation suggestions via LLM
  const aiConfig = await getUserAIConfig(userId);
  let suggestions: string[] = ['继续发展主线剧情', '引入新的冲突或转折', '描写人物内心活动'];

  if (aiConfig.apiKey && cleanRemaining.trim()) {
    const prompt = `以下是一篇小说章节剩余未使用的文本片段。请提供 3 条简短的建议（每条不超过 30 字），说明如何将这些内容融入下一章。

剩余文本：${cleanRemaining.slice(0, 500)}

以JSON数组格式返回3条建议，如：["建议1", "建议2", "建议3"]`;

    try {
      const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
        body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
      });
      if (response.ok) {
        const data = (await response.json()) as { choices: { message: { content: string } }[] };
        const text = data.choices?.[0]?.message?.content || '[]';
        const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
        if (Array.isArray(parsed)) suggestions = parsed.slice(0, 3);
      }
    } catch { /* use defaults */ }
  }

  // Save the chapter with the before-split content
  await prisma.chapter.update({ where: { id: chapterId }, data: { content: cleanBefore } });

  return { remainingText: cleanRemaining, suggestions };
}
