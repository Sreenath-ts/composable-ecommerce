import type { Redis } from 'ioredis';
import type { ConsumerSettings } from '../types.js';
import { entriesFromClaimReply, type RawEntry } from './stream-reply.js';

const CLAIM_BATCH_SIZE = 10;
const CLAIM_FROM_START = '0-0';

// XAUTOCLAIM takes ownership of entries that have sat unacknowledged for claimIdleMs. That
// covers both a crashed consumer and a handler that threw, and each claim counts as a delivery.
export async function claimStale(redis: Redis, settings: ConsumerSettings): Promise<RawEntry[]> {
  const reply: unknown = await redis.xautoclaim(
    settings.stream,
    settings.group,
    settings.consumer,
    settings.claimIdleMs,
    CLAIM_FROM_START,
    'COUNT',
    CLAIM_BATCH_SIZE,
  );
  return entriesFromClaimReply(reply);
}
