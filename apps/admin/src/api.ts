import { createRenewingFetch, requestEnvelope, type ApiResult } from '@composable/api-client';

export type { ApiResult } from '@composable/api-client';

// Every admin call goes through the gateway, which checks the admin role. A 401 renews the session
// once through the shared client, and a failed call returns the server's own message.
const send = createRenewingFetch();

export function apiGet<T>(path: string): Promise<ApiResult<T>> {
  return requestEnvelope<T>(send, path, { method: 'GET' });
}

export function apiSend<T>(
  path: string,
  method: 'PUT' | 'POST',
  body: unknown,
): Promise<ApiResult<T>> {
  return requestEnvelope<T>(send, path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
