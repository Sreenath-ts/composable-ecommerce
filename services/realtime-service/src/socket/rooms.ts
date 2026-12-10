import { ADMIN_ROOM, SKU_MAX_LENGTH, productRoom, userRoom } from '@composable/shared-types';
import type { AuthUser } from '../types.js';

export type JoinDecision = { allowed: true } | { allowed: false; error: string };

const ALLOWED: JoinDecision = { allowed: true };
const PRODUCT_ROOM_PREFIX = productRoom('');

// The rules that keep one customer from listening to another customer's room or to admin traffic.
export function decideJoin(room: string, user: AuthUser | null): JoinDecision {
  if (room === ADMIN_ROOM) {
    return user?.role === 'admin'
      ? ALLOWED
      : { allowed: false, error: 'Admin room needs admin role' };
  }
  if (room.startsWith(PRODUCT_ROOM_PREFIX)) {
    return isValidSku(room.slice(PRODUCT_ROOM_PREFIX.length))
      ? ALLOWED
      : { allowed: false, error: 'Invalid product room' };
  }
  if (user !== null && room === userRoom(user.id)) {
    return ALLOWED;
  }
  return { allowed: false, error: 'Room is not available to this connection' };
}

export function isValidSku(sku: string): boolean {
  return sku.length > 0 && sku.length <= SKU_MAX_LENGTH && sku.trim() === sku;
}
