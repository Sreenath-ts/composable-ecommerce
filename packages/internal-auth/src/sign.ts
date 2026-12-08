import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

export const USER_ID_HEADER = 'x-user-id';
export const USER_SIGNATURE_HEADER = 'x-user-signature';

// A type alias, not an interface: only aliases are assignable to IncomingHttpHeaders' index signature.
export type SignedUserHeaders = {
  [USER_ID_HEADER]: string;
  [USER_SIGNATURE_HEADER]: string;
};

function computeSignature(userId: string, key: string): Buffer {
  return createHmac('sha256', key).update(userId, 'utf8').digest();
}

// Only the gateway holds the key, so a service that sees a valid signature knows the id came through it.
export function signUserHeaders(userId: string, key: string): SignedUserHeaders {
  return {
    [USER_ID_HEADER]: userId,
    [USER_SIGNATURE_HEADER]: computeSignature(userId, key).toString('hex'),
  };
}

// Returns the verified user id, or null when headers are missing or the signature does not match.
export function verifyUserHeaders(headers: IncomingHttpHeaders, key: string): string | null {
  const userId = headers[USER_ID_HEADER];
  const signature = headers[USER_SIGNATURE_HEADER];
  if (typeof userId !== 'string' || typeof signature !== 'string') {
    return null;
  }

  const expected = computeSignature(userId, key);
  const received = Buffer.from(signature, 'hex');
  // timingSafeEqual throws on unequal lengths, so check length first.
  if (received.length !== expected.length) {
    return null;
  }

  return timingSafeEqual(expected, received) ? userId : null;
}
