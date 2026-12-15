import { describe, expect, test } from 'vitest';
import { createLogger, getLogger, setActiveLogger } from './logger.js';

describe('active logger', () => {
  test('returns a silent logger until an entry point configures one', () => {
    // Act
    const logger = getLogger();

    // Assert
    expect(logger.silent).toBe(true);
  });

  test('returns the logger an entry point set', () => {
    // Arrange
    const configured = createLogger({ service: 'cart', level: 'info', silent: true });

    // Act
    setActiveLogger(configured);

    // Assert
    expect(getLogger()).toBe(configured);
  });
});
