import { getRealtimeSocket, retainRoom } from '@composable/realtime-client';
import { SOCKET_EVENTS } from '@composable/shared-types';
import { countItems } from './cart-lines.js';
import { createCartApi } from './cart-api.js';
import { createCartStore, linesOf, type CartState } from './create-cart-store.js';

// One store per tab. Module Federation shares this package as a singleton, so the shell,
// catalog and cart remotes all read and write this same instance.
export const useCartStore = createCartStore({
  api: createCartApi(),
  storage: localStorage,
  listenForUpdates: (onUpdate) => {
    getRealtimeSocket().on(SOCKET_EVENTS.cartUpdated, () => onUpdate());
  },
  reconnectRealtime: () => {
    const socket = getRealtimeSocket();
    socket.disconnect().connect();
  },
  retainRoom,
});

export const selectLines = (state: CartState) => linesOf(state);
export const selectItemCount = (state: CartState) => countItems(linesOf(state));
