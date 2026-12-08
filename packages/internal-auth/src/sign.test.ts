import { describe, expect, it } from 'vitest';
import {
  signUserHeaders,
  verifyUserHeaders,
  USER_ID_HEADER,
  USER_SIGNATURE_HEADER,
} from './sign.js';

const KEY = 'k'.repeat(32);
const USER_ID = '6b178200e2a6445bf376e027';

describe('signUserHeaders and verifyUserHeaders', () => {
  it('verifies a header pair produced with the same key', () => {
    const headers = signUserHeaders(USER_ID, KEY);

    expect(verifyUserHeaders(headers, KEY)).toBe(USER_ID);
  });

  it('rejects a user id that was changed after signing', () => {
    const headers = { ...signUserHeaders(USER_ID, KEY), [USER_ID_HEADER]: 'someone-else' };

    expect(verifyUserHeaders(headers, KEY)).toBeNull();
  });

  it('rejects a signature made with a different key', () => {
    const headers = signUserHeaders(USER_ID, 'z'.repeat(32));

    expect(verifyUserHeaders(headers, KEY)).toBeNull();
  });

  it('rejects a malformed signature without throwing', () => {
    const headers = { [USER_ID_HEADER]: USER_ID, [USER_SIGNATURE_HEADER]: 'not-hex' };

    expect(verifyUserHeaders(headers, KEY)).toBeNull();
  });

  it('returns null when the headers are absent', () => {
    expect(verifyUserHeaders({}, KEY)).toBeNull();
  });
});
