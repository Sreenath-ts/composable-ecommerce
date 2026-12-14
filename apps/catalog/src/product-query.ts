import type { ProductDto } from '@composable/shared-types';

// Product detail rarely changes; a minute of freshness keeps a prefetch useful when the visitor clicks.
export const PRODUCT_STALE_TIME_MS = 60_000;

export function productQueryKey(slug: string): readonly ['product', string] {
  return ['product', slug];
}

export function productQueryOptions(slug: string, load: (slug: string) => Promise<ProductDto>) {
  return {
    queryKey: productQueryKey(slug),
    queryFn: () => load(slug),
    staleTime: PRODUCT_STALE_TIME_MS,
  };
}
