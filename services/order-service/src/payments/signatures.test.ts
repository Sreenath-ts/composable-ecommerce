import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyPaymentSignature, verifyWebhookSignature } from './signatures.js';

const KEY_SECRET = 'test_key_secret_value';
const WEBHOOK_SECRET = 'test_webhook_secret_value';

function hmac(message: string | Buffer, secret: string): string {
  return createHmac('sha256', secret).update(message).digest('hex');
}

describe('verifyPaymentSignature', () => {
  const orderId = 'order_TEST123';
  const paymentId = 'pay_TEST456';

  it('accepts the signature Razorpay Checkout returns for this order and payment', () => {
    const signature = hmac(`${orderId}|${paymentId}`, KEY_SECRET);

    expect(verifyPaymentSignature({ orderId, paymentId, signature, keySecret: KEY_SECRET })).toBe(
      true,
    );
  });

  it('rejects a signature made for a different payment id', () => {
    const signature = hmac(`${orderId}|pay_OTHER`, KEY_SECRET);

    expect(verifyPaymentSignature({ orderId, paymentId, signature, keySecret: KEY_SECRET })).toBe(
      false,
    );
  });

  it('rejects a signature made with the webhook secret instead of the key secret', () => {
    const signature = hmac(`${orderId}|${paymentId}`, WEBHOOK_SECRET);

    expect(verifyPaymentSignature({ orderId, paymentId, signature, keySecret: KEY_SECRET })).toBe(
      false,
    );
  });

  it('returns false for a signature of the wrong length instead of throwing', () => {
    expect(
      verifyPaymentSignature({ orderId, paymentId, signature: 'abc', keySecret: KEY_SECRET }),
    ).toBe(false);
  });
});

describe('verifyWebhookSignature', () => {
  const rawBody = Buffer.from('{"event":"payment.captured"}');

  it('accepts a signature over the exact raw bytes', () => {
    const signature = hmac(rawBody, WEBHOOK_SECRET);

    expect(verifyWebhookSignature(rawBody, signature, WEBHOOK_SECRET)).toBe(true);
  });

  it('rejects the same signature once one byte of the body changes', () => {
    const signature = hmac(rawBody, WEBHOOK_SECRET);
    const tampered = Buffer.from('{"event":"payment.captured" }');

    expect(verifyWebhookSignature(tampered, signature, WEBHOOK_SECRET)).toBe(false);
  });

  it('rejects a payment signature used as a webhook signature', () => {
    const paymentSignature = hmac('order_TEST123|pay_TEST456', KEY_SECRET);

    expect(verifyWebhookSignature(rawBody, paymentSignature, KEY_SECRET)).toBe(false);
  });

  it('returns false for a missing or malformed header', () => {
    expect(verifyWebhookSignature(rawBody, '', WEBHOOK_SECRET)).toBe(false);
  });
});
