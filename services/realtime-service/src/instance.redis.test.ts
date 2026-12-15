import { loadRealtimeConfig, type RealtimeEnv } from '@composable/config';
import { emit } from '@composable/event-bus';
import {
  EVENT_NAMES,
  SOCKET_EVENTS,
  productRoom,
  type StorefrontStockUpdate,
} from '@composable/shared-types';
import { Redis } from 'ioredis';
import jwt from 'jsonwebtoken';
import { io, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startRealtimeInstance, type RealtimeInstance } from './instance.js';

// Opt-in: needs a real Redis for Streams, Pub/Sub and the Socket.IO adapter.
const REDIS_URL = process.env.TEST_REDIS_URL;
const SECRET = 'x'.repeat(32);
const SKU = 'SKU-TWO-INSTANCES';
const DELIVERY_DEADLINE_MS = 1000;
const QUIET_PERIOD_MS = 300;
const ROUNDS = 4;

interface Fixture {
  first: RealtimeInstance;
  second: RealtimeInstance;
  streams: string[];
}

function configFor(redisUrl: string, suffix: string, consumerName: string): RealtimeEnv {
  return loadRealtimeConfig({
    REALTIME_PORT: '4007',
    REDIS_URL: redisUrl,
    JWT_SECRET: SECRET,
    FRONTEND_ORIGIN: 'http://localhost:3000',
    SERVICE_URL_INVENTORY: 'http://localhost:1',
    STREAM_ORDERS: `test:orders:${suffix}`,
    STREAM_STOCK: `test:stock:${suffix}`,
    STREAM_DEAD_LETTER: `test:dead:${suffix}`,
    STREAM_MAXLEN: '10000',
    REALTIME_CONSUMER_GROUP: 'realtime',
    REALTIME_CONSUMER_NAME: consumerName,
    CONSUMER_MAX_RETRIES: '3',
    CONSUMER_CLAIM_IDLE_MS: '30000',
    CONSUMER_BLOCK_MS: '200',
    REALTIME_DASHBOARD_EMIT_MS: '1000',
    LOW_STOCK_THRESHOLD: '3',
  });
}

function connectClient(port: number, cookie?: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = io(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders: cookie === undefined ? {} : { cookie },
    });
    socket.once('connect', () => {
      resolve(socket);
    });
    socket.once('connect_error', reject);
  });
}

function nextEvent<T>(socket: Socket, event: string, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const handler = (payload: T): void => {
      clearTimeout(timer);
      resolve(payload);
    };
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`no ${event} within ${timeoutMs}ms`));
    }, timeoutMs);
    socket.once(event, handler);
  });
}

describe.skipIf(REDIS_URL === undefined)('two realtime instances on one Redis', () => {
  const suffix = `${process.pid}-${Date.now()}`;
  const sockets: Socket[] = [];
  let redis: Redis;
  let fixture: Fixture;

  beforeAll(async () => {
    const url = REDIS_URL ?? '';
    redis = new Redis(url);
    const first = await startRealtimeInstance(configFor(url, suffix, 'realtime-a'), 0);
    const second = await startRealtimeInstance(configFor(url, suffix, 'realtime-b'), 0);
    fixture = {
      first,
      second,
      streams: [`test:orders:${suffix}`, `test:stock:${suffix}`, `test:dead:${suffix}`],
    };
  });

  afterAll(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await fixture.first.close();
    await fixture.second.close();
    await redis.del(...fixture.streams);
    redis.disconnect();
  });

  it('delivers a stock change to browsers on both instances within a second', async () => {
    const onFirst = await connectClient(fixture.first.port);
    const onSecond = await connectClient(fixture.second.port);
    sockets.push(onFirst, onSecond);
    await onFirst.emitWithAck(SOCKET_EVENTS.roomJoin, productRoom(SKU));
    await onSecond.emitWithAck(SOCKET_EVENTS.roomJoin, productRoom(SKU));

    for (let round = 1; round <= ROUNDS; round += 1) {
      const onHand = 100 - round;
      const startedAt = Date.now();
      const deliveries = Promise.all([
        nextEvent<StorefrontStockUpdate>(onFirst, SOCKET_EVENTS.stockUpdated, DELIVERY_DEADLINE_MS),
        nextEvent<StorefrontStockUpdate>(
          onSecond,
          SOCKET_EVENTS.stockUpdated,
          DELIVERY_DEADLINE_MS,
        ),
      ]);
      await emit(
        redis,
        `test:stock:${suffix}`,
        EVENT_NAMES.stockChanged,
        {
          sku: SKU,
          onHand,
          reserved: 0,
          delta: -1,
          reason: 'sold',
          occurredAt: new Date().toISOString(),
        },
        { maxLen: 10000 },
      );

      const [atFirst, atSecond] = await deliveries;
      expect(atFirst).toMatchObject({ sku: SKU, available: onHand });
      expect(atSecond).toMatchObject({ sku: SKU, available: onHand });
      expect(Date.now() - startedAt).toBeLessThan(DELIVERY_DEADLINE_MS);
    }
  });

  it('refuses the admin room to a guest over the socket', async () => {
    const guest = await connectClient(fixture.first.port);
    sockets.push(guest);

    const result: unknown = await guest.emitWithAck(SOCKET_EVENTS.roomJoin, 'admin');

    expect(result).toMatchObject({ ok: false });
  });

  it('sends a cart update to a user exactly once, although both instances receive it', async () => {
    const userId = 'user-cart-test';
    const token = jwt.sign({ sub: userId, role: 'customer' }, SECRET);
    const user = await connectClient(fixture.second.port, `access_token=${token}`);
    sockets.push(user);
    const received: unknown[] = [];
    user.on(SOCKET_EVENTS.cartUpdated, (update: unknown) => {
      received.push(update);
    });

    // Two subscribers means both instances have finished subscribing before we publish.
    const subscribers = await redis.publish(
      EVENT_NAMES.cartUpdated,
      JSON.stringify({ userId, cartId: 'cart-1', itemCount: 2, subtotal: 500, occurredAt: 'now' }),
    );
    expect(subscribers).toBeGreaterThanOrEqual(2);
    await new Promise((resolve) => {
      setTimeout(resolve, QUIET_PERIOD_MS);
    });

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ cartId: 'cart-1', itemCount: 2 });
    expect(received[0]).not.toHaveProperty('userId');
  });
});
