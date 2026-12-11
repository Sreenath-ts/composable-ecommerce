import type { GatewayEnv } from '@composable/config';

export type RouteAccess = 'public' | 'user';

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
