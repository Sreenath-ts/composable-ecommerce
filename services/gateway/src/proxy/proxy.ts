import { ServerResponse } from 'node:http';
import { signUserHeaders } from '@composable/internal-auth';
import type { RequestHandler } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { findRoute, type GatewayRoute } from '../config/routes.js';
import { fail } from '../http/envelope.js';
import { getUserId, getUserRole } from '../middleware/identity.js';

const UPSTREAM_UNAVAILABLE = 502;

// One proxy per route is built once at startup, not per request.
export function createProxyHandler(
  routes: readonly GatewayRoute[],
  signingKey: string,
): RequestHandler {
  const proxies = new Map(
    routes.map((route) => [route, createRouteProxy(route, signingKey)] as const),
  );

  return (req, res, next) => {
    const route = findRoute(routes, req.path);
    if (route === undefined) {
      next();
      return;
    }

    if (route.access !== 'public' && getUserId(res) === undefined) {
      res.status(401).json(fail('Sign in required'));
      return;
    }
    if (route.access === 'admin' && getUserRole(res) !== 'admin') {
      res.status(403).json(fail('Admin only'));
      return;
    }

    const proxy = proxies.get(route);
    if (proxy === undefined) {
      next();
      return;
    }
    proxy(req, res, next);
  };
}

function createRouteProxy(route: GatewayRoute, signingKey: string): RequestHandler {
  return createProxyMiddleware({
    target: route.target,
    changeOrigin: true,
    on: {
      proxyReq: (proxyReq, _req, res) => {
        const userId = getUserId(res);
        if (userId === undefined) {
          return;
        }
        const signed = signUserHeaders(userId, signingKey);
        for (const [name, value] of Object.entries(signed)) {
          proxyReq.setHeader(name, value);
        }
      },
      error: (_error, _req, res) => {
        if (res instanceof ServerResponse && !res.headersSent) {
          res.writeHead(UPSTREAM_UNAVAILABLE, { 'content-type': 'application/json' });
          res.end(JSON.stringify(fail('Upstream service unavailable')));
        }
      },
    },
  });
}
