import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { track } from '@composable/analytics-client';
import type { ProductDto } from '@composable/shared-types';
import { productQueryKey } from '../product-query';
import { usePrefetchScheduler } from './PrefetchProvider';

// Reports one product_view per page mount. A page whose data was already cached by a prefetch
// is a hit: it reports prefetch_hit with its (near zero) load time. Otherwise it reports the
// network load time, which is what the prefetch metrics compare against.
export function useProductViewTracking(slug: string, product: ProductDto | undefined): void {
  const queryClient = useQueryClient();
  const scheduler = usePrefetchScheduler();
  const [startedAt] = useState(() => performance.now());
  const [cachedAtMount] = useState(
    () => queryClient.getQueryData(productQueryKey(slug)) !== undefined,
  );
  const reported = useRef(false);

  useEffect(() => {
    if (product === undefined || reported.current) {
      return;
    }
    reported.current = true;
    const loadMs = Math.round(performance.now() - startedAt);
    const hit = cachedAtMount && scheduler.wasPrefetched(slug);
    if (hit) {
      track({ type: 'prefetch_hit', slug, loadMs });
      track({ type: 'product_view', productId: product.id, slug });
      return;
    }
    track({ type: 'product_view', productId: product.id, slug, loadMs });
  }, [product, slug, startedAt, cachedAtMount, scheduler]);
}
