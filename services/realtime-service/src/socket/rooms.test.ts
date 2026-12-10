import { ADMIN_ROOM, productRoom, userRoom, SKU_MAX_LENGTH } from '@composable/shared-types';
import { describe, expect, it } from 'vitest';
import type { AuthUser } from '../types.js';
import { decideJoin } from './rooms.js';

const customer: AuthUser = { id: 'user-1', role: 'customer' };
const admin: AuthUser = { id: 'admin-1', role: 'admin' };

describe('decideJoin', () => {
  it('lets a guest join a product room', () => {
    expect(decideJoin(productRoom('SKU-1'), null)).toEqual({ allowed: true });
  });

  it('refuses the admin room to a guest and to a customer', () => {
    expect(decideJoin(ADMIN_ROOM, null).allowed).toBe(false);
    expect(decideJoin(ADMIN_ROOM, customer).allowed).toBe(false);
  });

  it('lets an admin join the admin room', () => {
    expect(decideJoin(ADMIN_ROOM, admin)).toEqual({ allowed: true });
  });

  it('lets a customer join only their own user room', () => {
    expect(decideJoin(userRoom('user-1'), customer)).toEqual({ allowed: true });
    expect(decideJoin(userRoom('user-2'), customer).allowed).toBe(false);
  });

  it('refuses a user room to a guest', () => {
    expect(decideJoin(userRoom('user-1'), null).allowed).toBe(false);
  });

  it('rejects an empty or oversized SKU in a product room', () => {
    expect(decideJoin(productRoom(''), null).allowed).toBe(false);
    expect(decideJoin(productRoom('x'.repeat(SKU_MAX_LENGTH + 1)), null).allowed).toBe(false);
  });

  it('rejects a room name that matches no known pattern', () => {
    expect(decideJoin('everyone', admin).allowed).toBe(false);
  });
});
