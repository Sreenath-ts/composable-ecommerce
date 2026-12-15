import type { CartLine, CartViewDto } from '@composable/shared-types';
import { createRenewingFetch, requestEnvelope, type FetchLike } from '@composable/api-client';
import type { CartApi } from './types.js';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Relative URLs: the shell and every remote dev server proxy /api to the gateway on their own origin.
export function createCartApi(fetchImpl: FetchLike = fetch): CartApi {
  // Renewal of an expired access cookie lives in the shared client, so every remote behaves the same.
  const send = createRenewingFetch(fetchImpl);

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const result = await requestEnvelope<T>(send, path, { headers: JSON_HEADERS, ...init });
    if (!result.ok) {
      throw new Error(result.error);
    }
    return result.data;
  }

  return {
    // An expired access cookie is not a sign-out: the shared client renews it before answering.
    async isSignedIn() {
      return (await send('/api/auth/me')).ok;
    },

    async signIn(email, password) {
      await request<unknown>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },

    async signOut() {
      // Logout answers with a null body, so it skips the envelope check; a failed call still clears local state.
      await send('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    },

    fetchCart() {
      return request<CartViewDto>('/api/cart');
    },

    setLine(sku, qty) {
      return request<CartViewDto>(`/api/cart/lines/${encodeURIComponent(sku)}`, {
        method: 'PUT',
        body: JSON.stringify({ qty }),
      });
    },

    mergeGuestLines(lines: CartLine[]) {
      return request<CartViewDto>('/api/cart/merge', {
        method: 'POST',
        body: JSON.stringify({ lines }),
      });
    },
  };
}
