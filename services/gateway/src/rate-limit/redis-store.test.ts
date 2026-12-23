import { Redis } from 'ioredis';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { GatewayEnv } from '@composable/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createRedisRateLimitStore } from './redis-store.js';

// Opt-in: needs a running Redis, so it is skipped unless TEST_REDIS_URL is set.
const REDIS_URL = process.env.TEST_REDIS_URL;
const LIMIT = 2;

describe.skipIf(REDIS_URL === undefined)('rate limit with Redis', () => {
  let redis: Redis;
  let upstream: Server;
  let upstreamUrl: string;
  const prefix = `test-${Date.now()}:`;

  beforeAll(async () => {
    redis = new Redis(REDIS_URL ?? '');
    const stub = express();
    stub.use((_req, res) => {
      res.json({ ok: true });
    });
    upstream = await new Promise<Server>((resolve) => {
      const server = stub.listen(0, '127.0.0.1', () => resolve(server));
    });
    const { port } = upstream.address() as AddressInfo;
    upstreamUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length > 0) {
      await redis.del(...keys);
    }
    upstream.close();
    redis.disconnect();
  });

  it('counts requests in Redis and returns 429 past the limit', async () => {
    const config: GatewayEnv = {
      GATEWAY_PORT: 4000,
      REDIS_URL: REDIS_URL ?? '',
      JWT_SECRET: 'j'.repeat(32),
      GATEWAY_SIGNING_KEY: 's'.repeat(32),
      FRONTEND_ORIGIN: 'http://localhost:3000',
      RATE_LIMIT_WINDOW_MS: 60_000,
      RATE_LIMIT_MAX: LIMIT,
      TRUST_PROXY_HOPS: 0,
      SERVICE_URL_AUTH: upstreamUrl,
      SERVICE_URL_CATALOG: upstreamUrl,
      SERVICE_URL_CART: upstreamUrl,
      SERVICE_URL_ORDER: upstreamUrl,
      SERVICE_URL_ANALYTICS: upstreamUrl,
      SERVICE_URL_INVENTORY: upstreamUrl,
      ANALYTICS_RATE_LIMIT_MAX: 1000,
    };
    const app = createApp({ config, rateLimitStore: createRedisRateLimitStore(redis, prefix) });

    const statuses: number[] = [];
    for (let attempt = 0; attempt <= LIMIT; attempt += 1) {
      const response = await request(app).get('/api/catalog/products');
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 429]);
    expect((await redis.keys(`${prefix}*`)).length).toBeGreaterThan(0);
  });
});
