import { describe, expect, it } from 'vitest';
import { createRoomSync } from './room-sync.js';

// Counts how often each room was retained and released, the way the realtime client does.
function recordingRetain() {
  const retained: string[] = [];
  const released: string[] = [];
  const retain = (room: string) => {
    retained.push(room);
    return () => {
      released.push(room);
    };
  };
  return { retain, retained, released };
}

describe('cart room sync', () => {
  it('retains one product room per cart line', () => {
    const recorder = recordingRetain();
    const sync = createRoomSync(recorder.retain);

    sync([
      { sku: 'SKU-A', qty: 1 },
      { sku: 'SKU-B', qty: 2 },
    ]);

    expect(recorder.retained).toEqual(['product:SKU-A', 'product:SKU-B']);
  });

  it('releases a room when its line disappears and keeps the others', () => {
    const recorder = recordingRetain();
    const sync = createRoomSync(recorder.retain);
    sync([
      { sku: 'SKU-A', qty: 1 },
      { sku: 'SKU-B', qty: 1 },
    ]);

    sync([{ sku: 'SKU-A', qty: 4 }]);

    expect(recorder.released).toEqual(['product:SKU-B']);
    expect(recorder.retained).toEqual(['product:SKU-A', 'product:SKU-B']);
  });

  it('does not retain a room twice for an unchanged line', () => {
    const recorder = recordingRetain();
    const sync = createRoomSync(recorder.retain);

    sync([{ sku: 'SKU-A', qty: 1 }]);
    sync([{ sku: 'SKU-A', qty: 2 }]);

    expect(recorder.retained).toEqual(['product:SKU-A']);
  });
});
