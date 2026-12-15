import express from 'express';
import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { requestId } from './request-id.js';

function appWithRequestId() {
  const app = express();
  app.use(requestId());
  app.get('/', (req, res) => {
    res.json({ requestId: req.get('x-request-id') });
  });
  return app;
}

describe('requestId', () => {
  test('keeps a safe incoming id so one trace spans every service', async () => {
    // Act
    const response = await request(appWithRequestId()).get('/').set('x-request-id', 'trace-42');

    // Assert
    expect(response.headers['x-request-id']).toBe('trace-42');
    expect(response.body).toEqual({ requestId: 'trace-42' });
  });

  test('replaces an unsafe incoming id so a caller cannot inject log lines', async () => {
    // Act
    const response = await request(appWithRequestId())
      .get('/')
      .set('x-request-id', 'bad id with spaces');

    // Assert
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });
});
