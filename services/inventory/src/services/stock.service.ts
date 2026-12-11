import {
  type OrderLine,
  type OrderPaidEvent,
  type StockChangedEvent,
  type StockChangeReason,
} from '@composable/shared-types';
import { ProcessedEventModel } from '../models/processed-event.model.js';
import { StockModel, type StockRecord } from '../models/stock.model.js';

export interface StockPublisher {
  publishStockChanged(event: StockChangedEvent): Promise<void>;
}

export interface StockView {
  sku: string;
  onHand: number;
  reserved: number;
  available: number;
}

type StockState = Pick<StockView, 'sku' | 'onHand' | 'reserved'>;

export type StockOutcome =
  { status: 'ok'; stock: StockView } | { status: 'insufficient' } | { status: 'unknown' };

export interface StockService {
  get(sku: string): Promise<StockView | null>;
  reserve(sku: string, qty: number): Promise<StockOutcome>;
  release(sku: string, qty: number): Promise<StockOutcome>;
  restock(sku: string, qty: number): Promise<StockView>;
  applyOrderPaid(event: OrderPaidEvent): Promise<void>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const LEDGER_RETENTION_MS = 30 * DAY_MS;
const DUPLICATE_KEY_CODE = 11000;

// Every write is one conditional update on one document. MongoDB applies a single-document
// update atomically, so the availability check and the decrement cannot be separated by another request.
export function createStockService(publisher: StockPublisher): StockService {
  return {
    async get(sku) {
      const record = await StockModel.findOne({ sku }).lean();
      return record === null ? null : toView(record);
    },

    async reserve(sku, qty) {
      const updated = await StockModel.findOneAndUpdate(
        { sku, $expr: { $gte: [{ $subtract: ['$onHand', '$reserved'] }, qty] } },
        { $inc: { reserved: qty } },
        { returnDocument: 'after', lean: true },
      );
      if (updated === null) {
        return unavailableOutcome(sku);
      }
      await announce(publisher, updated, -qty, 'reserved');
      return { status: 'ok', stock: toView(updated) };
    },

    async release(sku, qty) {
      const updated = await StockModel.findOneAndUpdate(
        { sku, reserved: { $gte: qty } },
        { $inc: { reserved: -qty } },
        { returnDocument: 'after', lean: true },
      );
      if (updated === null) {
        return unavailableOutcome(sku);
      }
      await announce(publisher, updated, qty, 'released');
      return { status: 'ok', stock: toView(updated) };
    },

    async restock(sku, qty) {
      const updated = await StockModel.findOneAndUpdate(
        { sku },
        { $inc: { onHand: qty } },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true, lean: true },
      );
      if (updated === null) {
        throw new Error(`Restock did not return a stock row for ${sku}`);
      }
      await announce(publisher, updated, qty, 'restocked');
      return toView(updated);
    },

    async applyOrderPaid(event) {
      for (const line of event.lines) {
        await applyPaidLine(publisher, event.orderId, line);
      }
    },
  };
}

async function applyPaidLine(
  publisher: StockPublisher,
  orderId: string,
  line: OrderLine,
): Promise<void> {
  const ledgerId = `${orderId}:${line.sku}`;
  const isFirstApplication = await recordOnce(ledgerId);
  if (!isFirstApplication) {
    return;
  }
  // Only the units this order holds leave the reservation. Clearing more would take units that
  // another checkout reserved, and make available stock look higher than it is.
  const held = line.reservedQty ?? line.qty;
  const before = await consumeStock(ledgerId, line, held);
  const onHand = before.onHand - line.qty;
  const reserved = Math.max(0, before.reserved - held);
  const delta = onHand - reserved - (before.onHand - before.reserved);
  const reason: StockChangeReason = onHand < 0 ? 'oversold' : 'sold';
  await announce(publisher, { sku: line.sku, onHand, reserved }, delta, reason);
}

// One atomic pipeline update returns the document as it was before the change, so the
// published numbers are the ones this write produced. The ledger row is written before the
// change; if the change fails, the row is removed so the retry runs the decrement again.
async function consumeStock(ledgerId: string, line: OrderLine, held: number): Promise<StockRecord> {
  try {
    const before = await StockModel.findOneAndUpdate(
      { sku: line.sku },
      [
        {
          $set: {
            onHand: { $subtract: ['$onHand', line.qty] },
            reserved: { $max: [0, { $subtract: ['$reserved', held] }] },
          },
        },
      ],
      { returnDocument: 'before', lean: true, updatePipeline: true },
    );
    if (before === null) {
      throw new Error(`Order references unknown SKU ${line.sku}`);
    }
    return before;
  } catch (error) {
    await ProcessedEventModel.deleteOne({ eventId: ledgerId });
    throw error;
  }
}

async function recordOnce(ledgerId: string): Promise<boolean> {
  try {
    await ProcessedEventModel.create({
      eventId: ledgerId,
      expiresAt: new Date(Date.now() + LEDGER_RETENTION_MS),
    });
    return true;
  } catch (error) {
    if (isDuplicateKey(error)) {
      return false;
    }
    throw error;
  }
}

async function unavailableOutcome(sku: string): Promise<StockOutcome> {
  const exists = await StockModel.exists({ sku });
  return exists === null ? { status: 'unknown' } : { status: 'insufficient' };
}

// The database change has already happened when this runs. A failed publish is logged, not thrown,
// so a broken Redis link never reports a committed stock change as failed.
async function announce(
  publisher: StockPublisher,
  state: StockState,
  delta: number,
  reason: StockChangeReason,
): Promise<void> {
  const event: StockChangedEvent = {
    sku: state.sku,
    onHand: state.onHand,
    reserved: state.reserved,
    delta,
    reason,
    occurredAt: new Date().toISOString(),
  };
  try {
    await publisher.publishStockChanged(event);
  } catch (error) {
    console.error(`stock.changed for ${state.sku} was not published`, error);
  }
}

function toView(record: StockRecord): StockView {
  return {
    sku: record.sku,
    onHand: record.onHand,
    reserved: record.reserved,
    available: record.onHand - record.reserved,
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
