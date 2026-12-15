import { useEffect, useState, type ReactNode } from 'react';
import { EmptyState, ErrorState, LoadingRegion, Skeleton } from '@composable/ui';
import type { ApiResult } from '@composable/api-client';
import { apiGet } from './api';

interface Account {
  role: string;
}

type GateState = 'checking' | 'admin' | 'denied' | 'signed-out' | 'unavailable';

// The gateway is the real check. This gate only decides what to show, and a 401 after renewal means
// the session really ended, which is different from a signed-in customer.
export function AdminGate({ children }: { children: ReactNode }) {
  const state = useAccessState();

  if (state === 'checking') {
    return (
      <LoadingRegion label="Checking access">
        <Skeleton className="h-24 w-full" />
      </LoadingRegion>
    );
  }
  if (state === 'signed-out') {
    return (
      <EmptyState
        title="Sign in required"
        description="Sign in with an admin account to see this area."
      />
    );
  }
  if (state === 'denied') {
    return <EmptyState title="Admins only" description="This area is for store administrators." />;
  }
  if (state === 'unavailable') {
    return <ErrorState title="Could not check access" message="Try again in a moment." />;
  }
  return <>{children}</>;
}

function useAccessState(): GateState {
  const [state, setState] = useState<GateState>('checking');

  useEffect(() => {
    let active = true;
    void apiGet<Account>('/api/auth/me').then((result) => {
      if (!active) {
        return;
      }
      setState(resolveGateState(result));
    });
    return () => {
      active = false;
    };
  }, []);

  return state;
}

function resolveGateState(result: ApiResult<Account>): GateState {
  if (result.ok) {
    return result.data.role === 'admin' ? 'admin' : 'denied';
  }
  if (result.status === 401) {
    return 'signed-out';
  }
  return 'unavailable';
}
