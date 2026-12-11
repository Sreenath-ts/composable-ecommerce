import type { CartLine, CartViewDto } from '@composable/shared-types';
import { describe, expect, it } from 'vitest';
import { createCartStore, type CartStoreDeps } from './create-cart-store.js';
import { EMPTY_CART, type CartApi } from './types.js';

// Memory storage stands in for localStorage, so the persist middleware runs without a browser.
function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

function serverView(lines: CartLine[]): CartViewDto {
  const itemCount = lines.reduce((sum, line) => sum + line.qty, 0);
  return {
    lines: lines.map((line) => ({
      ...line,
      name: line.sku,
      unitPricePaise: 100,
      linePaise: 100 * line.qty,
    })),
    itemCount,
    subtotalPaise: 100 * itemCount,
  };
}

interface FakeOptions {
  signedIn: boolean;
  acceptPassword?: string;
}

function fakeApi({ signedIn, acceptPassword = 'correct-password' }: FakeOptions) {
  const calls: string[] = [];
  let serverLines: CartLine[] = [];
  let sessionOpen = signedIn;
  const api: CartApi = {
    isSignedIn: async () => sessionOpen,
    signIn: async (_email, password) => {
      calls.push('signIn');
      if (password !== acceptPassword) {
        throw new Error('Invalid email or password');
      }
      sessionOpen = true;
    },
    signOut: async () => {
      calls.push('signOut');
      sessionOpen = false;
    },
    fetchCart: async () => {
      calls.push('fetchCart');
      return serverView(serverLines);
    },
    setLine: async (sku, qty) => {
      calls.push(`setLine:${sku}:${qty}`);
      serverLines = [
        ...serverLines.filter((line) => line.sku !== sku),
        ...(qty > 0 ? [{ sku, qty }] : []),
      ];
      return serverView(serverLines);
    },
    mergeGuestLines: async (lines) => {
      calls.push(`merge:${lines.length}`);
      serverLines = [...serverLines, ...lines];
      return serverView(serverLines);
    },
  };
  return { api, calls };
}

function build(options: FakeOptions, storage = memoryStorage()) {
  const { api, calls } = fakeApi(options);
  const retained: string[] = [];
  let listener: (() => void) | undefined;
  let reconnects = 0;
  const deps: CartStoreDeps = {
    api,
    storage,
    listenForUpdates: (onUpdate) => {
      listener = onUpdate;
    },
    reconnectRealtime: () => {
      reconnects += 1;
    },
    retainRoom: (room) => {
      retained.push(room);
      return () => undefined;
    },
  };
  const store = createCartStore(deps);
  return {
    store,
    calls,
    retained,
    storage,
    emitCartUpdated: () => listener?.(),
    reconnects: () => reconnects,
  };
}

describe('cart store for guests', () => {
  it('keeps guest lines locally and persists them without calling the server', async () => {
    const { store, calls, storage } = build({ signedIn: false });
    await store.getState().init();

    await store.getState().addItem('SKU-A');
    await store.getState().addItem('SKU-A');

    expect(store.getState().guestLines).toEqual([{ sku: 'SKU-A', qty: 2 }]);
    expect(calls).toEqual([]);
    expect(storage.getItem('cart:guest')).toContain('SKU-A');
  });

  it('retains the product room of each guest line', async () => {
    const { store, retained } = build({ signedIn: false });
    await store.getState().init();

    await store.getState().addItem('SKU-A');

    expect(retained).toEqual(['product:SKU-A']);
  });
});

describe('cart store for signed-in users', () => {
  it('merges guest lines once on init and clears the guest copy', async () => {
    const storage = memoryStorage();
    storage.setItem(
      'cart:guest',
      JSON.stringify({ state: { guestLines: [{ sku: 'SKU-A', qty: 2 }] }, version: 0 }),
    );
    const { store, calls } = build({ signedIn: true }, storage);

    await store.getState().init();

    expect(calls).toEqual(['merge:1']);
    expect(store.getState().guestLines).toEqual([]);
    expect(store.getState().serverCart.itemCount).toBe(2);
  });

  it('sends each change to the server and reads back the server view', async () => {
    const { store, calls } = build({ signedIn: true });
    await store.getState().init();

    await store.getState().addItem('SKU-B');

    expect(calls).toContain('setLine:SKU-B:1');
    expect(store.getState().serverCart.lines).toEqual([
      expect.objectContaining({ sku: 'SKU-B', qty: 1 }),
    ]);
  });

  it('refreshes from the server when a cart update arrives from another tab', async () => {
    const { store, calls, emitCartUpdated } = build({ signedIn: true });
    await store.getState().init();
    calls.length = 0;

    emitCartUpdated();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(calls).toEqual(['fetchCart']);
  });

  it('keeps the empty cart and the error when the server cannot be reached on init', async () => {
    const failing: CartApi = {
      isSignedIn: async () => true,
      signIn: async () => undefined,
      signOut: async () => undefined,
      fetchCart: async () => {
        throw new Error('Catalog unavailable');
      },
      setLine: async () => EMPTY_CART,
      mergeGuestLines: async () => EMPTY_CART,
    };
    const store = createCartStore({
      api: failing,
      storage: memoryStorage(),
      listenForUpdates: () => undefined,
      reconnectRealtime: () => undefined,
      retainRoom: () => () => undefined,
    });

    await store.getState().init();

    expect(store.getState().error).toBe('Catalog unavailable');
    expect(store.getState().serverCart).toEqual(EMPTY_CART);
  });
});

describe('cart store sign-in and sign-out', () => {
  it('signs in, merges guest lines, and reconnects the socket so updates reach this user', async () => {
    const { store, calls, reconnects } = build({ signedIn: false });
    await store.getState().init();
    await store.getState().addItem('SKU-C');

    await store.getState().signIn('user@example.com', 'correct-password');

    expect(store.getState().signedIn).toBe(true);
    expect(store.getState().authError).toBeNull();
    expect(calls).toEqual(['signIn', 'merge:1']);
    expect(store.getState().guestLines).toEqual([]);
    expect(reconnects()).toBe(1);
  });

  it('keeps the guest cart and shows an error when the password is wrong', async () => {
    const { store, reconnects } = build({ signedIn: false });
    await store.getState().init();
    await store.getState().addItem('SKU-C');

    await store.getState().signIn('user@example.com', 'wrong-password');

    expect(store.getState().signedIn).toBe(false);
    expect(store.getState().authError).toBe('Invalid email or password');
    expect(store.getState().guestLines).toEqual([{ sku: 'SKU-C', qty: 1 }]);
    expect(reconnects()).toBe(0);
  });

  it('clears the server cart from the page on sign-out', async () => {
    const { store, calls } = build({ signedIn: true });
    await store.getState().init();
    await store.getState().addItem('SKU-D');

    await store.getState().signOut();

    expect(calls).toContain('signOut');
    expect(store.getState().signedIn).toBe(false);
    expect(store.getState().serverCart).toEqual(EMPTY_CART);
  });
});
