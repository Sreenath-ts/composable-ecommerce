import { useState, type FormEvent } from 'react';
import { Button, Input } from '@composable/ui';
import { restockSku, setOnHand, type StockRow } from './inventory-api';

interface InventoryRowProps {
  row: StockRow;
  lowStockThreshold: number;
  onSaved: (row: StockRow) => void;
}

// The parent keys this row by SKU and on-hand, so a saved value remounts the row with fresh inputs.
export function InventoryRow({ row, lowStockThreshold, onSaved }: InventoryRowProps) {
  const [onHandInput, setOnHandInput] = useState(String(row.onHand));
  const [restockInput, setRestockInput] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isLow = row.available < lowStockThreshold;

  const submitOnHand = async (event: FormEvent) => {
    event.preventDefault();
    await runChange(() => setOnHand(row.sku, Number(onHandInput)));
  };

  const submitRestock = async (event: FormEvent) => {
    event.preventDefault();
    await runChange(() => restockSku(row.sku, Number(restockInput)));
  };

  const runChange = async (
    change: () => Promise<{ ok: true; data: StockRow } | { ok: false; error: string }>,
  ) => {
    setBusy(true);
    setError(null);
    const result = await change();
    setBusy(false);
    if (result.ok) {
      onSaved(result.data);
    } else {
      setError(result.error);
    }
  };

  return (
    <tr className="border-t border-line align-top">
      <th scope="row" className="px-3 py-3 text-left font-mono text-sm text-ink">
        {row.sku}
        {isLow && (
          <span className="ml-2 rounded-control bg-warning-100 px-2 py-0.5 text-xs text-warning-800">
            Low
          </span>
        )}
      </th>
      <td className="px-3 py-3 text-sm text-ink">{row.reserved}</td>
      <td className="px-3 py-3 text-sm text-ink">{row.available}</td>
      <td className="px-3 py-3">
        <form onSubmit={submitOnHand} className="flex items-end gap-2">
          <Input
            label={`On hand for ${row.sku}`}
            hideLabel
            type="number"
            min={row.reserved}
            step={1}
            value={onHandInput}
            onChange={(event) => setOnHandInput(event.target.value)}
            wrapperClassName="w-24"
          />
          <Button type="submit" variant="secondary" disabled={busy}>
            Save
          </Button>
        </form>
      </td>
      <td className="px-3 py-3">
        <form onSubmit={submitRestock} className="flex items-end gap-2">
          <Input
            label={`Restock quantity for ${row.sku}`}
            hideLabel
            type="number"
            min={1}
            step={1}
            value={restockInput}
            onChange={(event) => setRestockInput(event.target.value)}
            wrapperClassName="w-24"
          />
          <Button type="submit" disabled={busy}>
            Restock
          </Button>
        </form>
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger-800">
            {error}
          </p>
        )}
      </td>
    </tr>
  );
}
