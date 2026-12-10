import { useSyncExternalStore } from 'react';
import { productRoom } from '@composable/shared-types';
import { readStock, subscribeStock, type StockState } from '../stock-store.js';
import { useSocketRoom } from './use-socket-room.js';

// Joins the product room and returns the latest availability for one SKU, or undefined until the first value arrives.
export function useLiveStock(sku: string): StockState | undefined {
  useSocketRoom(productRoom(sku));
  return useSyncExternalStore(subscribeStock, () => readStock(sku));
}
