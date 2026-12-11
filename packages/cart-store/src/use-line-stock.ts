import { readStock, subscribeStock } from '@composable/realtime-client';
import { useSyncExternalStore } from 'react';

// Reads the live stock value for one SKU. The cart store already retains the product room,
// so this hook only reads and does not join a room again.
export function useLineStock(sku: string) {
  return useSyncExternalStore(subscribeStock, () => readStock(sku));
}
