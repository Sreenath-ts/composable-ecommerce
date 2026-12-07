import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

const navigationLinks = [
  { to: '/catalog', label: 'Catalog' },
  { to: '/cart', label: 'Cart' },
  { to: '/checkout', label: 'Checkout' },
];

export function Layout() {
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
      </header>
      <main>
        <Suspense fallback={<p>Loading section...</p>}>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
