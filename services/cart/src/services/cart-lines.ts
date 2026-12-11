import { CART_MAX_QTY_PER_LINE, type CartLine } from '@composable/shared-types';

// Sets one SKU's quantity. Zero removes the line, so the stored cart never holds a zero row.
export function withQuantity(lines: CartLine[], sku: string, qty: number): CartLine[] {
  const others = lines.filter((line) => line.sku !== sku);
  return qty === 0 ? others : [...others, { sku, qty }];
}

// Guest lines add onto what the user already has; the per-line cap still applies.
export function addLines(current: CartLine[], incoming: CartLine[]): CartLine[] {
  const totals = new Map<string, number>();
  for (const line of [...current, ...incoming]) {
    totals.set(line.sku, (totals.get(line.sku) ?? 0) + line.qty);
  }
  return [...totals].map(([sku, qty]) => ({
    sku,
    qty: Math.min(qty, CART_MAX_QTY_PER_LINE),
  }));
}
