// Injected by DefinePlugin in webpack.config.ts from the shared .env.
declare const __ADMIN_SETTINGS__: { metricsRefreshMs: number; lowStockThreshold: number };

export const adminSettings = __ADMIN_SETTINGS__;
