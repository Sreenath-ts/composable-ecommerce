import type { Redis } from 'ioredis';

// Stream replies are nested arrays of [id, [field, value, ...]]. These helpers turn them into
// plain objects and ignore shapes they do not recognise, so a changed reply never crashes a loop.
export interface RawEntry {
  id: string;
  fields: Record<string, string>;
}

export function entriesFromReadReply(reply: unknown): RawEntry[] {
  if (!Array.isArray(reply)) {
    return [];
  }
  return reply.flatMap((streamReply: unknown) => {
    if (!Array.isArray(streamReply) || !Array.isArray(streamReply[1])) {
      return [];
    }
    return entriesFromList(streamReply[1]);
  });
}

// XAUTOCLAIM returns [nextCursor, entries, deletedIds]; deleted entries come back as null.
export function entriesFromClaimReply(reply: unknown): RawEntry[] {
  if (!Array.isArray(reply) || !Array.isArray(reply[1])) {
    return [];
  }
  return entriesFromList(reply[1]);
}

// Returns how many times the entry has been delivered, or 0 when it is no longer pending.
export async function deliveryCount(
  redis: Redis,
  stream: string,
  group: string,
  entryId: string,
): Promise<number> {
  const reply: unknown = await redis.xpending(stream, group, entryId, entryId, 1);
  const first: unknown = Array.isArray(reply) ? reply[0] : undefined;
  if (!Array.isArray(first) || typeof first[3] !== 'number') {
    return 0;
  }
  return first[3];
}

function entriesFromList(list: unknown[]): RawEntry[] {
  return list.flatMap((raw: unknown) => {
    const entry = toRawEntry(raw);
    return entry === null ? [] : [entry];
  });
}

function toRawEntry(raw: unknown): RawEntry | null {
  if (!Array.isArray(raw) || typeof raw[0] !== 'string' || !Array.isArray(raw[1])) {
    return null;
  }
  return { id: raw[0], fields: pairsToRecord(raw[1]) };
}

function pairsToRecord(pairs: unknown[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (let index = 0; index + 1 < pairs.length; index += 2) {
    const key = pairs[index];
    const value = pairs[index + 1];
    if (typeof key === 'string' && typeof value === 'string') {
      fields[key] = value;
    }
  }
  return fields;
}
