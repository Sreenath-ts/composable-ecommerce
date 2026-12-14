import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import type { EventWriter } from './ingest/stream-writer.js';
import { createAnalyticsRouter } from './routes/analytics.router.js';
import type { AnalyticsEventInput } from './routes/analytics.schemas.js';

const MAX_BATCH = 5;
const MAX_BODY_BYTES = 4096;
const EVENT = {
  type: 'checkout_start',
  sessionId: 's-1',
  occurredAt: '2026-01-01T10:00:00.000Z',
};

function fakeWriter(behaviour: 'ok' | 'fail' = 'ok') {
  const written: AnalyticsEventInput[] = [];
  const writer: EventWriter = {
    async write(events) {
      if (behaviour === 'fail') {
        throw new Error('redis down');
      }
      written.push(...events);
      return events.length;
    },
  };
  return { writer, written };
}

function appWith(writer: EventWriter) {
  return createApp({
    routers: [createAnalyticsRouter(writer, MAX_BATCH)],
    maxBodyBytes: MAX_BODY_BYTES,
  });
}

describe('POST /api/analytics/events', () => {
  it('returns 202 with the accepted count and hands the events to the writer', async () => {
    const { writer, written } = fakeWriter();

    const response = await request(appWith(writer))
      .post('/api/analytics/events')
      .send({ events: [EVENT, EVENT] });

    expect(response.status).toBe(202);
    expect(response.body).toEqual({ success: true, data: { accepted: 2 }, error: null });
    expect(written).toHaveLength(2);
  });

  it('returns 400 and writes nothing when the batch is invalid', async () => {
    const { writer, written } = fakeWriter();

    const response = await request(appWith(writer))
      .post('/api/analytics/events')
      .send({ events: [{ ...EVENT, type: 'purchase' }] });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid analytics batch');
    expect(written).toHaveLength(0);
  });

  it('returns 503 when the stream write fails, so the browser keeps the batch', async () => {
    const { writer } = fakeWriter('fail');

    const response = await request(appWith(writer))
      .post('/api/analytics/events')
      .send({ events: [EVENT] });

    expect(response.status).toBe(503);
    expect(response.body.error).toBe('Analytics unavailable');
  });

  it('returns 413 for a body over the size limit', async () => {
    const { writer } = fakeWriter();
    const oversized = 'x'.repeat(MAX_BODY_BYTES + 1);

    const response = await request(appWith(writer))
      .post('/api/analytics/events')
      .set('content-type', 'application/json')
      .send(`{"events":[],"pad":"${oversized}"}`);

    expect(response.status).toBe(413);
  });

  it('returns 400 for malformed JSON', async () => {
    const { writer } = fakeWriter();

    const response = await request(appWith(writer))
      .post('/api/analytics/events')
      .set('content-type', 'application/json')
      .send('{"events":');

    expect(response.status).toBe(400);
  });
});
