import { StockModel } from '../models/stock.model.js';
import { announce, toView, type StockPublisher, type StockView } from './stock-announce.js';

export interface StockListQuery {
  search: string;
  page: number;
  limit: number;
}

export interface StockListPage {
  items: StockView[];
  total: number;
  page: number;
  limit: number;
}

export type OnHandOutcome =
  { status: 'ok'; stock: StockView } | { status: 'unknown' } | { status: 'below-reserved' };

export interface StockAdmin {
  list(query: StockListQuery): Promise<StockListPage>;
  setOnHand(sku: string, onHand: number): Promise<OnHandOutcome>;
}

// Reads are sorted by SKU so pages stay stable while an admin pages through them.
export function createStockAdmin(publisher: StockPublisher): StockAdmin {
  return {
    async list({ search, page, limit }) {
      const filter = search === '' ? {} : { sku: { $regex: escapeRegex(search), $options: 'i' } };
      const [records, total] = await Promise.all([
        StockModel.find(filter)
          .sort({ sku: 1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        StockModel.countDocuments(filter),
      ]);
      return { items: records.map(toView), total, page, limit };
    },

    async setOnHand(sku, onHand) {
      // The filter refuses a value below the reserved units, so the check and the write are one update.
      const before = await StockModel.findOneAndUpdate(
        { sku, reserved: { $lte: onHand } },
        { $set: { onHand } },
        { returnDocument: 'before', lean: true },
      );
      if (before === null) {
        const exists = await StockModel.exists({ sku });
        return exists === null ? { status: 'unknown' } : { status: 'below-reserved' };
      }
      const after = { sku, onHand, reserved: before.reserved };
      await announce(publisher, after, onHand - before.onHand, 'adjusted');
      return { status: 'ok', stock: toView({ ...before, onHand }) };
    },
  };
}

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
