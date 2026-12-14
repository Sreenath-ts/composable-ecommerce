import { useEffect, useRef } from 'react';
import { usePrefetchScheduler } from './PrefetchProvider';
import { prefetchSettings } from './prefetch-settings';

export interface HoverPrefetchHandlers {
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onFocus: () => void;
  onBlur: () => void;
}

// The delay keeps a fast mouse pass across a grid from fetching every product it crosses.
export function useHoverPrefetch(slug: string): HoverPrefetchHandlers {
  const scheduler = usePrefetchScheduler();
  const timer = useRef<number | undefined>(undefined);

  function cancel() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }

  useEffect(() => cancel, []);

  return {
    onPointerEnter: () => {
      cancel();
      timer.current = window.setTimeout(() => {
        void scheduler.prefetch(slug, 'hover');
      }, prefetchSettings.hoverDelayMs);
    },
    onPointerLeave: cancel,
    onFocus: () => {
      cancel();
      void scheduler.prefetch(slug, 'hover');
    },
    onBlur: cancel,
  };
}
