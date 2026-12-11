import { StockModel } from '../models/stock.model.js';

// Upserts only: a SKU that already has a row keeps its onHand and reserved, so a rerun
// never gives back stock that orders have taken.
export async function seedStock(skus: string[], onHand: number): Promise<number> {
  if (skus.length === 0) {
    return 0;
  }
  const result = await StockModel.bulkWrite(
    skus.map((sku) => ({
      updateOne: {
        filter: { sku },
        update: { $setOnInsert: { sku, onHand, reserved: 0 } },
        upsert: true,
      },
    })),
  );
  return result.upsertedCount;
}
