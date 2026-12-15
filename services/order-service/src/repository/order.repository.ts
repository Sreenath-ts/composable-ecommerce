import { ProcessedWebhookModel } from '../models/processed-webhook.model.js';
import { OrderModel, type OrderRecord } from '../models/order.model.js';
import type { OrderLineDto, OrderStatus } from '@composable/shared-types';

const DUPLICATE_KEY_CODE = 11000;
const RECONCILE_BATCH_SIZE = 50;

// reservedQty is the units inventory holds for this line; it can be less than qty after a late payment.
export type StoredLine = OrderLineDto & { reservedQty?: number };

export interface NewOrder {
  orderId: string;
  userId: string;
  lines: StoredLine[];
  amountPaise: number;
  currency: string;
  razorpayOrderId: string;
  expiresAt: Date;
}

export interface OrderRepository {
  insertPending(order: NewOrder): Promise<OrderRecord>;
  findByOrderId(orderId: string): Promise<OrderRecord | null>;
  findByRazorpayOrderId(razorpayOrderId: string): Promise<OrderRecord | null>;
  // Newest first. The limit keeps one user's list bounded; there is no paging yet.
  findRecentByUser(userId: string, limit: number): Promise<OrderRecord[]>;
  findStalePending(now: Date): Promise<OrderRecord[]>;
  // Moves the order only if it is still in one of `from`; returns the updated row, or null when
  // the order was not in an allowed state (so the caller knows nothing changed).
  transition(
    orderId: string,
    from: OrderStatus[],
    to: OrderStatus,
    paymentId?: string,
    lines?: StoredLine[],
  ): Promise<OrderRecord | null>;
  markPaidEventPublished(orderId: string): Promise<void>;
  // Returns true when the event id was new. A duplicate delivery gets false.
  claimEvent(eventId: string, expiresAt: Date): Promise<boolean>;
  releaseEvent(eventId: string): Promise<void>;
}

export function createMongooseOrderRepository(): OrderRepository {
  return {
    async insertPending(order) {
      const created = await OrderModel.create({ ...order, status: 'pending' });
      return created.toObject();
    },

    findByOrderId(orderId) {
      return OrderModel.findOne({ orderId }).lean<OrderRecord>();
    },

    findByRazorpayOrderId(razorpayOrderId) {
      return OrderModel.findOne({ razorpayOrderId }).lean<OrderRecord>();
    },

    findRecentByUser(userId, limit) {
      return OrderModel.find({ userId }).sort({ createdAt: -1 }).limit(limit).lean<OrderRecord[]>();
    },

    findStalePending(now) {
      return OrderModel.find({ status: 'pending', expiresAt: { $lte: now } })
        .limit(RECONCILE_BATCH_SIZE)
        .lean<OrderRecord[]>();
    },

    transition(orderId, from, to, paymentId, lines) {
      const set: Record<string, unknown> = { status: to };
      if (to === 'paid') {
        set.paidAt = new Date();
      }
      if (paymentId !== undefined) {
        set.paymentId = paymentId;
      }
      if (lines !== undefined) {
        set.lines = lines;
      }
      return OrderModel.findOneAndUpdate(
        { orderId, status: { $in: from } },
        { $set: set },
        { returnDocument: 'after', lean: true },
      );
    },

    async markPaidEventPublished(orderId) {
      await OrderModel.updateOne({ orderId }, { $set: { paidEventPublished: true } });
    },

    async claimEvent(eventId, expiresAt) {
      try {
        await ProcessedWebhookModel.create({ eventId, expiresAt });
        return true;
      } catch (error) {
        if (isDuplicateKey(error)) {
          return false;
        }
        throw error;
      }
    },

    async releaseEvent(eventId) {
      await ProcessedWebhookModel.deleteOne({ eventId });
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
