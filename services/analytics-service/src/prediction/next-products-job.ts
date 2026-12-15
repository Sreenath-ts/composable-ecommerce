import { getLogger } from '@composable/logger';
import type { NextProductsStore } from './next-products.store.js';

export interface LearnJobSettings {
  intervalMs: number;
  lookbackDays: number;
}

export interface LearnJob {
  runOnce(): Promise<number | null>;
  stop(): void;
}

const MS_PER_DAY = 86_400_000;

// Runs once at start-up, then on every interval. A run that is still going when the next tick
// arrives is skipped, so a slow aggregation cannot pile up behind itself.
export function startNextProductsJob(
  store: NextProductsStore,
  settings: LearnJobSettings,
  now: () => Date = () => new Date(),
): LearnJob {
  let running = false;

  async function runOnce(): Promise<number | null> {
    if (running) {
      return null;
    }
    running = true;
    try {
      const current = now();
      const since = new Date(current.getTime() - settings.lookbackDays * MS_PER_DAY);
      return await store.rebuild(since, current);
    } catch (error: unknown) {
      getLogger().error('next-products learn job failed', { error });
      return null;
    } finally {
      running = false;
    }
  }

  const timer = setInterval(() => {
    void runOnce();
  }, settings.intervalMs);
  void runOnce();

  return {
    runOnce,
    stop() {
      clearInterval(timer);
    },
  };
}
