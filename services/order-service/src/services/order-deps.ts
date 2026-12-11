import type { OrderLineDto, OrderStatus } from '@composable/shared-types';
import type { PaymentProvider } from '../payments/razorpay-client.js';
import type { OrderRepository } from '../repository/order.repository.js';
import type { CartLookup } from '../clients/cart-client.js';
import type { PriceLookup } from '../clients/catalog-client.js';
import type { StockCallOutcome } from '../clients/inventory-client.js';
import type { OrderEvents } from '../events/order-events.js';

export interface OrderDeps {
  repository: OrderRepository;
  payments: PaymentProvider;
  readCart: (identityHeaders: Record<string, string>) => Promise<CartLookup>;
  lookupPrices: (skus: string[]) => Promise<PriceLookup>;
  reserve: (sku: string, qty: number) => Promise<StockCallOutcome>;
  release: (sku: string, qty: number) => Promise<StockCallOutcome>;
  events: OrderEvents;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  currency: string;
  pendingTtlMs: number;
  now: () => Date;
  newOrderId: () => string;
}

export type { OrderLineDto, OrderStatus };
