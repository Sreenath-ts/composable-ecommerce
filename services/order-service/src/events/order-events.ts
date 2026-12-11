import { emit } from '@composable/event-bus';
import { EVENT_NAMES, type OrderCreatedEvent, type OrderPaidEvent } from '@composable/shared-types';
import type { Redis } from 'ioredis';

export interface OrderEvents {
  orderCreated(event: OrderCreatedEvent): Promise<void>;
  orderPaid(event: OrderPaidEvent): Promise<void>;
}

export interface OrderEventOptions {
  stream: string;
  maxLen: number;
}

// Each event is written with its own literal name so the event-bus types check the payload.
export function createOrderEvents(redis: Redis, options: OrderEventOptions): OrderEvents {
  const emitOptions = { maxLen: options.maxLen };
  return {
    async orderCreated(event) {
      await emit(redis, options.stream, EVENT_NAMES.orderCreated, event, emitOptions);
    },
    async orderPaid(event) {
      await emit(redis, options.stream, EVENT_NAMES.orderPaid, event, emitOptions);
    },
  };
}
