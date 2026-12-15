import { guardRemoteLoad } from './remote-loader';

// Module-level so the boundary's lazy() is created once per attempt, not on every render.
export const loadCartRemote = guardRemoteLoad('Cart', () => import('cart/App'));
export const loadCartDrawer = guardRemoteLoad('Cart drawer', () => import('cart/CartDrawer'));
export const loadCatalogRemote = guardRemoteLoad('Catalog', () => import('catalog/App'));
export const loadCheckoutRemote = guardRemoteLoad('Checkout', () => import('checkout/App'));
export const loadAdminRemote = guardRemoteLoad('Admin', () => import('admin/App'));
