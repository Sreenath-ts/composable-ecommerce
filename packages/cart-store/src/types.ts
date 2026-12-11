import type { CartLine, CartViewDto } from '@composable/shared-types';

export type { CartLine, CartViewDto };

// The store talks to the server only through this interface, so tests can replace the network.
export interface CartApi {
  isSignedIn(): Promise<boolean>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  fetchCart(): Promise<CartViewDto>;
  setLine(sku: string, qty: number): Promise<CartViewDto>;
  mergeGuestLines(lines: CartLine[]): Promise<CartViewDto>;
}

export const EMPTY_CART: CartViewDto = { lines: [], itemCount: 0, subtotalPaise: 0 };
