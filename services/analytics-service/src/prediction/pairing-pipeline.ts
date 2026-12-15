import type { PipelineStage } from 'mongoose';

export interface PairingRow {
  // The product viewed first in a session pair.
  productId: string;
  slug: string;
  // Total views that were immediately followed by some other product, in the window.
  total: number;
  nexts: { productId: string; slug: string; count: number }[];
}

// Pairs each product_view with the next product_view in the same session, then counts A -> B.
// The pairs are built inside Mongo so the job never pulls raw events into Node.
export function buildPairingPipeline(
  since: Date,
  perProduct: number,
  until?: Date,
): PipelineStage[] {
  const occurredAt = until === undefined ? { $gte: since } : { $gte: since, $lt: until };
  return [
    { $match: { type: 'product_view', occurredAt } },
    {
      $setWindowFields: {
        partitionBy: '$sessionId',
        sortBy: { occurredAt: 1 },
        output: {
          nextProductId: { $shift: { output: '$productId', by: 1 } },
          nextSlug: { $shift: { output: '$slug', by: 1 } },
        },
      },
    },
    // A product followed by itself (a reload) is not a navigation to predict.
    { $match: { nextProductId: { $ne: null }, $expr: { $ne: ['$nextProductId', '$productId'] } } },
    {
      $group: {
        _id: { from: '$productId', to: '$nextProductId' },
        fromSlug: { $first: '$slug' },
        toSlug: { $last: '$nextSlug' },
        count: { $sum: 1 },
      },
    },
    {
      $group: {
        _id: '$_id.from',
        slug: { $first: '$fromSlug' },
        total: { $sum: '$count' },
        nexts: { $push: { productId: '$_id.to', slug: '$toSlug', count: '$count' } },
      },
    },
    {
      $project: {
        _id: 0,
        productId: '$_id',
        slug: 1,
        total: 1,
        // Trimmed in Mongo so only the top N leave the server, while total keeps every pair.
        nexts: {
          $slice: [
            { $sortArray: { input: '$nexts', sortBy: { count: -1, productId: 1 } } },
            perProduct,
          ],
        },
      },
    },
  ];
}
