import { Route, Routes } from 'react-router-dom';
import { Layout } from './layout/Layout';
import { LoginPage, RegisterPage } from './auth/AuthPages';
import { ProfilePage } from './auth/ProfilePage';
import { OrdersPage } from './orders/OrdersPage';
import { RouteTracker } from './analytics/RouteTracker';
import { RemoteBoundary } from './remotes/RemoteBoundary';
import {
  loadAdminRemote,
  loadCartRemote,
  loadCatalogRemote,
  loadCheckoutRemote,
} from './remotes/remote-modules';

// Each remote sits behind its own boundary, so a failed remote leaves the rest of the page usable.
function Home() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <RemoteBoundary name="Catalog" load={loadCatalogRemote} />
      <aside aria-label="Cart summary">
        <RemoteBoundary name="Cart" load={loadCartRemote} />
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
          <Route
            path="catalog/*"
            element={<RemoteBoundary name="Catalog" load={loadCatalogRemote} />}
          />
          <Route path="cart" element={<RemoteBoundary name="Cart" load={loadCartRemote} />} />
          <Route
            path="checkout/*"
            element={<RemoteBoundary name="Checkout" load={loadCheckoutRemote} />}
          />
          <Route path="admin/*" element={<RemoteBoundary name="Admin" load={loadAdminRemote} />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="orders" element={<OrdersPage />} />
        </Route>
      </Routes>
    </>
  );
}
