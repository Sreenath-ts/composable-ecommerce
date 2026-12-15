import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const validEnv = {
  MONGO_ROOT_USERNAME: 'root',
  MONGO_ROOT_PASSWORD: 'secret',
  MONGO_PORT: '27017',
  MONGO_URI: 'mongodb://root:secret@localhost:27017/composable?authSource=admin',
  REDIS_PORT: '6379',
  REDIS_URL: 'redis://localhost:6379',
  LOG_LEVEL: 'info',
  SHELL_PORT: '3000',
  CART_REMOTE_PORT: '3001',
  CATALOG_REMOTE_PORT: '3002',
  CHECKOUT_REMOTE_PORT: '3003',
  ADMIN_REMOTE_PORT: '3004',
  CATALOG_PORT: '4002',
  REMOTE_CART_URL: 'http://localhost:3001',
  REMOTE_CATALOG_URL: 'http://localhost:3002',
  REMOTE_CHECKOUT_URL: 'http://localhost:3003',
  REMOTE_ADMIN_URL: 'http://localhost:3004',
  SERVICE_URL_REALTIME: 'http://localhost:4007',
  SERVICE_URL_GATEWAY: 'http://localhost:4000',
};

describe('loadConfig', () => {
  it('returns typed values with ports coerced to numbers', () => {
    const config = loadConfig(validEnv);

    expect(config.MONGO_PORT).toBe(27017);
    expect(config.REDIS_PORT).toBe(6379);
    expect(config.LOG_LEVEL).toBe('info');
  });

  it('throws and names every missing variable', () => {
    const partial = { ...validEnv, MONGO_URI: undefined, REDIS_URL: undefined };

    expect(() => loadConfig(partial)).toThrow(/MONGO_URI/);
    expect(() => loadConfig(partial)).toThrow(/REDIS_URL/);
  });

  it('rejects an out-of-range port', () => {
    expect(() => loadConfig({ ...validEnv, REDIS_PORT: '70000' })).toThrow(/REDIS_PORT/);
  });

  it('rejects an unknown log level', () => {
    expect(() => loadConfig({ ...validEnv, LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
  });
});
