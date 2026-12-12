import type { ApiEnvelope, OrderDto } from '@composable/shared-types';

// Relative URL: the shell's dev server and production proxy send /api to the gateway.
export async function fetchOrders(): Promise<OrderDto[]> {
  const response = await fetch('/api/orders', { credentials: 'include' });
  const body = (await response.json()) as ApiEnvelope<OrderDto[]>;
  if (!response.ok || !body.success || body.data === null) {
    throw new Error(body.error ?? 'Could not load your orders');
  }
  return body.data;
}
