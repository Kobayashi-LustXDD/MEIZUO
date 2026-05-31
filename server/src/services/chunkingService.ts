export interface TextChunk {
  text: string;
  chunkIndex: number;
}

/**
 * Split text into chunks of targetSize characters with overlap.
 * Prefers splitting at paragraph boundaries (double newlines).
 */
export function chunkText(
  text: string,
  targetSize: number = 1000,
  overlap: number = 200
): TextChunk[] {
  if (!text || text.length === 0) return [];

  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < text.length) {
    let end = start + targetSize;

    if (end >= text.length) {
      // Last chunk
      chunks.push({ text: text.slice(start).trim(), chunkIndex: chunks.length });
      break;
    }

    // Try to find paragraph boundary near the end
    const searchFrom = Math.max(start, end - 200);
    const searchTo = Math.min(text.length, end + 100);
    const segment = text.slice(searchFrom, searchTo);

    // Prefer double newline (paragraph break)
    let breakPoint = -1;
    const doubleNlIdx = segment.lastIndexOf('\n\n');
    const singleNlIdx = segment.lastIndexOf('\n');
    const periodIdx = segment.lastIndexOf('。');
    const spaceEnd = segment.lastIndexOf(' ', 200); // within overlap region

    // Priority: double newline > period > single newline > last space > hard cut
    const candidates: [number, number][] = [
      [doubleNlIdx, 4],
      [periodIdx + 1, 3],
      [singleNlIdx, 2],
      [spaceEnd, 1],
    ];

    let bestScore = 0;
    for (const [pos, score] of candidates) {
      if (pos >= 0 && score > bestScore) {
        // Break point should be in the latter part of the chunk (beyond midpoint)
        const adjustedPos = searchFrom + pos;
        if (adjustedPos > start + targetSize * 0.4) {
          breakPoint = adjustedPos;
          bestScore = score;
        }
      }
    }

    if (breakPoint <= start) {
      // No good boundary found, hard cut at targetSize
      breakPoint = end;
    }

    chunks.push({ text: text.slice(start, breakPoint).trim(), chunkIndex: chunks.length });
    start = breakPoint - overlap;
  }

  return chunks.filter((c) => c.text.length > 0);
}
