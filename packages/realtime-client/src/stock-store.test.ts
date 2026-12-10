import { describe, expect, it } from 'vitest';
import {
  applySnapshot,
  applyStockUpdate,
  captureVersions,
  markStale,
  readStock,
} from './stock-store.js';

describe('stock store', () => {
  it('keeps a newer live update when an older resync answer arrives', () => {
    applyStockUpdate('SKU-RACE', 5);
    const versions = captureVersions(['SKU-RACE']);
    applyStockUpdate('SKU-RACE', 2);

    applySnapshot([{ sku: 'SKU-RACE', available: 5 }], versions);

    expect(readStock('SKU-RACE')?.available).toBe(2);
  });

  it('applies a resync answer when nothing changed while it was in flight', () => {
    applyStockUpdate('SKU-QUIET', 9);
    const versions = captureVersions(['SKU-QUIET']);

    applySnapshot([{ sku: 'SKU-QUIET', available: 4 }], versions);

    expect(readStock('SKU-QUIET')).toMatchObject({ available: 4, stale: false });
  });

  it('marks a known value stale without changing it', () => {
    applyStockUpdate('SKU-STALE', 3);
    const versions = captureVersions(['SKU-STALE', 'SKU-NEVER-SEEN']);

    markStale(['SKU-STALE', 'SKU-NEVER-SEEN'], versions);

    expect(readStock('SKU-STALE')).toMatchObject({ available: 3, stale: true });
    expect(readStock('SKU-NEVER-SEEN')).toBeUndefined();
  });

  it('does not mark stale a SKU that got a live write while the resync was in flight', () => {
    applyStockUpdate('SKU-FRESH', 5);
    const versions = captureVersions(['SKU-FRESH']);
    applyStockUpdate('SKU-FRESH', 2);

    markStale(['SKU-FRESH'], versions);

    expect(readStock('SKU-FRESH')).toMatchObject({ available: 2, stale: false });
  });
});
