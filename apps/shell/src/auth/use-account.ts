import { useEffect, useState } from 'react';
import type { ApiEnvelope } from '@composable/shared-types';
import { useCartStore } from '@composable/cart-store';

export interface Account {
  id: string;
  email: string;
  role: string;
}

// The cart store holds only the signed-in flag; the account details come from the auth service.
export function useAccount(): Account | null {
  const signedIn = useCartStore((store) => store.signedIn);
  const [account, setAccount] = useState<Account | null>(null);

  useEffect(() => {
    if (signedIn !== true) {
      setAccount(null);
      return;
    }
    let active = true;
    void fetchAccount().then((next) => {
      if (active) {
        setAccount(next);
      }
    });
    return () => {
      active = false;
    };
  }, [signedIn]);

  return account;
}

async function fetchAccount(): Promise<Account | null> {
  const response = await fetch('/api/auth/me', { credentials: 'include' });
  if (!response.ok) {
    return null;
  }
  const body = (await response.json()) as ApiEnvelope<Account>;
  return body.success ? body.data : null;
}
