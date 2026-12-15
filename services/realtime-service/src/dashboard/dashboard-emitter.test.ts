import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_ROOM, SOCKET_EVENTS } from '@composable/shared-types';
import type { RealtimeServer } from '../types.js';
import { startDashboardEmitter } from './dashboard-emitter.js';
import type { OrderCounts, OrderWindow } from './order-window.js';

const INTERVAL_MS = 1000;

function fakeIo() {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  return { io: { to } as unknown as RealtimeServer, to, emit };
}

function fakeWindow(initial: OrderCounts) {
  let current = initial;
  const window: OrderWindow = {
    record: () => Promise.resolve(),
    counts: () => Promise.resolve(current),
  };
  return {
    window,
    set(next: OrderCounts) {
      current = next;
    },
  };
}

describe('startDashboardEmitter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends the counts to the admin room once per interval', async () => {
    const { io, to, emit } = fakeIo();
    const counts = fakeWindow({ ordersLastMinute: 3, ordersLastHour: 10 });
    const emitter = startDashboardEmitter(io, counts.window, {
      intervalMs: INTERVAL_MS,
      now: () => Date.parse('2026-06-03T10:00:00.000Z'),
    });

    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(to).toHaveBeenCalledWith(ADMIN_ROOM);
    expect(emit).toHaveBeenCalledWith(SOCKET_EVENTS.dashboardUpdate, {
      ordersLastMinute: 3,
      ordersLastHour: 10,
      occurredAt: '2026-06-03T10:00:00.000Z',
    });
    emitter.stop();
  });

  it('stays quiet while the counts do not change', async () => {
    const { io, emit } = fakeIo();
    const counts = fakeWindow({ ordersLastMinute: 3, ordersLastHour: 10 });
    const emitter = startDashboardEmitter(io, counts.window, {
      intervalMs: INTERVAL_MS,
      now: () => Date.now(),
    });

    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 3);

    expect(emit).toHaveBeenCalledTimes(1);
    emitter.stop();
  });

  it('sends one update for a burst that lands inside one interval', async () => {
    const { io, emit } = fakeIo();
    const counts = fakeWindow({ ordersLastMinute: 0, ordersLastHour: 0 });
    const emitter = startDashboardEmitter(io, counts.window, {
      intervalMs: INTERVAL_MS,
      now: () => Date.now(),
    });
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    counts.set({ ordersLastMinute: 100, ordersLastHour: 100 });
    await vi.advanceTimersByTimeAsync(INTERVAL_MS);

    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit.mock.calls[1]?.[1]).toMatchObject({ ordersLastMinute: 100 });
    emitter.stop();
  });

  it('stops sending after stop is called', async () => {
    const { io, emit } = fakeIo();
    const counts = fakeWindow({ ordersLastMinute: 1, ordersLastHour: 1 });
    const emitter = startDashboardEmitter(io, counts.window, {
      intervalMs: INTERVAL_MS,
      now: () => Date.now(),
    });
    emitter.stop();

    counts.set({ ordersLastMinute: 9, ordersLastHour: 9 });
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 2);

    expect(emit).not.toHaveBeenCalled();
  });
});
