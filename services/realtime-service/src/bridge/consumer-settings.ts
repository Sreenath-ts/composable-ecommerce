import type { RealtimeEnv } from '@composable/config';
import type { ConsumerSettings } from '@composable/event-bus';

// '$' because a browser connected now only needs what happens from now on; the resync covers the
// gap. Replaying the stream would push old stock values to people who are already looking at the page.
export function realtimeConsumerSettings(config: RealtimeEnv, stream: string): ConsumerSettings {
  return {
    stream,
    group: config.REALTIME_CONSUMER_GROUP,
    consumer: config.REALTIME_CONSUMER_NAME,
    deadLetterStream: config.STREAM_DEAD_LETTER,
    maxRetries: config.CONSUMER_MAX_RETRIES,
    claimIdleMs: config.CONSUMER_CLAIM_IDLE_MS,
    blockMs: config.CONSUMER_BLOCK_MS,
    startId: '$',
  };
}
