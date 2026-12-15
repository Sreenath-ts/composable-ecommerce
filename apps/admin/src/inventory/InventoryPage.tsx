import { useEffect, useState } from 'react';
import { Button, Card, ErrorState, Input, LoadingRegion, Skeleton } from '@composable/ui';
import { adminSettings } from '../settings';
import { InventoryRow } from './InventoryRow';
import { PAGE_SIZE, fetchStockPage, type StockPage, type StockRow } from './inventory-api';

const SEARCH_DEBOUNCE_MS = 300;

export function InventoryPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StockPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  // Typing waits briefly before querying, so one search is one request instead of one per key.
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      void fetchStockPage(search, page).then((result) => {
        if (!active) {
          return;
        }
        setLoading(false);
        if (result.ok) {
          setData(result.data);
          setError(null);
        } else {
          setError(result.error);
        }
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, page, version]);

  const applySaved = (saved: StockRow) => {
    setData((current) =>
      current === null
        ? current
        : {
            ...current,
            items: current.items.map((item) => (item.sku === saved.sku ? saved : item)),
          },
    );
    setVersion((value) => value + 1);
  };

  const pageCount = data === null ? 1 : Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  return (
    <section aria-labelledby="inventory-heading" className="flex flex-col gap-4">
      <h2 id="inventory-heading" className="text-xl font-semibold text-ink">
        Inventory
      </h2>
      <Input
        label="Search by SKU"
        type="search"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(1);
        }}
        wrapperClassName="max-w-sm"
      />
      {error !== null && (
        <ErrorState message={error} onRetry={() => setVersion((value) => value + 1)} />
      )}
      {loading && data === null && (
        <LoadingRegion label="Loading stock">
          <Skeleton className="h-24 w-full" />
        </LoadingRegion>
      )}
      {data !== null && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[40rem]">
            <thead className="bg-canvas text-left text-sm text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  SKU
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Reserved
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Available
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Edit on-hand
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Restock
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => (
                <InventoryRow
                  key={`${row.sku}:${row.onHand}:${row.reserved}`}
                  row={row}
                  lowStockThreshold={adminSettings.lowStockThreshold}
                  onSaved={applySaved}
                />
              ))}
            </tbody>
          </table>
          {data.items.length === 0 && (
            <p className="p-4 text-sm text-muted">No SKUs match this search.</p>
          )}
        </Card>
      )}
      <nav aria-label="Inventory pages" className="flex items-center gap-3">
        <Button
          variant="secondary"
          disabled={page <= 1}
          onClick={() => setPage((value) => value - 1)}
        >
          Previous
        </Button>
        <span className="text-sm text-muted">
          Page {page} of {pageCount}
        </span>
        <Button
          variant="secondary"
          disabled={page >= pageCount}
          onClick={() => setPage((value) => value + 1)}
        >
          Next
        </Button>
      </nav>
    </section>
  );
}
