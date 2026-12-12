import type { StockChangedEvent } from '@composable/shared-types';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ProcessedEventModel } from '../models/processed-event.model.js';
import { StockModel } from '../models/stock.model.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createStockService, type StockPublisher, type StockService } from './stock.service.js';

class RecordingPublisher implements StockPublisher {
  readonly events: StockChangedEvent[] = [];

  async publishStockChanged(event: StockChangedEvent): Promise<void> {
    this.events.push(event);
  }
}

const CONCURRENT_REQUESTS = 20;
const TIMESTAMP = '2026-01-01T00:00:00.000Z';

describe('stock service', () => {
  let server: MongoMemoryServer;
  let publisher: RecordingPublisher;
  let stock: StockService;

  beforeAll(async () => {
    server = await startTestDatabase();
    await Promise.all([StockModel.init(), ProcessedEventModel.init()]);
  });

  afterAll(async () => {
    await stopTestDatabase(server);
  });

  beforeEach(async () => {
    await Promise.all([StockModel.deleteMany({}), ProcessedEventModel.deleteMany({})]);
    publisher = new RecordingPublisher();
    stock = createStockService(publisher);
  });

  async function seed(sku: string, onHand: number): Promise<void> {
    await StockModel.create({ sku, onHand, reserved: 0 });
  }

  it('lets exactly one of many concurrent requests reserve the last unit', async () => {
    await seed('SKU-LAST', 1);

    const outcomes = await Promise.all(
      Array.from({ length: CONCURRENT_REQUESTS }, () => stock.reserve('SKU-LAST', 1)),
    );

    expect(outcomes.filter((outcome) => outcome.status === 'ok')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === 'insufficient')).toHaveLength(
      CONCURRENT_REQUESTS - 1,
    );
    expect(await stock.get('SKU-LAST')).toMatchObject({ onHand: 1, reserved: 1, available: 0 });
  });

  it('reports an unknown SKU separately from insufficient stock', async () => {
    expect(await stock.reserve('SKU-MISSING', 1)).toEqual({ status: 'unknown' });
  });

  it('releases only units that are currently reserved', async () => {
    await seed('SKU-A', 5);
    await stock.reserve('SKU-A', 2);

    expect(await stock.release('SKU-A', 3)).toEqual({ status: 'insufficient' });
    expect(await stock.release('SKU-A', 2)).toMatchObject({
      status: 'ok',
      stock: { reserved: 0, available: 5 },
    });
  });

  it('creates a SKU on first restock and publishes the change', async () => {
    const view = await stock.restock('SKU-NEW', 4);

    expect(view).toEqual({ sku: 'SKU-NEW', onHand: 4, reserved: 0, available: 4 });
    expect(publisher.events).toHaveLength(1);
    expect(publisher.events[0]).toMatchObject({ sku: 'SKU-NEW', delta: 4, reason: 'restocked' });
  });

  it('applies a redelivered order.paid once', async () => {
    await seed('SKU-B', 5);
    const event = {
      orderId: 'o-1',
      userId: 'u-1',
      lines: [{ sku: 'SKU-B', qty: 2 }],
      amountTotal: 1000,
      currency: 'INR',
      occurredAt: TIMESTAMP,
    };

    await stock.applyOrderPaid(event);
    await stock.applyOrderPaid(event);

    expect(await stock.get('SKU-B')).toMatchObject({ onHand: 3 });
    expect(publisher.events).toHaveLength(1);
  });

  it('consumes an earlier reservation when the order is paid', async () => {
    await seed('SKU-F', 5);
    await stock.reserve('SKU-F', 2);

    await stock.applyOrderPaid({
      orderId: 'o-4',
      userId: 'u-1',
      lines: [{ sku: 'SKU-F', qty: 2 }],
      amountTotal: 2000,
      currency: 'INR',
      occurredAt: TIMESTAMP,
    });

    expect(await stock.get('SKU-F')).toEqual({
      sku: 'SKU-F',
      onHand: 3,
      reserved: 0,
      available: 3,
    });
    expect(publisher.events.at(-1)).toMatchObject({ delta: 0, reason: 'sold' });
  });

  it("does not clear another checkout's reservation when the paid order holds none", async () => {
    await seed('SKU-G', 2);
    await stock.reserve('SKU-G', 1);

    await stock.applyOrderPaid({
      orderId: 'o-5',
      userId: 'u-1',
      lines: [{ sku: 'SKU-G', qty: 1, reservedQty: 0 }],
      amountTotal: 1000,
      currency: 'INR',
      occurredAt: TIMESTAMP,
    });

    expect(await stock.get('SKU-G')).toEqual({
      sku: 'SKU-G',
      onHand: 1,
      reserved: 1,
      available: 0,
    });
  });

  it('clears only the units the paid order holds', async () => {
    await seed('SKU-H', 5);
    await stock.reserve('SKU-H', 2);
    await stock.reserve('SKU-H', 1);

    await stock.applyOrderPaid({
      orderId: 'o-6',
      userId: 'u-1',
      lines: [{ sku: 'SKU-H', qty: 2, reservedQty: 2 }],
      amountTotal: 2000,
      currency: 'INR',
      occurredAt: TIMESTAMP,
    });

    expect(await stock.get('SKU-H')).toEqual({
      sku: 'SKU-H',
      onHand: 3,
      reserved: 1,
      available: 2,
    });
  });

  it('lets stock go negative for a paid order and flags it as oversold', async () => {
    await seed('SKU-C', 1);

    await stock.applyOrderPaid({
      orderId: 'o-2',
      userId: 'u-1',
      lines: [{ sku: 'SKU-C', qty: 3 }],
      amountTotal: 3000,
      currency: 'INR',
      occurredAt: TIMESTAMP,
    });

    expect(await stock.get('SKU-C')).toMatchObject({ onHand: -2 });
    expect(publisher.events[0]).toMatchObject({ delta: -3, reason: 'oversold' });
  });

  it('retries only the line that failed when an order spans several SKUs', async () => {
    await seed('SKU-D', 5);
    const order = {
      orderId: 'o-3',
      userId: 'u-1',
      lines: [
        { sku: 'SKU-D', qty: 1 },
        { sku: 'SKU-NEW-2', qty: 1 },
      ],
      amountTotal: 2000,
      currency: 'INR',
      occurredAt: TIMESTAMP,
    };

    await expect(stock.applyOrderPaid(order)).rejects.toThrow(/unknown SKU SKU-NEW-2/);
    await stock.restock('SKU-NEW-2', 1);
    await stock.applyOrderPaid(order);

    expect(await stock.get('SKU-D')).toMatchObject({ onHand: 4 });
    expect(await stock.get('SKU-NEW-2')).toMatchObject({ onHand: 0 });
  });
});
