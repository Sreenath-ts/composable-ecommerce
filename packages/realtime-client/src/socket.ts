import {
  productRoom,
  SOCKET_EVENTS,
  type AckResult,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@composable/shared-types';
import { io, type Socket } from 'socket.io-client';
import { setConnectionStatus } from './connection-store.js';
import { createRoomRegistry, type RoomRegistry } from './room-registry.js';
import { createStockResync } from './stock-resync.js';
import { applyStockUpdate } from './stock-store.js';

export type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

// Same origin as the page: the dev proxy (and nginx in production) forwards /socket.io/ to realtime.
const REALTIME_PATH = '/socket.io';
const PRODUCT_ROOM_PREFIX = productRoom('');

interface Connection {
  socket: RealtimeSocket;
  rooms: RoomRegistry;
}

// One module instance per tab (shared as a Module Federation singleton), so one socket per tab.
let connection: Connection | null = null;

export function getRealtimeSocket(): RealtimeSocket {
  return openConnection().socket;
}

export function retainRoom(room: string): () => void {
  return openConnection().rooms.retain(room);
}

function openConnection(): Connection {
  if (connection === null) {
    connection = createConnection();
  }
  return connection;
}

function createConnection(): Connection {
  const socket = io({ path: REALTIME_PATH, transports: ['websocket'] }) as RealtimeSocket;
  const stockResync = createStockResync({
    isConnected: () => socket.connected,
    request: (skus, onResult) => {
      socket.emit(SOCKET_EVENTS.stockResync, skus, onResult);
    },
    schedule: (run, delayMs) => setTimeout(run, delayMs),
    cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });
  const rooms = createRoomRegistry({
    join: (room) => {
      socket.emit(SOCKET_EVENTS.roomJoin, room, reportRefusal(room));
      // A row that mounts after connect joins now, but the connect-time resync already ran without it.
      if (socket.connected) {
        stockResync.resync(productSkus([room]));
      }
    },
    leave: (room) => {
      socket.emit(SOCKET_EVENTS.roomLeave, room);
    },
  });

  socket.on('connect', () => {
    setConnectionStatus('connected');
    rooms.rejoinAll();
    // Updates sent while the socket was down are gone, so every connect re-reads the product stock
    // the page is showing. The first connect uses the same path to fill in the initial values.
    stockResync.resync(productSkus(rooms.retainedRooms()));
  });
  socket.on('disconnect', () => {
    setConnectionStatus('reconnecting');
  });
  socket.on(SOCKET_EVENTS.stockUpdated, (update) => {
    applyStockUpdate(update.sku, update.available);
  });

  return { socket, rooms };
}

function productSkus(rooms: string[]): string[] {
  return rooms
    .filter((room) => room.startsWith(PRODUCT_ROOM_PREFIX))
    .map((room) => room.slice(PRODUCT_ROOM_PREFIX.length));
}

function reportRefusal(room: string): (result: AckResult) => void {
  return (result) => {
    if (!result.ok) {
      console.warn(`realtime refused room ${room}: ${result.error}`);
    }
  };
}
