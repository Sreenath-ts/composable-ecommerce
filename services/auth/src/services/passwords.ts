import bcrypt from 'bcryptjs';

// Cost 12 is a common production baseline; raise it as hardware gets faster.
const BCRYPT_COST = 12;
const TIMING_PLACEHOLDER = 'timing-placeholder-never-matches';

let dummyHash: Promise<string> | undefined;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// Login with an unknown email runs a real bcrypt compare, so response time does not reveal
// which emails are registered. The dummy hash is created once, on first use.
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword(TIMING_PLACEHOLDER);
  await bcrypt.compare(password, await dummyHash);
}
