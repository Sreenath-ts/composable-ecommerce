import { useEffect } from 'react';
import { retainRoom } from '../socket.js';

// Joins on mount and leaves on unmount. The registry keeps a room joined while any component still needs it.
export function useSocketRoom(room: string): void {
  useEffect(() => retainRoom(room), [room]);
}
