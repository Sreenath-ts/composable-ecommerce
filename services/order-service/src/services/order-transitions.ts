import { getLogger } from '@composable/logger';
import type { OrderRecord } from '../models/order.model.js';
import type { StoredLine } from '../repository/order.repository.js';
import type { OrderDeps } from './order-deps.js';

export type TransitionResult = 'paid' | 'failed' | 'expired' | 'unchanged' | 'unknown';

type StoredOrderLine = OrderRecord['lines'][number];
type HeldLine = { sku: string; qty: number; reservedQty?: number | null };

// Paid is reachable from pending, expired and failed: a Razorpay order accepts several payment
// attempts, so an earlier failed attempt must not block a later capture.
// order.paid is written after the status change, so a failed write leaves the flag unset and the
// retry (Razorpay redelivers a webhook that was not acknowledged) writes it again.
export async function markPaid(
  deps: OrderDeps,
  razorpayOrderId: string,
  paymentId: string,
): Promise<TransitionResult> {
  const found = await deps.repository.findByRazorpayOrderId(razorpayOrderId);
  if (found === null) {
    return 'unknown';
  }
  let order: OrderRecord | null = found;
  let changed = false;
  if (found.status === 'pending') {
    order = await deps.repository.transition(found.orderId, ['pending'], 'paid', paymentId);
    changed = order !== null;
  } else if (found.status === 'expired' || found.status === 'failed') {
    order = await payAfterRelease(deps, found, paymentId);
    changed = order !== null;
  }
  if (order === null || order.status !== 'paid' || order.paidEventPublished) {
    return 'unchanged';
  }
  await deps.events.orderPaid({
    orderId: order.orderId,
    userId: order.userId,
    lines: order.lines.map(eventLine),
    amountTotal: order.amountPaise,
    currency: order.currency,
    occurredAt: deps.now().toISOString(),
  });
  await deps.repository.markPaidEventPublished(order.orderId);
  return changed ? 'paid' : 'unchanged';
}

// The stock was released when the order failed or expired, so it is taken again before the money
// is recorded. Units that cannot be taken again are recorded with no reservation, so inventory
// never clears units that belong to another checkout.
async function payAfterRelease(
  deps: OrderDeps,
  found: OrderRecord,
  paymentId: string,
): Promise<OrderRecord | null> {
  const lines = await reReserve(deps, found.lines);
  const order = await deps.repository.transition(
    found.orderId,
    [found.status],
    'paid',
    paymentId,
    lines,
  );
  if (order === null) {
    await releaseUnits(deps, lines);
    return null;
  }
  const missed = lines.filter((line) => heldUnits(line) < line.qty).map((line) => line.sku);
  getLogger().warn(
    `order ${found.orderId} was paid after ${found.status}; ` +
      (missed.length === 0
        ? 'stock was taken again'
        : `no stock for ${missed.join(', ')}, recorded as oversold`),
  );
  return order;
}

async function reReserve(deps: OrderDeps, lines: StoredOrderLine[]): Promise<StoredLine[]> {
  const result: StoredLine[] = [];
  for (const line of lines) {
    const outcome = await deps.reserve(line.sku, line.qty);
    result.push({ ...line, reservedQty: outcome === 'ok' ? line.qty : 0 });
  }
  return result;
}

export async function markFailed(
  deps: OrderDeps,
  razorpayOrderId: string,
): Promise<TransitionResult> {
  const found = await deps.repository.findByRazorpayOrderId(razorpayOrderId);
  if (found === null) {
    return 'unknown';
  }
  const failed = await deps.repository.transition(found.orderId, ['pending'], 'failed');
  if (failed === null) {
    return 'unchanged';
  }
  await releaseUnits(deps, failed.lines);
  return 'failed';
}

export async function markExpired(deps: OrderDeps, order: OrderRecord): Promise<TransitionResult> {
  const expired = await deps.repository.transition(order.orderId, ['pending'], 'expired');
  if (expired === null) {
    return 'unchanged';
  }
  await releaseUnits(deps, expired.lines);
  return 'expired';
}

// Releases run only after a transition succeeded, and a transition succeeds once, so each order
// gives its stock back once. Only the units the order holds are released.
async function releaseUnits(deps: OrderDeps, lines: HeldLine[]): Promise<void> {
  for (const line of lines) {
    const units = heldUnits(line);
    if (units === 0) {
      continue;
    }
    const outcome = await deps.release(line.sku, units);
    if (outcome !== 'ok') {
      getLogger().error(`release of ${units} x ${line.sku} returned ${outcome}`);
    }
  }
}

// Orders created before reservedQty existed hold their full quantity.
function heldUnits(line: HeldLine): number {
  return line.reservedQty ?? line.qty;
}

function eventLine(line: StoredOrderLine) {
  return { sku: line.sku, qty: line.qty, reservedQty: heldUnits(line) };
}
