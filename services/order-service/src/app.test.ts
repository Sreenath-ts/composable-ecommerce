import { signUserHeaders } from '@composable/internal-auth';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { buildDeps, GATEWAY_KEY, webhookSignature } from './test/fakes.js';

const app = (deps: ReturnType<typeof buildDeps>['deps']) => createApp(deps, GATEWAY_KEY);

describe('order routes over HTTP', () => {
  it('refuses order creation without a signed identity', async () => {
    const built = buildDeps({ cartLines: [{ sku: 'TEE', qty: 1 }], prices: { TEE: 100 } });

    const response = await request(app(built.deps)).post('/api/orders');

    expect(response.status).toBe(401);
    expect(built.created).toEqual([]);
  });

  it('creates an order for a signed user and returns only the public key id', async () => {
    const built = buildDeps({ cartLines: [{ sku: 'TEE', qty: 1 }], prices: { TEE: 100 } });

    const response = await request(app(built.deps))
      .post('/api/orders')
      .set(signUserHeaders('user-1', GATEWAY_KEY));

    expect(response.status).toBe(201);
    expect(response.body.data.keyId).toBe('rzp_test_fake_key_id');
    expect(JSON.stringify(response.body)).not.toContain('fake_key_secret');
  });

  it('lists only the signed-in user orders', async () => {
    const built = buildDeps();
    const seed = (orderId: string, userId: string) =>
      built.deps.repository.insertPending({
        orderId,
        userId,
        lines: [{ sku: 'TEE', qty: 1, unitPricePaise: 100, linePaise: 100 }],
        amountPaise: 100,
        currency: 'INR',
        razorpayOrderId: `rzp-${orderId}`,
        expiresAt: new Date('2026-06-02T10:00:00.000Z'),
      });
    await seed('o-mine', 'user-1');
    await seed('o-other', 'user-2');

    const response = await request(app(built.deps))
      .get('/api/orders')
      .set(signUserHeaders('user-1', GATEWAY_KEY));

    expect(response.status).toBe(200);
    expect(response.body.data.map((order: { orderId: string }) => order.orderId)).toEqual([
      'o-mine',
    ]);
    expect(JSON.stringify(response.body)).not.toContain('razorpayOrderId');
  });

  it('verifies the webhook over the exact bytes, so a valid signature gets through', async () => {
    const built = buildDeps();
    const rawBody = Buffer.from(JSON.stringify({ event: 'ping', payload: {} }));

    const response = await request(app(built.deps))
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', webhookSignature(rawBody))
      .set('x-razorpay-event-id', 'evt_http_1')
      .send(rawBody.toString());

    expect(response.status).toBe(200);
    expect(response.body.data.outcome).toBe('ignored');
  });

  it('rejects a webhook with a bad signature before any state changes', async () => {
    const built = buildDeps();
    const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: {} }));

    const response = await request(app(built.deps))
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'f'.repeat(64))
      .set('x-razorpay-event-id', 'evt_http_2')
      .send(rawBody.toString());

    expect(response.status).toBe(400);
    expect(built.memory.events.size).toBe(0);
  });

  it('does not require a cookie or identity on the webhook route', async () => {
    const built = buildDeps();
    const rawBody = Buffer.from('{}');

    const response = await request(app(built.deps))
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', webhookSignature(rawBody))
      .set('x-razorpay-event-id', 'evt_http_3')
      .send(rawBody.toString());

    expect(response.status).not.toBe(401);
  });
});
