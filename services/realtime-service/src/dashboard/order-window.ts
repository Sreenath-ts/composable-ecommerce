import type { Redis } from 'ioredis';

export const PAID_ORDERS_KEY = 'dashboard:orders:paid';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * 60_000;

export interface OrderCounts {
  ordersLastMinute: number;
  ordersLastHour: number;
}

export interface OrderWindow {
  record(orderId: string, paidAtMs: number): Promise<void>;
  counts(nowMs: number): Promise<OrderCounts>;
}

// The window lives in Redis, not in this process: each order.paid is consumed by one realtime
// instance, so per-process counters would undercount as soon as a second instance runs.
// The order id is the member, so a redelivered event moves the same member instead of counting twice.
export function createOrderWindow(redis: Redis, key: string = PAID_ORDERS_KEY): OrderWindow {
  return {
    async record(orderId, paidAtMs) {
      await redis
        .multi()
        .zadd(key, paidAtMs, orderId)
        .zremrangebyscore(key, '-inf', paidAtMs - HOUR_MS)
        .exec();
    },

    async counts(nowMs) {
      const [ordersLastMinute, ordersLastHour] = await Promise.all([
        redis.zcount(key, nowMs - MINUTE_MS, '+inf'),
        redis.zcount(key, nowMs - HOUR_MS, '+inf'),
      ]);
      return { ordersLastMinute, ordersLastHour };
    },
  };
}
