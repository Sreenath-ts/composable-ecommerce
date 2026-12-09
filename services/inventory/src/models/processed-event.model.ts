import { model, Schema } from 'mongoose';

// One row per (order, sku) line already applied. A redelivered order.paid finds its row and
// skips the decrement. expiresAt feeds a TTL index, so old rows are removed automatically.
const processedEventSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

processedEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ProcessedEventModel = model(
  'ProcessedEvent',
  processedEventSchema,
  'processed_events',
);
