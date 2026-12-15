import { startConsumer, type ConsumerSettings, type StreamConsumer } from '@composable/event-bus';
import { EVENT_NAMES, type OrderPaidEvent } from '@composable/shared-types';
import type { Redis } from 'ioredis';
import type { OrderWindow } from '../dashboard/order-window.js';
import { orderPaidSchema } from '../events/event-schemas.js';

// Browsers get counts from the dashboard emitter, not one message per sale, so a burst cannot flood them.
export function startOrderPaidBridge(
  connection: Redis,
  window: OrderWindow,
  settings: ConsumerSettings,
): Promise<StreamConsumer> {
  return startConsumer(connection, settings, {
    [EVENT_NAMES.orderPaid]: {
      schema: orderPaidSchema,
      handle: (event: OrderPaidEvent) => window.record(event.orderId, Date.parse(event.occurredAt)),
    },
  });
}
