import type { GatewayEnv } from '@composable/config';

// admin implies a signed-in user whose token carries the admin role.
export type RouteAccess = 'public' | 'user' | 'admin';

export interface GatewayRoute {
  prefix: string;
  target: string;
  access: RouteAccess;
}

// First match wins, so the more specific /api/auth/me must come before /api/auth.
export function buildRoutes(config: GatewayEnv): GatewayRoute[] {
  return [
    { prefix: '/api/auth/me', target: config.SERVICE_URL_AUTH, access: 'user' },
    { prefix: '/api/auth', target: config.SERVICE_URL_AUTH, access: 'public' },
    { prefix: '/api/catalog', target: config.SERVICE_URL_CATALOG, access: 'public' },
    { prefix: '/api/cart', target: config.SERVICE_URL_CART, access: 'user' },
    { prefix: '/api/orders', target: config.SERVICE_URL_ORDER, access: 'user' },
    // Admin-only: stock list and on-hand edits. The inventory service trusts the gateway's role check.
    { prefix: '/api/inventory', target: config.SERVICE_URL_INVENTORY, access: 'admin' },
    { prefix: '/api/admin/sales', target: config.SERVICE_URL_ORDER, access: 'admin' },
    // Ops-only aggregate; listed before /api/analytics because the first matching prefix wins.
    {
      prefix: '/api/analytics/prefetch-metrics',
      target: config.SERVICE_URL_ANALYTICS,
      access: 'admin',
    },
    // Anonymous: browsers send events with no identity, so the service needs no user headers.
    { prefix: '/api/analytics', target: config.SERVICE_URL_ANALYTICS, access: 'public' },
    // Razorpay calls the webhook without our cookie; the service checks its signature instead.
    { prefix: '/api/payments', target: config.SERVICE_URL_ORDER, access: 'public' },
  ];
}

// Matches whole path segments, so /api/catalog does not capture /api/catalogue.
export function findRoute(
  routes: readonly GatewayRoute[],
  pathname: string,
): GatewayRoute | undefined {
  return routes.find(
    (route) => pathname === route.prefix || pathname.startsWith(`${route.prefix}/`),
  );
}
