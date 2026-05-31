import { prisma } from './prisma';

/**
 * Mark a chapter's analysis step as completed.
 * Steps: 'indexed' | 'characters' | 'foreshadowings' | 'outline'
 */
export async function markChapterAnalysis(chapterId: string, step: string) {
  try {
    const chapter = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { analysisStatus: true } });
    if (!chapter) return;
    const status = (chapter.analysisStatus as Record<string, boolean>) || {};
    status[step] = true;
    await prisma.chapter.update({ where: { id: chapterId }, data: { analysisStatus: status } });
  } catch { /* ignore */ }
}

/**
 * Mark multiple chapters' analysis step as completed.
 */
export async function markChaptersAnalysis(chapterIds: string[], step: string) {
  for (const id of chapterIds) {
    await markChapterAnalysis(id, step).catch(() => {});
  }
}
