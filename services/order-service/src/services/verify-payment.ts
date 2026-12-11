import { verifyPaymentSignature } from '../payments/signatures.js';
import type { VerifyPaymentBody, VerifyPaymentResult } from '@composable/shared-types';
import { OrderError } from './order-errors.js';
import type { OrderDeps } from './order-deps.js';

// The browser callback only proves the payment is genuine. It never sets the order's status:
// the signed webhook does that, so a forged success page cannot mark anything paid.
export async function verifyPayment(
  deps: OrderDeps,
  userId: string,
  body: VerifyPaymentBody,
): Promise<VerifyPaymentResult> {
  const genuine = verifyPaymentSignature({
    orderId: body.razorpay_order_id,
    paymentId: body.razorpay_payment_id,
    signature: body.razorpay_signature,
    keySecret: deps.keySecret,
  });
  if (!genuine) {
    throw new OrderError(400, 'Payment signature is invalid');
  }
  const order = await deps.repository.findByRazorpayOrderId(body.razorpay_order_id);
  if (order === null || order.userId !== userId) {
    throw new OrderError(404, 'Order not found');
  }
  return { orderId: order.orderId, status: order.status };
}
