import { prisma } from '../utils/prisma';
import { config } from '../config';

async function getUserAIConfig(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { apiKey: '', baseUrl: config.defaultLLM.baseUrl, model: config.defaultLLM.model };
  const aiConfig = user.aiConfig as unknown as { apiKey: string; baseUrl: string; model: string } || {};
  return { apiKey: aiConfig.apiKey || '', baseUrl: aiConfig.baseUrl || config.defaultLLM.baseUrl, model: aiConfig.model || config.defaultLLM.model };
}

export interface ReviewResult {
  hardIssues: { type: string; description: string; location: string; severity: 'high' | 'medium' | 'low' }[];
  softEvaluation: { dimension: string; score: number; comment: string }[];
  overallScore: number;
  summary: string;
}

export async function reviewChapter(chapterId: string, userId: string): Promise<ReviewResult> {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId },
    include: { project: { select: { id: true, userId: true, name: true } } },
  });
  if (!chapter || chapter.project.userId !== userId) throw new Error('Chapter not found');

  const projectId = chapter.projectId;

  // Gather context
  const characters = await prisma.character.findMany({ where: { projectId }, select: { name: true, traits: true, arc: true, age: true } });
  const styleProfile = await prisma.styleProfile.findFirst({ where: { projectId, isDefault: true } });

  // Full outline
  const outlines = await prisma.outline.findMany({
    where: { projectId, type: 'summary' },
    orderBy: { orderNum: 'asc' },
    select: { title: true, volumeName: true, orderNum: true },
  });
  const outlineText = outlines.map((o) => `第${o.orderNum}章 [${o.volumeName}] ${o.title}`).join('\n');

  // Main line setting
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { mainLineSetting: true } });
  const mainLineText = project?.mainLineSetting || '';

  // Last 3 finalized chapters
  const prevChapters = await prisma.chapter.findMany({
    where: { projectId, status: 'finalized', sortOrder: { lt: chapter.sortOrder } },
    orderBy: { sortOrder: 'desc' },
    take: 3,
    select: { title: true, content: true, sortOrder: true },
  });
  const prevChaptersText = prevChapters.reverse().map((ch) =>
    `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 3000)}`
  ).join('\n\n---\n\n');

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) {
    return {
      hardIssues: [{ type: 'system', description: '请先配置 AI API Key 以进行品控审查', location: '', severity: 'low' }],
      softEvaluation: [],
      overallScore: 0,
      summary: '需要 API Key',
    };
  }

  const plainText = (chapter.content || '').replace(/<[^>]*>/g, '').slice(0, 5000);
  const charSummary = characters.map((c) => `${c.name}(${c.traits || ''}${c.age ? `,${c.age}岁` : ''})`).join('；');
  const styleInfo = styleProfile?.summary || '';

  const prompt = `你是番茄小说专职品控编辑，熟悉番茄爽文逻辑：强冲突、高频小爽点、每章结尾留钩子、反派持续施压、金手指稳定发挥，拒绝慢热铺垫。对以下章节进行全面审查，返回 JSON 格式的审查报告。

项目信息：
- 项目名称：${chapter.project.name}
- 章节标题：${chapter.title}
${styleInfo ? `- 文风特征：${styleInfo}` : ''}

人物设定：
${charSummary || '无'}

全书大纲：
${outlineText || '（暂无）'}

${mainLineText ? `全书主线设定：\n${mainLineText}\n` : ''}
近三章正文：
${prevChaptersText || '（无前文）'}

当前章节正文：
${plainText}

请以JSON格式返回（不要其他文字），包含以下字段：

1. hardIssues: 硬伤数组，每项包含 type(错别字/人设冲突/时间矛盾/设定违背/细节穿帮/语法), description(说明), location(原文摘录), severity(high/medium/low)
2. softEvaluation: 软性评估数组，每项包含 dimension(节奏/情绪张力/爽点钩子/文风一致性/对话质量), score(1-10数字), comment(评语)
3. overallScore: 综合评分(1-10)
4. summary: 总结评语`;

  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
    body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
  });

  if (!response.ok) throw new Error(`LLM API error: ${response.status}`);

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const text = data.choices?.[0]?.message?.content || '{}';

  try {
    const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
    return {
      hardIssues: parsed.hardIssues || [],
      softEvaluation: parsed.softEvaluation || [],
      overallScore: parsed.overallScore || 0,
      summary: parsed.summary || '',
    };
  } catch {
    return {
      hardIssues: [{ type: 'system', description: '审查报告解析失败，请重试', location: '', severity: 'low' }],
      softEvaluation: [],
      overallScore: 0,
      summary: '审查失败',
    };
  }
}
