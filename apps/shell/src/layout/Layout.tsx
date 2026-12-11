import { Suspense, useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { selectItemCount, useCartStore } from '@composable/cart-store';
import { useConnectionStatus, type ConnectionStatus } from '@composable/realtime-client';
import { SessionControls } from './SessionControls';

const navigationLinks = [
  { to: '/catalog', label: 'Catalog' },
  { to: '/cart', label: 'Cart' },
  { to: '/checkout', label: 'Checkout' },
];

const statusLabels: Record<ConnectionStatus, string> = {
  connecting: 'Connecting to live updates...',
  connected: 'Live',
  reconnecting: 'Reconnecting... stock shown may be stale',
};

export function Layout() {
  const status = useConnectionStatus();
  const itemCount = useCartStore(selectItemCount);

  // The cart store is shared, so one init here covers the shell and every remote.
  useEffect(() => {
    void useCartStore.getState().init();
  }, []);

  return (
    <>
      <header>
        <nav>
          <NavLink to="/">Home</NavLink>
          {navigationLinks.map((link) => (
            <NavLink key={link.to} to={link.to}>
              {link.label}
            </NavLink>
          ))}
        </nav>
        <p role="status">{statusLabels[status]}</p>
        <p aria-live="polite">Cart items: {itemCount}</p>
        <SessionControls />
      </header>
      <main>
        <Suspense fallback={<p>Loading section...</p>}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
