import type { z } from 'zod';

export interface DeliveryContext {
  stream: string;
  entryId: string;
}

// Method syntax (not a property arrow type) keeps handlers for different events assignable to one map.
export interface RouteHandler<T> {
  schema: z.ZodType<T>;
  handle(event: T, context: DeliveryContext): Promise<void>;
}

// Keyed by event name. Entries whose name is not in the map are acknowledged and skipped,
// because one stream can carry several event types for different consumers.
export type StreamRoutes = Record<string, RouteHandler<unknown>>;

export interface ConsumerSettings {
  stream: string;
  group: string;
  consumer: string;
  deadLetterStream: string;
  // Retries after the first attempt. The entry is dead-lettered on attempt maxRetries + 1.
  maxRetries: number;
  // How long an entry must sit unacknowledged before another read claims it again.
  claimIdleMs: number;
  // Blocking read timeout; also bounds how long stop() can wait.
  blockMs: number;
  // Where a newly created group starts: '0' replays retained history, '$' only sees new entries.
  // Used only when the group is created; an existing group keeps its own bookmark.
  startId?: '0' | '$';
}
