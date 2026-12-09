import { describe, expect, it } from 'vitest';
import { loadAuthConfig } from './auth-env.js';
import { loadGatewayConfig } from './gateway-env.js';
import { loadInventoryConfig } from './inventory-env.js';

const SECRET = 'x'.repeat(32);

const inventoryEnv = {
  INVENTORY_PORT: '4004',
  MONGO_URI: 'mongodb://localhost:27017/composable',
  REDIS_URL: 'redis://localhost:6379',
  STREAM_ORDERS: 'stream:orders',
  STREAM_STOCK: 'stream:stock',
  STREAM_DEAD_LETTER: 'stream:dead-letter',
  STREAM_MAXLEN: '10000',
  CONSUMER_GROUP: 'inventory',
  CONSUMER_NAME: 'inventory-1',
  CONSUMER_MAX_RETRIES: '3',
  CONSUMER_CLAIM_IDLE_MS: '30000',
  CONSUMER_BLOCK_MS: '5000',
};

const authEnv = {
  AUTH_PORT: '4001',
  MONGO_URI: 'mongodb://localhost:27017/composable',
  JWT_SECRET: SECRET,
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_TTL_DAYS: '14',
  GATEWAY_SIGNING_KEY: 'y'.repeat(32),
};

const gatewayEnv = {
  GATEWAY_PORT: '4000',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: SECRET,
  GATEWAY_SIGNING_KEY: 'y'.repeat(32),
  FRONTEND_ORIGIN: 'http://localhost:3000',
  RATE_LIMIT_WINDOW_MS: '60000',
  RATE_LIMIT_MAX: '100',
  SERVICE_URL_AUTH: 'http://localhost:4001',
  SERVICE_URL_CATALOG: 'http://localhost:4002',
};

describe('loadAuthConfig', () => {
  it('coerces numeric values and keeps the duration string', () => {
    const config = loadAuthConfig(authEnv);

    expect(config.AUTH_PORT).toBe(4001);
    expect(config.REFRESH_TOKEN_TTL_DAYS).toBe(14);
    expect(config.JWT_EXPIRES_IN).toBe('15m');
  });

  it('rejects a JWT secret shorter than 32 characters', () => {
    expect(() => loadAuthConfig({ ...authEnv, JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
  });

  it('rejects a duration that jsonwebtoken would not understand', () => {
    expect(() => loadAuthConfig({ ...authEnv, JWT_EXPIRES_IN: 'soon' })).toThrow(/JWT_EXPIRES_IN/);
  });
});

describe('loadGatewayConfig', () => {
  it('returns typed rate limit and service URLs', () => {
    const config = loadGatewayConfig(gatewayEnv);

    expect(config.RATE_LIMIT_MAX).toBe(100);
    expect(config.SERVICE_URL_AUTH).toBe('http://localhost:4001');
  });

  it('rejects a frontend origin that is not a URL', () => {
    expect(() => loadGatewayConfig({ ...gatewayEnv, FRONTEND_ORIGIN: 'localhost' })).toThrow(
      /FRONTEND_ORIGIN/,
    );
  });
});

describe('loadInventoryConfig', () => {
  it('coerces stream and consumer settings to numbers', () => {
    const config = loadInventoryConfig(inventoryEnv);

    expect(config.STREAM_MAXLEN).toBe(10000);
    expect(config.CONSUMER_MAX_RETRIES).toBe(3);
    expect(config.CONSUMER_CLAIM_IDLE_MS).toBe(30000);
  });

  it('rejects zero retries, which would dead-letter before any retry', () => {
    expect(() => loadInventoryConfig({ ...inventoryEnv, CONSUMER_MAX_RETRIES: '0' })).toThrow(
      /CONSUMER_MAX_RETRIES/,
    );
  });

  it('rejects an empty stream name', () => {
    expect(() => loadInventoryConfig({ ...inventoryEnv, STREAM_STOCK: '' })).toThrow(
      /STREAM_STOCK/,
    );
  });
});
