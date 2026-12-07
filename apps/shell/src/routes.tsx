import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './layout/Layout';

// lazy() defers each remote's download until its route renders, so the shell loads fast.
const CartRemote = lazy(() => import('cart/App'));
const CatalogRemote = lazy(() => import('catalog/App'));
const CheckoutRemote = lazy(() => import('checkout/App'));

function Home() {
  return (
    <>
      <CatalogRemote />
      <CartRemote />
      <CheckoutRemote />
    </>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="catalog" element={<CatalogRemote />} />
        <Route path="cart" element={<CartRemote />} />
        <Route path="checkout" element={<CheckoutRemote />} />
      </Route>
    </Routes>
  );
}
