import type { CartLine } from '@composable/shared-types';
import { describe, expect, it } from 'vitest';
import { removePurchased } from './cart-lines.js';

describe('removePurchased', () => {
  it('subtracts bought units from the matching line only', () => {
    const lines: CartLine[] = [
      { sku: 'SKU-TEE', qty: 3 },
      { sku: 'SKU-MUG', qty: 2 },
    ];

    expect(removePurchased(lines, [{ sku: 'SKU-TEE', qty: 2 }])).toEqual([
      { sku: 'SKU-TEE', qty: 1 },
      { sku: 'SKU-MUG', qty: 2 },
    ]);
  });

  it('removes a line when the bought quantity equals the cart quantity', () => {
    expect(removePurchased([{ sku: 'SKU-TEE', qty: 2 }], [{ sku: 'SKU-TEE', qty: 2 }])).toEqual([]);
  });

  it('leaves the cart unchanged when the order has no matching SKU', () => {
    const lines: CartLine[] = [{ sku: 'SKU-TEE', qty: 1 }];

    expect(removePurchased(lines, [{ sku: 'SKU-OTHER', qty: 1 }])).toEqual(lines);
  });
});
