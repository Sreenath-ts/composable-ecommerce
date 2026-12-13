import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { track } from '@composable/analytics-client';

// Sends only the pathname: query strings can carry search terms or tokens, so they stay out.
export function RouteTracker() {
  const { pathname } = useLocation();

  useEffect(() => {
    track({ type: 'page_view', path: pathname });
  }, [pathname]);

  return null;
}
