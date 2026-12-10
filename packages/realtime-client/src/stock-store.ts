import type { StockSnapshot } from '@composable/shared-types';

export interface StockState {
  readonly available: number;
  // True when the last resync failed, so the value may be older than the page shows.
  readonly stale: boolean;
  // Bumped on every write. A resync that started before a newer write must not overwrite it.
  readonly version: number;
}

const states = new Map<string, StockState>();
const listeners = new Set<() => void>();

export function readStock(sku: string): StockState | undefined {
  return states.get(sku);
}

export function subscribeStock(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function applyStockUpdate(sku: string, available: number): void {
  write(sku, { available, stale: false, version: versionOf(sku) + 1 });
}

export function captureVersions(skus: string[]): Map<string, number> {
  return new Map(skus.map((sku) => [sku, versionOf(sku)]));
}

export function applySnapshot(stock: StockSnapshot[], versions: Map<string, number>): void {
  for (const { sku, available } of stock) {
    if (versionOf(sku) === versions.get(sku)) {
      applyStockUpdate(sku, available);
    }
  }
}

// A SKU written after the capture already holds a fresher value, so it must not be flagged stale.
export function markStale(skus: string[], versions: Map<string, number>): void {
  for (const sku of skus) {
    const current = states.get(sku);
    if (current !== undefined && versionOf(sku) === versions.get(sku)) {
      write(sku, { ...current, stale: true });
    }
  }
}

function versionOf(sku: string): number {
  return states.get(sku)?.version ?? 0;
}

function write(sku: string, state: StockState): void {
  states.set(sku, state);
  for (const listener of listeners) {
    listener();
  }
}
