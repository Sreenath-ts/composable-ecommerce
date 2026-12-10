import { useEffect, useSyncExternalStore } from 'react';
import {
  readConnectionStatus,
  subscribeConnectionStatus,
  type ConnectionStatus,
} from '../connection-store.js';
import { getRealtimeSocket } from '../socket.js';

// Opening the socket in an effect, not during render, keeps render free of side effects. The
// shell's status bar mounts first, so the socket starts there even before any room is joined.
export function useConnectionStatus(): ConnectionStatus {
  useEffect(() => {
    getRealtimeSocket();
  }, []);
  return useSyncExternalStore(subscribeConnectionStatus, readConnectionStatus);
}
