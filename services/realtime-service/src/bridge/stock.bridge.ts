import { startConsumer, type ConsumerSettings, type StreamConsumer } from '@composable/event-bus';
import {
  ADMIN_ROOM,
  EVENT_NAMES,
  SOCKET_EVENTS,
  productRoom,
  type StockChangedEvent,
} from '@composable/shared-types';
import type { Redis } from 'ioredis';
import { lowStockAlert } from '../dashboard/low-stock.js';
import { stockChangedSchema } from '../events/event-schemas.js';
import { toAdminUpdate, toStorefrontUpdate } from '../events/payloads.js';
import type { RealtimeServer } from '../types.js';

export function startStockBridge(
  connection: Redis,
  io: RealtimeServer,
  settings: ConsumerSettings,
  lowStockThreshold: number,
): Promise<StreamConsumer> {
  return startConsumer(connection, settings, {
    [EVENT_NAMES.stockChanged]: {
      schema: stockChangedSchema,
      handle: (event: StockChangedEvent) => {
        publishStockChange(io, event);
        publishLowStock(io, event, lowStockThreshold);
        return Promise.resolve();
      },
    },
  });
}

// This instance consumed the entry, but the browser may be connected to any instance. io.to goes
// through the Redis adapter, so every instance emits to its own sockets in the room.
// except(ADMIN_ROOM) keeps an admin who also watches a product from getting the update twice.
export function publishStockChange(io: RealtimeServer, event: StockChangedEvent): void {
  io.to(productRoom(event.sku))
    .except(ADMIN_ROOM)
    .emit(SOCKET_EVENTS.stockUpdated, toStorefrontUpdate(event));
  io.to(ADMIN_ROOM).emit(SOCKET_EVENTS.stockUpdated, toAdminUpdate(event));
}

function publishLowStock(io: RealtimeServer, event: StockChangedEvent, threshold: number): void {
  const alert = lowStockAlert(event, threshold);
  if (alert !== null) {
    io.to(ADMIN_ROOM).emit(SOCKET_EVENTS.stockLow, alert);
  }
}
