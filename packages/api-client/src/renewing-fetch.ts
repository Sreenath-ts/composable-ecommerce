export type FetchLike = typeof fetch;

const REFRESH_PATH = '/api/auth/refresh';

// Sign-in failures are 401s too, and the auth endpoints answer their own errors, so renewing there
// would only add a pointless refresh.
const NO_RENEW_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/register',
  REFRESH_PATH,
  '/api/auth/logout',
]);

// Refresh tokens are single-use. Two refreshes sent with the same cookie look like reuse, and the
// server then revokes every session, so concurrent 401s in one tab share a single refresh.
let inFlightRefresh: Promise<boolean> | null = null;

export function renewSession(fetchImpl: FetchLike = fetch): Promise<boolean> {
  if (inFlightRefresh === null) {
    inFlightRefresh = fetchImpl(REFRESH_PATH, { method: 'POST', credentials: 'include' })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

// A 401 renews the session once and retries the same request. A second 401 is returned as is.
export function createRenewingFetch(fetchImpl: FetchLike = fetch): FetchLike {
  return async (input, init) => {
    const send = () => fetchImpl(input, { credentials: 'include', ...init });
    const response = await send();
    if (response.status !== 401 || NO_RENEW_PATHS.has(String(input))) {
      return response;
    }
    if (!(await renewSession(fetchImpl))) {
      return response;
    }
    return send();
  };
}
