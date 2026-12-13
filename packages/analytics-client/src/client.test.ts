import type { AnalyticsEvent } from '@composable/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnalyticsClient, type AnalyticsClientOptions } from './client.js';

const ENDPOINT = '/api/analytics/events';
const FLUSH_INTERVAL_MS = 5000;
const RETRY_BACKOFF_MS = 10_000;

function event(index: number): AnalyticsEvent {
  return {
    type: 'page_view',
    sessionId: 's-1',
    occurredAt: '2026-01-01T10:00:00.000Z',
    path: `/page-${index}`,
  };
}

function sentPaths(fetchMock: { mock: { calls: unknown[][] } }, call: number): string[] {
  const init = fetchMock.mock.calls[call]?.[1] as { body: string };
  const body = JSON.parse(init.body) as { events: AnalyticsEvent[] };
  return body.events.map((item) => (item.type === 'page_view' ? item.path : item.type));
}

function setup(overrides: Partial<AnalyticsClientOptions> = {}) {
  const fetchImpl = vi.fn(async () => ({ status: 202 }));
  const beacon = vi.fn(() => true);
  const client = createAnalyticsClient({
    endpoint: ENDPOINT,
    batchSize: 3,
    flushIntervalMs: FLUSH_INTERVAL_MS,
    maxBuffered: 100,
    retryBackoffMs: RETRY_BACKOFF_MS,
    fetchImpl,
    beacon,
    ...overrides,
  });
  return { client, fetchImpl, beacon };
}

describe('outage behaviour', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts only one request while the server is down, however many events arrive', async () => {
    const { client, fetchImpl } = setup({ batchSize: 2 });
    fetchImpl.mockResolvedValue({ status: 503 });

    for (let index = 1; index <= 20; index += 1) {
      client.track(event(index));
    }
    await vi.advanceTimersByTimeAsync(0);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    client.dispose();
  });

  it('pauses automatic flushes for the backoff after a retryable failure', async () => {
    const { client, fetchImpl } = setup({ batchSize: 10 });
    fetchImpl.mockResolvedValueOnce({ status: 503 }).mockResolvedValue({ status: 202 });

    client.track(event(1));
    await client.flush();
    await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(RETRY_BACKOFF_MS);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sentPaths(fetchImpl, 1)).toEqual(['/page-1']);
    client.dispose();
  });

  it('still sends on a manual flush during the backoff', async () => {
    const { client, fetchImpl } = setup({ batchSize: 10 });
    fetchImpl.mockResolvedValueOnce({ status: 503 }).mockResolvedValue({ status: 202 });

    client.track(event(1));
    await client.flush();
    await client.flush();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    client.dispose();
  });
});

describe('createAnalyticsClient', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends a batch as soon as the batch size is reached', async () => {
    const { client, fetchImpl } = setup();

    client.track(event(1));
    client.track(event(2));
    expect(fetchImpl).not.toHaveBeenCalled();

    client.track(event(3));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sentPaths(fetchImpl, 0)).toEqual(['/page-1', '/page-2', '/page-3']);
    client.dispose();
  });

  it('sends whatever is buffered when the flush interval elapses', async () => {
    const { client, fetchImpl } = setup();

    client.track(event(1));
    await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(sentPaths(fetchImpl, 0)).toEqual(['/page-1']);
    client.dispose();
  });

  it('sends each event once: a 202 clears the batch', async () => {
    const { client, fetchImpl } = setup();

    client.track(event(1));
    await client.flush();
    await client.flush();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    client.dispose();
  });

  it('keeps the batch and sends it first again after a 500', async () => {
    const { client, fetchImpl } = setup();
    fetchImpl.mockResolvedValueOnce({ status: 500 }).mockResolvedValueOnce({ status: 202 });

    client.track(event(1));
    client.track(event(2));
    await client.flush();
    client.track(event(3));
    await client.flush();

    expect(sentPaths(fetchImpl, 1)).toEqual(['/page-1', '/page-2', '/page-3']);
    client.dispose();
  });

  it('keeps the batch after a network error', async () => {
    const { client, fetchImpl } = setup();
    fetchImpl
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce({ status: 202 });

    client.track(event(1));
    await client.flush();
    await client.flush();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sentPaths(fetchImpl, 1)).toEqual(['/page-1']);
    client.dispose();
  });

  it('retries on 429 because the gateway is only rate limiting', async () => {
    const { client, fetchImpl } = setup();
    fetchImpl.mockResolvedValueOnce({ status: 429 }).mockResolvedValueOnce({ status: 202 });

    client.track(event(1));
    await client.flush();
    await client.flush();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    client.dispose();
  });

  it('drops a batch the server rejects with 400, since a retry would fail the same way', async () => {
    const { client, fetchImpl } = setup();
    fetchImpl.mockResolvedValueOnce({ status: 400 });

    client.track(event(1));
    await client.flush();
    await client.flush();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    client.dispose();
  });

  it('drops the oldest events once the buffer is full', async () => {
    const { client, fetchImpl } = setup({ batchSize: 10, maxBuffered: 3 });

    for (let index = 1; index <= 5; index += 1) {
      client.track(event(index));
    }
    await client.flush();

    expect(sentPaths(fetchImpl, 0)).toEqual(['/page-3', '/page-4', '/page-5']);
    client.dispose();
  });

  it('sends on page hide with sendBeacon and clears the buffer', () => {
    const { client, beacon } = setup({ batchSize: 10 });

    client.track(event(1));
    client.track(event(2));
    client.flushOnHide();

    expect(beacon).toHaveBeenCalledTimes(1);
    client.flushOnHide();
    expect(beacon).toHaveBeenCalledTimes(1);
    client.dispose();
  });

  it('keeps events when sendBeacon refuses the payload, for the next attempt', () => {
    const { client, beacon } = setup({ batchSize: 10 });
    beacon.mockReturnValueOnce(false).mockReturnValueOnce(true);

    client.track(event(1));
    client.flushOnHide();
    client.flushOnHide();

    expect(beacon).toHaveBeenCalledTimes(2);
    client.dispose();
  });

  it('stops the interval after dispose', async () => {
    const { client, fetchImpl } = setup();

    client.track(event(1));
    client.dispose();
    await vi.advanceTimersByTimeAsync(FLUSH_INTERVAL_MS * 3);

    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
