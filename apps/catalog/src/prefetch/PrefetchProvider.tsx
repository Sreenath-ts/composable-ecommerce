import { createContext, useContext, useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { track } from '@composable/analytics-client';
import { getNextProducts, getProduct } from '../catalog-api';
import { createPrefetchScheduler, type PrefetchScheduler } from './prefetch-scheduler';
import { prefetchPermission, readNetworkHints } from './prefetch-policy';
import { prefetchSettings } from './prefetch-settings';

const PrefetchContext = createContext<PrefetchScheduler | null>(null);

// requestIdleCallback is missing in Safari; a zero-delay timeout is the closest stand-in there.
function requestIdle(callback: () => void): void {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(callback);
    return;
  }
  window.setTimeout(callback, 0);
}

export function CatalogProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  const [scheduler] = useState(() =>
    createPrefetchScheduler({
      queryClient,
      settings: prefetchSettings,
      permission: prefetchPermission(readNetworkHints(navigator)),
      fetchProduct: getProduct,
      fetchNext: getNextProducts,
      requestIdle,
      track,
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PrefetchContext.Provider value={scheduler}>{children}</PrefetchContext.Provider>
    </QueryClientProvider>
  );
}

export function usePrefetchScheduler(): PrefetchScheduler {
  const scheduler = useContext(PrefetchContext);
  if (scheduler === null) {
    throw new Error('usePrefetchScheduler must be used inside CatalogProviders');
  }
  return scheduler;
}
