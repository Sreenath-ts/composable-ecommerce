import { Redis } from 'ioredis';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createStreamWriter, type EventWriter } from '../ingest/stream-writer.js';
import { createAnalyticsEventModel } from '../models/analytics-event.model.js';
import {
  createMongooseEventRepository,
  type EventRepository,
} from '../repository/event.repository.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { startBulkWorker, type BulkWorker, type BulkWorkerSettings } from './bulk-worker.js';

// Opt-in: needs Redis (TEST_REDIS_URL). Mongo comes from mongodb-memory-server.
const REDIS_URL = process.env.TEST_REDIS_URL;
const TTL_SECONDS = 3600;
const BULK_SIZE = 10;
const WAIT_TIMEOUT_MS = 5000;
const WAIT_STEP_MS = 25;

function event(index: number) {
  return {
    type: 'product_view' as const,
    sessionId: `s-${index}`,
    occurredAt: '2026-01-01T10:00:00.000Z',
    productId: `p-${index}`,
    slug: `p-${index}`,
  };
}

async function waitFor(check: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  while (!(await check())) {
    if (Date.now() > deadline) {
      throw new Error('condition not met before timeout');
    }
    await new Promise((resolve) => setTimeout(resolve, WAIT_STEP_MS));
  }
}

describe.skipIf(REDIS_URL === undefined)('analytics bulk worker', () => {
  let server: MongoMemoryServer;
  let redis: Redis;
  let writer: EventWriter;
  let worker: BulkWorker | undefined;
  let failingWorker: BulkWorker | undefined;
  let model: ReturnType<typeof createAnalyticsEventModel>;
  const prefix = `test:${Date.now()}:${Math.random().toString(36).slice(2)}`;
  const stream = `${prefix}:analytics`;
  const failingStream = `${prefix}:failing`;

  function settingsFor(streamName: string, group: string, overrides: Partial<BulkWorkerSettings>) {
    return {
      stream: streamName,
      group,
      consumer: `${group}-1`,
      deadLetterStream: `${prefix}:dead-letter`,
      maxRetries: 2,
      claimIdleMs: 60_000,
      blockMs: 50,
      bulkSize: BULK_SIZE,
      ...overrides,
    };
  }

  beforeAll(async () => {
    server = await startTestDatabase();
    model = createAnalyticsEventModel(TTL_SECONDS);
    await model.init();
    redis = new Redis(REDIS_URL ?? '');
    writer = createStreamWriter(redis, { stream, maxLen: 100_000 });
    worker = await startBulkWorker(
      redis.duplicate(),
      settingsFor(stream, 'analytics', {}),
      createMongooseEventRepository(model),
    );
  });

  afterAll(async () => {
    await worker?.stop();
    await failingWorker?.stop();
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
    redis.disconnect();
    await stopTestDatabase(server);
  });

  it('bulk-inserts every streamed event and leaves nothing pending', async () => {
    const events = Array.from({ length: 25 }, (_value, index) => event(index));
    await writer.write(events.slice(0, 10));
    await writer.write(events.slice(10));

    await waitFor(async () => (await model.countDocuments({})) === 25);
    // XACK follows insertMany, so the documents can exist a moment before the entries are acked.
    await waitFor(async () => Number((await redis.xpending(stream, 'analytics'))[0]) === 0);
  });

  it('stores the stream entry id as _id so a replayed batch cannot duplicate events', async () => {
    const repository: EventRepository = createMongooseEventRepository(model);
    const before = await model.countDocuments({});
    const [stored] = await model.find({}).limit(1).lean();
    expect(stored).toBeDefined();

    await expect(
      repository.insertMany([
        {
          _id: stored?._id ?? '',
          type: 'product_view',
          occurredAt: new Date('2026-01-01T10:00:00.000Z'),
          receivedAt: new Date(),
          sessionId: 'replayed',
          productId: 'replayed',
          slug: 'replayed',
        },
      ]),
    ).resolves.toBeUndefined();

    expect(await model.countDocuments({})).toBe(before);
  });

  it('keeps a failed batch pending and dead-letters it after the retry limit', async () => {
    const failingRepository: EventRepository = {
      async insertMany() {
        throw new Error('mongo unavailable');
      },
    };
    const failingWriter = createStreamWriter(redis, { stream: failingStream, maxLen: 1000 });
    await failingWriter.write([event(101)]);
    failingWorker = await startBulkWorker(
      redis.duplicate(),
      settingsFor(failingStream, 'failing', { maxRetries: 1, claimIdleMs: 100 }),
      failingRepository,
    );

    await waitFor(async () => (await redis.xlen(`${prefix}:dead-letter`)) >= 1);

    const deadLetters = await redis.xrange(`${prefix}:dead-letter`, '-', '+');
    expect(deadLetters.length).toBeGreaterThanOrEqual(1);
  });

  it('stores the good events of a batch and dead-letters only the poison one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const poisonStream = `${prefix}:poison`;
    const realRepository = createMongooseEventRepository(model);
    const poisonAware: EventRepository = {
      insertMany(documents) {
        if (documents.some((document) => document.sessionId === 'poison')) {
          return Promise.reject(new Error('document rejected'));
        }
        return realRepository.insertMany(documents);
      },
    };
    const poisonWriter = createStreamWriter(redis, { stream: poisonStream, maxLen: 1000 });
    await poisonWriter.write([event(200), { ...event(201), sessionId: 'poison' }, event(202)]);
    const poisonWorker = await startBulkWorker(
      redis.duplicate(),
      settingsFor(poisonStream, 'poison', { maxRetries: 1, claimIdleMs: 100 }),
      poisonAware,
    );

    const isPoisonDeadLetter = async (): Promise<boolean> => {
      const deadLetters = await redis.xrange(`${prefix}:dead-letter`, '-', '+');
      return deadLetters.some(([, fields]) => fields.some((value) => value.includes('poison')));
    };

    try {
      await waitFor(isPoisonDeadLetter);
      await waitFor(async () => (await model.countDocuments({ sessionId: 's-202' })) === 1);

      expect(await model.countDocuments({ sessionId: { $in: ['s-200', 's-202'] } })).toBe(2);
      expect(await model.countDocuments({ sessionId: 'poison' })).toBe(0);
    } finally {
      await poisonWorker.stop();
      vi.restoreAllMocks();
    }
  });
});
