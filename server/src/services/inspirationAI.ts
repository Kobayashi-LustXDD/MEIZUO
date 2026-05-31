import { prisma } from '../utils/prisma';
import { config } from '../config';

async function getUserAIConfig(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { apiKey: '', baseUrl: config.defaultLLM.baseUrl, model: config.defaultLLM.model };
  const aiConfig = user.aiConfig as unknown as { apiKey: string; baseUrl: string; model: string } || {};
  return { apiKey: aiConfig.apiKey || '', baseUrl: aiConfig.baseUrl || config.defaultLLM.baseUrl, model: aiConfig.model || config.defaultLLM.model };
}

/**
 * Get shared context data for inspiration generation.
 */
async function getInspirationContext(projectId: string) {
  // Full outline (all summaries)
  const outlines = await prisma.outline.findMany({
    where: { projectId, type: 'summary' },
    orderBy: { orderNum: 'asc' },
    select: { title: true, volumeName: true, orderNum: true },
  });
  const outlineText = outlines.map((o) => `第${o.orderNum}章 [${o.volumeName}] ${o.title}`).join('\n');

  // Last 3 finalized chapters
  const chapters = await prisma.chapter.findMany({
    where: { projectId, status: 'finalized' },
    orderBy: { sortOrder: 'desc' },
    take: 3,
    select: { title: true, content: true, sortOrder: true },
  });
  const recentText = chapters.reverse().map((ch) =>
    `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 3000)}`
  ).join('\n\n---\n\n');

  // All characters
  const characters = await prisma.character.findMany({ where: { projectId }, select: { name: true, traits: true, arc: true } });
  const charSummary = characters.map((c) => `${c.name}${c.traits ? ` (${c.traits})` : ''}${c.arc ? ` → ${c.arc}` : ''}`).join('\n');

  // Pending foreshadowings
  const foreshadowings = await prisma.foreshadowing.findMany({
    where: { projectId, status: 'pending' },
    select: { title: true, description: true },
  });
  const foreshadowSummary = foreshadowings.map((f) => `${f.title}${f.description ? `: ${f.description}` : ''}`).join('\n');

  // Main line setting
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { mainLineSetting: true } });
  const mainLineText = project?.mainLineSetting || '';

  return { outlineText, recentText, charSummary, foreshadowSummary, mainLineText };
}

function buildPrompt(outlineText: string, recentText: string, charSummary: string, foreshadowSummary: string, mainLineText: string, userPoints?: string) {
  const pointsSection = userPoints ? `\n6、弹框中输入的要点\n要点：${userPoints}` : '';
  const mainLineSection = mainLineText ? `\n\n## 全书主线设定\n${mainLineText}\n` : '';

  return `你是番茄小说专职大纲编辑，熟悉番茄爽文逻辑：强冲突、高频小爽点、每章结尾留钩子、反派持续施压、金手指稳定发挥，拒绝慢热铺垫。

我会提供五样内容：1、全书完整大纲；2、最近更新的3章原文内容；3、所有人物库角色；4、所有未解决伏笔；5、全书主线设定。${userPoints ? '6、弹框中输入的要点' : ''}

全书大纲：
${outlineText || '（暂无）'}

最近3章原文：
${recentText || '（暂无）'}

未解伏笔：
${foreshadowSummary || '（暂无）'}

主要人物：
${charSummary || '（暂无）'}${mainLineSection}${pointsSection}

请根据现有剧情走向、人物人设、伏笔线索、当前矛盾，输出接下来1-2章的详细发展梗概，要求满足以下规则：
1. 每条梗概大概50-150字，大概5-10条左右。每段梗概包含冲突、主角行动、反派动作、金手指使用、本章小爽点、章节末尾悬念钩子；
2. 贴合番茄读者喜好：不能让主角长期吃亏，也不能无脑爽，每章至少一个打脸/获利/反转爽点，不强行降智主角；
3. 承接前文伏笔，可新增剧情，但不要新增突兀设定、不推翻原有大纲人物、金手指规则；
4. 逻辑连贯，矛盾层层升级，剧情层层递进关系；
5. 文字简洁清晰，不用多余修饰，重点剧情标注清楚。
6. 设计的剧情必须衔接最新章定稿内容，确保连贯性。

以JSON数组格式输出，每条包含 content 字段（纯文本，50-150字）。只返回JSON数组，不要其他文字。`;
}

/**
 * Generate plot suggestions using LLM (free generation).
 */
export async function generateInspirations(projectId: string, userId: string) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new Error('Project not found');

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return { suggestions: [], message: '请先配置 AI API Key' };

  const ctx = await getInspirationContext(projectId);
  const prompt = buildPrompt(ctx.outlineText, ctx.recentText, ctx.charSummary, ctx.foreshadowSummary, ctx.mainLineText);

  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
    body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
  });

  if (!response.ok) throw new Error(`LLM API error: ${response.status}`);

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const text = data.choices?.[0]?.message?.content || '[]';
  let suggestions: { content: string }[] = [];
  try {
    suggestions = JSON.parse(text.replace(/```json|```/g, '').trim());
    if (!Array.isArray(suggestions)) suggestions = [];
  } catch { /* ignore */ }

  const saved = [];
  for (const item of suggestions) {
    if (item.content) {
      const insp = await prisma.inspiration.create({
        data: { content: item.content.slice(0, 500), source: 'AI生成', status: 'generated', projectId, userId },
      });
      saved.push(insp);
    }
  }

  return { suggestions: saved, message: `生成了 ${saved.length} 条建议` };
}

/**
 * Generate plot suggestions with user-provided points.
 */
export async function generateInspirationsWithPoints(projectId: string, userId: string, points: string) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new Error('Project not found');

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return { suggestions: [], message: '请先配置 AI API Key' };

  const ctx = await getInspirationContext(projectId);
  const prompt = buildPrompt(ctx.outlineText, ctx.recentText, ctx.charSummary, ctx.foreshadowSummary, ctx.mainLineText, points);

  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
    body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
  });

  if (!response.ok) throw new Error(`LLM API error: ${response.status}`);

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const text = data.choices?.[0]?.message?.content || '[]';
  let suggestions: { content: string }[] = [];
  try {
    suggestions = JSON.parse(text.replace(/```json|```/g, '').trim());
    if (!Array.isArray(suggestions)) suggestions = [];
  } catch { /* ignore */ }

  const saved = [];
  for (const item of suggestions) {
    if (item.content) {
      const insp = await prisma.inspiration.create({
        data: { content: item.content.slice(0, 500), source: '按要点生成', status: 'generated', projectId, userId },
      });
      saved.push(insp);
    }
  }

  return { suggestions: saved, message: `生成了 ${saved.length} 条建议` };
}
