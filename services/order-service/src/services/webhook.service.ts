import { z } from 'zod';
import { verifyWebhookSignature } from '../payments/signatures.js';
import { WEBHOOK_EVENT_RETENTION_MS } from '../constants.js';
import { OrderError } from './order-errors.js';
import type { OrderDeps } from './order-deps.js';
import { markFailed, markPaid } from './order-transitions.js';

export type WebhookOutcome = 'processed' | 'duplicate' | 'ignored';

const paymentEntitySchema = z.object({ id: z.string(), order_id: z.string().nullish() });

const webhookBodySchema = z.object({
  event: z.string(),
  payload: z
    .object({
      payment: z.object({ entity: paymentEntitySchema }).optional(),
      order: z.object({ entity: z.object({ id: z.string() }) }).optional(),
    })
    .optional(),
});

type WebhookBody = z.output<typeof webhookBodySchema>;

// The signature is checked over the raw bytes first, so nothing parsed from an unverified body is
// trusted. The event id is claimed before any state changes; a failed change releases the claim
// so Razorpay's retry gets a second attempt.
export async function handleWebhook(
  deps: OrderDeps,
  rawBody: Buffer,
  headers: Record<string, string | string[] | undefined>,
): Promise<WebhookOutcome> {
  const signature = headers['x-razorpay-signature'];
  const eventId = headers['x-razorpay-event-id'];
  if (typeof signature !== 'string' || typeof eventId !== 'string' || eventId === '') {
    throw new OrderError(400, 'Missing webhook headers');
  }
  if (!verifyWebhookSignature(rawBody, signature, deps.webhookSecret)) {
    throw new OrderError(400, 'Invalid webhook signature');
  }
  const body = parseBody(rawBody);

  const claimed = await deps.repository.claimEvent(
    eventId,
    new Date(deps.now().getTime() + WEBHOOK_EVENT_RETENTION_MS),
  );
  if (!claimed) {
    return 'duplicate';
  }
  try {
    return await applyEvent(deps, body);
  } catch (error) {
    await deps.repository.releaseEvent(eventId);
    throw error;
  }
}

async function applyEvent(deps: OrderDeps, body: WebhookBody): Promise<WebhookOutcome> {
  const payment = body.payload?.payment?.entity;
  const razorpayOrderId = payment?.order_id ?? body.payload?.order?.entity.id;
  if (razorpayOrderId === undefined || razorpayOrderId === null) {
    return 'ignored';
  }
  if (body.event === 'payment.captured' || body.event === 'order.paid') {
    if (payment === undefined) {
      return 'ignored';
    }
    await markPaid(deps, razorpayOrderId, payment.id);
    return 'processed';
  }
  if (body.event === 'payment.failed') {
    await markFailed(deps, razorpayOrderId);
    return 'processed';
  }
  return 'ignored';
}

function parseBody(rawBody: Buffer): WebhookBody {
  let json: unknown;
  try {
    json = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw new OrderError(400, 'Webhook body is not JSON');
  }
  const parsed = webhookBodySchema.safeParse(json);
  if (!parsed.success) {
    throw new OrderError(400, 'Unrecognised webhook payload');
  }
  return parsed.data;
}
