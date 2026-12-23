import { envSchema, remoteUrlSchema } from './env.js';
import { parseEnv, type EnvSource } from './parse-env.js';

// Frontend bundles read only public build values, so the build never needs database or JWT secrets.
export const webBuildEnvSchema = envSchema
  .pick({
    SHELL_PORT: true,
    CART_REMOTE_PORT: true,
    CATALOG_REMOTE_PORT: true,
    CHECKOUT_REMOTE_PORT: true,
    ADMIN_REMOTE_PORT: true,
    SERVICE_URL_REALTIME: true,
    SERVICE_URL_GATEWAY: true,
  })
  .extend({
    REMOTE_CART_URL: remoteUrlSchema,
    REMOTE_CATALOG_URL: remoteUrlSchema,
    REMOTE_CHECKOUT_URL: remoteUrlSchema,
    REMOTE_ADMIN_URL: remoteUrlSchema,
  });

export type WebBuildEnv = ReturnType<typeof loadWebBuildConfig>;

export function loadWebBuildConfig(source: EnvSource) {
  return parseEnv(webBuildEnvSchema, source);
}
