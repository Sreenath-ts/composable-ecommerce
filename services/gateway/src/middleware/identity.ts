import { USER_ID_HEADER, USER_SIGNATURE_HEADER } from '@composable/internal-auth';
import jwt from 'jsonwebtoken';
import type { RequestHandler, Response } from 'express';

export const ACCESS_COOKIE = 'access_token';
const USER_LOCAL = 'userId';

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
    const userId = typeof token === 'string' ? readSubject(token, jwtSecret) : null;
    if (userId !== null) {
      res.locals[USER_LOCAL] = userId;
    }
    next();
  };
}

export function getUserId(res: Response): string | undefined {
  const value: unknown = res.locals[USER_LOCAL];
  return typeof value === 'string' ? value : undefined;
}

function readSubject(token: string, jwtSecret: string): string | null {
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    // A bad or expired token is treated as anonymous, not as a server error.
    return null;
  }
}
