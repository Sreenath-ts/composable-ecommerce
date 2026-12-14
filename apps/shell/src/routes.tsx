import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './layout/Layout';
import { LoginPage, RegisterPage } from './auth/AuthPages';
import { ProfilePage } from './auth/ProfilePage';
import { OrdersPage } from './orders/OrdersPage';
import { RouteTracker } from './analytics/RouteTracker';
import { AnalyticsDashboard } from './dashboard/AnalyticsDashboard';
import { DashboardPage } from './dashboard/DashboardPage';

// lazy() defers each remote's download until its route renders, so the shell loads fast.
const CartRemote = lazy(() => import('cart/App'));
const CatalogRemote = lazy(() => import('catalog/App'));
const CheckoutRemote = lazy(() => import('checkout/App'));

function Home() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <CatalogRemote />
      <aside aria-label="Cart summary">
        <CartRemote />
      </aside>
    </div>
  );
}

export function AppRoutes() {
  return (
    <>
      <RouteTracker />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="catalog/*" element={<CatalogRemote />} />
          <Route path="cart" element={<CartRemote />} />
          <Route path="checkout/*" element={<CheckoutRemote />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="dashboard" element={<DashboardPage />}>
            <Route index element={<Navigate to="analytics" replace />} />
            <Route path="analytics" element={<AnalyticsDashboard />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}
