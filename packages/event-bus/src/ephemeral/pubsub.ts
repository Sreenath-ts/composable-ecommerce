import type { PubSubEventMap } from '@composable/shared-types';
import type { Redis } from 'ioredis';
import type { z } from 'zod';
import { decodePayload, describeError, encodePayload } from '../codec.js';

export interface PubSub {
  publish<K extends keyof PubSubEventMap>(channel: K, message: PubSubEventMap[K]): Promise<number>;
  subscribe<K extends keyof PubSubEventMap>(
    channel: K,
    schema: z.ZodType<PubSubEventMap[K]>,
    handler: (message: PubSubEventMap[K]) => void,
  ): Promise<void>;
  close(): void;
}

// A connection in subscriber mode can only run subscribe commands, so the subscriber is a
// duplicate. Publishing keeps using the original connection.
export function createPubSub(connection: Redis): PubSub {
  const subscriber = connection.duplicate();
  const handlers = new Map<string, (raw: string) => void>();

  subscriber.on('message', (channel: string, raw: string) => {
    handlers.get(channel)?.(raw);
  });

  return {
    publish(channel, message) {
      return connection.publish(channel, encodePayload(message));
    },

    async subscribe(channel, schema, handler) {
      handlers.set(channel, (raw) => {
        try {
          handler(decodePayload(raw, schema));
        } catch (error) {
          // Pub/Sub has no redelivery, so a bad message is logged and dropped on purpose.
          console.error(`dropped message on ${channel}: ${describeError(error)}`);
        }
      });
      await subscriber.subscribe(channel);
    },

    close() {
      subscriber.disconnect();
    },
  };
}
