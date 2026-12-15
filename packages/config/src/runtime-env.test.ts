import { describe, expect, test } from 'vitest';
import { loadRuntimeConfig } from './runtime-env.js';

const validEnv = { LOG_LEVEL: 'info', SHUTDOWN_TIMEOUT_MS: '10000' };

describe('loadRuntimeConfig', () => {
  test('parses the log level and shutdown timeout as numbers', () => {
    // Act
    const config = loadRuntimeConfig(validEnv);

    // Assert
    expect(config.LOG_LEVEL).toBe('info');
    expect(config.SHUTDOWN_TIMEOUT_MS).toBe(10000);
  });

  test('rejects a shutdown timeout below one second', () => {
    // Act and Assert
    expect(() => loadRuntimeConfig({ ...validEnv, SHUTDOWN_TIMEOUT_MS: '200' })).toThrow(
      /SHUTDOWN_TIMEOUT_MS/,
    );
  });
});
