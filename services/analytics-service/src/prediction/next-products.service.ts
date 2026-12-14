import type { NextProductDto } from '@composable/shared-types';
import type { CatalogClient, CatalogProductRef } from '../catalog/catalog-client.js';
import { createTtlCache, type TtlCache } from '../cache/ttl-cache.js';
import type {
  NextProductEntry,
  NextProductsStore,
  ProductViewCount,
} from './next-products.store.js';

export interface PredictionServiceOptions {
  store: NextProductsStore;
  catalog: CatalogClient;
  perProduct: number;
  lookbackMs: number;
  cacheTtlMs: number;
  now?: () => number;
}

export interface PredictionService {
  // Null when the catalog does not know the slug, so the route can answer 404.
  nextFor(slug: string): Promise<NextProductDto[] | null>;
}

export function createPredictionService(options: PredictionServiceOptions): PredictionService {
  const now = options.now ?? Date.now;
  const cache: TtlCache<NextProductDto[]> = createTtlCache(options.cacheTtlMs, now);

  return {
    async nextFor(slug) {
      const cached = cache.get(slug);
      if (cached !== undefined) {
        return cached;
      }

      const product = await options.catalog.findBySlug(slug);
      if (product === null) {
        return null;
      }

      const learned = await options.store.findNext(product.id);
      const answer =
        learned !== null && learned.length > 0
          ? learned.map(toDto)
          : await bestsellersInCategory(product, options, now());
      cache.set(slug, answer);
      return answer;
    },
  };
}

// A product with no pairing history still needs suggestions, so it gets the most-viewed products
// in its own category. Their p is the share of category views, not a conditional probability.
async function bestsellersInCategory(
  product: CatalogProductRef,
  options: PredictionServiceOptions,
  current: number,
): Promise<NextProductDto[]> {
  const pool = (await options.catalog.listCategory(product.category)).filter(
    (candidate) => candidate.id !== product.id,
  );
  const views = await options.store.countViews(new Date(current - options.lookbackMs));
  return rankBestsellers(pool, views, options.perProduct);
}

export function rankBestsellers(
  pool: readonly CatalogProductRef[],
  views: readonly ProductViewCount[],
  perProduct: number,
): NextProductDto[] {
  const viewsById = new Map(views.map((row) => [row.productId, row.views] as const));
  const poolTotal = pool.reduce((sum, product) => sum + (viewsById.get(product.id) ?? 0), 0);
  if (poolTotal === 0) {
    return [];
  }

  return pool
    .map((product) => ({ slug: product.slug, views: viewsById.get(product.id) ?? 0 }))
    .filter((entry) => entry.views > 0)
    .sort((a, b) => b.views - a.views || a.slug.localeCompare(b.slug))
    .slice(0, perProduct)
    .map((entry) => ({ slug: entry.slug, p: entry.views / poolTotal }));
}

function toDto(entry: NextProductEntry): NextProductDto {
  return { slug: entry.slug, p: entry.p };
}
