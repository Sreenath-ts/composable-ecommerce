export const SESSION_STORAGE_KEY = 'composable.analytics.sessionId';
export const SESSION_LAST_SEEN_KEY = 'composable.analytics.sessionLastSeen';

export interface SessionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SessionOptions {
  store: SessionStore;
  newId: () => string;
  idleMs: number;
  now: () => number;
}

export interface SessionTracker {
  currentSessionId(): string;
}

interface StoredSession {
  id: string;
  lastSeen: number;
}

// A session id must not outlive a visit: a tab left open for days would otherwise join visits
// that are far apart into one session, and the pairing model would learn false navigations.
// Every tracked event refreshes lastSeen, so an active tab never rotates.
export function createSessionTracker(options: SessionOptions): SessionTracker {
  // Used only when storage is unavailable; it keeps one id for this page load instead of one per event.
  let fallback: StoredSession | null = null;

  return {
    currentSessionId() {
      const at = options.now();
      const previous = readSession(options.store) ?? fallback;
      const continuing = previous !== null && at - previous.lastSeen <= options.idleMs;
      const session: StoredSession = continuing
        ? { id: previous.id, lastSeen: at }
        : { id: options.newId(), lastSeen: at };
      fallback = session;
      writeSession(options.store, session);
      return session.id;
    },
  };
}

function readSession(store: SessionStore): StoredSession | null {
  try {
    const id = store.getItem(SESSION_STORAGE_KEY);
    const lastSeen = Number(store.getItem(SESSION_LAST_SEEN_KEY));
    if (id === null || id.length === 0 || !Number.isFinite(lastSeen)) {
      return null;
    }
    return { id, lastSeen };
  } catch {
    return null;
  }
}

function writeSession(store: SessionStore, session: StoredSession): void {
  try {
    store.setItem(SESSION_STORAGE_KEY, session.id);
    store.setItem(SESSION_LAST_SEEN_KEY, String(session.lastSeen));
  } catch {
    // Storage can throw in private modes; the in-memory fallback still keeps the id for this page.
  }
}
