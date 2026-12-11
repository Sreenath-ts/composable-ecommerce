import type { ApiEnvelope, VariantLookupDto, VariantPriceDto } from '@composable/shared-types';

const CATALOG_TIMEOUT_MS = 2000;

export type PriceLookup = { kind: 'found'; variants: VariantPriceDto[] } | { kind: 'failed' };

// One batch call prices the whole order. Any failure becomes a value so the caller can refuse the
// order instead of charging an unknown price.
export async function lookupPrices(baseUrl: string, skus: string[]): Promise<PriceLookup> {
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
