import express from 'express';
import request from 'supertest';
import { describe, expect, test, vi } from 'vitest';
import type { Logger } from '@composable/logger';
import { ConflictError, NotFoundError, UpstreamError } from './app-error.js';
import { createErrorHandler } from './error-handler.js';

function appThatThrows(error: unknown, logger: Logger) {
  const app = express();
  app.use(express.json());
  app.post('/throw', () => {
    throw error;
  });
  app.use(createErrorHandler(logger));
  return app;
}

function spyLogger() {
  const error = vi.fn();
  return { logger: { error } as unknown as Logger, error };
}

describe('createErrorHandler', () => {
  test('returns the typed status and its safe message without logging a client error', async () => {
    // Arrange
    const { logger, error } = spyLogger();

    // Act
    const response = await request(
      appThatThrows(new NotFoundError('Product not found'), logger),
    ).post('/throw');

    // Assert
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ success: false, data: null, error: 'Product not found' });
    expect(error).not.toHaveBeenCalled();
  });

  test('logs an upstream failure with its request id and returns 502', async () => {
    // Arrange
    const { logger, error } = spyLogger();

    // Act
    const response = await request(appThatThrows(new UpstreamError(), logger))
      .post('/throw')
      .set('x-request-id', 'trace-9');

    // Assert
    expect(response.status).toBe(502);
    expect(error).toHaveBeenCalledWith(
      'request failed upstream',
      expect.objectContaining({ requestId: 'trace-9', path: '/throw' }),
    );
  });

  test('maps a malformed JSON body to 400 without leaking the parser message', async () => {
    // Arrange
    const { logger } = spyLogger();

    // Act
    const response = await request(appThatThrows(null, logger))
      .post('/throw')
      .set('content-type', 'application/json')
      .send('{"broken":');

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Malformed request');
  });

  test('returns a generic 500 for an unknown error and logs the full error', async () => {
    // Arrange
    const { logger, error } = spyLogger();
    const failure = new TypeError('secret internal detail');

    // Act
    const response = await request(appThatThrows(failure, logger)).post('/throw');

    // Assert
    expect(response.status).toBe(500);
    expect(response.body.error).toBe('Internal server error');
    expect(JSON.stringify(response.body)).not.toContain('secret internal detail');
    expect(error).toHaveBeenCalledWith(
      'unhandled request error',
      expect.objectContaining({ error: failure }),
    );
  });

  test('keeps conflict as a 409 for a typed error', async () => {
    // Arrange
    const { logger } = spyLogger();

    // Act
    const response = await request(
      appThatThrows(new ConflictError('Already reserved'), logger),
    ).post('/throw');

    // Assert
    expect(response.status).toBe(409);
  });
});
