const INVENTORY_TIMEOUT_MS = 2000;

// Inventory answers 409 when the stock cannot cover the quantity. That is a business answer, not
// an outage, so it is kept apart from a failed call.
export type StockCallOutcome = 'ok' | 'insufficient' | 'unknown' | 'failed';

export function reserveStock(baseUrl: string, sku: string, qty: number): Promise<StockCallOutcome> {
  return postQuantity(baseUrl, sku, 'reserve', qty);
}

export function releaseStock(baseUrl: string, sku: string, qty: number): Promise<StockCallOutcome> {
  return postQuantity(baseUrl, sku, 'release', qty);
}

async function postQuantity(
  baseUrl: string,
  sku: string,
  action: 'reserve' | 'release',
  qty: number,
): Promise<StockCallOutcome> {
  try {
    const response = await fetch(`${baseUrl}/api/inventory/${encodeURIComponent(sku)}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qty }),
      signal: AbortSignal.timeout(INVENTORY_TIMEOUT_MS),
    });
    if (response.status === 409) {
      return 'insufficient';
    }
    if (response.status === 404) {
      return 'unknown';
    }
    return response.ok ? 'ok' : 'failed';
  } catch {
    return 'failed';
  }
}
