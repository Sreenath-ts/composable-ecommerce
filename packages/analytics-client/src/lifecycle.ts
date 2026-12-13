import type { AnalyticsClient } from './client.js';

export interface LifecycleDocument {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface LifecycleWindow {
  addEventListener(type: 'pagehide', listener: () => void): void;
  removeEventListener(type: 'pagehide', listener: () => void): void;
}

// Returns a detach function so tests and hot reloads can remove the listeners.
export function attachPageLifecycle(
  client: Pick<AnalyticsClient, 'flushOnHide'>,
  doc: LifecycleDocument,
  win: LifecycleWindow,
): () => void {
  const onVisibilityChange = (): void => {
    if (doc.visibilityState === 'hidden') {
      client.flushOnHide();
    }
  };
  const onPageHide = (): void => {
    client.flushOnHide();
  };

  doc.addEventListener('visibilitychange', onVisibilityChange);
  win.addEventListener('pagehide', onPageHide);

  return () => {
    doc.removeEventListener('visibilitychange', onVisibilityChange);
    win.removeEventListener('pagehide', onPageHide);
  };
}
