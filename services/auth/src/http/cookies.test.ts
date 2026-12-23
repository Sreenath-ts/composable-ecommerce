import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import type { Session } from '../services/sessions.js';
import { setSessionCookies } from './cookies.js';

const SESSION: Session = {
  accessToken: 'access-token',
  refreshToken: 'refresh-token',
  accessMaxAgeMs: 900_000,
  refreshMaxAgeMs: 604_800_000,
} as Session;

function fakeResponse(): { res: Response; cookie: ReturnType<typeof vi.fn> } {
  const cookie = vi.fn();
  return { res: { cookie } as unknown as Response, cookie };
}

describe('setSessionCookies', () => {
  it('marks both cookies Secure when configured', () => {
    const { res, cookie } = fakeResponse();

    setSessionCookies(res, SESSION, true);

    expect(cookie.mock.calls.every(([, , options]) => options.secure === true)).toBe(true);
  });

  it('leaves cookies non-Secure only when configured for development', () => {
    const { res, cookie } = fakeResponse();

    setSessionCookies(res, SESSION, false);

    expect(cookie.mock.calls.every(([, , options]) => options.secure === false)).toBe(true);
    expect(cookie.mock.calls.every(([, , options]) => options.httpOnly === true)).toBe(true);
  });
});
