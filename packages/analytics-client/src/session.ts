export const SESSION_STORAGE_KEY = 'composable.analytics.sessionId';

export interface SessionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

// sessionStorage is per tab, so the id tracks one browsing session without identifying a person.
// Storage can throw in private modes; the id then lives only for this page load.
export function getSessionId(store: SessionStore, newId: () => string): string {
  try {
    const existing = store.getItem(SESSION_STORAGE_KEY);
    if (existing !== null && existing.length > 0) {
      return existing;
    }
    const created = newId();
    store.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    return newId();
  }
}
