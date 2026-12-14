export interface PrefetchSettings {
  hoverDelayMs: number;
  probabilityThreshold: number;
  maxPerPage: number;
}

// Replaced at build time by webpack's DefinePlugin (see apps/catalog/webpack.config.ts).
declare const __PREFETCH_SETTINGS__: PrefetchSettings;

export const prefetchSettings: PrefetchSettings = __PREFETCH_SETTINGS__;
