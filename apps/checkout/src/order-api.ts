import type {
  ApiEnvelope,
  CreateOrderResponse,
  OrderDto,
  VerifyPaymentBody,
  VerifyPaymentResult,
} from '@composable/shared-types';

// Relative URLs: the dev server and production proxy send /api to the gateway on the page's origin.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const body = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !body.success || body.data === null) {
    throw new Error(body.error ?? `Request failed with status ${response.status}`);
  }
  return body.data;
}

export function createOrder(): Promise<CreateOrderResponse> {
  return request<CreateOrderResponse>('/api/orders', { method: 'POST', body: '{}' });
}

export function verifyPayment(body: VerifyPaymentBody): Promise<VerifyPaymentResult> {
  return request<VerifyPaymentResult>('/api/orders/verify', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchOrder(orderId: string): Promise<OrderDto> {
  return request<OrderDto>(`/api/orders/${encodeURIComponent(orderId)}`);
}
