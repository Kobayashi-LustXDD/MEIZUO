import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';

const SOCKET_URL = 'http://localhost:3001';

export function useSocket(token: string | null) {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!token) return;
    const socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket'] });
    socketRef.current = socket;
    return () => { socket.disconnect(); socketRef.current = null; };
  }, [token]);

  const joinChapter = useCallback((chapterId: string) => {
    socketRef.current?.emit('chapter:join', chapterId);
  }, []);

  const leaveChapter = useCallback((chapterId: string) => {
    socketRef.current?.emit('chapter:leave', chapterId);
  }, []);

  const emitChapterUpdate = useCallback((chapterId: string, content: string, version: number) => {
    socketRef.current?.emit('chapter:updated', { chapterId, content, version });
  }, []);

  const emitFinalized = useCallback((chapterId: string, title: string) => {
    socketRef.current?.emit('chapter:finalized', { chapterId, title });
  }, []);

  const onChapterSync = useCallback((handler: (data: any) => void) => {
    socketRef.current?.on('chapter:sync', handler);
    return () => { socketRef.current?.off('chapter:sync', handler); };
  }, []);

  const onNavigateToChapter = useCallback((handler: (data: any) => void) => {
    socketRef.current?.on('navigate-to-chapter', handler);
    return () => { socketRef.current?.off('navigate-to-chapter', handler); };
  }, []);

  const onInspirationSync = useCallback((handler: (data: any) => void) => {
    socketRef.current?.on('inspiration:sync', handler);
    return () => { socketRef.current?.off('inspiration:sync', handler); };
  }, []);

  const emitContinueWriting = useCallback((projectId: string, chapterId: string) => {
    socketRef.current?.emit('continue-writing', { projectId, chapterId });
  }, []);

  return { joinChapter, leaveChapter, emitChapterUpdate, emitFinalized, onChapterSync, onNavigateToChapter, onInspirationSync, emitContinueWriting };
}
