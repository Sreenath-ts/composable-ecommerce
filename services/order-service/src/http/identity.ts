import { verifyUserHeaders } from '@composable/internal-auth';
import type { NextFunction, Request, Response } from 'express';
import { fail } from './envelope.js';

const USER_LOCAL = 'userId';

// Only requests the gateway has signed get through. Anything else is not a signed-in user.
export function requireUser(signingKey: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const userId = verifyUserHeaders(req.headers, signingKey);
    if (userId === null) {
      res.status(401).json(fail('Not signed in'));
      return;
    }
    res.locals[USER_LOCAL] = userId;
    next();
  };
}

export function currentUserId(res: Response): string {
  const value: unknown = res.locals[USER_LOCAL];
  if (typeof value !== 'string') {
    throw new Error('currentUserId called before requireUser');
  }
  return value;
}
