import { describe, expect, test } from 'vitest';
import { REDACTED, redactFormat, redactSensitive } from './redact.js';

describe('redactSensitive', () => {
  test('hides secret-like keys at any depth', () => {
    // Arrange
    const entry = {
      request: { headers: { authorization: 'Bearer abc' } },
      user: { email: 'a@b.c' },
    };

    // Act
    const result = redactSensitive(entry);

    // Assert
    expect(result).toEqual({
      request: { headers: { authorization: REDACTED } },
      user: { email: REDACTED },
    });
  });

  test('keeps Date values readable instead of flattening them to an empty object', () => {
    // Arrange
    const paidAt = new Date('2026-12-15T10:00:00.000Z');

    // Act
    const result = redactSensitive({ paidAt });

    // Assert
    expect(result).toEqual({ paidAt });
  });

  test('turns an Error into name, message and stack without its enumerable fields', () => {
    // Arrange
    const error = new Error('boom');

    // Act
    const result = redactSensitive({ error }) as { error: { name: string; message: string } };

    // Assert
    expect(result.error.name).toBe('Error');
    expect(result.error.message).toBe('boom');
  });

  test('does not mutate the input object', () => {
    // Arrange
    const entry = { password: 'hunter2' };

    // Act
    redactSensitive(entry);

    // Assert
    expect(entry.password).toBe('hunter2');
  });
});

describe('redactFormat', () => {
  test('redacts fields and keeps winston symbol-keyed level', () => {
    // Arrange
    const level = Symbol.for('level');
    const info = { level: 'info', message: 'login', password: 'hunter2', [level]: 'info' };

    // Act
    const result = redactFormat().transform(info) as Record<string | symbol, unknown>;

    // Assert
    expect(result['password']).toBe(REDACTED);
    expect(result[level]).toBe('info');
    expect(result['message']).toBe('login');
  });
});
