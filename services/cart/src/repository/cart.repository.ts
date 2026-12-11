import type { CartLine } from '@composable/shared-types';
import { CartModel } from '../models/cart.model.js';

export interface SavedCart {
  cartId: string;
  lines: CartLine[];
}

// The interface is what the service depends on, so service tests can run without Mongo.
export interface CartRepository {
  findLines(userId: string): Promise<SavedCart>;
  replaceLines(userId: string, lines: CartLine[]): Promise<SavedCart>;
}

export function createMongooseCartRepository(): CartRepository {
  return {
    async findLines(userId) {
      const record = await CartModel.findOne({ userId }).lean();
      return toSavedCart(record, userId);
    },

    async replaceLines(userId, lines) {
      // Upsert keeps one document per user; new carts get their _id on the first write.
      const record = await CartModel.findOneAndUpdate(
        { userId },
        { $set: { lines } },
        { upsert: true, new: true, lean: true },
      );
      return toSavedCart(record, userId);
    },
  };
}

function toSavedCart(
  record: { _id: { toString(): string }; lines: CartLine[] } | null,
  userId: string,
): SavedCart {
  if (record === null) {
    return { cartId: `new-${userId}`, lines: [] };
  }
  return {
    cartId: record._id.toString(),
    lines: record.lines.map((line) => ({ sku: line.sku, qty: line.qty })),
  };
}
