import { prisma } from '../utils/prisma';
import { config } from '../config';
import { markChaptersAnalysis } from '../utils/analysisStatus';

async function getAI(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  const aiConfig = (user?.aiConfig || {}) as { apiKey?: string; baseUrl?: string; model?: string };
  return {
    apiKey: aiConfig.apiKey || '',
    baseUrl: aiConfig.baseUrl || config.defaultLLM.baseUrl,
    model: aiConfig.model || config.defaultLLM.model,
  };
}

interface VolumeData {
  name: string;
  arcs: { name: string; chapterStart: number; chapterEnd: number }[];
  chapterSummaries: { number: number; summary: string }[];
}

/**
 * Generate outline from finalized chapters using AI.
 * Processes all chapters from 1 to current max, outputs volume/arc/summary structure.
 * Called on batch completion (every 10 chapters finalization).
 */
export async function generateOutlineFromChapters(
  projectId: string,
  userId: string,
  chapterIds?: string[]
) {
  process.stderr.write(`[outlineGen] Called with chapterIds: ${chapterIds?.length || 'all'} chapters\n`);
  const ai = await getAI(userId);
  if (!ai.apiKey) return { message: '请配置 API Key', volumes: [], arcs: [], summaries: [], created: 0 };

  // Fetch chapters (all finalized up to the latest batch)
  const chapters = await prisma.chapter.findMany({
    where: chapterIds?.length
      ? { id: { in: chapterIds }, projectId, status: 'finalized' }
      : { projectId, status: 'finalized' },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, title: true, content: true, sortOrder: true },
  });

  if (chapters.length === 0) return { message: '没有已定稿的章节', volumes: [], arcs: [], summaries: [], created: 0 };

  // All finalized chapters (for looking up chapter IDs when AI outputs summaries)
  const allChapters: { id: string; sortOrder: number }[] = chapterIds?.length
    ? await prisma.chapter.findMany({ where: { projectId, status: 'finalized' }, orderBy: { sortOrder: 'asc' }, select: { id: true, sortOrder: true } })
    : chapters;

  // Load existing outlines as context for AI
  let existingOutlineStr = '';
  const existing = await prisma.outline.findMany({ where: { projectId, type: 'summary' }, orderBy: { orderNum: 'asc' }, select: { title: true, volumeName: true, orderNum: true } });
  if (existing.length > 0) {
    const vols = [...new Set(existing.map((e) => e.volumeName).filter(Boolean))];
    existingOutlineStr = JSON.stringify({ volumes: vols.map((v) => ({ name: v, chapterSummaries: existing.filter((e) => e.volumeName === v).map((e) => ({ number: e.orderNum, summary: e.title })) })) });
  }

  const BATCH_SIZE = 10;
  let allVolumes: VolumeData[] = [];
  let totalSummaries = 0;

  for (let batchStart = 0; batchStart < chapters.length; batchStart += BATCH_SIZE) {
    const batch = chapters.slice(batchStart, batchStart + BATCH_SIZE);

    const batchText = batch.map((ch) =>
      `第${ch.sortOrder + 1}章 ${ch.title}\n${(ch.content || '').replace(/<[^>]*>/g, '').trim().slice(0, 3000)}`
    ).join('\n\n---\n\n');

    process.stderr.write("[outlineGen] Batch start\n");
	    const isIncremental = !!chapterIds?.length;
	    const contextOutline = allVolumes.length > 0 ? JSON.stringify(allVolumes) : existingOutlineStr;
	    const prompt = `你是一位资深小说编辑，负责为小说生成清晰的大纲结构.

\${isIncremental ? '## 已有大纲（如需要生成大纲的章节，已有大纲则进行参考更新，如无则参考大纲前序内容，对新章节大纲进行撰写）' : '## 已有大纲（如有则参考更新，无则为空）'}
${contextOutline || '（首次生成）'}

\${isIncremental ? '## 当前需要生成大纲的原文内容（以下章节需要生成剧情要点）' : '## 当前定稿章节内容'}
	${batchText}

## 输出要求
1. 根据章节内容识别属于哪一卷（volume），如"第一卷 初入江湖"
2. 每章生成剧情要点，约50-100字，涵盖本章所有重要剧情
3. 参考已有大纲的结构，将新章节归入对应的卷中
\${isIncremental ? '
4. 只输出给出原文需要生成大纲的章节的大纲，不要输出已有大纲中的章节' : ''}

## 输出格式（严格JSON，不要其他文字）
{
  "volumes": [
    {
      "name": "卷名",
      "chapterSummaries": [
        { "number": 章号, "summary": "剧情要点（约50-100字）" }
      ]
    }
  ]
}`;

    const res = await fetch(`${ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ai.apiKey}` },
      body: JSON.stringify({ model: ai.model, messages: [{ role: 'user', content: prompt }], stream: false, max_tokens: 8192 }),
    });
    if (!res.ok) {
      // Save partial results before returning error
      const doneChapters = chapters.slice(0, batchStart);
      const partialCreated = allVolumes.length > 0 ? await saveOutlines(allVolumes, doneChapters, true) : 0;
      return { message: `已生成第1-${batchStart}章大纲，第${batchStart + 1}-${Math.min(batchStart + BATCH_SIZE, chapters.length)}章因AI服务不可用失败，请在状态页勾选后重新生成`, volumes: [], arcs: [], summaries: [], created: partialCreated };
    }

    const data = (await res.json()) as any;
    const text = data.choices?.[0]?.message?.content || '{}';
    let parsed: { volumes: VolumeData[] } = { volumes: [] };
    try {
      let clean = text.trim();
      const jsonMatch = clean.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) clean = jsonMatch[1].trim();
      if (!clean.startsWith('{')) { const bi = clean.indexOf('{'); if (bi >= 0) clean = clean.slice(bi); }
      const bj = clean.lastIndexOf('}'); if (bj > 0) clean = clean.slice(0, bj + 1);
      parsed = JSON.parse(clean);
      if (!parsed.volumes || !Array.isArray(parsed.volumes)) parsed.volumes = [];
    } catch {
      const doneChapters = chapters.slice(0, batchStart);
      const partialCreated = allVolumes.length > 0 ? await saveOutlines(allVolumes, doneChapters, true) : 0;
      return { message: `已生成第1-${batchStart}章大纲，第${batchStart + 1}-${Math.min(batchStart + BATCH_SIZE, chapters.length)}章解析失败，请在状态页勾选后重新生成`, volumes: [], arcs: [], summaries: [], created: partialCreated };
    }

    if (isIncremental) {
      // Merge: accumulate volumes across batches without losing previous data
      for (const newVol of parsed.volumes) {
        const existingIdx = allVolumes.findIndex((v) => v.name === newVol.name);
        if (existingIdx >= 0) {
          const existing = allVolumes[existingIdx];
          for (const newCS of newVol.chapterSummaries) {
            const csIdx = existing.chapterSummaries.findIndex((cs) => cs.number === newCS.number);
            if (csIdx >= 0) {
              existing.chapterSummaries[csIdx] = newCS;
            } else {
              existing.chapterSummaries.push(newCS);
            }
          }
        } else {
          allVolumes.push(newVol);
        }
      }
    } else {
      allVolumes = parsed.volumes;
    }
    totalSummaries = allVolumes.reduce((sum, v) => sum + (v.chapterSummaries?.length || 0), 0);
  }

  // Insert outlines into database
  async function saveOutlines(vols: VolumeData[], chList: readonly { id: string; sortOrder: number }[], isPartial: boolean) {
    if (isPartial) {
      // Partial save: delete summaries for updated chapters
      for (const ch of chList) {
        await prisma.outline.deleteMany({ where: { projectId, chapterId: ch.id, type: 'summary' } });
      }
      // Only delete+recreate volumes that appear in current output, keep existing volumes (e.g. from earlier batches)
      for (const vol of vols) {
        await prisma.outline.deleteMany({ where: { projectId, title: vol.name, type: 'volume' } });
      }
    } else {
      // Full save: replace everything
      await prisma.outline.deleteMany({ where: { projectId } });
    }
    console.log("[saveOutlines] isPartial=" + isPartial + ", chList chapters: " + chList.map(c => c.sortOrder).join(',') + ", vols summaries: " + vols.reduce((s, v) => s + (v.chapterSummaries?.length || 0), 0));
    const beforeCount = await prisma.outline.count({ where: { projectId, type: 'summary' } });
    console.log("[saveOutlines] Existing summaries in DB: " + beforeCount);
    let cnt = 0;
    let vi = 0;
    for (const vol of vols) {
      await prisma.outline.create({ data: { projectId, title: vol.name, type: 'volume', orderNum: vi } });
      cnt++; vi++;
      for (const cs of (vol.chapterSummaries || [])) {
        // Look up chapter by sortOrder (use allChapters for full coverage)
        const ch = allChapters.find((c) => c.sortOrder + 1 === cs.number);
        if (!ch) continue;
        // In incremental mode, only save chapters from the current batch
        if (isPartial && !chList.find((c) => c.id === ch.id)) { console.log("[saveOutlines] SKIP ch" + cs.number + " (not in batch)"); continue; }
        const ma = (vol.arcs || []).find((a) => cs.number >= a.chapterStart && cs.number <= a.chapterEnd);
        await prisma.outline.create({ data: { projectId, chapterId: ch.id, title: cs.summary, type: 'summary', volumeName: vol.name, arcName: ma?.name || null, orderNum: cs.number } });
        cnt++;
      }
    }
    const ids = chList.map((c) => c.id);
    try { await markChaptersAnalysis(ids, 'outline'); } catch {}
    return cnt;
  }

  // Save all successfully processed batches
  const totalCreated = await saveOutlines(allVolumes, chapters, !!chapterIds?.length);

  return {
    message: `大纲已${totalCreated > 0 ? `更新：${allVolumes.length}卷，${totalSummaries}章` : '生成完成'}`,
    volumes: allVolumes.map((v) => v.name),
    arcs: allVolumes.flatMap((v) => (v.arcs || []).map((a) => a.name)),
    summaries: totalSummaries,
    created: totalCreated,
  };
}
