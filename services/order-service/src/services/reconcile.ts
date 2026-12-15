import { getLogger } from '@composable/logger';
import { PENDING_ORDER_PAGE_SIZE } from '../constants.js';
import type { OrderDeps } from './order-deps.js';
import { markExpired, markPaid } from './order-transitions.js';

export interface ReconcileReport {
  checked: number;
  paid: number;
  expired: number;
  skipped: number;
}

// Safety net for a webhook that never arrived. Razorpay is asked for the truth about each stale
// pending order, and the same transitions the webhook uses apply the answer.
export async function reconcileStalePending(deps: OrderDeps): Promise<ReconcileReport> {
  const stale = await deps.repository.findStalePending(deps.now());
  const report: ReconcileReport = { checked: 0, paid: 0, expired: 0, skipped: 0 };
  for (const order of stale.slice(0, PENDING_ORDER_PAGE_SIZE)) {
    report.checked += 1;
    let payments;
    try {
      payments = await deps.payments.fetchPayments(order.razorpayOrderId);
    } catch (error) {
      getLogger().error(`reconcile could not read payments for ${order.orderId}`, { error });
      report.skipped += 1;
      continue;
    }
    const captured = payments.find((payment) => payment.status === 'captured');
    if (captured !== undefined) {
      await markPaid(deps, order.razorpayOrderId, captured.id);
      report.paid += 1;
      continue;
    }
    // An authorized payment is still being captured; expiring now would release stock under it.
    // A created or failed attempt is not a payment in progress, so it does not hold the order.
    if (payments.some((payment) => payment.status === 'authorized')) {
      report.skipped += 1;
      continue;
    }
    await markExpired(deps, order);
    report.expired += 1;
  }
  return report;
}
