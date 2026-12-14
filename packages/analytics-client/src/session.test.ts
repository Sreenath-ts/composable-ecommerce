import { describe, expect, it } from 'vitest';
import {
  SESSION_LAST_SEEN_KEY,
  SESSION_STORAGE_KEY,
  createSessionTracker,
  type SessionStore,
} from './session.js';

const IDLE_MS = 30 * 60_000;

function memoryStore(): SessionStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function brokenStore(): SessionStore {
  return {
    getItem: () => {
      throw new Error('storage disabled');
    },
    setItem: () => {
      throw new Error('storage disabled');
    },
  };
}

function idSource(): () => string {
  let counter = 0;
  return () => {
    counter += 1;
    return `id-${counter}`;
  };
}

function clock(start: number) {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

describe('createSessionTracker', () => {
  it('keeps the same id for events inside the idle window', () => {
    const time = clock(0);
    const tracker = createSessionTracker({
      store: memoryStore(),
      newId: idSource(),
      idleMs: IDLE_MS,
      now: time.now,
    });

    const first = tracker.currentSessionId();
    time.advance(5 * 60_000);
    const second = tracker.currentSessionId();

    expect(second).toBe(first);
  });

  it('never rotates while the tab stays active, however long it lasts', () => {
    const time = clock(0);
    const tracker = createSessionTracker({
      store: memoryStore(),
      newId: idSource(),
      idleMs: IDLE_MS,
      now: time.now,
    });
    const first = tracker.currentSessionId();

    for (let step = 0; step < 12; step += 1) {
      time.advance(20 * 60_000);
      expect(tracker.currentSessionId()).toBe(first);
    }
  });

  it('rotates after the idle window passes with no events', () => {
    const time = clock(0);
    const tracker = createSessionTracker({
      store: memoryStore(),
      newId: idSource(),
      idleMs: IDLE_MS,
      now: time.now,
    });
    const first = tracker.currentSessionId();

    time.advance(IDLE_MS + 1);
    const second = tracker.currentSessionId();

    expect(second).not.toBe(first);
  });

  it('treats exactly the idle limit as still the same session', () => {
    const time = clock(0);
    const tracker = createSessionTracker({
      store: memoryStore(),
      newId: idSource(),
      idleMs: IDLE_MS,
      now: time.now,
    });
    const first = tracker.currentSessionId();

    time.advance(IDLE_MS);

    expect(tracker.currentSessionId()).toBe(first);
  });

  it('rotates when a reloaded tab finds a stored session that went stale', () => {
    const store = memoryStore();
    const time = clock(0);
    const newId = idSource();
    const before = createSessionTracker({
      store,
      newId,
      idleMs: IDLE_MS,
      now: time.now,
    });
    const oldId = before.currentSessionId();

    time.advance(3 * 24 * 60 * 60_000);
    const afterReload = createSessionTracker({
      store,
      newId,
      idleMs: IDLE_MS,
      now: time.now,
    });

    expect(afterReload.currentSessionId()).not.toBe(oldId);
  });

  it('writes the id and the last-seen time to storage', () => {
    const store = memoryStore();
    const time = clock(1_000);
    const tracker = createSessionTracker({
      store,
      newId: () => 'abc',
      idleMs: IDLE_MS,
      now: time.now,
    });

    tracker.currentSessionId();

    expect(store.data.get(SESSION_STORAGE_KEY)).toBe('abc');
    expect(store.data.get(SESSION_LAST_SEEN_KEY)).toBe('1000');
  });

  it('treats a missing or corrupt last-seen time as stale', () => {
    const store = memoryStore();
    store.setItem(SESSION_STORAGE_KEY, 'old-id');
    store.setItem(SESSION_LAST_SEEN_KEY, 'not-a-number');
    const time = clock(0);
    const tracker = createSessionTracker({
      store,
      newId: () => 'fresh-id',
      idleMs: IDLE_MS,
      now: time.now,
    });

    expect(tracker.currentSessionId()).toBe('fresh-id');
  });

  it('keeps one id per page load when storage throws', () => {
    const time = clock(0);
    const tracker = createSessionTracker({
      store: brokenStore(),
      newId: idSource(),
      idleMs: IDLE_MS,
      now: time.now,
    });

    const first = tracker.currentSessionId();
    time.advance(60_000);

    expect(tracker.currentSessionId()).toBe(first);
  });

  it('still rotates an id held in memory when storage throws and the idle window passes', () => {
    const time = clock(0);
    const tracker = createSessionTracker({
      store: brokenStore(),
      newId: idSource(),
      idleMs: IDLE_MS,
      now: time.now,
    });
    const first = tracker.currentSessionId();

    time.advance(IDLE_MS + 1);

    expect(tracker.currentSessionId()).not.toBe(first);
  });
});
