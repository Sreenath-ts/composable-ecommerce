import { CartOrderLedgerModel } from '../models/order-ledger.model.js';

const LEDGER_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const DUPLICATE_KEY_CODE = 11000;

// claim returns false when the order was already applied; release lets a failed attempt retry.
export interface OrderLedger {
  claim(orderId: string): Promise<boolean>;
  release(orderId: string): Promise<void>;
}

export function createMongooseOrderLedger(): OrderLedger {
  return {
    async claim(orderId) {
      try {
        await CartOrderLedgerModel.create({
          orderId,
          expiresAt: new Date(Date.now() + LEDGER_RETENTION_MS),
        });
        return true;
      } catch (error) {
        if (isDuplicateKey(error)) {
          return false;
        }
        throw error;
      }
    },

    async release(orderId) {
      await CartOrderLedgerModel.deleteOne({ orderId });
    },
  };
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === DUPLICATE_KEY_CODE
  );
}
