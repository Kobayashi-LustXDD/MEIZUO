import { prisma } from '../utils/prisma';
import { config } from '../config';

async function getUserAIConfig(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return { apiKey: '', baseUrl: config.defaultLLM.baseUrl, model: config.defaultLLM.model };
  const aiConfig = user.aiConfig as unknown as { apiKey: string; baseUrl: string; model: string } || {};
  return { apiKey: aiConfig.apiKey || '', baseUrl: aiConfig.baseUrl || config.defaultLLM.baseUrl, model: aiConfig.model || config.defaultLLM.model };
}

interface MergeResult {
  newIndex: number;
  existingId: string;
  confidence: string;
  reason: string;
  suggestedAction: 'merge' | 'update' | 'discard';
}

interface ForeshadowingItem {
  id: string;
  title: string;
  description: string | null;
  type: string | null;
}

/**
 * Layer 1: Auto-merge new foreshadowings against existing ones.
 * Called during detectForeshadowings before creating new records.
 */
export async function autoMerge(
  projectId: string,
  userId: string,
  newItems: { description: string; type?: string }[],
  existingItems: ForeshadowingItem[]
): Promise<{ toCreate: typeof newItems; mergeSummary: string }> {
  if (newItems.length === 0 || existingItems.length === 0) {
    return { toCreate: newItems, mergeSummary: '' };
  }

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return { toCreate: newItems, mergeSummary: '' };

  const prompt = `你是一位资深网文编辑，擅长梳理故事线索。

以下有两批伏笔记录：

【已有伏笔】（尚未回收的）
${JSON.stringify(existingItems.map((f) => ({ id: f.id, title: f.title })))}

【本章新提取的伏笔】
${JSON.stringify(newItems.map((f, i) => ({ index: i, description: f.description, type: f.type })))}

请逐条判断新伏笔是否与已有伏笔实质上是同一个线索。判断标准：
- 指向同一个秘密/真相/事件/物件/人物背景
- 只是表达角度不同、详略不同、或在剧情中表现为不同现象但根源相同

对于每条匹配的伏笔，输出：
{
  "newIndex": 新伏笔在输入数组中的序号,
  "existingId": "已有伏笔的数据库ID",
  "confidence": "high|medium|low",
  "reason": "判断依据（一句话）",
  "suggestedAction": "merge|update|discard"
}

action说明：
- merge：新内容是旧内容的补充，将新描述追加到旧记录
- update：新描述更准确完整，用新内容更新旧记录
- discard：新内容完全是旧内容的子集，直接丢弃

如果某条新伏笔与所有已有伏笔都不重复，不输出该项。

只返回JSON数组，不要任何额外文字。`;

  const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
    body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
  });

  if (!response.ok) return { toCreate: newItems, mergeSummary: '' };

  const data = (await response.json()) as { choices: { message: { content: string } }[] };
  const text = data.choices?.[0]?.message?.content || '[]';
  let mergeResults: MergeResult[] = [];
  try { mergeResults = JSON.parse(text.replace(/```json|```/g, '').trim()); if (!Array.isArray(mergeResults)) mergeResults = []; }
  catch { return { toCreate: newItems, mergeSummary: '' }; }

  const matchedIndices = new Set<number>();
  let merged = 0, updated = 0, discarded = 0;

  for (const mr of mergeResults) {
    const item = newItems[mr.newIndex];
    if (!item) continue;
    matchedIndices.add(mr.newIndex);

    const existing = existingItems.find((e) => e.id === mr.existingId);
    if (!existing) continue;

    if (mr.suggestedAction === 'merge') {
      const newDesc = existing.description
        ? `${existing.description}；${item.description}`
        : item.description;
      await prisma.foreshadowing.update({
        where: { id: existing.id },
        data: { description: newDesc, title: newDesc.slice(0, 200) },
      });
      merged++;
    } else if (mr.suggestedAction === 'update') {
      await prisma.foreshadowing.update({
        where: { id: existing.id },
        data: { description: item.description, title: item.description.slice(0, 200) },
      });
      updated++;
    } else if (mr.suggestedAction === 'discard') {
      discarded++;
    }
  }

  const toCreate = newItems.filter((_, i) => !matchedIndices.has(i));
  const parts: string[] = [];
  if (merged > 0) parts.push(`${merged}条合并`);
  if (updated > 0) parts.push(`${updated}条更新`);
  if (discarded > 0) parts.push(`${discarded}条丢弃`);
  if (toCreate.length > 0) parts.push(`${toCreate.length}条新增`);

  return {
    toCreate,
    mergeSummary: parts.length > 0 ? parts.join('，') : '',
  };
}

/**
 * Layer 2: Full merge check on all existing unresolved foreshadowings.
 * Returns merge groups and deprecated candidates for user confirmation.
 */
export async function fullMergeCheck(projectId: string, userId: string) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new Error('Project not found');

  const aiConfig = await getUserAIConfig(userId);
  if (!aiConfig.apiKey) return { message: '请先配置 AI API Key', mergeGroups: [], deprecatedCandidates: [], summary: '' };

  const allItems = await prisma.foreshadowing.findMany({
    where: { projectId, status: { not: 'fulfilled' } },
    select: { id: true, title: true, description: true, type: true, attractionLevel: true },
  });

  if (allItems.length < 2) return { message: '伏笔数量不足，无需聚合', mergeGroups: [], deprecatedCandidates: [], summary: '' };

  // Batch by 20 items
  const BATCH = 20;
  let allMergeGroups: any[] = [];
  let allDeprecated: any[] = [];
  let totalChecked = 0;

  for (let i = 0; i < allItems.length; i += BATCH) {
    const batch = allItems.slice(i, i + BATCH);
    const prompt = `你是一位资深网文编辑，擅长梳理故事线索。

以下是一批伏笔记录，请分析它们之间是否存在重复或可合并的情况。

伏笔列表：
${JSON.stringify(batch.map((f) => ({ id: f.id, title: f.title, description: f.description, type: f.type })))}

请做两件事：

1. 找出可以合并的组（多条伏笔指向同一线索）
2. 找出建议废弃的伏笔（描述过于模糊、与主线无关联、已被剧情绕过的）

输出格式：
{
  "mergeGroups": [
    {
      "itemIds": ["id1", "id2"],
      "reason": "指向同一线索的说明",
      "suggestedPrimary": "建议保留的主记录ID"
    }
  ],
  "deprecatedIds": ["要废弃的ID"],
  "deprecatedReasons": { "废弃的ID": "废弃原因" }
}

只返回JSON，不要任何额外文字。`;

    const response = await fetch(`${aiConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiConfig.apiKey}` },
      body: JSON.stringify({ model: aiConfig.model, messages: [{ role: 'user', content: prompt }], stream: false }),
    });

    if (!response.ok) continue;

    const data = (await response.json()) as { choices: { message: { content: string } }[] };
    const text = data.choices?.[0]?.message?.content || '{}';
    try {
      const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
      if (Array.isArray(parsed.mergeGroups)) allMergeGroups.push(...parsed.mergeGroups);
      if (Array.isArray(parsed.deprecatedIds)) {
        for (const did of parsed.deprecatedIds) {
          allDeprecated.push({
            id: did,
            reason: parsed.deprecatedReasons?.[did] || '建议清理',
          });
        }
      }
      totalChecked += batch.length;
    } catch { continue; }
  }

  // Enrich results with full data
  const enrichedGroups = allMergeGroups.map((g: any) => ({
    items: (g.itemIds || []).map((id: string) => allItems.find((i) => i.id === id)).filter(Boolean),
    reason: g.reason || '',
    suggestedPrimary: g.suggestedPrimary || '',
  })).filter((g: any) => g.items.length >= 2);

  const enrichedDeprecated = allDeprecated.map((d: any) => {
    const item = allItems.find((i) => i.id === d.id);
    return item ? { id: d.id, description: item.description, reason: d.reason } : null;
  }).filter(Boolean);

  const summary = enrichedGroups.length > 0
    ? `发现${enrichedGroups.length}组可合并的伏笔（共涉及${enrichedGroups.reduce((s: number, g: any) => s + g.items.length, 0)}条记录）${enrichedDeprecated.length > 0 ? `，${enrichedDeprecated.length}条建议清理` : ''}`
    : '未发现可合并的伏笔';

  return { mergeGroups: enrichedGroups, deprecatedCandidates: enrichedDeprecated, summary };
}

/**
 * Execute merge and deprecation actions based on user confirmation.
 */
export async function executeMerge(
  projectId: string,
  userId: string,
  mergeGroups: { primaryId: string; mergedIds: string[]; updatedDescription?: string }[],
  deprecatedIds: string[]
) {
  const project = await prisma.project.findFirst({ where: { id: projectId, userId } });
  if (!project) throw new Error('Project not found');

  let mergedCount = 0;

  for (const group of mergeGroups) {
    const primary = await prisma.foreshadowing.findFirst({ where: { id: group.primaryId, projectId } });
    if (!primary) continue;

    if (group.updatedDescription) {
      await prisma.foreshadowing.update({
        where: { id: group.primaryId },
        data: { description: group.updatedDescription, title: group.updatedDescription.slice(0, 200) },
      });
    } else {
      // Auto-append merged descriptions
      const extraDescs: string[] = [];
      for (const mid of group.mergedIds) {
        const merged = await prisma.foreshadowing.findFirst({ where: { id: mid, projectId } });
        if (merged && merged.description) extraDescs.push(merged.description);
      }
      if (extraDescs.length > 0) {
        const newDesc = [primary.description || '', ...extraDescs].filter(Boolean).join('；');
        await prisma.foreshadowing.update({
          where: { id: group.primaryId },
          data: { description: newDesc, title: newDesc.slice(0, 200) },
        });
      }
    }

    // Delete merged items
    for (const mid of group.mergedIds) {
      await prisma.foreshadowing.delete({ where: { id: mid } }).catch(() => {});
    }
    mergedCount++;
  }

  // Deprecate items
  for (const did of deprecatedIds) {
    await prisma.foreshadowing.update({
      where: { id: did },
      data: { status: 'deprecated', deprecationReason: '作者手动清理' },
    }).catch(() => {});
  }

  return { mergedGroups: mergedCount, deprecated: deprecatedIds.length };
}
