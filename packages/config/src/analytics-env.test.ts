import { describe, expect, it } from 'vitest';
import { eventTtlSeconds, loadAnalyticsClientConfig } from './analytics-env.js';

describe('loadAnalyticsClientConfig', () => {
  it('turns environment strings into numbers', () => {
    const config = loadAnalyticsClientConfig({
      ANALYTICS_BATCH_SIZE: '20',
      ANALYTICS_FLUSH_INTERVAL_MS: '5000',
      ANALYTICS_MAX_BUFFERED_EVENTS: '500',
      ANALYTICS_RETRY_BACKOFF_MS: '10000',
    });

    expect(config).toEqual({
      ANALYTICS_BATCH_SIZE: 20,
      ANALYTICS_FLUSH_INTERVAL_MS: 5000,
      ANALYTICS_MAX_BUFFERED_EVENTS: 500,
      ANALYTICS_RETRY_BACKOFF_MS: 10000,
    });
  });

  it('rejects a batch size above the server limit', () => {
    expect(() =>
      loadAnalyticsClientConfig({
        ANALYTICS_BATCH_SIZE: '101',
        ANALYTICS_FLUSH_INTERVAL_MS: '5000',
        ANALYTICS_MAX_BUFFERED_EVENTS: '500',
        ANALYTICS_RETRY_BACKOFF_MS: '10000',
      }),
    ).toThrow(/ANALYTICS_BATCH_SIZE/);
  });
});

describe('eventTtlSeconds', () => {
  it('converts days to whole seconds', () => {
    expect(eventTtlSeconds(90)).toBe(7_776_000);
  });
});
