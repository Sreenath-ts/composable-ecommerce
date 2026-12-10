import jwt from 'jsonwebtoken';
import { parse as parseCookies } from 'cookie';
import type { AuthUser, RealtimeSocket } from '../types.js';

// Same cookie the auth service sets and the gateway reads.
export const ACCESS_COOKIE = 'access_token';

// Handshake middleware. A missing or bad token makes the socket a guest; it never rejects the
// connection, because guests may still watch product stock.
export function socketAuth(jwtSecret: string) {
  return (socket: RealtimeSocket, next: (error?: Error) => void): void => {
    socket.data.user = readAuthUser(socket.handshake.headers.cookie, jwtSecret);
    next();
  };
}

export function readAuthUser(cookieHeader: string | undefined, jwtSecret: string): AuthUser | null {
  if (cookieHeader === undefined) {
    return null;
  }
  const token = parseCookies(cookieHeader)[ACCESS_COOKIE];
  if (token === undefined) {
    return null;
  }
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload !== 'object' || typeof payload.sub !== 'string') {
      return null;
    }
    return { id: payload.sub, role: payload.role === 'admin' ? 'admin' : 'customer' };
  } catch {
    return null;
  }
}
