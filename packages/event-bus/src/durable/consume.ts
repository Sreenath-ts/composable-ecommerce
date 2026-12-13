import type { Redis } from 'ioredis';
import { decodePayload, describeError } from '../codec.js';
import type { ConsumerSettings, RouteHandler, StreamRoutes } from '../types.js';
import { sendToDeadLetter } from './dead-letter.js';
import { claimStale } from './reclaim.js';
import { deliveryCount, entriesFromReadReply, type RawEntry } from './stream-reply.js';

const BATCH_SIZE = 10;
const RETRY_PAUSE_MS = 1000;

export interface StreamConsumer {
  stop(): Promise<void>;
}

// XREADGROUP BLOCK holds its connection until a message arrives, so pass a dedicated
// connection (redis.duplicate()), not the one used for XADD.
export async function startConsumer(
  connection: Redis,
  settings: ConsumerSettings,
  routes: StreamRoutes,
): Promise<StreamConsumer> {
  await ensureGroup(connection, settings);

  let running = true;
  const loop = runLoop(connection, settings, routes, () => running);

  return {
    async stop() {
      running = false;
      await loop;
      connection.disconnect();
    },
  };
}

export async function ensureGroup(redis: Redis, settings: ConsumerSettings): Promise<void> {
  try {
    // Defaults to 0 so a group created later still receives entries written before it existed.
    await redis.xgroup(
      'CREATE',
      settings.stream,
      settings.group,
      settings.startId ?? '0',
      'MKSTREAM',
    );
  } catch (error) {
    if (!describeError(error).includes('BUSYGROUP')) {
      throw error;
    }
  }
}

async function runLoop(
  redis: Redis,
  settings: ConsumerSettings,
  routes: StreamRoutes,
  isRunning: () => boolean,
): Promise<void> {
  while (isRunning()) {
    try {
      // Stale entries first: they were delivered before and are owed a retry.
      const stale = await claimStale(redis, settings);
      for (const entry of stale) {
        await processEntry(redis, settings, routes, entry);
      }
      await readNew(redis, settings, routes);
    } catch (error) {
      console.error(`consumer ${settings.consumer} read failed, pausing`, error);
      await pause(RETRY_PAUSE_MS);
    }
  }
}

async function readNew(
  redis: Redis,
  settings: ConsumerSettings,
  routes: StreamRoutes,
): Promise<void> {
  const reply: unknown = await redis.xreadgroup(
    'GROUP',
    settings.group,
    settings.consumer,
    'COUNT',
    BATCH_SIZE,
    'BLOCK',
    settings.blockMs,
    'STREAMS',
    settings.stream,
    '>',
  );
  for (const entry of entriesFromReadReply(reply)) {
    await processEntry(redis, settings, routes, entry);
  }
}

// The ack happens only after the handler succeeds. A failed entry stays pending, and the
// next claimStale pass hands it back for another attempt.
async function processEntry(
  redis: Redis,
  settings: ConsumerSettings,
  routes: StreamRoutes,
  entry: RawEntry,
): Promise<void> {
  const route = findRoute(routes, entry.fields.name);
  if (route === undefined) {
    await redis.xack(settings.stream, settings.group, entry.id);
    return;
  }

  const failure = await tryHandle(route, entry, settings.stream, entry.fields.payload ?? '');
  if (failure === null) {
    await redis.xack(settings.stream, settings.group, entry.id);
    return;
  }
  await handleFailure(redis, settings, entry, failure);
}

async function tryHandle<T>(
  route: RouteHandler<T>,
  entry: RawEntry,
  stream: string,
  rawPayload: string,
): Promise<string | null> {
  try {
    const event = decodePayload(rawPayload, route.schema);
    await route.handle(event, { stream, entryId: entry.id });
    return null;
  } catch (error) {
    return describeError(error);
  }
}

async function handleFailure(
  redis: Redis,
  settings: ConsumerSettings,
  entry: RawEntry,
  reason: string,
): Promise<void> {
  const attempts = await deliveryCount(redis, settings.stream, settings.group, entry.id);
  console.error(`entry ${entry.id} failed on attempt ${attempts}: ${reason}`);
  if (attempts > settings.maxRetries) {
    await sendToDeadLetter(redis, settings, entry, reason, attempts);
  }
}

function findRoute(
  routes: StreamRoutes,
  name: string | undefined,
): RouteHandler<unknown> | undefined {
  // hasOwn stops names like "constructor" from matching properties on Object.prototype.
  if (name === undefined || !Object.hasOwn(routes, name)) {
    return undefined;
  }
  return routes[name];
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
