import { describe, expect, test, vi } from 'vitest';
import type { Logger } from '@composable/logger';
import { runShutdown, type ShutdownOptions } from './shutdown.js';

function options(overrides: Partial<ShutdownOptions> = {}): ShutdownOptions {
  const logger = { info: vi.fn(), error: vi.fn() } as unknown as Logger;
  return {
    logger,
    timeoutMs: 1000,
    stopAccepting: async () => {},
    cleanup: [],
    ...overrides,
  };
}

describe('runShutdown', () => {
  test('stops the server, runs cleanup in order and exits 0', async () => {
    // Arrange
    const order: string[] = [];
    const settings = options({
      stopAccepting: async () => {
        order.push('stop');
      },
      cleanup: [
        () => {
          order.push('consumer');
        },
        () => {
          order.push('redis');
        },
      ],
    });

    // Act
    const exitCode = await runShutdown(settings, 'SIGTERM');

    // Assert
    expect(exitCode).toBe(0);
    expect(order).toEqual(['stop', 'consumer', 'redis']);
  });

  test('keeps closing later resources after one cleanup step throws, then exits 1', async () => {
    // Arrange
    const closed = vi.fn();
    const settings = options({
      cleanup: [
        () => {
          throw new Error('consumer stuck');
        },
        closed,
      ],
    });

    // Act
    const exitCode = await runShutdown(settings, 'SIGINT');

    // Assert
    expect(exitCode).toBe(1);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  test('gives up after the timeout when in-flight work never finishes', async () => {
    // Arrange
    const settings = options({
      timeoutMs: 20,
      stopAccepting: () => new Promise<void>(() => {}),
    });

    // Act
    const exitCode = await runShutdown(settings, 'SIGTERM');

    // Assert
    expect(exitCode).toBe(1);
  });
});
