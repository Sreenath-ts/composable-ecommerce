import type { CartLine, CartUpdatedEvent, VariantPriceDto } from '@composable/shared-types';
import { describe, expect, it } from 'vitest';
import type { VariantsLookup } from '../catalog-client.js';
import type { CartRepository, SavedCart } from '../repository/cart.repository.js';
import type { OrderLedger } from '../repository/order-ledger.repository.js';
import { createCartService, type CartOutcome } from './cart.service.js';

const PRICES: Record<string, VariantPriceDto> = {
  'SKU-TEE': { sku: 'SKU-TEE', productId: 'p1', slug: 'tee', name: 'Tee', unitPricePaise: 49900 },
  'SKU-MUG': { sku: 'SKU-MUG', productId: 'p2', slug: 'mug', name: 'Mug', unitPricePaise: 1200 },
};

// In-memory repository: the service's behaviour does not depend on Mongo, so this runs everywhere.
class MemoryCarts implements CartRepository {
  private readonly carts = new Map<string, CartLine[]>();

  async findLines(userId: string): Promise<SavedCart> {
    return { cartId: `cart-${userId}`, lines: this.carts.get(userId) ?? [] };
  }

  async replaceLines(userId: string, lines: CartLine[]): Promise<SavedCart> {
    this.carts.set(userId, lines);
    return { cartId: `cart-${userId}`, lines };
  }
}

// Mirrors the Mongo ledger: claim is true only the first time an order id is seen.
class MemoryLedger implements OrderLedger {
  readonly claimed = new Set<string>();

  async claim(orderId: string): Promise<boolean> {
    if (this.claimed.has(orderId)) {
      return false;
    }
    this.claimed.add(orderId);
    return true;
  }

  async release(orderId: string): Promise<void> {
    this.claimed.delete(orderId);
  }
}

function setup(lookup: (skus: string[]) => VariantsLookup = knownLookup) {
  const repository = new MemoryCarts();
  const published: CartUpdatedEvent[] = [];
  const cart = createCartService({
    repository,
    orderLedger: new MemoryLedger(),
    lookupVariants: async (skus) => lookup(skus),
    publishCartUpdated: async (event) => {
      published.push(event);
    },
    now: () => new Date('2026-01-01T00:00:00.000Z'),
  });
  return { cart, published };
}

function knownLookup(skus: string[]): VariantsLookup {
  const variants = skus.flatMap((sku) => (PRICES[sku] ? [PRICES[sku]] : []));
  return { kind: 'found', variants };
}

function expectOk(outcome: CartOutcome) {
  if (outcome.status !== 'ok') {
    throw new Error(`expected ok, got ${outcome.status}`);
  }
  return outcome.view;
}

describe('cart service', () => {
  it('adds a line, prices it, and publishes one cart.updated', async () => {
    const { cart, published } = setup();

    const view = expectOk(await cart.setLine('u-1', 'SKU-TEE', 2));

    expect(view).toMatchObject({ itemCount: 2, subtotalPaise: 99800 });
    expect(published).toEqual([
      {
        userId: 'u-1',
        cartId: 'cart-u-1',
        itemCount: 2,
        subtotal: 99800,
        occurredAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
  });

  it('removes a line when its quantity is set to zero', async () => {
    const { cart } = setup();
    await cart.setLine('u-1', 'SKU-TEE', 1);

    const view = expectOk(await cart.setLine('u-1', 'SKU-TEE', 0));

    expect(view.lines).toEqual([]);
  });

  it('rejects an unknown SKU without writing or publishing', async () => {
    const { cart, published } = setup();

    const outcome = await cart.setLine('u-1', 'SKU-NOPE', 1);

    expect(outcome).toEqual({ status: 'unknown-sku', sku: 'SKU-NOPE' });
    expect(published).toEqual([]);
  });

  it('refuses a write while the catalog is unreachable', async () => {
    const { cart, published } = setup(() => ({ kind: 'failed' }));

    const outcome = await cart.setLine('u-1', 'SKU-TEE', 1);

    expect(outcome).toEqual({ status: 'catalog-unavailable' });
    expect(published).toEqual([]);
  });

  it('merges guest lines by adding quantities and drops unknown SKUs', async () => {
    const { cart } = setup();
    await cart.setLine('u-1', 'SKU-TEE', 1);

    const view = expectOk(
      await cart.mergeGuestLines('u-1', [
        { sku: 'SKU-TEE', qty: 2 },
        { sku: 'SKU-MUG', qty: 1 },
        { sku: 'SKU-GONE', qty: 5 },
      ]),
    );

    expect(view.lines.map((line) => [line.sku, line.qty])).toEqual([
      ['SKU-TEE', 3],
      ['SKU-MUG', 1],
    ]);
    expect(view.itemCount).toBe(4);
  });

  it('caps a merged line at the per-line quantity limit', async () => {
    const { cart } = setup();

    const view = expectOk(await cart.mergeGuestLines('u-1', [{ sku: 'SKU-MUG', qty: 99 }]));
    const capped = expectOk(await cart.mergeGuestLines('u-1', [{ sku: 'SKU-MUG', qty: 50 }]));

    expect(view.itemCount).toBe(99);
    expect(capped.itemCount).toBe(99);
  });

  it('hides a line whose product was removed from the catalog', async () => {
    const repository = new MemoryCarts();
    await repository.replaceLines('u-1', [
      { sku: 'SKU-TEE', qty: 1 },
      { sku: 'SKU-GONE', qty: 1 },
    ]);
    const cart = createCartService({
      repository,
      orderLedger: new MemoryLedger(),
      lookupVariants: async (skus) => knownLookup(skus),
      publishCartUpdated: async () => undefined,
      now: () => new Date(),
    });

    const view = expectOk(await cart.getCart('u-1'));

    expect(view.lines.map((line) => line.sku)).toEqual(['SKU-TEE']);
  });

  describe('applyOrderPaid', () => {
    const PAID_AT = '2026-01-01T00:00:00.000Z';

    function paidEvent(orderId: string, lines: CartLine[]) {
      return {
        orderId,
        userId: 'u-1',
        lines,
        amountTotal: 0,
        currency: 'INR',
        occurredAt: PAID_AT,
      };
    }

    it('removes only the purchased quantity and keeps other lines', async () => {
      const { cart, published } = setup();
      await cart.setLine('u-1', 'SKU-TEE', 3);
      await cart.setLine('u-1', 'SKU-MUG', 1);
      published.length = 0;

      await cart.applyOrderPaid(paidEvent('o-1', [{ sku: 'SKU-TEE', qty: 2 }]));

      const view = expectOk(await cart.getCart('u-1'));
      expect(view.lines.map((line) => [line.sku, line.qty])).toEqual([
        ['SKU-TEE', 1],
        ['SKU-MUG', 1],
      ]);
      expect(published).toHaveLength(1);
    });

    it('drops a line entirely when every unit was bought', async () => {
      const { cart } = setup();
      await cart.setLine('u-1', 'SKU-MUG', 1);

      await cart.applyOrderPaid(paidEvent('o-2', [{ sku: 'SKU-MUG', qty: 1 }]));

      expect(expectOk(await cart.getCart('u-1')).lines).toEqual([]);
    });

    it('does not subtract twice when the same order is delivered again', async () => {
      const { cart } = setup();
      await cart.setLine('u-1', 'SKU-TEE', 3);
      const event = paidEvent('o-3', [{ sku: 'SKU-TEE', qty: 1 }]);

      await cart.applyOrderPaid(event);
      await cart.applyOrderPaid(event);

      expect(expectOk(await cart.getCart('u-1')).lines[0]?.qty).toBe(2);
    });

    it('lets a failed attempt retry and throws so the consumer redelivers', async () => {
      // A line must remain after the purchase, or the lookup is skipped and nothing can fail.
      let catalogDown = false;
      const { cart } = setup((skus) => (catalogDown ? { kind: 'failed' } : knownLookup(skus)));
      await cart.setLine('u-1', 'SKU-TEE', 3);

      catalogDown = true;
      await expect(
        cart.applyOrderPaid(paidEvent('o-4', [{ sku: 'SKU-TEE', qty: 2 }])),
      ).rejects.toThrow('not updated: catalog-unavailable');
      catalogDown = false;
      await cart.applyOrderPaid(paidEvent('o-4', [{ sku: 'SKU-TEE', qty: 2 }]));

      const remaining = expectOk(await cart.getCart('u-1')).lines;
      expect(remaining.map((line) => [line.sku, line.qty])).toEqual([['SKU-TEE', 1]]);
    });
  });
});
