import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { createAnalyticsEventModel } from './analytics-event.model.js';

const TTL_SECONDS = 7_776_000;

describe('analytics event model', () => {
  let server: MongoMemoryServer;

  beforeAll(async () => {
    server = await startTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase(server);
  });

  it('creates a TTL index on receivedAt with the configured lifetime', async () => {
    const model = createAnalyticsEventModel(TTL_SECONDS);
    await model.init();

    const indexes = await model.collection.indexes();
    const ttlIndex = indexes.find((index) => index.key.receivedAt === 1);

    expect(ttlIndex?.expireAfterSeconds).toBe(TTL_SECONDS);
  });
});
