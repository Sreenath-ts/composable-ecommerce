import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OrderModel } from '../models/order.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { salesHeatmap, salesSummary } from './sales-report.js';
import { salesRangeSchema } from '../routes/sales.schemas.js';

// 2026-06-01 is a Monday, so 2026-06-03 is Wednesday (day 3) and 2026-06-07 is Sunday (day 0).
const FROM = new Date('2026-06-01T00:00:00.000Z');
const TO = new Date('2026-06-08T00:00:00.000Z');

let counter = 0;
function order(status: 'paid' | 'pending' | 'failed', paidAt: Date | undefined) {
  counter += 1;
  return {
    orderId: `ord-${counter}`,
    userId: 'u1',
    lines: [{ sku: 'TEE-BLUE-M', qty: 1, unitPricePaise: 100, linePaise: 100 }],
    amountPaise: 100,
    razorpayOrderId: `rzp-${counter}`,
    status,
    paidAt,
  };
}

describe('sales heatmap', () => {
  let server: MongoMemoryServer;

  beforeAll(async () => {
    server = await startTestDatabase();
    await OrderModel.init();
  });

  afterAll(async () => {
    await stopTestDatabase(server);
  });

  beforeEach(async () => {
    await OrderModel.deleteMany({});
  });

  it('counts paid orders in the weekday and hour cell they were paid in', async () => {
    await OrderModel.create([
      order('paid', new Date('2026-06-03T14:10:00.000Z')),
      order('paid', new Date('2026-06-03T14:55:00.000Z')),
      order('paid', new Date('2026-06-07T09:30:00.000Z')),
    ]);

    const heatmap = await salesHeatmap(FROM, TO);

    expect(heatmap.grid[3]?.[14]).toBe(2);
    expect(heatmap.grid[0]?.[9]).toBe(1);
    expect(heatmap.totalOrders).toBe(3);
    expect(heatmap.grid).toHaveLength(7);
    expect(heatmap.grid[0]).toHaveLength(24);
  });

  it('ignores orders that are not paid and orders outside the window', async () => {
    await OrderModel.create([
      order('pending', undefined),
      order('failed', new Date('2026-06-03T14:10:00.000Z')),
      order('paid', new Date('2026-05-20T14:10:00.000Z')),
    ]);

    const heatmap = await salesHeatmap(FROM, TO);

    expect(heatmap.totalOrders).toBe(0);
    expect(heatmap.grid.flat().every((count) => count === 0)).toBe(true);
  });

  describe('sales summary', () => {
    it('counts paid orders in the last minute and the last hour', async () => {
      const now = new Date('2026-06-03T10:00:00.000Z');
      await OrderModel.create([
        order('paid', new Date(now.getTime() - 30_000)),
        order('paid', new Date(now.getTime() - 20 * 60_000)),
        order('paid', new Date(now.getTime() - 3 * 60 * 60_000)),
      ]);

      const summary = await salesSummary(now);

      expect(summary).toEqual({
        ordersLastMinute: 1,
        ordersLastHour: 2,
        asOf: '2026-06-03T10:00:00.000Z',
      });
    });
  });

  describe('sales range', () => {
    it('defaults to the last seven days ending now', () => {
      const parsed = salesRangeSchema.safeParse({});

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.to.getTime() - parsed.data.from.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
      }
    });

    it('rejects a window that ends before it starts', () => {
      const parsed = salesRangeSchema.safeParse({
        from: '2026-06-08T00:00:00.000Z',
        to: '2026-06-01T00:00:00.000Z',
      });

      expect(parsed.success).toBe(false);
    });

    it('rejects a window longer than ninety days', () => {
      const parsed = salesRangeSchema.safeParse({
        from: '2026-01-01T00:00:00.000Z',
        to: '2026-06-01T00:00:00.000Z',
      });

      expect(parsed.success).toBe(false);
    });
  });
});
