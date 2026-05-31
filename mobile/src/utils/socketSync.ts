/**
 * Socket.IO client for cross-device sync.
 * Mobile sends "continue-writing" event → Web receives and navigates to chapter.
 */

import { io, Socket } from 'socket.io-client';

const SOCKET_URL = 'http://192.168.0.188:3001';

let socket: Socket | null = null;

export function connectSocket(token: string) {
  if (socket?.connected) return socket;

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket'],
  });

  socket.on('connect', () => console.log('Socket connected'));
  socket.on('disconnect', () => console.log('Socket disconnected'));
  socket.on('connect_error', (err) => console.log('Socket error:', err.message));

  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export function emitContinueWriting(projectId: string, chapterId: string) {
  socket?.emit('continue-writing', { projectId, chapterId });
}

export function getSocket() {
  return socket;
}
