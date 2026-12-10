import { describe, expect, it } from 'vitest';
import { createRoomRegistry } from './room-registry.js';

function recordingTransport() {
  const calls: string[] = [];
  return {
    calls,
    transport: {
      join: (room: string) => calls.push(`join ${room}`),
      leave: (room: string) => calls.push(`leave ${room}`),
    },
  };
}

describe('room registry', () => {
  it('joins a room once however many components retain it', () => {
    const { calls, transport } = recordingTransport();
    const rooms = createRoomRegistry(transport);

    const releaseFirst = rooms.retain('product:SKU-1');
    const releaseSecond = rooms.retain('product:SKU-1');

    expect(calls).toEqual(['join product:SKU-1']);
    releaseFirst();
    expect(calls).toEqual(['join product:SKU-1']);
    releaseSecond();
    expect(calls).toEqual(['join product:SKU-1', 'leave product:SKU-1']);
  });

  it('rejoins every retained room after a reconnect', () => {
    const { calls, transport } = recordingTransport();
    const rooms = createRoomRegistry(transport);
    rooms.retain('product:SKU-1');
    rooms.retain('admin');

    rooms.rejoinAll();

    expect(calls.slice(2)).toEqual(['join product:SKU-1', 'join admin']);
    expect(rooms.retainedRooms()).toEqual(['product:SKU-1', 'admin']);
  });
});
