import { model, Schema } from 'mongoose';

// One row per order whose purchased lines were already removed from the cart. A redelivered
// order.paid finds its row and does nothing, so the same units are never subtracted twice.
const orderLedgerSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

orderLedgerSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const CartOrderLedgerModel = model(
  'CartOrderLedger',
  orderLedgerSchema,
  'cart_order_ledger',
);
