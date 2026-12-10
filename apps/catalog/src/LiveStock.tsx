import { useLiveStock } from '@composable/realtime-client';

interface LiveStockProps {
  sku: string;
}

export function LiveStock({ sku }: LiveStockProps) {
  const stock = useLiveStock(sku);
  if (stock === undefined) {
    return <p>Waiting for stock of {sku}...</p>;
  }
  const staleNote = stock.stale ? ' (may be stale, reconnecting)' : '';
  return (
    <p>
      {sku}: {stock.available} available{staleNote}
    </p>
  );
}
