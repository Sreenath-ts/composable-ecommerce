import { describe, expect, it } from 'vitest';
import { handleWebhook } from './webhook.service.js';
import { buildDeps, NOW, webhookSignature } from '../test/fakes.js';

const RZP_ORDER = 'order_RZP_1';

function body(event: string, paymentId = 'pay_1') {
  return Buffer.from(
    JSON.stringify({
      event,
      payload: {
        payment: { entity: { id: paymentId, order_id: RZP_ORDER, status: 'captured' } },
      },
    }),
  );
}

function headers(rawBody: Buffer, eventId: string) {
  return {
    'x-razorpay-signature': webhookSignature(rawBody),
    'x-razorpay-event-id': eventId,
  };
}

async function seedPendingOrder(deps: ReturnType<typeof buildDeps>['deps']) {
  await deps.repository.insertPending({
    orderId: 'ord_1',
    userId: 'user-1',
    lines: [{ sku: 'TEE', qty: 2, unitPricePaise: 100, linePaise: 200 }],
    amountPaise: 200,
    currency: 'INR',
    razorpayOrderId: RZP_ORDER,
    expiresAt: new Date(NOW.getTime() + 60_000),
  });
}

describe('handleWebhook', () => {
  it('rejects a bad signature before claiming the event id or touching the order', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const rawBody = body('payment.captured');

    await expect(
      handleWebhook(built.deps, rawBody, {
        'x-razorpay-signature': 'f'.repeat(64),
        'x-razorpay-event-id': 'evt_1',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(built.memory.events.size).toBe(0);
    expect(built.memory.orders.get('ord_1')?.status).toBe('pending');
  });

  it('rejects a body whose bytes changed after Razorpay signed it', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const signedBody = body('payment.captured');
    const tamperedBody = Buffer.from(signedBody.toString().replace('pay_1', 'pay_9'));

    await expect(
      handleWebhook(built.deps, tamperedBody, headers(signedBody, 'evt_1')),
    ).rejects.toMatchObject({ status: 400 });
    expect(built.memory.orders.get('ord_1')?.status).toBe('pending');
  });

  it('processes a repeated event id once, so the order is paid and announced once', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const rawBody = body('payment.captured');

    const first = await handleWebhook(built.deps, rawBody, headers(rawBody, 'evt_dup'));
    const second = await handleWebhook(built.deps, rawBody, headers(rawBody, 'evt_dup'));

    expect(first).toBe('processed');
    expect(second).toBe('duplicate');
    expect(built.memory.orders.get('ord_1')?.status).toBe('paid');
    expect(built.published.filter((event) => event.name === 'order.paid')).toHaveLength(1);
  });

  it('keeps an order paid when payment.failed arrives after payment.captured', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const captured = body('payment.captured');
    const failed = body('payment.failed');

    await handleWebhook(built.deps, captured, headers(captured, 'evt_captured'));
    const outcome = await handleWebhook(built.deps, failed, headers(failed, 'evt_failed'));

    expect(outcome).toBe('processed');
    expect(built.memory.orders.get('ord_1')?.status).toBe('paid');
    expect(built.released).toEqual([]);
  });

  it('releases the stock of an order that fails while still pending', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const failed = body('payment.failed');

    await handleWebhook(built.deps, failed, headers(failed, 'evt_failed'));

    expect(built.memory.orders.get('ord_1')?.status).toBe('failed');
    expect(built.released).toEqual([{ sku: 'TEE', qty: 2 }]);
  });

  it('pays an order whose earlier payment attempt failed, since Razorpay orders allow retries', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const failed = body('payment.failed', 'pay_attempt_1');
    const captured = body('payment.captured', 'pay_attempt_2');

    await handleWebhook(built.deps, failed, headers(failed, 'evt_failed'));
    await handleWebhook(built.deps, captured, headers(captured, 'evt_captured'));

    expect(built.memory.orders.get('ord_1')?.status).toBe('paid');
    expect(built.memory.orders.get('ord_1')?.paymentId).toBe('pay_attempt_2');
    expect(built.published.filter((event) => event.name === 'order.paid')).toHaveLength(1);
  });

  it('takes the stock again when a failed order is paid', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const failed = body('payment.failed', 'pay_attempt_1');
    const captured = body('payment.captured', 'pay_attempt_2');

    await handleWebhook(built.deps, failed, headers(failed, 'evt_failed'));
    await handleWebhook(built.deps, captured, headers(captured, 'evt_captured'));

    expect(built.reserved).toEqual([{ sku: 'TEE', qty: 2 }]);
    const paid = built.published.find((event) => event.name === 'order.paid');
    expect(paid?.payload).toMatchObject({ lines: [{ sku: 'TEE', qty: 2, reservedQty: 2 }] });
  });

  it('records a late payment with no reservation when the stock is gone', async () => {
    const built = buildDeps({ stock: { TEE: 'insufficient' } });
    await seedPendingOrder(built.deps);
    const failed = body('payment.failed', 'pay_attempt_1');
    const captured = body('payment.captured', 'pay_attempt_2');

    await handleWebhook(built.deps, failed, headers(failed, 'evt_failed'));
    await handleWebhook(built.deps, captured, headers(captured, 'evt_captured'));

    expect(built.memory.orders.get('ord_1')?.status).toBe('paid');
    const paid = built.published.find((event) => event.name === 'order.paid');
    expect(paid?.payload).toMatchObject({ lines: [{ sku: 'TEE', qty: 2, reservedQty: 0 }] });
  });

  it('frees the event id when processing fails, so Razorpay retry is applied', async () => {
    const built = buildDeps();
    await seedPendingOrder(built.deps);
    const rawBody = body('payment.captured');
    let shouldFail = true;
    const originalPublish = built.deps.events.orderPaid;
    built.deps.events.orderPaid = async (event) => {
      if (shouldFail) {
        shouldFail = false;
        throw new Error('stream unavailable');
      }
      await originalPublish(event);
    };

    await expect(
      handleWebhook(built.deps, rawBody, headers(rawBody, 'evt_retry')),
    ).rejects.toThrow();
    const retry = await handleWebhook(built.deps, rawBody, headers(rawBody, 'evt_retry'));

    expect(retry).toBe('processed');
    expect(built.published.filter((event) => event.name === 'order.paid')).toHaveLength(1);
  });

  it('answers 400 when the event id header is missing', async () => {
    const built = buildDeps();
    const rawBody = body('payment.captured');

    await expect(
      handleWebhook(built.deps, rawBody, { 'x-razorpay-signature': webhookSignature(rawBody) }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
