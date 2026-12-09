import { EVENT_NAMES, type OrderPaidEvent } from '@composable/shared-types';
import {
  startConsumer,
  type ConsumerSettings,
  type RouteHandler,
  type StreamConsumer,
  type StreamRoutes,
} from '@composable/event-bus';
import type { Redis } from 'ioredis';
import type { StockService } from '../services/stock.service.js';
import { orderPaidSchema } from './event-schemas.js';

// Only order.paid is routed here. order.created shares the orders stream and is skipped by name.
export function orderPaidRoutes(stock: StockService): StreamRoutes {
  const orderPaid: RouteHandler<OrderPaidEvent> = {
    schema: orderPaidSchema,
    handle: (event) => stock.applyOrderPaid(event),
  };
  return { [EVENT_NAMES.orderPaid]: orderPaid };
}

export function startOrderPaidConsumer(
  connection: Redis,
  settings: ConsumerSettings,
  stock: StockService,
): Promise<StreamConsumer> {
  return startConsumer(connection, settings, orderPaidRoutes(stock));
}
