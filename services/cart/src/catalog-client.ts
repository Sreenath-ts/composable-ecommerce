import type { ApiEnvelope, VariantLookupDto } from '@composable/shared-types';
import { CATALOG_TIMEOUT_MS } from './constants.js';

export type VariantsLookup =
  { kind: 'found'; variants: VariantLookupDto['variants'] } | { kind: 'failed' };

// One POST prices every SKU in the cart. Catalog is a separate service, so every failure becomes
// a value: a cart write must never save a line it could not price.
export async function lookupVariants(baseUrl: string, skus: string[]): Promise<VariantsLookup> {
  try {
    const response = await fetch(`${baseUrl}/api/catalog/variants/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skus }),
      signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    });
    if (!response.ok) {
      return { kind: 'failed' };
    }
    const body = (await response.json()) as ApiEnvelope<VariantLookupDto>;
    return body.success && body.data !== null
      ? { kind: 'found', variants: body.data.variants }
      : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}
