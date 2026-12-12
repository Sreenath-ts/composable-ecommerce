import type {
  CartLine,
  CartViewDto,
  CartUpdatedEvent,
  OrderPaidEvent,
  VariantPriceDto,
} from '@composable/shared-types';
import type { CartRepository } from '../repository/cart.repository.js';
import type { OrderLedger } from '../repository/order-ledger.repository.js';
import type { VariantsLookup } from '../catalog-client.js';
import { buildCartView } from './cart-view.js';
import { addLines, removePurchased, withQuantity } from './cart-lines.js';

export type CartOutcome =
  | { status: 'ok'; view: CartViewDto }
  | { status: 'unknown-sku'; sku: string }
  | { status: 'catalog-unavailable' };

export interface CartServiceDeps {
  repository: CartRepository;
  orderLedger: OrderLedger;
  lookupVariants: (skus: string[]) => Promise<VariantsLookup>;
  publishCartUpdated: (event: CartUpdatedEvent) => Promise<unknown>;
  now: () => Date;
}

interface PriceResult {
  prices: Map<string, VariantPriceDto>;
  unknown: string[];
  failed: boolean;
}

export interface CartService {
  getCart(userId: string): Promise<CartOutcome>;
  setLine(userId: string, sku: string, qty: number): Promise<CartOutcome>;
  mergeGuestLines(userId: string, guestLines: CartLine[]): Promise<CartOutcome>;
  applyOrderPaid(event: OrderPaidEvent): Promise<void>;
}

export function createCartService(deps: CartServiceDeps): CartService {
  // Every write re-prices the whole cart so the subtotal always reflects current catalog prices.
  async function commit(userId: string, lines: CartLine[]): Promise<CartOutcome> {
    const priced = await priceSkus(
      deps.lookupVariants,
      lines.map((line) => line.sku),
    );
    if (priced.failed) {
      return { status: 'catalog-unavailable' };
    }
    const saved = await deps.repository.replaceLines(userId, lines);
    const view = buildCartView(saved.lines, priced.prices);
    await deps.publishCartUpdated({
      userId,
      cartId: saved.cartId,
      itemCount: view.itemCount,
      subtotal: view.subtotalPaise,
      occurredAt: deps.now().toISOString(),
    });
    return { status: 'ok', view };
  }

  return {
    async getCart(userId) {
      const saved = await deps.repository.findLines(userId);
      const priced = await priceSkus(
        deps.lookupVariants,
        saved.lines.map((line) => line.sku),
      );
      if (priced.failed) {
        return { status: 'catalog-unavailable' };
      }
      return { status: 'ok', view: buildCartView(saved.lines, priced.prices) };
    },

    async setLine(userId, sku, qty) {
      if (qty > 0) {
        const priced = await priceSkus(deps.lookupVariants, [sku]);
        if (priced.failed) {
          return { status: 'catalog-unavailable' };
        }
        if (priced.unknown.includes(sku)) {
          return { status: 'unknown-sku', sku };
        }
      }
      const saved = await deps.repository.findLines(userId);
      return commit(userId, withQuantity(saved.lines, sku, qty));
    },

    async mergeGuestLines(userId, guestLines) {
      const priced = await priceSkus(
        deps.lookupVariants,
        guestLines.map((line) => line.sku),
      );
      if (priced.failed) {
        return { status: 'catalog-unavailable' };
      }
      // A guest line for a removed product is dropped here rather than failing the whole merge.
      const known = guestLines.filter((line) => !priced.unknown.includes(line.sku));
      const saved = await deps.repository.findLines(userId);
      return commit(userId, addLines(saved.lines, known));
    },

    // A failed catalog lookup throws so the consumer retries; the claim is released first so the retry runs.
    async applyOrderPaid(event) {
      const isFirstApplication = await deps.orderLedger.claim(event.orderId);
      if (!isFirstApplication) {
        return;
      }
      try {
        const saved = await deps.repository.findLines(event.userId);
        const outcome = await commit(event.userId, removePurchased(saved.lines, event.lines));
        if (outcome.status !== 'ok') {
          throw new Error(`cart for order ${event.orderId} not updated: ${outcome.status}`);
        }
      } catch (error) {
        await deps.orderLedger.release(event.orderId);
        throw error;
      }
    },
  };
}

async function priceSkus(
  lookupVariants: CartServiceDeps['lookupVariants'],
  skus: string[],
): Promise<PriceResult> {
  const unique = [...new Set(skus)];
  if (unique.length === 0) {
    return { prices: new Map(), unknown: [], failed: false };
  }
  const result = await lookupVariants(unique);
  if (result.kind === 'failed') {
    return { prices: new Map(), unknown: [], failed: true };
  }
  const prices = new Map(result.variants.map((variant) => [variant.sku, variant]));
  return { prices, unknown: unique.filter((sku) => !prices.has(sku)), failed: false };
}
