import type { Model } from 'mongoose';
import type { AnalyticsEventDocument } from '../models/analytics-event.model.js';
import type { NextProductsDocument } from './next-products.model.js';
import { buildPairingPipeline, type PairingRow } from './pairing-pipeline.js';

export interface NextProductEntry {
  productId: string;
  slug: string;
  p: number;
}

export interface ProductViewCount {
  productId: string;
  slug: string;
  views: number;
}

export interface NextProductsStore {
  // Recomputes every prediction from views since `since`. Products not refreshed are removed,
  // so a product that stopped being visited stops being predicted.
  rebuild(since: Date, now: Date): Promise<number>;
  findNext(productId: string): Promise<NextProductEntry[] | null>;
  countViews(since: Date): Promise<ProductViewCount[]>;
}

export function createNextProductsStore(
  events: Model<AnalyticsEventDocument>,
  predictions: Model<NextProductsDocument>,
  perProduct: number,
): NextProductsStore {
  return {
    async rebuild(since, now) {
      const rows = await events.aggregate<PairingRow>(buildPairingPipeline(since, perProduct));
      const writes = rows.filter((row) => row.total > 0).map((row) => toUpsert(row, now));
      if (writes.length > 0) {
        await predictions.bulkWrite(writes);
      }
      await predictions.deleteMany({ updatedAt: { $lt: now } });
      return writes.length;
    },

    async findNext(productId) {
      const doc = await predictions.findById(productId).lean<NextProductsDocument>();
      return doc === null ? null : doc.next;
    },

    async countViews(since) {
      return events.aggregate<ProductViewCount>([
        { $match: { type: 'product_view', occurredAt: { $gte: since } } },
        {
          $group: {
            _id: '$productId',
            slug: { $last: '$slug' },
            views: { $sum: 1 },
          },
        },
        { $project: { _id: 0, productId: '$_id', slug: 1, views: 1 } },
      ]);
    },
  };
}

// count / total is the probability of the next view given the current one: total includes pairs
// that fell outside the top N, so the stored probabilities do not claim more than the data shows.
function toUpsert(row: PairingRow, now: Date) {
  return {
    updateOne: {
      filter: { _id: row.productId },
      update: {
        $set: {
          slug: row.slug,
          next: row.nexts.map((next) => ({
            productId: next.productId,
            slug: next.slug,
            p: next.count / row.total,
          })),
          updatedAt: now,
        },
      },
      upsert: true,
    },
  };
}
