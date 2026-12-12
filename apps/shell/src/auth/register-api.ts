import type { ApiEnvelope } from '@composable/shared-types';

interface RegisteredUser {
  id: string;
  email: string;
}

// Registration does not sign the user in; the caller signs in with the same credentials next.
export async function registerAccount(email: string, password: string): Promise<void> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await response.json()) as ApiEnvelope<RegisteredUser>;
  if (!response.ok || !body.success) {
    throw new Error(body.error ?? 'Could not create the account');
  }
}
