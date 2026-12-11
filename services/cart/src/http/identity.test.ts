import { signUserHeaders } from '@composable/internal-auth';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { requireUser } from './identity.js';

const KEY = 'k'.repeat(32);

describe('requireUser', () => {
  const app = express();
  app.get('/whoami', requireUser(KEY), (_req, res) => {
    res.json({ ok: true });
  });

  it('rejects a request without the gateway signature', async () => {
    const response = await request(app).get('/whoami').set('x-user-id', 'u-1');

    expect(response.status).toBe(401);
  });

  it('accepts a request signed with the shared key', async () => {
    const response = await request(app).get('/whoami').set(signUserHeaders('u-1', KEY));

    expect(response.status).toBe(200);
  });

  it('rejects a signature made with another key', async () => {
    const response = await request(app)
      .get('/whoami')
      .set(signUserHeaders('u-1', 'x'.repeat(32)));

    expect(response.status).toBe(401);
  });
});
