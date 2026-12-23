import { verifyUserHeaders } from '@composable/internal-auth';
import type { AuthEnv } from '@composable/config';
import { Router } from 'express';
import { clearSessionCookies, REFRESH_COOKIE, setSessionCookies } from '../http/cookies.js';
import { fail, ok } from '../http/envelope.js';
import { UserModel } from '../models/user.model.js';
import { burnPasswordCheck, hashPassword, verifyPassword } from '../services/passwords.js';
import { issueSession, revokeRefreshToken, rotateRefreshToken } from '../services/sessions.js';
import { credentialsSchema } from './auth.schemas.js';

const DUPLICATE_KEY_CODE = 11000;
const INVALID_CREDENTIALS = 'Invalid email or password';

export function createAuthRouter(config: AuthEnv): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(fail(parsed.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }

    try {
      const user = await UserModel.create({
        email: parsed.data.email,
        passwordHash: await hashPassword(parsed.data.password),
      });
      res.status(201).json(ok(toUserDto(user)));
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        res.status(409).json(fail('Email already registered'));
        return;
      }
      throw error;
    }
  });

  router.post('/login', async (req, res) => {
    const parsed = credentialsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(fail(parsed.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }

    const { email, password } = parsed.data;
    const user = await UserModel.findOne({ email }).select('+passwordHash').lean();
    if (!user) {
      await burnPasswordCheck(password);
      res.status(401).json(fail(INVALID_CREDENTIALS));
      return;
    }

    if (!(await verifyPassword(password, user.passwordHash))) {
      res.status(401).json(fail(INVALID_CREDENTIALS));
      return;
    }

    const session = await issueSession(user._id.toString(), user.role, config);
    setSessionCookies(res, session, config.COOKIE_SECURE);
    res.json(ok({ id: session.userId, email: user.email, role: session.role }));
  });

  router.post('/refresh', async (req, res) => {
    const presented = req.cookies?.[REFRESH_COOKIE];
    const session =
      typeof presented === 'string' ? await rotateRefreshToken(presented, config) : null;
    if (!session) {
      clearSessionCookies(res, config.COOKIE_SECURE);
      res.status(401).json(fail('Session expired, please sign in again'));
      return;
    }

    setSessionCookies(res, session, config.COOKIE_SECURE);
    res.json(ok({ id: session.userId, role: session.role }));
  });

  router.post('/logout', async (req, res) => {
    const presented = req.cookies?.[REFRESH_COOKIE];
    if (typeof presented === 'string') {
      await revokeRefreshToken(presented);
    }
    clearSessionCookies(res, config.COOKIE_SECURE);
    res.json(ok(null));
  });

  // Reached only through the gateway, which sets the signed user headers after checking the JWT.
  router.get('/me', async (req, res) => {
    const userId = verifyUserHeaders(req.headers, config.GATEWAY_SIGNING_KEY);
    const user = userId === null ? null : await UserModel.findById(userId).lean();
    if (!user) {
      res.status(401).json(fail('Not signed in'));
      return;
    }
    res.json(ok(toUserDto(user)));
  });

  return router;
}

interface UserLike {
  _id: { toString(): string };
  email: string;
  role: string;
}

function toUserDto(user: UserLike): { id: string; email: string; role: string } {
  return { id: user._id.toString(), email: user.email, role: user.role };
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === DUPLICATE_KEY_CODE
  );
}
