import type { StreamEventMap } from '@composable/shared-types';
import type { Redis } from 'ioredis';
import { encodePayload } from '../codec.js';

export interface EmitOptions {
  maxLen: number;
}

// MAXLEN ~ trims the stream to about maxLen entries. The ~ lets Redis trim whole internal
// nodes, which costs far less than trimming to an exact count on every write.
export async function emit<K extends keyof StreamEventMap>(
  redis: Redis,
  stream: string,
  name: K,
  payload: StreamEventMap[K],
  options: EmitOptions,
): Promise<string> {
  const entryId = await redis.xadd(
    stream,
    'MAXLEN',
    '~',
    options.maxLen,
    '*',
    'name',
    name,
    'payload',
    encodePayload(payload),
  );
  if (entryId === null) {
    throw new Error(`XADD to ${stream} returned no entry id`);
  }
  return entryId;
}
