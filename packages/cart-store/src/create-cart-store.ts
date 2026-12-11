import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { CartLine, CartViewDto } from '@composable/shared-types';
import { qtyOf, setGuestQty } from './cart-lines.js';
import { createRoomSync } from './room-sync.js';
import { EMPTY_CART, type CartApi } from './types.js';

export interface CartStoreDeps {
  api: CartApi;
  storage: StateStorage;
  listenForUpdates: (onUpdate: () => void) => void;
  // The socket authenticates once per connection, so a sign-in or sign-out needs a reconnect.
  reconnectRealtime: () => void;
  retainRoom: (room: string) => () => void;
}

export interface CartState {
  signedIn: boolean | null;
  guestLines: CartLine[];
  serverCart: CartViewDto;
  error: string | null;
  authError: string | null;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  addItem: (sku: string) => Promise<void>;
  setQty: (sku: string, qty: number) => Promise<void>;
  hydrate: () => Promise<void>;
}

export type CartStore = UseBoundStore<StoreApi<CartState>>;

// Signed-in users read the server cart; guests read the lines persisted in localStorage.
export function linesOf(
  state: Pick<CartState, 'signedIn' | 'guestLines' | 'serverCart'>,
): CartLine[] {
  return state.signedIn === true ? state.serverCart.lines : state.guestLines;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected cart error';
}

export function createCartStore(deps: CartStoreDeps): CartStore {
  let initStarted = false;
  let listening = false;

  const store = create<CartState>()(
    persist(
      (set, get) => {
        async function refresh(): Promise<void> {
          try {
            set({ serverCart: await deps.api.fetchCart(), error: null });
          } catch (error) {
            set({ error: describeError(error) });
          }
        }

        // Guest lines are cleared only after the server accepted them, so a failed merge loses nothing.
        async function mergeGuestCart(): Promise<void> {
          try {
            const serverCart = await deps.api.mergeGuestLines(get().guestLines);
            set({ serverCart, guestLines: [], error: null });
          } catch (error) {
            set({ error: describeError(error) });
          }
        }

        // Shared by init and signIn: a signed-in session merges any guest lines, then reads the server cart.
        async function enterSignedIn(): Promise<void> {
          set({ signedIn: true });
          if (!listening) {
            listening = true;
            deps.listenForUpdates(() => void get().hydrate());
          }
          if (get().guestLines.length > 0) {
            await mergeGuestCart();
          } else {
            await refresh();
          }
        }

        async function changeQty(sku: string, qty: number): Promise<void> {
          if (get().signedIn !== true) {
            set({ guestLines: setGuestQty(get().guestLines, sku, qty) });
            return;
          }
          try {
            set({ serverCart: await deps.api.setLine(sku, qty), error: null });
          } catch (error) {
            set({ error: describeError(error) });
          }
        }

        return {
          signedIn: null,
          guestLines: [],
          serverCart: EMPTY_CART,
          error: null,
          authError: null,

          async init() {
            if (initStarted) {
              return;
            }
            initStarted = true;
            const signedIn = await deps.api.isSignedIn().catch(() => false);
            if (signedIn) {
              await enterSignedIn();
            } else {
              set({ signedIn: false });
            }
          },

          async signIn(email, password) {
            try {
              await deps.api.signIn(email, password);
            } catch (error) {
              set({ authError: describeError(error) });
              return;
            }
            set({ authError: null });
            await enterSignedIn();
            deps.reconnectRealtime();
          },

          async signOut() {
            await deps.api.signOut();
            // The server cart belongs to the account, so it leaves the page with the session.
            set({ signedIn: false, serverCart: EMPTY_CART, error: null, authError: null });
            deps.reconnectRealtime();
          },

          addItem(sku) {
            return changeQty(sku, qtyOf(linesOf(get()), sku) + 1);
          },

          setQty(sku, qty) {
            return changeQty(sku, qty);
          },

          async hydrate() {
            if (get().signedIn === true) {
              await refresh();
            }
          },
        };
      },
      {
        name: 'cart:guest',
        storage: createJSONStorage(() => deps.storage),
        partialize: (state) => ({ guestLines: state.guestLines }),
      },
    ),
  );

  const syncRooms = createRoomSync(deps.retainRoom);
  syncRooms(linesOf(store.getState()));
  store.subscribe((state) => syncRooms(linesOf(state)));

  return store;
}
