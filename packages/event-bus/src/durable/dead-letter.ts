import type { Redis } from 'ioredis';
import type { ConsumerSettings } from '../types.js';
import type { RawEntry } from './stream-reply.js';

// Writes the failed entry to the dead-letter stream, then acks it on the source stream so it
// stops being retried. Writing before acking means a crash in between duplicates the record
// rather than losing it.
export async function sendToDeadLetter(
  redis: Redis,
  settings: ConsumerSettings,
  entry: RawEntry,
  reason: string,
  attempts: number,
): Promise<void> {
  await redis.xadd(
    settings.deadLetterStream,
    '*',
    'source',
    settings.stream,
    'group',
    settings.group,
    'entryId',
    entry.id,
    'name',
    entry.fields.name ?? '',
    'payload',
    entry.fields.payload ?? '',
    'reason',
    reason,
    'attempts',
    String(attempts),
  );
  await redis.xack(settings.stream, settings.group, entry.id);
}
