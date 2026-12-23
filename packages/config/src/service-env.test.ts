import { describe, expect, it } from 'vitest';
import { loadAuthConfig } from './auth-env.js';
import { loadGatewayConfig } from './gateway-env.js';
import { loadInventoryConfig } from './inventory-env.js';
import { loadRealtimeConfig } from './realtime-env.js';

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
  SERVICE_URL_CART: 'http://localhost:4003',
  SERVICE_URL_ORDER: 'http://localhost:4005',
  SERVICE_URL_ANALYTICS: 'http://localhost:4006',
  SERVICE_URL_INVENTORY: 'http://localhost:4004',
  ANALYTICS_RATE_LIMIT_MAX: '120',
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

const realtimeEnv = {
  REALTIME_PORT: '4007',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: SECRET,
  FRONTEND_ORIGIN: 'http://localhost:3000',
  SERVICE_URL_INVENTORY: 'http://localhost:4004',
  STREAM_ORDERS: 'stream:orders',
  STREAM_STOCK: 'stream:stock',
  STREAM_DEAD_LETTER: 'stream:dead-letter',
  STREAM_MAXLEN: '10000',
  REALTIME_CONSUMER_GROUP: 'realtime',
  REALTIME_CONSUMER_NAME: 'realtime-1',
  CONSUMER_MAX_RETRIES: '3',
  CONSUMER_CLAIM_IDLE_MS: '30000',
  CONSUMER_BLOCK_MS: '5000',
  REALTIME_DASHBOARD_EMIT_MS: '2000',
  LOW_STOCK_THRESHOLD: '3',
};

describe('loadRealtimeConfig', () => {
  it('coerces the port and consumer settings', () => {
    const config = loadRealtimeConfig(realtimeEnv);

    expect(config.REALTIME_PORT).toBe(4007);
    expect(config.REALTIME_CONSUMER_GROUP).toBe('realtime');
  });

  it('rejects a consumer name that is missing, because instances must be told apart', () => {
    expect(() => loadRealtimeConfig({ ...realtimeEnv, REALTIME_CONSUMER_NAME: '' })).toThrow(
      /REALTIME_CONSUMER_NAME/,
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

describe('auth cookie security setting', () => {
  it('keeps cookies Secure when COOKIE_SECURE is not set', () => {
    const config = loadAuthConfig(authEnv);

    expect(config.COOKIE_SECURE).toBe(true);
    expect(config.APP_ENV).toBe('production');
  });

  it('refuses non-Secure cookies outside development', () => {
    expect(() => loadAuthConfig({ ...authEnv, COOKIE_SECURE: 'false' })).toThrow(/COOKIE_SECURE/);
  });

  it('allows non-Secure cookies in development', () => {
    const config = loadAuthConfig({ ...authEnv, APP_ENV: 'development', COOKIE_SECURE: 'false' });

    expect(config.COOKIE_SECURE).toBe(false);
  });
});
