import type { ResyncResult } from '@composable/shared-types';
import { describe, expect, it } from 'vitest';
import { createStockResync, RETRY_BASE_MS, RETRY_MAX_MS } from './stock-resync.js';
import { readStock } from './stock-store.js';

interface Scheduled {
  run: () => void;
  delayMs: number;
  cancelled: boolean;
}

// Replies are queued per call; timers are recorded so the test decides when they fire.
function harness(replies: ResyncResult[], connected = true) {
  const requests: string[][] = [];
  const timers: Scheduled[] = [];
  let isConnected = connected;
  const stockResync = createStockResync({
    isConnected: () => isConnected,
    request: (skus, onResult) => {
      requests.push(skus);
      const reply = replies.shift();
      if (reply === undefined) {
        throw new Error('unexpected request');
      }
      onResult(reply);
    },
    schedule: (run, delayMs) => {
      const timer: Scheduled = { run, delayMs, cancelled: false };
      timers.push(timer);
      return timer;
    },
    cancel: (handle) => {
      (handle as Scheduled).cancelled = true;
    },
  });
  return {
    resync: stockResync.resync,
    requests,
    timers,
    disconnect: () => {
      isConnected = false;
    },
  };
}

function firePending(timers: Scheduled[]): void {
  const pending = timers.filter((timer) => !timer.cancelled);
  timers.length = 0;
  for (const timer of pending) {
    timer.run();
  }
}

describe('stock resync retries', () => {
  it('retries a failed SKU and shows its value once the lookup recovers', () => {
    const { resync, requests, timers } = harness([
      { ok: true, stock: [], failed: ['RETRY-A'] },
      { ok: true, stock: [{ sku: 'RETRY-A', available: 25 }], failed: [] },
    ]);

    resync(['RETRY-A']);
    expect(readStock('RETRY-A')).toBeUndefined();
    firePending(timers);

    expect(requests).toEqual([['RETRY-A'], ['RETRY-A']]);
    expect(readStock('RETRY-A')).toMatchObject({ available: 25, stale: false });
  });

  it('waits longer after each failure and stops growing at the cap', () => {
    const failing: ResyncResult = { ok: true, stock: [], failed: ['RETRY-B'] };
    const { resync, timers } = harness(Array.from({ length: 8 }, () => failing));

    resync(['RETRY-B']);
    const delays: number[] = [];
    for (let round = 0; round < 7; round += 1) {
      const next = timers.filter((timer) => !timer.cancelled);
      const first = next[0];
      if (first === undefined) {
        throw new Error('no retry was scheduled');
      }
      delays.push(first.delayMs);
      firePending(timers);
    }

    expect(delays.slice(0, 3)).toEqual([RETRY_BASE_MS, RETRY_BASE_MS * 2, RETRY_BASE_MS * 4]);
    expect(delays[delays.length - 1]).toBe(RETRY_MAX_MS);
  });

  it('does not retry while the socket is down; the reconnect resync covers it', () => {
    const { resync, timers, disconnect } = harness([{ ok: true, stock: [], failed: ['RETRY-C'] }]);

    resync(['RETRY-C']);
    disconnect();
    firePending(timers);

    expect(timers).toHaveLength(0);
  });

  it('does not retry a request the server rejected outright', () => {
    const { resync, timers } = harness([{ ok: false, error: 'Send between 0 and 200 SKUs' }]);

    resync(['RETRY-D']);

    expect(timers).toHaveLength(0);
  });

  it('a fresh resync (reconnect or new row) cancels the pending retry', () => {
    const { resync, timers } = harness([
      { ok: true, stock: [], failed: ['RETRY-E'] },
      { ok: true, stock: [{ sku: 'RETRY-E', available: 3 }], failed: [] },
    ]);

    resync(['RETRY-E']);
    resync(['RETRY-E']);

    expect(timers[0]?.cancelled).toBe(true);
    expect(readStock('RETRY-E')).toMatchObject({ available: 3 });
  });
});
