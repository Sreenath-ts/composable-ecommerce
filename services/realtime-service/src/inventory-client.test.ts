import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookupStock } from './inventory-client.js';

const BASE_URL = 'http://inventory.test';

function stubFetch(implementation: () => Promise<Response>): void {
  vi.stubGlobal('fetch', vi.fn(implementation));
}

describe('lookupStock', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the available count from the inventory envelope', async () => {
    stubFetch(() =>
      Promise.resolve(
        Response.json({
          success: true,
          data: { sku: 'SKU-1', onHand: 5, reserved: 2, available: 3 },
          error: null,
        }),
      ),
    );

    await expect(lookupStock(BASE_URL, 'SKU-1')).resolves.toEqual({
      status: 'found',
      snapshot: { sku: 'SKU-1', available: 3 },
    });
  });

  it('reports a 404 as unknown rather than failed', async () => {
    stubFetch(() => Promise.resolve(new Response(null, { status: 404 })));

    await expect(lookupStock(BASE_URL, 'NOPE')).resolves.toEqual({ status: 'unknown' });
  });

  it('reports a server error as failed so the browser knows the value is stale', async () => {
    stubFetch(() => Promise.resolve(new Response(null, { status: 500 })));

    await expect(lookupStock(BASE_URL, 'SKU-1')).resolves.toEqual({ status: 'failed' });
  });

  it('reports a network error as failed instead of throwing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    stubFetch(() => Promise.reject(new TypeError('fetch failed')));

    await expect(lookupStock(BASE_URL, 'SKU-1')).resolves.toEqual({ status: 'failed' });
    vi.restoreAllMocks();
  });
});
