import type { AnalyticsSettings } from '@composable/analytics-client';

// Replaced at build time by webpack's DefinePlugin (see apps/shell/webpack.config.ts).
declare const __ANALYTICS_SETTINGS__: AnalyticsSettings;

export const analyticsSettings: AnalyticsSettings = __ANALYTICS_SETTINGS__;
