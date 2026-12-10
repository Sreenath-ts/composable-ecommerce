import {
  ADMIN_ROOM,
  SKU_MAX_LENGTH,
  SOCKET_EVENTS,
  userRoom,
  type AckResult,
  type ResyncResult,
  type StockSnapshot,
} from '@composable/shared-types';
import { z } from 'zod';
import { lookupStock } from '../inventory-client.js';
import type { RealtimeSocket } from '../types.js';
import { decideJoin } from './rooms.js';

// Caps how many lookups one browser message can trigger against inventory.
const RESYNC_MAX_SKUS = 50;
const resyncSkusSchema = z.array(z.string().min(1).max(SKU_MAX_LENGTH)).max(RESYNC_MAX_SKUS);

type Ack<T> = (result: T) => void;

export interface HandlerOptions {
  inventoryUrl: string;
}

export function registerSocketHandlers(socket: RealtimeSocket, options: HandlerOptions): void {
  socket.on(SOCKET_EVENTS.roomJoin, (room, ack) => {
    void joinRoom(socket, room, ack);
  });
  socket.on(SOCKET_EVENTS.roomLeave, (room) => {
    void socket.leave(room);
  });
  socket.on(SOCKET_EVENTS.stockResync, (skus, ack) => {
    void resyncStock(skus, ack, options.inventoryUrl);
  });
}

// Identity rooms are joined by the server at connect time, so a client never names its own user room.
export async function joinIdentityRooms(socket: RealtimeSocket): Promise<void> {
  const user = socket.data.user;
  if (user === null) {
    return;
  }
  await socket.join(userRoom(user.id));
  if (user.role === 'admin') {
    await socket.join(ADMIN_ROOM);
  }
}

async function joinRoom(socket: RealtimeSocket, room: string, ack: Ack<AckResult>): Promise<void> {
  const decision = decideJoin(room, socket.data.user);
  if (!decision.allowed) {
    reply(ack, { ok: false, error: decision.error });
    return;
  }
  await socket.join(room);
  reply(ack, { ok: true });
}

async function resyncStock(
  skusInput: unknown,
  ack: Ack<ResyncResult>,
  inventoryUrl: string,
): Promise<void> {
  const parsed = resyncSkusSchema.safeParse(skusInput);
  if (!parsed.success) {
    reply(ack, { ok: false, error: `Send between 0 and ${RESYNC_MAX_SKUS} SKUs` });
    return;
  }
  const lookups = await Promise.all(
    parsed.data.map(async (sku) => ({ sku, result: await lookupStock(inventoryUrl, sku) })),
  );
  const stock: StockSnapshot[] = [];
  const failed: string[] = [];
  for (const { sku, result } of lookups) {
    if (result.status === 'found') {
      stock.push(result.snapshot);
    } else if (result.status === 'failed') {
      failed.push(sku);
    }
  }
  reply(ack, { ok: true, stock, failed });
}

// Clients that emit without an ack callback are allowed; there is nobody to answer.
function reply<T>(ack: Ack<T> | undefined, result: T): void {
  if (typeof ack === 'function') {
    ack(result);
  }
}
