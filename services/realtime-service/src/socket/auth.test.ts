import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { readAuthUser } from './auth.js';

const SECRET = 'x'.repeat(32);

function accessCookie(token: string): string {
  return `theme=dark; access_token=${token}`;
}

describe('readAuthUser', () => {
  it('returns the subject and role from a valid access cookie', () => {
    const token = jwt.sign({ sub: 'user-1', role: 'customer' }, SECRET);

    expect(readAuthUser(accessCookie(token), SECRET)).toEqual({ id: 'user-1', role: 'customer' });
  });

  it('marks an admin token as admin', () => {
    const token = jwt.sign({ sub: 'admin-1', role: 'admin' }, SECRET);

    expect(readAuthUser(accessCookie(token), SECRET)?.role).toBe('admin');
  });

  it('treats a token signed with another secret as a guest', () => {
    const token = jwt.sign({ sub: 'user-1', role: 'admin' }, 'y'.repeat(32));

    expect(readAuthUser(accessCookie(token), SECRET)).toBeNull();
  });

  it('treats an expired token as a guest', () => {
    const exp = Math.floor(Date.now() / 1000) - 10;
    const token = jwt.sign({ sub: 'user-1', role: 'customer', exp }, SECRET);

    expect(readAuthUser(accessCookie(token), SECRET)).toBeNull();
  });

  it('treats a missing cookie header or missing token as a guest', () => {
    expect(readAuthUser(undefined, SECRET)).toBeNull();
    expect(readAuthUser('theme=dark', SECRET)).toBeNull();
  });
});
