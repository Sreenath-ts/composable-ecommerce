import type { ApiEnvelope, CartLine, CartViewDto } from '@composable/shared-types';
import type { CartApi } from './types.js';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

// Relative URLs: the shell and every remote dev server proxy /api to the gateway on their own origin.
export function createCartApi(fetchImpl: typeof fetch = fetch): CartApi {
  // The access cookie lasts 15 minutes, so a long-idle tab can hit a 401 mid-session.
  async function renewAccess(): Promise<boolean> {
    const refreshed = await fetchImpl('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    return refreshed.ok;
  }

  async function request<T>(path: string, init?: RequestInit, retried = false): Promise<T> {
    const response = await fetchImpl(path, {
      credentials: 'include',
      headers: JSON_HEADERS,
      ...init,
    });
    if (response.status === 401 && !retried && (await renewAccess())) {
      return request<T>(path, init, true);
    }
    const body = (await response.json()) as ApiEnvelope<T>;
    if (!response.ok || !body.success || body.data === null) {
      throw new Error(body.error ?? `Request failed with status ${response.status}`);
    }
    return body.data;
  }

  async function hasSession(): Promise<boolean> {
    return (await fetchImpl('/api/auth/me', { credentials: 'include' })).ok;
  }

  return {
    // An expired access cookie is not a sign-out: the refresh cookie can renew it once.
    async isSignedIn() {
      if (await hasSession()) {
        return true;
      }
      return (await renewAccess()) && (await hasSession());
    },

    async signIn(email, password) {
      await request<unknown>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    },

    async signOut() {
      // Logout answers with a null body, so it skips the envelope check; a failed call still clears local state.
      await fetchImpl('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(
        () => undefined,
      );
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
