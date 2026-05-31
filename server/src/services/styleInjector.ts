import { prisma } from '../utils/prisma';

/**
 * Get style context string for prompt injection.
 * Returns: "当前作品风格：平均句长18字，对话占比45%..."
 * Or the project's custom styleInstruction if set.
 */
export async function getStyleContext(projectId: string): Promise<string> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { styleInstruction: true },
  });

  // Custom instruction takes priority
  if (project?.styleInstruction) {
    return `文风指令：${project.styleInstruction}`;
  }

  // Fall back to style profile
  const profile = await prisma.styleProfile.findFirst({
    where: { projectId, isDefault: true },
    orderBy: { updatedAt: 'desc' },
  });

  if (profile?.summary) {
    return `当前作品风格：${profile.summary}`;
  }

  return '';
}
