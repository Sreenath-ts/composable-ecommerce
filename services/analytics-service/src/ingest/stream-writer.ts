import type { Redis } from 'ioredis';
import type { AnalyticsEventInput } from '../routes/analytics.schemas.js';

export interface StreamWriterSettings {
  stream: string;
  // Approximate cap; trimming happens in whole Redis nodes, which is far cheaper than an exact cap.
  maxLen: number;
}

export interface EventWriter {
  write(events: readonly AnalyticsEventInput[]): Promise<number>;
}

// One entry per event, so the worker can bulk-insert a batch of entries as one Mongo call.
// The pipeline sends every XADD in one round trip; the batch is acknowledged only after all succeed.
export function createStreamWriter(redis: Redis, settings: StreamWriterSettings): EventWriter {
  return {
    async write(events) {
      const pipeline = redis.pipeline();
      for (const event of events) {
        pipeline.xadd(
          settings.stream,
          'MAXLEN',
          '~',
          settings.maxLen,
          '*',
          'payload',
          JSON.stringify(event),
        );
      }
      const replies = await pipeline.exec();
      if (replies === null) {
        throw new Error('analytics pipeline returned no replies');
      }
      const failure = replies.find(([error]) => error !== null);
      if (failure !== undefined && failure[0] !== null) {
        throw failure[0];
      }
      return events.length;
    },
  };
}
