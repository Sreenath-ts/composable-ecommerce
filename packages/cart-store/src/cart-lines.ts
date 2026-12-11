import { CART_MAX_QTY_PER_LINE, type CartLine } from '@composable/shared-types';

// Guest carts are plain lines in localStorage, so the same rules as the server apply here.
export function setGuestQty(lines: CartLine[], sku: string, qty: number): CartLine[] {
  const others = lines.filter((line) => line.sku !== sku);
  return qty <= 0 ? others : [...others, { sku, qty: Math.min(qty, CART_MAX_QTY_PER_LINE) }];
}

export function countItems(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.qty, 0);
}

export function qtyOf(lines: CartLine[], sku: string): number {
  return lines.find((line) => line.sku === sku)?.qty ?? 0;
}
