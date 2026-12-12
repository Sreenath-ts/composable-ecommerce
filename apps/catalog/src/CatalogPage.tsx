import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { buttonClasses, EmptyState, ErrorState, LoadingRegion, Skeleton } from '@composable/ui';
import { listProducts } from './catalog-api';
import { FilterBar } from './FilterBar';
import { ProductCard } from './ProductCard';
import { Pagination } from './Pagination';
import {
  FIRST_PAGE_MARKER,
  filtersToQuery,
  readFilters,
  readTrail,
  toApiParams,
} from './catalog-params';
import { useRemoteData } from './use-remote-data';

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = useMemo(() => readFilters(searchParams), [searchParams]);
  const trail = readTrail(searchParams);
  const cursor = searchParams.get('cursor');
  const apiParams = toApiParams(searchParams);
  const { state, retry } = useRemoteData(searchParams.toString(), () => listProducts(apiParams));

  function applyFilters(next: typeof filters) {
    // A new filter means a new result set, so the page trail starts over.
    setSearchParams(filtersToQuery(next, [], null));
  }

  function goNext(nextCursor: string) {
    setSearchParams(filtersToQuery(filters, [...trail, cursor ?? FIRST_PAGE_MARKER], nextCursor));
  }

  function goPrevious() {
    const previous = trail.at(-1) ?? FIRST_PAGE_MARKER;
    const previousCursor = previous === FIRST_PAGE_MARKER ? null : previous;
    setSearchParams(filtersToQuery(filters, trail.slice(0, -1), previousCursor));
  }

  return (
    <section aria-labelledby="catalog-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 id="catalog-heading" className="text-2xl font-bold text-ink">
          Catalog
        </h2>
        <p className="text-sm text-muted">Browse apparel, electronics and grocery.</p>
      </div>
      <FilterBar filters={filters} onApply={applyFilters} />

      {state.status === 'loading' && (
        <LoadingRegion label="Loading products">
          <ProductGridSkeleton />
        </LoadingRegion>
      )}

      {state.status === 'error' && <ErrorState message={state.message} onRetry={retry} />}

      {state.status === 'ready' && state.value.items.length === 0 && (
        <EmptyState
          title="No products match these filters"
          description="Try a different keyword, category or price range."
          action={
            <button
              type="button"
              onClick={() => applyFilters({ q: '', category: '', minRupees: '', maxRupees: '' })}
              className={buttonClasses('secondary')}
            >
              Clear filters
            </button>
          }
        />
      )}

      {state.status === 'ready' && state.value.items.length > 0 && (
        <>
          <ul aria-label="Products" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {state.value.items.map((product) => (
              <li key={product.id}>
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
          <Pagination
            hasPrevious={trail.length > 0}
            nextCursor={state.value.nextCursor}
            onPrevious={goPrevious}
            onNext={goNext}
          />
        </>
      )}
    </section>
  );
}

function ProductGridSkeleton() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }, (_, index) => (
        <li key={index}>
          <Skeleton className="h-56 w-full" />
        </li>
      ))}
    </ul>
  );
}
