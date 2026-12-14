import { ANALYTICS_EVENT_TYPES } from '@composable/shared-types';
import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { ANALYTICS_COLLECTION } from '../constants.js';

// _id is the Redis stream entry id. A batch that is written twice (after a crash before XACK)
// then collides on _id instead of duplicating events.
const analyticsEventSchema = new Schema(
  {
    _id: { type: String, required: true },
    type: { type: String, enum: [...ANALYTICS_EVENT_TYPES], required: true },
    occurredAt: { type: Date, required: true },
    receivedAt: { type: Date, required: true, default: () => new Date() },
    sessionId: { type: String, required: true },
    path: { type: String },
    productId: { type: String },
    slug: { type: String },
    sku: { type: String },
    qty: { type: Number },
    loadMs: { type: Number },
    bytes: { type: Number },
    probability: { type: Number },
  },
  { collection: ANALYTICS_COLLECTION, versionKey: false },
);

export type AnalyticsEventDocument = InferSchemaType<typeof analyticsEventSchema>;

// Expiry runs from receipt, not from the browser's occurredAt, so clock skew cannot shorten it.
export function createAnalyticsEventModel(ttlSeconds: number): Model<AnalyticsEventDocument> {
  analyticsEventSchema.index({ receivedAt: 1 }, { expireAfterSeconds: ttlSeconds });
  return mongoose.model<AnalyticsEventDocument>('AnalyticsEvent', analyticsEventSchema);
}
