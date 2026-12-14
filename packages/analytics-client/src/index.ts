import type { AnalyticsEvent, AnalyticsEventType } from '@composable/shared-types';
import { createAnalyticsClient, type AnalyticsClient } from './client.js';
import { attachPageLifecycle } from './lifecycle.js';
import { createSessionTracker, type SessionTracker } from './session.js';

// Matches the gateway route for the analytics service.
export const ANALYTICS_ENDPOINT = '/api/analytics/events';

export interface AnalyticsSettings {
  batchSize: number;
  flushIntervalMs: number;
  maxBuffered: number;
  retryBackoffMs: number;
  sessionIdleMs: number;
}

// The client fills in sessionId and occurredAt, so callers pass only what they know.
export type TrackableEvent = {
  [K in AnalyticsEventType]: Omit<Extract<AnalyticsEvent, { type: K }>, 'sessionId' | 'occurredAt'>;
}[AnalyticsEventType];

interface ActiveAnalytics {
  client: AnalyticsClient;
  session: SessionTracker;
}

let active: ActiveAnalytics | null = null;

// Called once by the shell. The remotes call it too, and the second call is a no-op,
// so each page has exactly one buffer and one session.
export function initAnalytics(settings: AnalyticsSettings): void {
  if (active !== null) {
    return;
  }
  const session = createSessionTracker({
    store: window.sessionStorage,
    newId: () => crypto.randomUUID(),
    idleMs: settings.sessionIdleMs,
    now: () => Date.now(),
  });
  const client = createAnalyticsClient({
    endpoint: ANALYTICS_ENDPOINT,
    batchSize: settings.batchSize,
    flushIntervalMs: settings.flushIntervalMs,
    maxBuffered: settings.maxBuffered,
    retryBackoffMs: settings.retryBackoffMs,
    fetchImpl: (url, init) => window.fetch(url, init),
    beacon: (url, data) => navigator.sendBeacon(url, data),
  });
  attachPageLifecycle(client, document, window);
  active = { client, session };
}

// No-op until initAnalytics runs, so a remote opened on its own port still works without tracking.
export function track(event: TrackableEvent): void {
  if (active === null) {
    return;
  }
  active.client.track({
    ...event,
    sessionId: active.session.currentSessionId(),
    occurredAt: new Date().toISOString(),
  });
}
