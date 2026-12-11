import { model, Schema } from 'mongoose';

// One row per Razorpay event id we have accepted. The unique index is what makes a second copy of
// the same delivery fail the insert; the TTL index removes rows once Razorpay stops retrying.
const processedWebhookSchema = new Schema(
  {
    eventId: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

processedWebhookSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ProcessedWebhookModel = model(
  'ProcessedWebhook',
  processedWebhookSchema,
  'processed_webhooks',
);
