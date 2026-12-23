import type { AuthEnv } from '@composable/config';
import { signUserHeaders } from '@composable/internal-auth';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';

const GATEWAY_KEY = 'g'.repeat(32);
const EMAIL = 'shopper@example.com';
const PASSWORD = 'correct-horse';

const config: AuthEnv = {
  AUTH_PORT: 4001,
  MONGO_URI: 'unused-in-tests',
  JWT_SECRET: 'j'.repeat(32),
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_TTL_DAYS: 14,
  GATEWAY_SIGNING_KEY: GATEWAY_KEY,
  APP_ENV: 'production',
  COOKIE_SECURE: true,
};

const app = createApp(config);
let server: MongoMemoryServer;

function cookieValue(setCookie: string[] | string | undefined, name: string): string | undefined {
  const cookies = Array.isArray(setCookie) ? setCookie : [setCookie ?? ''];
  const match = cookies.find((cookie) => cookie.startsWith(`${name}=`));
  return match?.split(';')[0]?.slice(name.length + 1);
}

async function registerAndLogin(): Promise<{ refresh: string; userId: string }> {
  await request(app).post('/api/auth/register').send({ email: EMAIL, password: PASSWORD });
  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: EMAIL, password: PASSWORD });
  const refresh = cookieValue(login.headers['set-cookie'], 'refresh_token');
  if (refresh === undefined) {
    throw new Error('login did not set a refresh cookie');
  }
  return { refresh, userId: login.body.data.id as string };
}

beforeAll(async () => {
  server = await startTestDatabase();
});

afterAll(async () => {
  await stopTestDatabase(server);
});

describe('POST /api/auth/register', () => {
  it('creates the user and never returns the password hash', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'new@example.com', password: PASSWORD });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ email: 'new@example.com', role: 'customer' });
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('returns 409 when the email is already registered', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'dup@example.com', password: PASSWORD });

    const response = await request(app)
      .post('/api/auth/register')
      .send({ email: 'dup@example.com', password: PASSWORD });

    expect(response.status).toBe(409);
  });

  it('answers 400, not 500, when the JSON body cannot be parsed', async () => {
    const response = await request(app)
      .post('/api/auth/register')
      .set('Content-Type', 'application/json')
      .send('{not json');

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it('rejects a malformed email and a short password', async () => {
    const badEmail = await request(app)
      .post('/api/auth/register')
      .send({ email: 'nope', password: PASSWORD });
    const shortPassword = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ok@example.com', password: 'short' });

    expect(badEmail.status).toBe(400);
    expect(shortPassword.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('sets HttpOnly, Secure, SameSite=Lax cookies on success', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'cookies@example.com', password: PASSWORD });

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'cookies@example.com', password: PASSWORD });

    const setCookie = response.headers['set-cookie'] as unknown as string[];
    const access = setCookie.find((cookie) => cookie.startsWith('access_token='));
    const refresh = setCookie.find((cookie) => cookie.startsWith('refresh_token='));

    expect(response.status).toBe(200);
    expect(access).toMatch(/HttpOnly/i);
    expect(access).toMatch(/Secure/i);
    expect(access).toMatch(/SameSite=Lax/i);
    expect(refresh).toMatch(/Path=\/api\/auth/);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'same@example.com', password: PASSWORD });

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: 'same@example.com', password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error).toBe(unknownEmail.body.error);
  });
});

describe('POST /api/auth/refresh', () => {
  it('rotates the refresh token so the new one works and the old one does not', async () => {
    const { refresh } = await registerAndLogin();

    const rotated = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refresh_token=${refresh}`);
    const newRefresh = cookieValue(rotated.headers['set-cookie'], 'refresh_token');

    expect(rotated.status).toBe(200);
    expect(newRefresh).toBeDefined();
    expect(newRefresh).not.toBe(refresh);
  });

  it('revokes every session when an old refresh token is presented again', async () => {
    const { refresh } = await registerAndLogin();
    const first = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refresh_token=${refresh}`);
    const latest = cookieValue(first.headers['set-cookie'], 'refresh_token') ?? '';

    const reuse = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refresh_token=${refresh}`);
    const afterReuse = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refresh_token=${latest}`);

    expect(reuse.status).toBe(401);
    expect(afterReuse.status).toBe(401);
  });

  it('returns 401 without a refresh cookie', async () => {
    const response = await request(app).post('/api/auth/refresh');

    expect(response.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('revokes the refresh token so it cannot be used afterwards', async () => {
    const { refresh } = await registerAndLogin();

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `refresh_token=${refresh}`);
    const afterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refresh_token=${refresh}`);

    expect(logout.status).toBe(200);
    expect(afterLogout.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the user identified by the gateway signed headers', async () => {
    const { userId } = await registerAndLogin();
    const signed = signUserHeaders(userId, GATEWAY_KEY);

    const response = await request(app).get('/api/auth/me').set(signed);

    expect(response.status).toBe(200);
    expect(response.body.data.id).toBe(userId);
  });

  it('returns 401 when the signed headers are missing or forged', async () => {
    const { userId } = await registerAndLogin();
    const forged = signUserHeaders(userId, 'x'.repeat(32));

    const missing = await request(app).get('/api/auth/me');
    const wrongKey = await request(app).get('/api/auth/me').set(forged);

    expect(missing.status).toBe(401);
    expect(wrongKey.status).toBe(401);
  });
});
