import type { QueryClient } from '@tanstack/react-query';
import type { NextProductDto, ProductDto } from '@composable/shared-types';
import type { TrackableEvent } from '@composable/analytics-client';
import { productQueryKey, productQueryOptions } from '../product-query';
import type { PrefetchPermission } from './prefetch-policy';
import type { PrefetchSettings } from './prefetch-settings';

export type PrefetchSource = 'hover' | 'idle';

export interface PrefetchSchedulerOptions {
  queryClient: QueryClient;
  settings: PrefetchSettings;
  permission: PrefetchPermission;
  fetchProduct: (slug: string) => Promise<ProductDto>;
  fetchNext: (slug: string) => Promise<NextProductDto[]>;
  requestIdle: (callback: () => void) => void;
  track: (event: TrackableEvent) => void;
}

export interface PrefetchScheduler {
  // Hover prefetches run after the card's delay; idle prefetches come from predictions.
  prefetch(slug: string, source: PrefetchSource, probability?: number): Promise<void>;
  // Looks up predictions for the page's product and queues the likely ones for idle time.
  predictFor(slug: string): Promise<void>;
  wasPrefetched(slug: string): boolean;
  // Starts a fresh per-page budget. Prefetched products stay known, so their page views still count as hits.
  resetBudget(): void;
}

// One scheduler per catalog visit. The budget is per page (see resetBudget); the cache and the
// prefetched set are shared across pages so a prefetch from an earlier page still serves a later one.
export function createPrefetchScheduler(options: PrefetchSchedulerOptions): PrefetchScheduler {
  const { queryClient, settings, permission } = options;
  const prefetched = new Set<string>();
  // Dev-mode StrictMode runs effects twice; without these, one page would prefetch and report twice.
  const pending = new Set<string>();
  const predicted = new Set<string>();
  let issued = 0;

  function allowed(source: PrefetchSource): boolean {
    return source === 'hover' ? permission.hover : permission.idle;
  }

  async function prefetch(slug: string, source: PrefetchSource, probability?: number) {
    if (!allowed(source) || issued >= settings.maxPerPage) {
      return;
    }
    if (
      pending.has(slug) ||
      prefetched.has(slug) ||
      queryClient.getQueryData(productQueryKey(slug)) !== undefined
    ) {
      return;
    }
    // Reserved before the request starts, so concurrent hovers cannot overshoot the cap.
    issued += 1;
    pending.add(slug);
    try {
      const product: ProductDto = await queryClient.fetchQuery(
        productQueryOptions(slug, options.fetchProduct),
      );
      prefetched.add(slug);
      options.track({
        type: 'prefetch_issued',
        slug,
        bytes: byteLength(product),
        ...(probability === undefined ? {} : { probability }),
      });
    } catch {
      // A failed prefetch costs nothing the visitor can see; the page fetches again when opened.
    } finally {
      pending.delete(slug);
    }
  }

  async function predictFor(slug: string) {
    if (!permission.idle || predicted.has(slug)) {
      return;
    }
    predicted.add(slug);
    let predictions: NextProductDto[];
    try {
      predictions = await options.fetchNext(slug);
    } catch {
      return;
    }
    for (const entry of predictions) {
      if (entry.p >= settings.probabilityThreshold) {
        options.requestIdle(() => {
          void prefetch(entry.slug, 'idle', entry.p);
        });
      }
    }
  }

  return {
    prefetch,
    predictFor,
    wasPrefetched: (slug) => prefetched.has(slug),
    resetBudget: () => {
      issued = 0;
    },
  };
}

// Approximates the bytes the response cost: the JSON body is close to the wire size of the product.
function byteLength(product: ProductDto): number {
  return new TextEncoder().encode(JSON.stringify(product)).length;
}
