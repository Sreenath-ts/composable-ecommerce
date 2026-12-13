import { describe, expect, it, vi } from 'vitest';
import { attachPageLifecycle, type LifecycleDocument, type LifecycleWindow } from './lifecycle.js';
import { getSessionId, SESSION_STORAGE_KEY, type SessionStore } from './session.js';

function fakeTarget() {
  const listeners = new Map<string, Set<() => void>>();
  return {
    addEventListener(type: string, listener: () => void) {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener);
    },
    fire(type: string) {
      for (const listener of listeners.get(type) ?? []) {
        listener();
      }
    },
    count(type: string) {
      return listeners.get(type)?.size ?? 0;
    },
  };
}

describe('attachPageLifecycle', () => {
  function setup() {
    const doc = Object.assign(fakeTarget(), { visibilityState: 'visible' });
    const win = fakeTarget();
    const client = { flushOnHide: vi.fn() };
    const detach = attachPageLifecycle(
      client,
      doc as unknown as LifecycleDocument,
      win as unknown as LifecycleWindow,
    );
    return { doc, win, client, detach };
  }

  it('flushes when the page becomes hidden', () => {
    const { doc, client } = setup();

    doc.fire('visibilitychange');
    expect(client.flushOnHide).not.toHaveBeenCalled();

    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    expect(client.flushOnHide).toHaveBeenCalledTimes(1);
  });

  it('flushes on pagehide', () => {
    const { win, client } = setup();

    win.fire('pagehide');

    expect(client.flushOnHide).toHaveBeenCalledTimes(1);
  });

  it('removes both listeners when detached', () => {
    const { doc, win, client, detach } = setup();

    detach();
    doc.visibilityState = 'hidden';
    doc.fire('visibilitychange');
    win.fire('pagehide');

    expect(client.flushOnHide).not.toHaveBeenCalled();
    expect(doc.count('visibilitychange')).toBe(0);
    expect(win.count('pagehide')).toBe(0);
  });
});

describe('getSessionId', () => {
  function memoryStore(
    initial: Record<string, string> = {},
  ): SessionStore & { data: Record<string, string> } {
    const data = { ...initial };
    return {
      data,
      getItem: (key) => data[key] ?? null,
      setItem: (key, value) => {
        data[key] = value;
      },
    };
  }

  it('creates and stores an id on the first call', () => {
    const store = memoryStore();

    const id = getSessionId(store, () => 'new-id');

    expect(id).toBe('new-id');
    expect(store.data[SESSION_STORAGE_KEY]).toBe('new-id');
  });

  it('reuses the stored id on later calls', () => {
    const store = memoryStore({ [SESSION_STORAGE_KEY]: 'kept' });

    expect(getSessionId(store, () => 'unused')).toBe('kept');
  });

  it('falls back to an in-memory id when storage throws', () => {
    const store: SessionStore = {
      getItem: () => {
        throw new Error('storage disabled');
      },
      setItem: () => {
        throw new Error('storage disabled');
      },
    };

    expect(getSessionId(store, () => 'fallback')).toBe('fallback');
  });
});
