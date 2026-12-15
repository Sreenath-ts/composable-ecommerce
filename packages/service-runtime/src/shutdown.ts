import type { Server } from 'node:http';
import type { Logger } from '@composable/logger';

export type ShutdownStep = () => Promise<void> | void;

export interface ShutdownOptions {
  logger: Logger;
  timeoutMs: number;
  // Resolves when in-flight requests have finished and the server has stopped accepting.
  stopAccepting: () => Promise<void>;
  // Run in order after the server stops: consumers, pub/sub, Redis, Mongo.
  cleanup: readonly ShutdownStep[];
}

const SHUTDOWN_SIGNALS: readonly NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];

// Ctrl+C on Windows sends SIGINT; Docker and Linux send SIGTERM. Both take the same path.
export function installShutdown(options: ShutdownOptions): void {
  for (const signal of SHUTDOWN_SIGNALS) {
    // process.once: a second signal falls through to the default and kills the process at once.
    process.once(signal, () => {
      void runShutdown(options, signal).then((exitCode) => {
        process.exit(exitCode);
      });
    });
  }
}

export async function runShutdown(
  options: ShutdownOptions,
  signal: NodeJS.Signals,
): Promise<number> {
  const { logger, timeoutMs } = options;
  logger.info('shutdown started', { signal, timeoutMs });

  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(resolve, timeoutMs, false);
  });
  const clean = await Promise.race([drain(options), timedOut]);
  clearTimeout(timer);

  if (clean) {
    logger.info('shutdown complete');
    return 0;
  }
  logger.error('shutdown incomplete', { timeoutMs });
  return 1;
}

// Keeps going after a failed step so the remaining resources still close.
async function drain({ logger, stopAccepting, cleanup }: ShutdownOptions): Promise<boolean> {
  let clean = true;
  try {
    await stopAccepting();
  } catch (error: unknown) {
    logger.error('http server did not close cleanly', { error });
    clean = false;
  }
  for (const step of cleanup) {
    try {
      await step();
    } catch (error: unknown) {
      logger.error('shutdown step failed', { error });
      clean = false;
    }
  }
  return clean;
}

export function closeHttpServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    // Idle keep-alive sockets would otherwise hold close() open until the timeout.
    server.closeIdleConnections();
  });
}
