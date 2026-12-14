import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { usePrefetchScheduler } from './PrefetchProvider';

// Gives every catalog page its own prefetch budget. It renders nothing; it only reacts to path changes.
export function PrefetchPageBudget() {
  const { pathname } = useLocation();
  const scheduler = usePrefetchScheduler();

  useEffect(() => {
    scheduler.resetBudget();
  }, [pathname, scheduler]);

  return null;
}
