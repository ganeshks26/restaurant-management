import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';

let io: Server | null = null;

export function initializeSocket(server: HttpServer) {
  io = new Server(server, {
    cors: { origin: true },
  });

  io.on('connection', (socket) => {
    socket.emit('socket:ready', { connected: true });
  });

  return io;
}

export function emitOrderEvent(event: string, payload: unknown) {
  io?.emit(event, payload);
}

export function emitMenuEvent(event: string, payload: unknown) {
  io?.emit(event, payload);
}
