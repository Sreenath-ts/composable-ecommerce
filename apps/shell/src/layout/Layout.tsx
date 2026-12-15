import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { selectItemCount, useCartStore } from '@composable/cart-store';
import { useConnectionStatus } from '@composable/realtime-client';
import {
  Badge,
  Button,
  ConnectionStatus,
  LoadingRegion,
  Skeleton,
  ToastRegion,
  joinClasses,
} from '@composable/ui';
import { useAccount } from '../auth/use-account';
import { SearchBox } from './SearchBox';
import { SessionControls } from './SessionControls';
import { RemoteBoundary } from '../remotes/RemoteBoundary';
import { loadCartDrawer } from '../remotes/remote-modules';

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return joinClasses(
    'rounded-control px-3 py-2 text-sm font-medium transition-colors hover:bg-canvas focus-visible:outline-2 focus-visible:outline-focus',
    isActive ? 'text-brand-700' : 'text-muted',
  );
}

export function Layout() {
  const status = useConnectionStatus();
  const itemCount = useCartStore(selectItemCount);
  const signedIn = useCartStore((store) => store.signedIn);
  const account = useAccount();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // The cart store is shared, so one init here covers the shell and every remote.
  useEffect(() => {
    void useCartStore.getState().init();
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-40 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
          <NavLink to="/" className="text-lg font-bold text-brand-700">
            Composable
          </NavLink>
          <nav aria-label="Primary" className="flex items-center gap-1">
            <NavLink to="/catalog" className={navLinkClass}>
              Catalog
            </NavLink>
            {signedIn === true && (
              <NavLink to="/orders" className={navLinkClass}>
                Orders
              </NavLink>
            )}
            {account?.role === 'admin' && (
              <NavLink to="/admin" className={navLinkClass}>
                Admin
              </NavLink>
            )}
          </nav>
          <SearchBox />
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <ConnectionStatus status={status} />
            <Button variant="secondary" aria-haspopup="dialog" onClick={() => setDrawerOpen(true)}>
              Cart
              <Badge tone="brand">{itemCount}</Badge>
            </Button>
            <SessionControls />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Suspense
          fallback={
            <LoadingRegion label="Loading section">
              <Skeleton className="h-40 w-full" />
            </LoadingRegion>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      {drawerOpen && (
        <RemoteBoundary
          name="Cart drawer"
          load={loadCartDrawer}
          props={{ open: true, onClose: () => setDrawerOpen(false) }}
        />
      )}
      <ToastRegion />
    </div>
  );
}
