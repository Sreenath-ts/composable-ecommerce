import { useEffect, useRef } from 'react';
import type { ServerToClientEvents } from '@composable/shared-types';
import { getRealtimeSocket } from '../socket.js';

type AnyListener = (...args: unknown[]) => void;

// Socket.IO's typed overloads cannot narrow a generic event key, so the generic hook talks to the
// socket through this shape. The event keys stay typed at the hook's own signature.
interface LooseEmitter {
  on(event: string, listener: AnyListener): unknown;
  off(event: string, listener: AnyListener): unknown;
}

// The handler is read through a ref, so a new function on each render does not re-subscribe.
export function useSocketEvent<K extends keyof ServerToClientEvents>(
  event: K,
  handler: ServerToClientEvents[K],
): void {
  const latestHandler = useRef<AnyListener>(handler as AnyListener);

  useEffect(() => {
    latestHandler.current = handler as AnyListener;
  });

  useEffect(() => {
    const emitter = getRealtimeSocket() as unknown as LooseEmitter;
    const listener: AnyListener = (...args) => {
      latestHandler.current(...args);
    };
    emitter.on(event, listener);
    return () => {
      emitter.off(event, listener);
    };
  }, [event]);
}
