import { describe, expect, it } from 'vitest';
import { CART_MAX_QTY_PER_LINE } from '@composable/shared-types';
import { countItems, qtyOf, setGuestQty } from './cart-lines.js';

describe('guest cart lines', () => {
  it('sets a quantity and removes the line at zero', () => {
    const lines = setGuestQty([{ sku: 'SKU-A', qty: 1 }], 'SKU-A', 0);

    expect(lines).toEqual([]);
  });

  it('caps a quantity at the per-line limit', () => {
    const lines = setGuestQty([], 'SKU-A', CART_MAX_QTY_PER_LINE + 50);

    expect(qtyOf(lines, 'SKU-A')).toBe(CART_MAX_QTY_PER_LINE);
  });

  it('counts items across lines', () => {
    expect(
      countItems([
        { sku: 'SKU-A', qty: 2 },
        { sku: 'SKU-B', qty: 3 },
      ]),
    ).toBe(5);
  });
});
