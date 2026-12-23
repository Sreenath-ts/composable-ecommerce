import type { CookieOptions, Response } from 'express';
import type { Session } from '../services/sessions.js';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

// The refresh token is only sent to the refresh and logout routes, not on every API call.
const REFRESH_COOKIE_PATH = '/api/auth';

// secure comes from config. It is false only in development, where plain-HTTP local testing needs it.
function commonOptions(secure: boolean): CookieOptions {
  return { httpOnly: true, secure, sameSite: 'lax' };
}

export function setSessionCookies(res: Response, session: Session, secure: boolean): void {
  res.cookie(ACCESS_COOKIE, session.accessToken, {
    ...commonOptions(secure),
    path: '/',
    maxAge: session.accessMaxAgeMs,
  });
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    ...commonOptions(secure),
    path: REFRESH_COOKIE_PATH,
    maxAge: session.refreshMaxAgeMs,
  });
}

export function clearSessionCookies(res: Response, secure: boolean): void {
  res.clearCookie(ACCESS_COOKIE, { ...commonOptions(secure), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...commonOptions(secure), path: REFRESH_COOKIE_PATH });
}
