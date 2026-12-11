import { createHmac, timingSafeEqual } from 'node:crypto';

// Payment signature: Razorpay Checkout signs "order_id|payment_id" with the key secret. Proves the
// browser callback came from a real payment on our order.
export function verifyPaymentSignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const expected = hmacHex(`${input.orderId}|${input.paymentId}`, input.keySecret);
  return sameHex(expected, input.signature);
}

// Webhook signature: Razorpay signs the exact request bytes with the webhook secret. Any byte
// changed on the way (including by a body parser) makes the check fail, so it must see the raw body.
export function verifyWebhookSignature(
  rawBody: Buffer,
  signature: string,
  webhookSecret: string,
): boolean {
  return sameHex(hmacHex(rawBody, webhookSecret), signature);
}

function hmacHex(message: string | Buffer, secret: string): string {
  return createHmac('sha256', secret).update(message).digest('hex');
}

// timingSafeEqual throws on unequal lengths, and an early return on mismatch would leak how many
// leading characters matched. Both checks run before any byte comparison.
function sameHex(expected: string, actual: string): boolean {
  if (actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(actual, 'utf8'));
}
