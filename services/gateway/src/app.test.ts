import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import type { GatewayEnv } from '@composable/config';
import { verifyUserHeaders } from '@composable/internal-auth';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';

const JWT_SECRET = 'j'.repeat(32);
const SIGNING_KEY = 's'.repeat(32);
const FRONTEND = 'http://localhost:3000';
const USER_ID = '6b178200e2a6445bf376e027';

// Stands in for auth and catalog: answers with the headers and path it received.
function startUpstream(): Promise<{ url: string; server: Server }> {
  const upstream = express();
  upstream.use((req, res) => {
    res.json({ path: req.originalUrl, headers: req.headers });
  });
  return new Promise((resolve) => {
    const server = upstream.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${port}`, server });
    });
  });
}

function baseConfig(upstreamUrl: string, overrides: Partial<GatewayEnv> = {}): GatewayEnv {
  return {
    GATEWAY_PORT: 4000,
    REDIS_URL: 'unused-in-tests',
    JWT_SECRET,
    GATEWAY_SIGNING_KEY: SIGNING_KEY,
    FRONTEND_ORIGIN: FRONTEND,
    RATE_LIMIT_WINDOW_MS: 60_000,
    RATE_LIMIT_MAX: 1000,
    TRUST_PROXY_HOPS: 0,
    SERVICE_URL_AUTH: upstreamUrl,
    SERVICE_URL_CATALOG: upstreamUrl,
    SERVICE_URL_CART: upstreamUrl,
    SERVICE_URL_ORDER: upstreamUrl,
    SERVICE_URL_ANALYTICS: upstreamUrl,
    SERVICE_URL_INVENTORY: upstreamUrl,
    ANALYTICS_RATE_LIMIT_MAX: 1000,
    ...overrides,
  };
}

function accessCookie(
  sub: string,
  secret = JWT_SECRET,
  expiresIn: string | number = '15m',
  role = 'customer',
): string {
  const token = jwt.sign({ sub, role }, secret, {
    algorithm: 'HS256',
    expiresIn: expiresIn as '15m',
  });
  return `access_token=${token}`;
}

let upstream: { url: string; server: Server };
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  upstream = await startUpstream();
  app = createApp({ config: baseConfig(upstream.url) });
});

afterAll(() => {
  upstream.server.close();
});

describe('health', () => {
  it('answers without a cookie and without going upstream', async () => {
    const response = await request(app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ status: 'alive' });
  });
});

describe('security headers and CORS', () => {
  it('sets helmet headers on responses', async () => {
    // Health routes are mounted before helmet, so the check goes through a routed path instead.
    const response = await request(app).get('/api/unknown-route');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('allows the configured frontend origin with credentials', async () => {
    const response = await request(app).get('/api/catalog/products').set('Origin', FRONTEND);

    expect(response.headers['access-control-allow-origin']).toBe(FRONTEND);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  // The gateway still answers the request; the browser refuses it because the allowed origin
  // in the header does not match the page's origin.
  it('never echoes a foreign origin back', async () => {
    const response = await request(app)
      .get('/api/catalog/products')
      .set('Origin', 'https://evil.example');

    expect(response.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
});

describe('routing and identity', () => {
  it('proxies a public route to its upstream with the path unchanged', async () => {
    const response = await request(app).get('/api/catalog/products?limit=5');

    expect(response.status).toBe(200);
    expect(response.body.path).toBe('/api/catalog/products?limit=5');
  });

  it('returns 401 on a protected route without a valid access cookie', async () => {
    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.error).toBe('Sign in required');
  });

  it('returns 401 for an expired access token', async () => {
    const expired = accessCookie(USER_ID, JWT_SECRET, -10);

    const response = await request(app).get('/api/auth/me').set('Cookie', expired);

    expect(response.status).toBe(401);
  });

  it('returns 401 for a token signed with a different secret', async () => {
    const forged = accessCookie(USER_ID, 'x'.repeat(32));

    const response = await request(app).get('/api/auth/me').set('Cookie', forged);

    expect(response.status).toBe(401);
  });

  it('forwards a verifiable signed user id on a protected route', async () => {
    const response = await request(app).get('/api/auth/me').set('Cookie', accessCookie(USER_ID));

    expect(response.status).toBe(200);
    expect(verifyUserHeaders(response.body.headers, SIGNING_KEY)).toBe(USER_ID);
  });

  it('strips a client-sent user id before it reaches an upstream', async () => {
    const response = await request(app)
      .get('/api/catalog/products')
      .set('X-User-Id', 'admin-forged');

    expect(response.body.headers['x-user-id']).toBeUndefined();
    expect(response.body.headers['x-user-signature']).toBeUndefined();
  });

  it('replaces a forged user id with the verified one on a protected route', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', accessCookie(USER_ID))
      .set('X-User-Id', 'admin-forged');

    expect(response.body.headers['x-user-id']).toBe(USER_ID);
    expect(verifyUserHeaders(response.body.headers, SIGNING_KEY)).toBe(USER_ID);
  });

  it('lets anonymous analytics batches through to the analytics service', async () => {
    const response = await request(app)
      .post('/api/analytics/events')
      .set('Content-Type', 'application/json')
      .send('{"events":[]}');

    expect(response.status).toBe(200);
    expect(response.body.path).toBe('/api/analytics/events');
  });

  it('returns 429 on analytics once the per-IP analytics limit is used up', async () => {
    const limited = createApp({
      config: baseConfig(upstream.url, { ANALYTICS_RATE_LIMIT_MAX: 2 }),
    });
    const send = () =>
      request(limited)
        .post('/api/analytics/events')
        .set('Content-Type', 'application/json')
        .send('{"events":[]}');

    await send();
    await send();
    const third = await send();

    expect(third.status).toBe(429);
  });

  it('lets the Razorpay webhook through without a cookie, since it carries its own signature', async () => {
    const response = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .send('{}');

    expect(response.status).toBe(200);
    expect(response.body.path).toBe('/api/payments/webhook');
  });

  it('keeps order routes behind the access cookie', async () => {
    const response = await request(app).post('/api/orders').send({});

    expect(response.status).toBe(401);
  });

  it('returns 502 when the upstream is unreachable', async () => {
    const deadApp = createApp({ config: baseConfig('http://127.0.0.1:1') });

    const response = await request(deadApp).get('/api/catalog/products');

    expect(response.status).toBe(502);
    expect(response.body.error).toBe('Upstream service unavailable');
  });
});

describe('request id', () => {
  it('keeps a safe incoming id and forwards it upstream', async () => {
    const response = await request(app)
      .get('/api/catalog/products')
      .set('X-Request-Id', 'trace-42');

    expect(response.headers['x-request-id']).toBe('trace-42');
    expect(response.body.headers['x-request-id']).toBe('trace-42');
  });

  it('replaces an unsafe incoming id with a generated one', async () => {
    const response = await request(app)
      .get('/api/catalog/products')
      .set('X-Request-Id', 'bad id with spaces');

    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('rate limit', () => {
  it('returns 429 once the window limit is used up', async () => {
    const limitedApp = createApp({
      config: baseConfig(upstream.url, { RATE_LIMIT_MAX: 3 }),
    });

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await request(limitedApp).get('/api/catalog/products');
      statuses.push(response.status);
    }

    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});

describe('admin-only routes', () => {
  it('returns 401 on prefetch metrics without a cookie', async () => {
    const response = await request(app).get('/api/analytics/prefetch-metrics');

    expect(response.status).toBe(401);
  });

  it('returns 403 on prefetch metrics for a signed-in customer', async () => {
    const response = await request(app)
      .get('/api/analytics/prefetch-metrics')
      .set('Cookie', accessCookie('user-1'));

    expect(response.status).toBe(403);
    expect(response.body.error).toBe('Admin only');
  });

  it('proxies prefetch metrics to the analytics service for an admin', async () => {
    const response = await request(app)
      .get('/api/analytics/prefetch-metrics?from=2026-06-01T00:00:00.000Z')
      .set('Cookie', accessCookie('admin-1', JWT_SECRET, '15m', 'admin'));

    expect(response.status).toBe(200);
    expect(response.body.path).toBe(
      '/api/analytics/prefetch-metrics?from=2026-06-01T00:00:00.000Z',
    );
  });

  it('keeps inventory and sales admin routes closed to customers and guests', async () => {
    const guest = await request(app).get('/api/inventory?search=tee');
    const customer = await request(app)
      .put('/api/inventory/TEE-BLUE-M/on-hand')
      .set('Cookie', accessCookie('user-1'))
      .send({ onHand: 5 });
    const salesCustomer = await request(app)
      .get('/api/admin/sales/heatmap')
      .set('Cookie', accessCookie('user-1'));

    expect(guest.status).toBe(401);
    expect(customer.status).toBe(403);
    expect(salesCustomer.status).toBe(403);
  });

  it('proxies inventory and sales requests for an admin', async () => {
    const inventory = await request(app)
      .get('/api/inventory?search=tee')
      .set('Cookie', accessCookie('admin-1', JWT_SECRET, '15m', 'admin'));
    const sales = await request(app)
      .get('/api/admin/sales/heatmap')
      .set('Cookie', accessCookie('admin-1', JWT_SECRET, '15m', 'admin'));

    expect(inventory.status).toBe(200);
    expect(inventory.body.path).toBe('/api/inventory?search=tee');
    expect(sales.status).toBe(200);
    expect(sales.body.path).toBe('/api/admin/sales/heatmap');
  });

  it('keeps the ordinary analytics ingest anonymous', async () => {
    const response = await request(app).post('/api/analytics/events').send({ events: [] });

    expect(response.status).not.toBe(401);
    expect(response.status).not.toBe(403);
  });
});

describe('rate limits behind a proxy', () => {
  // Nginx appends the real client to X-Forwarded-For; one trusted hop makes that address req.ip.
  it('counts each forwarded client separately', async () => {
    const proxied = createApp({
      config: baseConfig(upstream.url, { RATE_LIMIT_MAX: 2, TRUST_PROXY_HOPS: 1 }),
    });

    await request(proxied).get('/api/unknown-route').set('X-Forwarded-For', '203.0.113.7');
    await request(proxied).get('/api/unknown-route').set('X-Forwarded-For', '203.0.113.7');
    const exhausted = await request(proxied).get('/api/unknown-route').set('X-Forwarded-For', '203.0.113.7');
    const otherClient = await request(proxied).get('/api/unknown-route').set('X-Forwarded-For', '198.51.100.9');

    expect(exhausted.status).toBe(429);
    expect(otherClient.status).not.toBe(429);
  });
});
