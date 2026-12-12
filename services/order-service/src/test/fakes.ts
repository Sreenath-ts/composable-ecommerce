import { createHmac } from 'node:crypto';
import type { OrderLineDto, OrderStatus } from '@composable/shared-types';
import type { OrderRecord } from '../models/order.model.js';
import type { PaymentProvider, ProviderPayment } from '../payments/razorpay-client.js';
import type { OrderRepository, NewOrder } from '../repository/order.repository.js';
import type { OrderDeps } from '../services/order-deps.js';
import type { StockCallOutcome } from '../clients/inventory-client.js';

export const KEY_ID = 'rzp_test_fake_key_id';
export const KEY_SECRET = 'fake_key_secret_value_for_tests';
export const WEBHOOK_SECRET = 'fake_webhook_secret_value_for_tests';
export const GATEWAY_KEY = 'fake_gateway_signing_key_for_tests_only_32+';
export const NOW = new Date('2026-06-01T10:00:00.000Z');

export function hmacHex(message: string | Buffer, secret: string): string {
  return createHmac('sha256', secret).update(message).digest('hex');
}

export function paymentSignature(razorpayOrderId: string, paymentId: string): string {
  return hmacHex(`${razorpayOrderId}|${paymentId}`, KEY_SECRET);
}

export function webhookSignature(rawBody: Buffer): string {
  return hmacHex(rawBody, WEBHOOK_SECRET);
}

// Keeps records in a Map and applies the same status guard the Mongo version applies in its filter.
export function createMemoryRepository() {
  const orders = new Map<string, OrderRecord>();
  const events = new Set<string>();
  const repository: OrderRepository = {
    async insertPending(order: NewOrder) {
      const record = {
        ...order,
        status: 'pending' as OrderStatus,
        paidEventPublished: false,
        createdAt: NOW,
        updatedAt: NOW,
      } as unknown as OrderRecord;
      orders.set(order.orderId, record);
      return record;
    },
    async findByOrderId(orderId) {
      return orders.get(orderId) ?? null;
    },
    async findByRazorpayOrderId(razorpayOrderId) {
      return (
        [...orders.values()].find((order) => order.razorpayOrderId === razorpayOrderId) ?? null
      );
    },
    async findRecentByUser(userId, limit) {
      return [...orders.values()].filter((order) => order.userId === userId).slice(0, limit);
    },
    async findStalePending(now) {
      return [...orders.values()].filter(
        (order) => order.status === 'pending' && order.expiresAt != null && order.expiresAt <= now,
      );
    },
    async transition(orderId, from, to, paymentId, lines) {
      const current = orders.get(orderId);
      if (current === undefined || !from.includes(current.status)) {
        return null;
      }
      const next = {
        ...current,
        status: to,
        ...(paymentId ? { paymentId } : {}),
        ...(lines ? { lines } : {}),
      } as OrderRecord;
      orders.set(orderId, next);
      return next;
    },
    async markPaidEventPublished(orderId) {
      const current = orders.get(orderId);
      if (current !== undefined) {
        orders.set(orderId, { ...current, paidEventPublished: true } as OrderRecord);
      }
    },
    async claimEvent(eventId) {
      if (events.has(eventId)) {
        return false;
      }
      events.add(eventId);
      return true;
    },
    async releaseEvent(eventId) {
      events.delete(eventId);
    },
  };
  return { repository, orders, events };
}

export function createFakeProvider(
  options: { payments?: ProviderPayment[]; failCreate?: boolean } = {},
) {
  const created: { amountPaise: number; receipt: string }[] = [];
  const provider: PaymentProvider = {
    async createOrder(input) {
      if (options.failCreate) {
        throw new Error('razorpay down');
      }
      created.push({ amountPaise: input.amountPaise, receipt: input.receipt });
      return `order_RZP_${created.length}`;
    },
    async fetchPayments() {
      return options.payments ?? [];
    },
  };
  return { provider, created };
}

export interface BuildOptions {
  cartLines?: { sku: string; qty: number }[];
  prices?: Record<string, number>;
  stock?: Record<string, StockCallOutcome>;
  providerOptions?: Parameters<typeof createFakeProvider>[0];
  pendingTtlMs?: number;
}

// Returns deps plus the calls each fake received, so tests assert on effects instead of internals.
export function buildDeps(options: BuildOptions = {}) {
  const memory = createMemoryRepository();
  const { provider, created } = createFakeProvider(options.providerOptions);
  const reserved: { sku: string; qty: number }[] = [];
  const released: { sku: string; qty: number }[] = [];
  const published: { name: string; payload: unknown }[] = [];
  const cartLines = options.cartLines ?? [];
  const prices = options.prices ?? {};
  const stock = options.stock ?? {};

  const deps: OrderDeps = {
    repository: memory.repository,
    payments: provider,
    readCart: async () => ({ kind: 'found', lines: cartLines }),
    lookupPrices: async (skus) => ({
      kind: 'found',
      variants: skus
        .filter((sku) => prices[sku] !== undefined)
        .map((sku) => ({
          sku,
          productId: 'p',
          slug: sku.toLowerCase(),
          name: sku,
          unitPricePaise: prices[sku] ?? 0,
        })),
    }),
    reserve: async (sku, qty) => {
      reserved.push({ sku, qty });
      return stock[sku] ?? 'ok';
    },
    release: async (sku, qty) => {
      released.push({ sku, qty });
      return 'ok';
    },
    events: {
      orderCreated: async (event) => {
        published.push({ name: 'order.created', payload: event });
      },
      orderPaid: async (event) => {
        published.push({ name: 'order.paid', payload: event });
      },
    },
    keyId: KEY_ID,
    keySecret: KEY_SECRET,
    webhookSecret: WEBHOOK_SECRET,
    currency: 'INR',
    pendingTtlMs: options.pendingTtlMs ?? 30 * 60 * 1000,
    now: () => NOW,
    newOrderId: () => `ord_${memory.orders.size + 1}`,
  };
  return { deps, memory, created, reserved, released, published };
}

export function line(sku: string, qty: number, unitPricePaise: number): OrderLineDto {
  return { sku, qty, unitPricePaise, linePaise: qty * unitPricePaise };
}
