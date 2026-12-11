import { describe, expect, it } from 'vitest';
import { reconcileStalePending } from './reconcile.js';
import { buildDeps, NOW } from '../test/fakes.js';

const PAST = new Date(NOW.getTime() - 60_000);
const FUTURE = new Date(NOW.getTime() + 60_000);

async function seed(
  deps: ReturnType<typeof buildDeps>['deps'],
  orderId: string,
  expiresAt: Date,
  razorpayOrderId = `order_${orderId}`,
) {
  await deps.repository.insertPending({
    orderId,
    userId: 'user-1',
    lines: [{ sku: 'TEE', qty: 1, unitPricePaise: 100, linePaise: 100 }],
    amountPaise: 100,
    currency: 'INR',
    razorpayOrderId,
    expiresAt,
  });
}

describe('reconcileStalePending', () => {
  it('marks an overdue order paid when Razorpay reports a captured payment', async () => {
    const built = buildDeps({
      providerOptions: { payments: [{ id: 'pay_9', status: 'captured' }] },
    });
    await seed(built.deps, 'ord_1', PAST);

    const report = await reconcileStalePending(built.deps);

    expect(report).toMatchObject({ checked: 1, paid: 1, expired: 0 });
    expect(built.memory.orders.get('ord_1')?.status).toBe('paid');
    expect(built.published.map((event) => event.name)).toEqual(['order.paid']);
  });

  it('expires an overdue order with no payment and gives its stock back', async () => {
    const built = buildDeps({ providerOptions: { payments: [] } });
    await seed(built.deps, 'ord_2', PAST);

    const report = await reconcileStalePending(built.deps);

    expect(report).toMatchObject({ expired: 1 });
    expect(built.memory.orders.get('ord_2')?.status).toBe('expired');
    expect(built.released).toEqual([{ sku: 'TEE', qty: 1 }]);
  });

  it('leaves an order alone while its payment is still being captured', async () => {
    const built = buildDeps({
      providerOptions: { payments: [{ id: 'pay_3', status: 'authorized' }] },
    });
    await seed(built.deps, 'ord_3', PAST);

    const report = await reconcileStalePending(built.deps);

    expect(report).toMatchObject({ skipped: 1, expired: 0 });
    expect(built.memory.orders.get('ord_3')?.status).toBe('pending');
    expect(built.released).toEqual([]);
  });

  it('expires an order whose only payment attempt was abandoned at the checkout', async () => {
    const built = buildDeps({
      providerOptions: { payments: [{ id: 'pay_4', status: 'created' }] },
    });
    await seed(built.deps, 'ord_4', PAST);

    await reconcileStalePending(built.deps);

    expect(built.memory.orders.get('ord_4')?.status).toBe('expired');
  });

  it('does not look at orders that are not overdue yet', async () => {
    const built = buildDeps({ providerOptions: { payments: [] } });
    await seed(built.deps, 'ord_5', FUTURE);

    const report = await reconcileStalePending(built.deps);

    expect(report.checked).toBe(0);
    expect(built.memory.orders.get('ord_5')?.status).toBe('pending');
  });
});
