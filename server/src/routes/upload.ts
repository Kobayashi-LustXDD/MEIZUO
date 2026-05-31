import { Router, Response } from 'express';
import multer from 'multer';
import { prisma } from '../utils/prisma';
import { authRequired, AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { parseBuffer } from '../utils/chapterParser';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.use(authRequired);

// POST /api/v1/projects/:projectId/upload
router.post(
  '/projects/:projectId/upload',
  upload.single('file'),
  async (req: AuthRequest, res: Response) => {
    const projectId = req.params.projectId as string;

    // Verify project ownership
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId: req.userId as string },
    });
    if (!project) {
      throw new AppError('Project not found', 404);
    }

    if (!req.file) {
      throw new AppError('No file uploaded');
    }

    const allowedMimes = [
      'text/plain',
      'text/markdown',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
    ];
    const ext = req.file.originalname.toLowerCase().split('.').pop();
    const mimeType = req.file.mimetype;

    if (!allowedMimes.includes(mimeType) && !['txt', 'md', 'docx', 'doc'].includes(ext || '')) {
      throw new AppError('Unsupported file type. Please upload .txt, .md, .doc, or .docx files');
    }

    try {
      const chapters = await parseBuffer(req.file.buffer, mimeType, req.file.originalname);
      res.json({ chapters, fileName: req.file.originalname });
    } catch (err) {
      console.error('Failed to parse file:', err);
      throw new AppError('Failed to parse file content');
    }
  }
);

// POST /api/v1/projects/:projectId/confirm-upload
router.post(
  '/projects/:projectId/confirm-upload',
  async (req: AuthRequest, res: Response) => {
    const projectId = req.params.projectId as string;
    const { chapters } = req.body;

    if (!chapters || !Array.isArray(chapters) || chapters.length === 0) {
      throw new AppError('Chapters array is required');
    }

    // Verify project ownership
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId: req.userId as string },
    });
    if (!project) {
      throw new AppError('Project not found', 404);
    }

    // Get current max sort order
    const lastChapter = await prisma.chapter.findFirst({
      where: { projectId },
      orderBy: { sortOrder: 'desc' },
    });
    let nextOrder = (lastChapter?.sortOrder ?? -1) + 1;

    // Validate and prepare chapters
    const chapterData = chapters.map((ch: { title?: string; content?: string; orderNum?: number }) => {
      if (!ch.title) throw new AppError('Each chapter must have a title');
      return {
        title: ch.title,
        content: ch.content || '',
        wordCount: (ch.content || '').replace(/\s/g, '').length,
        sortOrder: nextOrder++,
        projectId,
      };
    });

    // Batch create
    const result = await prisma.chapter.createMany({
      data: chapterData,
    });

    // Fetch created chapters to return
    const created = await prisma.chapter.findMany({
      where: { projectId },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        title: true,
        sortOrder: true,
        status: true,
        wordCount: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.status(201).json({
      count: result.count,
      chapters: created,
    });
  }
);

export default router;
