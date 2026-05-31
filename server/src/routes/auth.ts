import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../utils/prisma';
import { config } from '../config';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.post('/register', async (req, res: Response) => {
  const { email, password, name } = req.body;
  if (!email || !password) {
    throw new AppError('Email and password are required');
  }
  if (password.length < 6) {
    throw new AppError('Password must be at least 6 characters');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError('Email already registered', 409);
  }

  const hashed = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, password: hashed, name: name || null },
  });

  const token = jwt.sign({ userId: user.id }, config.jwtSecret, { expiresIn: '7d' as any });
  res.status(201).json({ token });
});

router.post('/login', async (req, res: Response) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new AppError('Email and password are required');
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = jwt.sign({ userId: user.id }, config.jwtSecret, { expiresIn: '7d' as any });
  res.json({ token });
});

export default router;
