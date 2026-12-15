import { describe, expect, it } from 'vitest';
import { resolveRange } from '../routes/prediction.router.js';
import { computePrefetchMetrics, type MetricsInput } from './prefetch-metrics.js';

const FROM = new Date('2026-06-01T00:00:00.000Z');
const TO = new Date('2026-06-08T00:00:00.000Z');
const DAY_MS = 86_400_000;

function input(overrides: Partial<MetricsInput>): MetricsInput {
  return {
    from: FROM,
    to: TO,
    issued: [],
    viewed: [],
    hitKeys: [],
    hits: { count: 0, totalMs: 0 },
    daily: [],
    pairs: [],
    issuedBySlug: [],
    misses: { count: 0, totalMs: 0 },
    ...overrides,
  };
}

describe('computePrefetchMetrics', () => {
  it('counts a prefetch as wasted only when its own session never opened that product', () => {
    const metrics = computePrefetchMetrics(
      input({
        issued: [
          { sessionId: 's1', slug: 'tee-b', count: 1, bytes: 2048 },
          { sessionId: 's2', slug: 'tee-b', count: 1, bytes: 2048 },
          { sessionId: 's3', slug: 'tee-c', count: 1, bytes: 1024 },
        ],
        // s2 opened tee-b, but s1 did not: another visitor's view does not rescue s1's prefetch.
        viewed: [{ sessionId: 's2', slug: 'tee-b' }],
      }),
    );

    expect(metrics.prefetchesIssued).toBe(3);
    expect(metrics.wastedPrefetches).toBe(2);
    expect(metrics.wasteRate).toBeCloseTo(2 / 3, 2);
    expect(metrics.totalPrefetchKb).toBe(5);
    expect(metrics.wastedKb).toBe(3);
  });

  it('computes hit rate against prefetches issued and average load times for hits and misses', () => {
    const metrics = computePrefetchMetrics(
      input({
        issued: [
          { sessionId: 's1', slug: 'tee-b', count: 1, bytes: 1024 },
          { sessionId: 's2', slug: 'tee-b', count: 1, bytes: 1024 },
          { sessionId: 's3', slug: 'tee-c', count: 1, bytes: 1024 },
          { sessionId: 's4', slug: 'tee-d', count: 1, bytes: 1024 },
        ],
        hitKeys: [{ sessionId: 's1', slug: 'tee-b' }],
        hits: { count: 1, totalMs: 4 },
        misses: { count: 3, totalMs: 900 },
      }),
    );

    expect(metrics.prefetchHits).toBe(1);
    expect(metrics.hitRate).toBe(0.25);
    expect(metrics.avgHitLoadMs).toBe(4);
    expect(metrics.avgMissLoadMs).toBe(300);
  });

  it('counts a prefetch as one hit however many times its product is read from cache', () => {
    const metrics = computePrefetchMetrics(
      input({
        issued: [{ sessionId: 's1', slug: 'tee-b', count: 1, bytes: 1024 }],
        // Six cache reads of one prefetched product are six hit events but one helpful prefetch.
        hitKeys: [{ sessionId: 's1', slug: 'tee-b' }],
        hits: { count: 6, totalMs: 18 },
      }),
    );

    expect(metrics.prefetchHits).toBe(1);
    expect(metrics.hitRate).toBe(1);
    expect(metrics.avgHitLoadMs).toBe(3);
  });

  it('ignores hits whose prefetch was not issued in the window', () => {
    const metrics = computePrefetchMetrics(
      input({
        issued: [{ sessionId: 's1', slug: 'tee-b', count: 1, bytes: 1024 }],
        hitKeys: [{ sessionId: 's2', slug: 'tee-b' }],
        hits: { count: 1, totalMs: 2 },
      }),
    );

    expect(metrics.prefetchHits).toBe(0);
    expect(metrics.hitRate).toBe(0);
  });

  it('reports null rates and averages when there is nothing to divide by', () => {
    const metrics = computePrefetchMetrics(input({}));

    expect(metrics.hitRate).toBeNull();
    expect(metrics.wasteRate).toBeNull();
    expect(metrics.avgHitLoadMs).toBeNull();
    expect(metrics.avgMissLoadMs).toBeNull();
    expect(metrics.totalPrefetchKb).toBe(0);
  });

  it('echoes the requested range as ISO strings', () => {
    const metrics = computePrefetchMetrics(input({}));

    expect(metrics.from).toBe('2026-06-01T00:00:00.000Z');
    expect(metrics.to).toBe('2026-06-08T00:00:00.000Z');
  });
});

describe('resolveRange', () => {
  const current = new Date('2026-06-10T12:00:00.000Z');

  it('defaults to the last seven days when no range is given', () => {
    const range = resolveRange({}, current);

    if (range === null) {
      throw new Error('expected a default range');
    }
    expect(range.to).toEqual(current);
    expect(range.to.getTime() - range.from.getTime()).toBe(7 * DAY_MS);
  });

  it('rejects a range that ends before it starts', () => {
    const range = resolveRange(
      { from: '2026-06-05T00:00:00.000Z', to: '2026-06-01T00:00:00.000Z' },
      current,
    );

    expect(range).toBeNull();
  });

  it('rejects a range longer than the maximum window', () => {
    const range = resolveRange(
      { from: '2026-01-01T00:00:00.000Z', to: '2026-06-10T00:00:00.000Z' },
      current,
    );

    expect(range).toBeNull();
  });
});
