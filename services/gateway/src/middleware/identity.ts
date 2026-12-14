import { USER_ID_HEADER, USER_SIGNATURE_HEADER } from '@composable/internal-auth';
import jwt from 'jsonwebtoken';
import type { RequestHandler, Response } from 'express';

export const ACCESS_COOKIE = 'access_token';
const USER_LOCAL = 'userId';
const ROLE_LOCAL = 'userRole';

// Runs before anything else reads identity: a client-sent X-User-Id must never reach a service.
export function stripForgedIdentity(): RequestHandler {
  return (req, _res, next) => {
    delete req.headers[USER_ID_HEADER];
    delete req.headers[USER_SIGNATURE_HEADER];
    next();
  };
}

// Sets the user id on the response locals when the access cookie holds a valid JWT.
// Anonymous or expired requests pass through; the route decides whether that is allowed.
export function authenticate(jwtSecret: string): RequestHandler {
  return (req, res, next) => {
    const token = req.cookies?.[ACCESS_COOKIE];
    const claims = typeof token === 'string' ? readClaims(token, jwtSecret) : null;
    if (claims !== null) {
      res.locals[USER_LOCAL] = claims.sub;
      res.locals[ROLE_LOCAL] = claims.role;
    }
    next();
  };
}

export function getUserId(res: Response): string | undefined {
  const value: unknown = res.locals[USER_LOCAL];
  return typeof value === 'string' ? value : undefined;
}

export function getUserRole(res: Response): string | undefined {
  const value: unknown = res.locals[ROLE_LOCAL];
  return typeof value === 'string' ? value : undefined;
}

interface TokenClaims {
  sub: string;
  role: string | undefined;
}

function readClaims(token: string, jwtSecret: string): TokenClaims | null {
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    if (typeof payload !== 'object' || typeof payload.sub !== 'string') {
      return null;
    }
    const role: unknown = payload.role;
    return { sub: payload.sub, role: typeof role === 'string' ? role : undefined };
  } catch {
    // A bad or expired token is treated as anonymous, not as a server error.
    return null;
  }
}
