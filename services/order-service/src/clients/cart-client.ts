import type { ApiEnvelope, CartLine, CartViewDto } from '@composable/shared-types';

const CART_TIMEOUT_MS = 2000;

export type CartLookup =
  { kind: 'found'; lines: CartLine[] } | { kind: 'unauthorized' } | { kind: 'failed' };

// The caller's signed identity headers are forwarded unchanged, so the cart service sees the same
// user the gateway verified and no second auth scheme is needed.
export async function readCartLines(
  baseUrl: string,
  identityHeaders: Record<string, string>,
): Promise<CartLookup> {
  try {
    const response = await fetch(`${baseUrl}/api/cart`, {
      headers: identityHeaders,
      signal: AbortSignal.timeout(CART_TIMEOUT_MS),
    });
    if (response.status === 401) {
      return { kind: 'unauthorized' };
    }
    if (!response.ok) {
      return { kind: 'failed' };
    }
    const body = (await response.json()) as ApiEnvelope<CartViewDto>;
    if (!body.success || body.data === null) {
      return { kind: 'failed' };
    }
    return {
      kind: 'found',
      lines: body.data.lines.map((line) => ({ sku: line.sku, qty: line.qty })),
    };
  } catch {
    return { kind: 'failed' };
  }
}
