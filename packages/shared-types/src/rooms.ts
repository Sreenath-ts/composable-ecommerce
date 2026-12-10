// Room names are built in one place so the server that joins a socket and the code that emits
// to the room can never drift apart.
const PRODUCT_ROOM_PREFIX = 'product:';
const USER_ROOM_PREFIX = 'user:';

export const ADMIN_ROOM = 'admin';

// Matches the inventory service's SKU length limit.
export const SKU_MAX_LENGTH = 64;

export function productRoom(sku: string): string {
  return `${PRODUCT_ROOM_PREFIX}${sku}`;
}

export function userRoom(userId: string): string {
  return `${USER_ROOM_PREFIX}${userId}`;
}
