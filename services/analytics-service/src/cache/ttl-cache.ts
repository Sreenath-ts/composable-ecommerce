export interface TtlCache<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
}

// In-process on purpose: the answer is per instance and a cold cache only costs one catalog call.
// A zero TTL turns caching off, which tests and a clean rollout both use.
export function createTtlCache<T>(ttlMs: number, now: () => number = Date.now): TtlCache<T> {
  const entries = new Map<string, { value: T; expiresAt: number }>();

  return {
    get(key) {
      const entry = entries.get(key);
      if (entry === undefined) {
        return undefined;
      }
      if (now() >= entry.expiresAt) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      if (ttlMs <= 0) {
        return;
      }
      entries.set(key, { value, expiresAt: now() + ttlMs });
    },
  };
}
