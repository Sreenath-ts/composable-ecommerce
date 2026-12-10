import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useConnectionStatus, type ConnectionStatus } from '@composable/realtime-client';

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
      </header>
      <main>
        <Suspense fallback={<p>Loading section...</p>}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
