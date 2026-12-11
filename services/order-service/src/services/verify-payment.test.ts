import { describe, expect, it } from 'vitest';
import { verifyPayment } from './verify-payment.js';
import { buildDeps, paymentSignature } from '../test/fakes.js';

const RZP_ORDER = 'order_RZP_1';
const PAYMENT = 'pay_TEST_1';

function seeded() {
  const built = buildDeps({ cartLines: [{ sku: 'TEE', qty: 1 }], prices: { TEE: 100 } });
  return built;
}

describe('verifyPayment', () => {
  it('rejects a bad payment signature and leaves the order untouched', async () => {
    const { deps, memory } = seeded();
    await deps.repository.insertPending({
      orderId: 'ord_1',
      userId: 'user-1',
      lines: [],
      amountPaise: 100,
      currency: 'INR',
      razorpayOrderId: RZP_ORDER,
      expiresAt: new Date(0),
    });

    await expect(
      verifyPayment(deps, 'user-1', {
        razorpay_order_id: RZP_ORDER,
        razorpay_payment_id: PAYMENT,
        razorpay_signature: 'f'.repeat(64),
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(memory.orders.get('ord_1')?.status).toBe('pending');
  });

  it('confirms a genuine signature but reports the status the webhook has set, not one it sets', async () => {
    const { deps } = seeded();
    await deps.repository.insertPending({
      orderId: 'ord_1',
      userId: 'user-1',
      lines: [],
      amountPaise: 100,
      currency: 'INR',
      razorpayOrderId: RZP_ORDER,
      expiresAt: new Date(0),
    });

    const result = await verifyPayment(deps, 'user-1', {
      razorpay_order_id: RZP_ORDER,
      razorpay_payment_id: PAYMENT,
      razorpay_signature: paymentSignature(RZP_ORDER, PAYMENT),
    });

    expect(result).toEqual({ orderId: 'ord_1', status: 'pending' });
  });

  it("hides another user's order behind the same 404 as a missing one", async () => {
    const { deps } = seeded();
    await deps.repository.insertPending({
      orderId: 'ord_1',
      userId: 'user-1',
      lines: [],
      amountPaise: 100,
      currency: 'INR',
      razorpayOrderId: RZP_ORDER,
      expiresAt: new Date(0),
    });

    await expect(
      verifyPayment(deps, 'user-2', {
        razorpay_order_id: RZP_ORDER,
        razorpay_payment_id: PAYMENT,
        razorpay_signature: paymentSignature(RZP_ORDER, PAYMENT),
      }),
    ).rejects.toMatchObject({ status: 404 });
  });
});
