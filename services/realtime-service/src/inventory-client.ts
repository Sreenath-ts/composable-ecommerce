import { getLogger } from '@composable/logger';
import type { StockSnapshot } from '@composable/shared-types';
import { z } from 'zod';

// A slow inventory service must not hold a browser's resync ack open; the client can ask again.
const INVENTORY_TIMEOUT_MS = 2000;

const stockEnvelopeSchema = z.object({
  success: z.literal(true),
  data: z.object({ sku: z.string(), available: z.number().int() }),
});

export type StockLookup =
  { status: 'found'; snapshot: StockSnapshot } | { status: 'unknown' } | { status: 'failed' };

// Reads the internal inventory route. A 404 means the SKU does not exist; any other failure is
// reported as failed so the caller can tell the browser the value is stale.
export async function lookupStock(baseUrl: string, sku: string): Promise<StockLookup> {
  try {
    const response = await fetch(`${baseUrl}/api/inventory/${encodeURIComponent(sku)}`, {
      signal: AbortSignal.timeout(INVENTORY_TIMEOUT_MS),
    });
    if (response.status === 404) {
      return { status: 'unknown' };
    }
    if (!response.ok) {
      return { status: 'failed' };
    }
    const parsed = stockEnvelopeSchema.safeParse(await response.json());
    if (!parsed.success) {
      getLogger().error(`inventory returned an unexpected body for ${sku}`);
      return { status: 'failed' };
    }
    const { sku: foundSku, available } = parsed.data.data;
    return { status: 'found', snapshot: { sku: foundSku, available } };
  } catch (error) {
    getLogger().error(`stock lookup for ${sku} failed`, { error });
    return { status: 'failed' };
  }
}
