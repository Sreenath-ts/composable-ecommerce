import type { AnalyticsEvent } from '@composable/shared-types';
import { beaconBatch, postBatch, type BeaconLike, type FetchLike } from './transport.js';

export interface AnalyticsClientOptions {
  endpoint: string;
  batchSize: number;
  flushIntervalMs: number;
  // Upper bound on queued events. Beyond it the oldest events are dropped: the page keeps working
  // and the newest activity wins, instead of memory growing while the server is down.
  maxBuffered: number;
  // After a retryable failure, automatic flushes pause for this long. Without it, every new event
  // during an outage would start another request.
  retryBackoffMs: number;
  fetchImpl: FetchLike;
  beacon: BeaconLike;
  now?: () => number;
}

export interface AnalyticsClient {
  track(event: AnalyticsEvent): void;
  flush(): Promise<void>;
  flushOnHide(): void;
  dispose(): void;
}

export function createAnalyticsClient(options: AnalyticsClientOptions): AnalyticsClient {
  const now = options.now ?? Date.now;
  let buffer: AnalyticsEvent[] = [];
  let inFlight: Promise<void> | null = null;
  let autoFlushResumesAt = 0;

  // A batch leaves the buffer before its request starts, so overlapping flushes never send the same event twice.
  function take(): AnalyticsEvent[] {
    const batch = buffer.slice(0, options.batchSize);
    buffer = buffer.slice(batch.length);
    return batch;
  }

  // Failed batches go back to the front, so they still go out before newer events.
  function requeue(batch: readonly AnalyticsEvent[]): void {
    buffer = capBuffer([...batch, ...buffer], options.maxBuffered);
  }

  async function drain(): Promise<void> {
    while (buffer.length > 0) {
      const batch = take();
      const outcome = await postBatch(options.fetchImpl, options.endpoint, { events: batch });
      if (outcome === 'retry') {
        requeue(batch);
        autoFlushResumesAt = now() + options.retryBackoffMs;
        return;
      }
    }
  }

  // Only one drain runs at a time: a second caller joins the one in flight instead of sending more.
  function flush(): Promise<void> {
    if (inFlight === null) {
      inFlight = drain().finally(() => {
        inFlight = null;
      });
    }
    return inFlight;
  }

  function autoFlush(): void {
    if (now() >= autoFlushResumesAt) {
      void flush();
    }
  }

  function flushOnHide(): void {
    while (buffer.length > 0) {
      const batch = take();
      const queued = beaconBatch(options.beacon, options.endpoint, { events: batch });
      if (!queued) {
        requeue(batch);
        return;
      }
    }
  }

  const timer = setInterval(autoFlush, options.flushIntervalMs);

  return {
    track(event) {
      buffer = capBuffer([...buffer, event], options.maxBuffered);
      if (buffer.length >= options.batchSize && inFlight === null) {
        autoFlush();
      }
    },
    flush,
    flushOnHide,
    dispose() {
      clearInterval(timer);
    },
  };
}

function capBuffer(events: readonly AnalyticsEvent[], maxBuffered: number): AnalyticsEvent[] {
  return events.length > maxBuffered ? events.slice(events.length - maxBuffered) : [...events];
}
