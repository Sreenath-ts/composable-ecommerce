import type { ResyncResult } from '@composable/shared-types';
import { applySnapshot, captureVersions, markStale } from './stock-store.js';

export const RETRY_BASE_MS = 1000;
export const RETRY_MAX_MS = 30_000;

export interface StockResyncDeps {
  isConnected: () => boolean;
  request: (skus: string[], onResult: (result: ResyncResult) => void) => void;
  schedule: (run: () => void, delayMs: number) => unknown;
  cancel: (handle: unknown) => void;
}

export interface StockResync {
  resync: (skus: string[], attempt?: number) => void;
}

// A SKU whose lookup failed (inventory down, timeout) is asked again with doubling delays, so a
// row that loaded during an outage fills in without a reload. A rejected request is not retried:
// the same bad input would fail again.
export function createStockResync(deps: StockResyncDeps): StockResync {
  const pendingRetries = new Map<string, unknown>();

  function cancelRetries(skus: string[]): void {
    for (const sku of skus) {
      const handle = pendingRetries.get(sku);
      if (handle !== undefined) {
        deps.cancel(handle);
        pendingRetries.delete(sku);
      }
    }
  }

  function scheduleRetries(skus: string[], attempt: number): void {
    for (const sku of skus) {
      const handle = deps.schedule(() => {
        pendingRetries.delete(sku);
        if (deps.isConnected()) {
          resync([sku], attempt + 1);
        }
      }, retryDelay(attempt));
      pendingRetries.set(sku, handle);
    }
  }

  function resync(skus: string[], attempt = 0): void {
    if (skus.length === 0) {
      return;
    }
    cancelRetries(skus);
    const versions = captureVersions(skus);
    deps.request(skus, (result) => {
      if (!result.ok) {
        markStale(skus, versions);
        return;
      }
      applySnapshot(result.stock, versions);
      markStale(result.failed, versions);
      scheduleRetries(result.failed, attempt);
    });
  }

  return { resync };
}

function retryDelay(attempt: number): number {
  return Math.min(RETRY_BASE_MS * 2 ** attempt, RETRY_MAX_MS);
}
