export interface RoomTransport {
  join(room: string): void;
  leave(room: string): void;
}

export interface RoomRegistry {
  // Returns the release function. A room is joined once no matter how many components retain it.
  retain(room: string): () => void;
  retainedRooms(): string[];
  // Socket.IO rooms belong to a connection, so a reconnect starts with no rooms.
  rejoinAll(): void;
}

export function createRoomRegistry(transport: RoomTransport): RoomRegistry {
  const counts = new Map<string, number>();

  function release(room: string): void {
    const remaining = (counts.get(room) ?? 0) - 1;
    if (remaining > 0) {
      counts.set(room, remaining);
      return;
    }
    counts.delete(room);
    transport.leave(room);
  }

  return {
    retain(room) {
      const current = counts.get(room) ?? 0;
      counts.set(room, current + 1);
      if (current === 0) {
        transport.join(room);
      }
      return () => {
        release(room);
      };
    },

    retainedRooms() {
      return [...counts.keys()];
    },

    rejoinAll() {
      for (const room of counts.keys()) {
        transport.join(room);
      }
    },
  };
}
