import type { CookieOptions, Response } from 'express';
import type { Session } from '../services/sessions.js';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

// The refresh token is only sent to the refresh and logout routes, not on every API call.
const REFRESH_COOKIE_PATH = '/api/auth';

const COMMON_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
};

export function setSessionCookies(res: Response, session: Session): void {
  res.cookie(ACCESS_COOKIE, session.accessToken, {
    ...COMMON_OPTIONS,
    path: '/',
    maxAge: session.accessMaxAgeMs,
  });
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    ...COMMON_OPTIONS,
    path: REFRESH_COOKIE_PATH,
    maxAge: session.refreshMaxAgeMs,
  });
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, { ...COMMON_OPTIONS, path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...COMMON_OPTIONS, path: REFRESH_COOKIE_PATH });
}
