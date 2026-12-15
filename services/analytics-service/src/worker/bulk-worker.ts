import { getLogger } from '@composable/logger';
import {
  claimStale,
  deliveryCount,
  ensureGroup,
  entriesFromReadReply,
  sendToDeadLetter,
  type ConsumerSettings,
  type RawEntry,
} from '@composable/event-bus';
import type { Redis } from 'ioredis';
import type { EventRepository } from '../repository/event.repository.js';
import { decodeEntries } from './decode-batch.js';
import { insertIsolatingFailures } from './insert-isolated.js';

export interface BulkWorkerSettings extends ConsumerSettings {
  // Entries per XREADGROUP and per insertMany. Bigger batches amortise round trips; smaller ones
  // keep each Mongo call short.
  bulkSize: number;
}

export interface BulkWorker {
  stop(): Promise<void>;
}

const RETRY_PAUSE_MS = 1000;
const MALFORMED_REASON = 'malformed analytics payload';
const INSERT_FAILED_REASON = 'analytics insert failed';

// XREADGROUP BLOCK holds its connection, so pass a dedicated one (redis.duplicate()).
export async function startBulkWorker(
  connection: Redis,
  settings: BulkWorkerSettings,
  repository: EventRepository,
  now: () => Date = () => new Date(),
): Promise<BulkWorker> {
  await ensureGroup(connection, settings);

  let running = true;
  const loop = runLoop(connection, settings, repository, now, () => running);

  return {
    async stop() {
      running = false;
      await loop;
      connection.disconnect();
    },
  };
}

async function runLoop(
  redis: Redis,
  settings: BulkWorkerSettings,
  repository: EventRepository,
  now: () => Date,
  isRunning: () => boolean,
): Promise<void> {
  while (isRunning()) {
    try {
      // Stale entries first: they failed before and are owed another attempt.
      const stale = await claimStale(redis, settings);
      await writeBatch(redis, settings, repository, now, stale);
      const fresh = await readNew(redis, settings);
      await writeBatch(redis, settings, repository, now, fresh);
    } catch (error: unknown) {
      getLogger().error(`analytics worker ${settings.consumer} read failed, pausing`, { error });
      await pause(RETRY_PAUSE_MS);
    }
  }
}

async function readNew(redis: Redis, settings: BulkWorkerSettings): Promise<RawEntry[]> {
  const reply: unknown = await redis.xreadgroup(
    'GROUP',
    settings.group,
    settings.consumer,
    'COUNT',
    settings.bulkSize,
    'BLOCK',
    settings.blockMs,
    'STREAMS',
    settings.stream,
    '>',
  );
  return entriesFromReadReply(reply);
}

// An entry is acked only once its document is stored. A failed entry stays pending; claimStale
// hands it back later, and after maxRetries attempts it goes to the dead-letter stream.
async function writeBatch(
  redis: Redis,
  settings: BulkWorkerSettings,
  repository: EventRepository,
  now: () => Date,
  entries: readonly RawEntry[],
): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  const { documents, malformed } = decodeEntries(entries, now());
  for (const entry of malformed) {
    await sendToDeadLetter(redis, settings, entry, MALFORMED_REASON, 1);
  }

  const malformedIds = new Set(malformed.map((entry) => entry.id));
  const valid = entries.filter((entry) => !malformedIds.has(entry.id));
  if (documents.length === 0) {
    return;
  }

  const outcome = await insertIsolatingFailures(repository, documents);
  if (outcome.stored.length > 0) {
    await redis.xack(settings.stream, settings.group, ...outcome.stored);
  }
  const failedIds = new Set(outcome.failed);
  await retireExhausted(
    redis,
    settings,
    valid.filter((entry) => failedIds.has(entry.id)),
  );
}

async function retireExhausted(
  redis: Redis,
  settings: BulkWorkerSettings,
  entries: readonly RawEntry[],
): Promise<void> {
  for (const entry of entries) {
    const attempts = await deliveryCount(redis, settings.stream, settings.group, entry.id);
    if (attempts > settings.maxRetries) {
      await sendToDeadLetter(redis, settings, entry, INSERT_FAILED_REASON, attempts);
    }
  }
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
