import mammoth from 'mammoth';
import WordExtractor from 'word-extractor';
import fs from 'fs';

const wordExtractor = new WordExtractor();

/**
 * Chapter split result
 */
export interface ChapterBlock {
  title: string;
  content: string;
  orderNum: number;
}

/**
 * Convert plain text to HTML paragraphs.
 * Double newlines = paragraph break (<p>)
 * Single newlines = line break (<br>)
 */
export function plainTextToHtml(text: string): string {
  if (!text) return '';
  const paragraphs = text.split(/\n\s*\n/);
  return paragraphs
    .map((p) => {
      const trimmed = p.trim();
      if (!trimmed) return '';
      const withBreaks = trimmed.replace(/\n/g, '<br>');
      return `<p>${withBreaks}</p>`;
    })
    .join('\n');
}

/**
 * Regex patterns for Chinese novel chapter titles
 * Supports: 第一章, 第1章, Chapter 1, 第一节, 第X回, 楔子, 序章, etc.
 */
const CHAPTER_PATTERNS = [
  // Chinese numbered: 第一章, 第一百二十三章
  /^(第[一二三四五六七八九十百千万零\d]+[章回节部卷])(.*)/,
  // English: Chapter 1, Chapter XII
  /^(Chapter\s+\d+|[IVXLCDM]+)(.*)/i,
  // Numeric: 1. 2. 3. at line start (but not dates/times)
  /^(\d+)\.\s*(.+)/,
  // Chinese numeral + punctuation: 一、 二、 三、
  /^([一二三四五六七八九十]+)[、．\s](.+)/,
  // Special single-chapter markers
  /^(楔子|序章|尾声|后记|番外|引子|前言|后记|序言)(.*)/,
];

function matchesChapterPattern(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;

  for (const pattern of CHAPTER_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match) {
      // For simple numbered patterns like "1.", return the full match as title
      if (pattern === CHAPTER_PATTERNS[2] && match[1]) {
        return `${match[1]}. ${match[2] || ''}`.trim();
      }
      // For Chinese numeral patterns
      if (pattern === CHAPTER_PATTERNS[3]) {
        return `${match[1]}、${match[2] || ''}`.trim();
      }
      // For standard patterns like 第X章
      const fullTitle = match[0].trim();
      return fullTitle;
    }
  }
  return null;
}

/**
 * Parse raw text content into chapter blocks
 */
export function parseChapters(rawText: string): ChapterBlock[] {
  const lines = rawText.split('\n');
  const chapters: ChapterBlock[] = [];
  let currentTitle = '前言';
  let currentContent: string[] = [];
  let chapterCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const chapterTitle = matchesChapterPattern(line);

    if (chapterTitle) {
      // Save previous chapter
      if (currentContent.length > 0 || chapters.length > 0) {
        chapters.push({
          title: currentTitle,
          content: currentContent.join('\n').trim(),
          orderNum: chapterCount++,
        });
      }
      currentTitle = chapterTitle;
      currentContent = [];
    } else {
      currentContent.push(line);
    }
  }

  // Save the last chapter
  chapters.push({
    title: currentTitle,
    content: currentContent.join('\n').trim(),
    orderNum: chapterCount++,
  });

  // Filter out empty chapters and convert text to HTML
  return chapters
    .filter((ch) => ch.content.length > 0 || ch.title !== '前言')
    .map((ch) => ({
      ...ch,
      content: ch.content.startsWith('<') ? ch.content : plainTextToHtml(ch.content),
    }));
}

/**
 * Read and parse a file into chapter blocks
 */
export async function parseFile(filePath: string, mimeType: string): Promise<ChapterBlock[]> {
  let rawText = '';
  const ext = filePath.toLowerCase().split('.').pop();

  if (ext === 'doc') {
    const extracted = await wordExtractor.extract(filePath);
    rawText = extracted.getBody();
  } else if (mimeType.includes('word') || ext === 'docx') {
    const result = await mammoth.extractRawText({ path: filePath });
    rawText = result.value;
  } else {
    // .txt / .md / other plain text
    rawText = fs.readFileSync(filePath, 'utf-8');
  }

  return parseChapters(rawText);
}

/**
 * Parse a buffer into chapter blocks (for multer in-memory)
 */
export async function parseBuffer(buffer: Buffer, mimeType: string, originalName?: string): Promise<ChapterBlock[]> {
  let rawText = '';
  const ext = (originalName || '').toLowerCase().split('.').pop();

  if (ext === 'doc' || mimeType === 'application/msword') {
    const extracted = await wordExtractor.extract(buffer);
    rawText = extracted.getBody();
  } else if (mimeType.includes('word') || ext === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    rawText = result.value;
  } else {
    rawText = buffer.toString('utf-8');
  }

  return parseChapters(rawText);
}
