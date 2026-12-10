import { startConsumer, type ConsumerSettings, type StreamConsumer } from '@composable/event-bus';
import {
  ADMIN_ROOM,
  EVENT_NAMES,
  SOCKET_EVENTS,
  type OrderPaidEvent,
} from '@composable/shared-types';
import type { Redis } from 'ioredis';
import { orderPaidSchema } from '../events/event-schemas.js';
import { toSalesOrderUpdate } from '../events/payloads.js';
import type { RealtimeServer } from '../types.js';

export function startOrderPaidBridge(
  connection: Redis,
  io: RealtimeServer,
  settings: ConsumerSettings,
): Promise<StreamConsumer> {
  return startConsumer(connection, settings, {
    [EVENT_NAMES.orderPaid]: {
      schema: orderPaidSchema,
      handle: (event: OrderPaidEvent) => {
        io.to(ADMIN_ROOM).emit(SOCKET_EVENTS.salesOrder, toSalesOrderUpdate(event));
        return Promise.resolve();
      },
    },
  });
}
