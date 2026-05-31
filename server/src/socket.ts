import { Server as HTTPServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { config } from './config';

interface AuthSocket extends Socket {
  userId: string;
}

export function setupSocket(httpServer: HTTPServer) {
  const io = new Server(httpServer, { cors: { origin: '*' } });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Auth required'));
    try {
      const payload = jwt.verify(token, config.jwtSecret) as { userId: string };
      (socket as AuthSocket).userId = payload.userId;
      next();
    } catch { next(new Error('Invalid token')); }
  });

  io.on('connection', (socket) => {
    const userId = (socket as AuthSocket).userId;
    console.log(`[WS] User ${userId} connected (socket ${socket.id})`);

    // Join a chapter room to receive edits
    socket.on('chapter:join', (chapterId: string) => {
      socket.join(`chapter:${chapterId}`);
      console.log(`[WS] User ${userId} joined chapter:${chapterId}`);
    });

    socket.on('chapter:leave', (chapterId: string) => {
      socket.leave(`chapter:${chapterId}`);
    });

    // Content sync: broadcast to others in the same chapter room
    socket.on('chapter:updated', (data: { chapterId: string; content: string; version: number; title?: string }) => {
      socket.to(`chapter:${data.chapterId}`).emit('chapter:sync', {
        content: data.content,
        version: data.version,
        title: data.title,
        updatedBy: userId,
        timestamp: Date.now(),
      });
    });

    // Finalize event
    socket.on('chapter:finalized', (data: { chapterId: string; title: string }) => {
      socket.to(`chapter:${data.chapterId}`).emit('chapter:finalized-sync', {
        chapterId: data.chapterId,
        title: data.title,
        timestamp: Date.now(),
      });
    });

    // Inspiration sync
    socket.on('inspiration:new', (data: { projectId: string; content: string }) => {
      socket.broadcast.emit('inspiration:sync', data);
    });

    // Continue writing (cross-device navigation)
    socket.on('continue-writing', (data: { projectId: string; chapterId: string }) => {
      socket.broadcast.emit('navigate-to-chapter', data);
    });

    socket.on('disconnect', () => {
      console.log(`[WS] User ${userId} disconnected`);
    });
  });

  return io;
}
