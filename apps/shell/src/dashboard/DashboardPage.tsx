import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { useCartStore } from '@composable/cart-store';
import { EmptyState, LoadingRegion, Skeleton, joinClasses } from '@composable/ui';
import { useAccount } from '../auth/use-account';

// The gate lives here so every subtab inherits it. The API still checks the role; this only keeps
// non-admins from seeing an empty dashboard shell.
export function DashboardPage() {
  const signedIn = useCartStore((store) => store.signedIn);
  const account = useAccount();

  if (signedIn === false) {
    return <Navigate to="/login" replace />;
  }
  if (signedIn === null || (signedIn === true && account === null)) {
    return (
      <LoadingRegion label="Checking access">
        <Skeleton className="h-40 w-full" />
      </LoadingRegion>
    );
  }
  if (account?.role !== 'admin') {
    return (
      <EmptyState title="Admins only" description="This dashboard is for store administrators." />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Dashboard sections" className="flex gap-1 border-b border-line">
        <NavLink to="analytics" className={tabClass}>
          Analytics
        </NavLink>
      </nav>
      <Outlet />
    </div>
  );
}

function tabClass({ isActive }: { isActive: boolean }): string {
  return joinClasses(
    '-mb-px border-b-2 px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-focus',
    isActive ? 'border-brand-600 text-brand-700' : 'border-transparent text-muted hover:text-ink',
  );
}
