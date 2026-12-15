import { describe, expect, it } from 'vitest';
import { dailyTrend, topPredictions } from './prefetch-trends.js';

describe('dailyTrend', () => {
  it('buckets prefetches by the day they were issued and counts hits anywhere in the window', () => {
    const points = dailyTrend(
      [
        { day: '2026-06-02', sessionId: 's1', slug: 'tee-b' },
        { day: '2026-06-02', sessionId: 's2', slug: 'tee-c' },
        { day: '2026-06-03', sessionId: 's1', slug: 'tee-d' },
      ],
      // s1 read tee-b on a later day: the hit still counts for the day it was issued.
      [{ sessionId: 's1', slug: 'tee-b' }],
    );

    expect(points).toEqual([
      { day: '2026-06-02', prefetchesIssued: 2, prefetchHits: 1, hitRate: 0.5 },
      { day: '2026-06-03', prefetchesIssued: 1, prefetchHits: 0, hitRate: 0 },
    ]);
  });

  it('returns no points when nothing was issued', () => {
    expect(dailyTrend([], [])).toEqual([]);
  });
});

describe('topPredictions', () => {
  const pairs = [
    {
      productId: 'A',
      slug: 'tee-a',
      total: 4,
      nexts: [{ productId: 'B', slug: 'tee-b', count: 3 }],
    },
    {
      productId: 'B',
      slug: 'tee-b',
      total: 5,
      nexts: [{ productId: 'A', slug: 'tee-a', count: 1 }],
    },
  ];

  it('ranks each product by its most common next product, with follow rate and prefetch count', () => {
    const rows = topPredictions(pairs, [{ slug: 'tee-b', count: 2 }]);

    expect(rows).toEqual([
      {
        fromSlug: 'tee-a',
        predictedSlug: 'tee-b',
        navigations: 3,
        fromViews: 4,
        followRate: 0.75,
        prefetchesIssued: 2,
      },
      {
        fromSlug: 'tee-b',
        predictedSlug: 'tee-a',
        navigations: 1,
        fromViews: 5,
        followRate: 0.2,
        prefetchesIssued: 0,
      },
    ]);
  });

  it('skips products with no recorded next move', () => {
    const rows = topPredictions([{ productId: 'C', slug: 'tee-c', total: 0, nexts: [] }], []);

    expect(rows).toEqual([]);
  });
});
