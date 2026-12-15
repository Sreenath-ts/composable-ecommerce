import { getLogger } from '@composable/logger';
import type { CreateOrderResponse } from '@composable/shared-types';
import { OrderError } from './order-errors.js';
import type { OrderDeps } from './order-deps.js';
import type { StoredLine } from '../repository/order.repository.js';

// The browser sends no amounts. Lines come from the user's server cart and prices from catalog,
// so the amount Razorpay charges is always what our database says.
export async function createOrder(
  deps: OrderDeps,
  userId: string,
  identityHeaders: Record<string, string>,
): Promise<CreateOrderResponse> {
  const cart = await deps.readCart(identityHeaders);
  if (cart.kind === 'unauthorized') {
    throw new OrderError(401, 'Not signed in');
  }
  if (cart.kind === 'failed') {
    throw new OrderError(503, 'Cart unavailable');
  }
  if (cart.lines.length === 0) {
    throw new OrderError(400, 'Cart is empty');
  }

  const prices = await deps.lookupPrices(cart.lines.map((line) => line.sku));
  if (prices.kind === 'failed') {
    throw new OrderError(503, 'Catalog unavailable');
  }
  const priceBySku = new Map(prices.variants.map((variant) => [variant.sku, variant]));
  const unknown = cart.lines.filter((line) => !priceBySku.has(line.sku)).map((line) => line.sku);
  if (unknown.length > 0) {
    throw new OrderError(409, `No longer available: ${unknown.join(', ')}`);
  }

  const lines: StoredLine[] = cart.lines.map((line) => {
    const unitPricePaise = priceBySku.get(line.sku)?.unitPricePaise ?? 0;
    return {
      sku: line.sku,
      qty: line.qty,
      unitPricePaise,
      linePaise: unitPricePaise * line.qty,
      reservedQty: line.qty,
    };
  });
  const amountPaise = lines.reduce((sum, line) => sum + line.linePaise, 0);

  await reserveAll(deps, lines);
  const orderId = deps.newOrderId();
  try {
    const razorpayOrderId = await deps.payments.createOrder({
      amountPaise,
      currency: deps.currency,
      receipt: orderId,
    });
    const expiresAt = new Date(deps.now().getTime() + deps.pendingTtlMs);
    await deps.repository.insertPending({
      orderId,
      userId,
      lines,
      amountPaise,
      currency: deps.currency,
      razorpayOrderId,
      expiresAt,
    });
    await deps.events.orderCreated({
      orderId,
      lines: lines.map((line) => ({ sku: line.sku, qty: line.qty })),
      occurredAt: deps.now().toISOString(),
    });
    return { orderId, razorpayOrderId, amountPaise, currency: deps.currency, keyId: deps.keyId };
  } catch (error) {
    getLogger().error('order could not be created at the payment provider', { error });
    await releaseAll(deps, lines);
    throw new OrderError(502, 'Payment provider unavailable');
  }
}

// All or nothing: a partial reservation is undone before the caller hears about it.
async function reserveAll(deps: OrderDeps, lines: StoredLine[]): Promise<void> {
  const reserved: StoredLine[] = [];
  for (const line of lines) {
    const outcome = await deps.reserve(line.sku, line.qty);
    if (outcome !== 'ok') {
      await releaseAll(deps, reserved);
      throw stockError(line.sku, outcome);
    }
    reserved.push(line);
  }
}

function stockError(sku: string, outcome: 'insufficient' | 'unknown' | 'failed'): OrderError {
  if (outcome === 'insufficient') {
    return new OrderError(409, `Not enough stock for ${sku}`);
  }
  if (outcome === 'unknown') {
    return new OrderError(409, `No longer available: ${sku}`);
  }
  return new OrderError(503, 'Inventory unavailable');
}

async function releaseAll(deps: OrderDeps, lines: StoredLine[]): Promise<void> {
  for (const line of lines) {
    await deps.release(line.sku, line.qty);
  }
}
