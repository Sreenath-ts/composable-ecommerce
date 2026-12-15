import { getLogger } from '@composable/logger';
import { ADMIN_ROOM, SOCKET_EVENTS, type DashboardUpdate } from '@composable/shared-types';
import type { RealtimeServer } from '../types.js';
import type { OrderCounts, OrderWindow } from './order-window.js';

export interface DashboardEmitterOptions {
  intervalMs: number;
  now: () => number;
}

export interface DashboardEmitter {
  stop(): void;
}

// At most one update per interval, and none when the counts have not moved. A burst of a hundred
// orders therefore costs one message, and an idle dashboard receives nothing.
export function startDashboardEmitter(
  io: RealtimeServer,
  window: OrderWindow,
  options: DashboardEmitterOptions,
): DashboardEmitter {
  let lastSent: OrderCounts | null = null;

  const publish = async (): Promise<void> => {
    try {
      const counts = await window.counts(options.now());
      if (lastSent !== null && sameCounts(counts, lastSent)) {
        return;
      }
      lastSent = counts;
      const update: DashboardUpdate = {
        ...counts,
        occurredAt: new Date(options.now()).toISOString(),
      };
      io.to(ADMIN_ROOM).emit(SOCKET_EVENTS.dashboardUpdate, update);
    } catch (error) {
      getLogger().error('dashboard counts could not be read', { error });
    }
  };

  const timer = setInterval(() => {
    void publish();
  }, options.intervalMs);

  return {
    stop() {
      clearInterval(timer);
    },
  };
}

function sameCounts(a: OrderCounts, b: OrderCounts): boolean {
  return a.ordersLastMinute === b.ordersLastMinute && a.ordersLastHour === b.ordersLastHour;
}
