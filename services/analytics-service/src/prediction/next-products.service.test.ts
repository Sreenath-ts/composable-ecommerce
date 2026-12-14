import { describe, expect, it, vi } from 'vitest';
import type { CatalogClient, CatalogProductRef } from '../catalog/catalog-client.js';
import type { NextProductEntry, NextProductsStore } from './next-products.store.js';
import { createPredictionService, rankBestsellers } from './next-products.service.js';

const LOOKBACK_MS = 14 * 86_400_000;

const PRODUCTS: Record<string, CatalogProductRef> = {
  'tee-a': { id: 'A', slug: 'tee-a', category: 'apparel' },
  'tee-b': { id: 'B', slug: 'tee-b', category: 'apparel' },
  'tee-c': { id: 'C', slug: 'tee-c', category: 'apparel' },
  'tee-d': { id: 'D', slug: 'tee-d', category: 'apparel' },
  'phone-x': { id: 'X', slug: 'phone-x', category: 'electronics' },
};

function fakeCatalog(): CatalogClient {
  return {
    async findBySlug(slug) {
      return PRODUCTS[slug] ?? null;
    },
    async listCategory(category) {
      return Object.values(PRODUCTS).filter((product) => product.category === category);
    },
  };
}

function fakeStore(options: {
  next?: Record<string, NextProductEntry[]>;
  views?: { productId: string; slug: string; views: number }[];
}): NextProductsStore {
  return {
    rebuild: vi.fn(async () => 0),
    async findNext(productId) {
      return options.next?.[productId] ?? null;
    },
    async countViews() {
      return options.views ?? [];
    },
  };
}

function service(store: NextProductsStore, catalog: CatalogClient, cacheTtlMs = 0) {
  return createPredictionService({
    store,
    catalog,
    perProduct: 3,
    lookbackMs: LOOKBACK_MS,
    cacheTtlMs,
    now: () => 1_000,
  });
}

describe('next-products service', () => {
  it('returns the learned pairs when the product has pairing history', async () => {
    const store = fakeStore({
      next: { A: [{ productId: 'B', slug: 'tee-b', p: 0.6 }] },
    });

    const answer = await service(store, fakeCatalog()).nextFor('tee-a');

    expect(answer).toEqual([{ slug: 'tee-b', p: 0.6 }]);
  });

  it('falls back to the most-viewed products in the same category when there is no history', async () => {
    const store = fakeStore({
      views: [
        { productId: 'B', slug: 'tee-b', views: 6 },
        { productId: 'C', slug: 'tee-c', views: 2 },
        { productId: 'X', slug: 'phone-x', views: 50 },
      ],
    });

    const answer = await service(store, fakeCatalog()).nextFor('tee-a');

    // X has the most views overall but is in another category; D has none, so it is not suggested.
    expect(answer).toEqual([
      { slug: 'tee-b', p: 6 / 8 },
      { slug: 'tee-c', p: 2 / 8 },
    ]);
  });

  it('returns null for a slug the catalog does not know', async () => {
    const answer = await service(fakeStore({}), fakeCatalog()).nextFor('missing');

    expect(answer).toBeNull();
  });

  it('serves repeat requests for the same slug from the cache within its TTL', async () => {
    const store = fakeStore({ next: { A: [{ productId: 'B', slug: 'tee-b', p: 1 }] } });
    const findNext = vi.spyOn(store, 'findNext');
    const predictions = service(store, fakeCatalog(), 60_000);

    await predictions.nextFor('tee-a');
    await predictions.nextFor('tee-a');

    expect(findNext).toHaveBeenCalledTimes(1);
  });
});

describe('rankBestsellers', () => {
  const pool = Object.values(PRODUCTS).filter((product) => product.category === 'apparel');

  it('returns an empty list when nobody has viewed the category', () => {
    expect(rankBestsellers(pool, [], 3)).toEqual([]);
  });

  it('gives each product its share of the whole pool, not of the top N', () => {
    const views = [
      { productId: 'A', slug: 'tee-a', views: 1 },
      { productId: 'B', slug: 'tee-b', views: 2 },
      { productId: 'C', slug: 'tee-c', views: 3 },
      { productId: 'D', slug: 'tee-d', views: 4 },
    ];

    const ranked = rankBestsellers(pool, views, 2);

    expect(ranked.map((entry) => entry.slug)).toEqual(['tee-d', 'tee-c']);
    expect(ranked[0]?.p).toBeCloseTo(4 / 10);
  });
});
