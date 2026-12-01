import { io } from 'socket.io-client';
import { backendUrl } from './boardService.js';

export const getSocket = () => io(backendUrl || undefined, {
  autoConnect: false,
});
