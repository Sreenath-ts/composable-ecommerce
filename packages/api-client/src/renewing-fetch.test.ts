import { describe, expect, it, vi } from 'vitest';
import { createRenewingFetch, renewSession } from './renewing-fetch';

type Responder = (path: string, call: number) => Response;

// Scripted fetch: each path answers from its own responder, counting calls per path.
function scriptedFetch(responders: Record<string, Responder>) {
  const calls: Record<string, number> = {};
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    calls[path] = (calls[path] ?? 0) + 1;
    const responder = responders[path];
    if (!responder) {
      throw new Error(`unexpected request to ${path}`);
    }
    return responder(path, calls[path]);
  });
  return { fetchImpl, calls: (path: string) => calls[path] ?? 0 };
}

const json = (status: number) =>
  new Response(JSON.stringify({ success: status < 300 }), { status });

describe('createRenewingFetch', () => {
  it('renews once on a 401 and retries the same request', async () => {
    const api = scriptedFetch({
      '/api/cart': (_path, call) => (call === 1 ? json(401) : json(200)),
      '/api/auth/refresh': () => json(200),
    });
    const send = createRenewingFetch(api.fetchImpl);

    const response = await send('/api/cart');

    expect(response.status).toBe(200);
    expect(api.calls('/api/cart')).toBe(2);
    expect(api.calls('/api/auth/refresh')).toBe(1);
  });

  it('returns the original 401 when the refresh itself fails', async () => {
    const api = scriptedFetch({
      '/api/cart': () => json(401),
      '/api/auth/refresh': () => json(401),
    });

    const response = await createRenewingFetch(api.fetchImpl)('/api/cart');

    expect(response.status).toBe(401);
    expect(api.calls('/api/cart')).toBe(1);
  });

  it('does not retry a second 401, so a stuck request cannot loop', async () => {
    const api = scriptedFetch({
      '/api/inventory': () => json(401),
      '/api/auth/refresh': () => json(200),
    });

    const response = await createRenewingFetch(api.fetchImpl)('/api/inventory');

    expect(response.status).toBe(401);
    expect(api.calls('/api/inventory')).toBe(2);
    expect(api.calls('/api/auth/refresh')).toBe(1);
  });

  it('never renews on sign-in, so a wrong password does not trigger a refresh', async () => {
    const api = scriptedFetch({
      '/api/auth/login': () => json(401),
    });

    const response = await createRenewingFetch(api.fetchImpl)('/api/auth/login');

    expect(response.status).toBe(401);
    expect(api.calls('/api/auth/refresh')).toBe(0);
  });

  it('shares one refresh between concurrent 401s, because refresh tokens are single-use', async () => {
    let releaseRefresh: (response: Response) => void = () => undefined;
    const refreshGate = new Promise<Response>((resolve) => {
      releaseRefresh = resolve;
    });
    const api = scriptedFetch({
      '/api/cart': (_path, call) => (call === 1 ? json(401) : json(200)),
      '/api/orders': (_path, call) => (call <= 1 ? json(401) : json(200)),
      '/api/auth/refresh': () => json(200),
    });
    const fetchWithGate = vi.fn((input: RequestInfo | URL) => {
      if (String(input) === '/api/auth/refresh') {
        return refreshGate;
      }
      return api.fetchImpl(input);
    });
    const send = createRenewingFetch(fetchWithGate as typeof fetch);

    const pending = Promise.all([send('/api/cart'), send('/api/orders')]);
    await vi.waitFor(() => expect(api.calls('/api/auth/refresh')).toBe(0));
    releaseRefresh(json(200));
    const [cart, orders] = await pending;

    expect(cart.status).toBe(200);
    expect(orders.status).toBe(200);
    expect(
      fetchWithGate.mock.calls.filter(([input]) => String(input) === '/api/auth/refresh'),
    ).toHaveLength(1);
  });

  it('starts a fresh refresh once the previous one has settled', async () => {
    const api = scriptedFetch({ '/api/auth/refresh': () => json(200) });

    await renewSession(api.fetchImpl);
    await renewSession(api.fetchImpl);

    expect(api.calls('/api/auth/refresh')).toBe(2);
  });
});
