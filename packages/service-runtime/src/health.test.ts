import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { clearHealthChecks, configureHealth, healthRouter, registerHealthCheck } from './health.js';

function buildApp() {
  const app = express();
  app.use(healthRouter());
  return app;
}

describe('health routes', () => {
  beforeEach(() => {
    clearHealthChecks();
    configureHealth({ timeoutMs: 50 });
  });

  afterEach(() => {
    clearHealthChecks();
  });

  test('liveness is ok without checking dependencies', async () => {
    registerHealthCheck('mongo', () => false);
    const response = await request(buildApp()).get('/health/live');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { status: 'alive' }, error: null });
  });

  test('readiness is ok when every registered check passes', async () => {
    registerHealthCheck('mongo', () => true);
    registerHealthCheck('redis', async () => true);
    const response = await request(buildApp()).get('/health/ready');
    expect(response.status).toBe(200);
    expect(response.body.data.checks).toEqual(['mongo', 'redis']);
  });

  test('readiness returns 503 and names every failing dependency', async () => {
    registerHealthCheck('mongo', () => true);
    registerHealthCheck('redis', () => false);
    const response = await request(buildApp()).get('/health/ready');
    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      success: false,
      error: 'Dependency unavailable',
      failing: ['redis'],
    });
  });

  test('a check that throws counts as failing', async () => {
    registerHealthCheck('redis', () => {
      throw new Error('connection refused');
    });
    const response = await request(buildApp()).get('/health/ready');
    expect(response.status).toBe(503);
    expect(response.body.failing).toEqual(['redis']);
  });

  test('a check that hangs is cut off by the timeout and counts as failing', async () => {
    registerHealthCheck('mongo', () => new Promise<boolean>(() => undefined));
    const response = await request(buildApp()).get('/health/ready');
    expect(response.status).toBe(503);
    expect(response.body.failing).toEqual(['mongo']);
  });
});
