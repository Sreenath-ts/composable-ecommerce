import type { Redis } from 'ioredis';
import { RedisStore, type RedisReply } from 'rate-limit-redis';

// rate-limit-redis sends raw command arrays, while ioredis takes the command name separately.
export function createRedisRateLimitStore(redis: Redis, prefix?: string): RedisStore {
  return new RedisStore({
    prefix,
    sendCommand: (...args: string[]) => {
      const [command = '', ...rest] = args;
      return redis.call(command, ...rest) as Promise<RedisReply>;
    },
  });
}
