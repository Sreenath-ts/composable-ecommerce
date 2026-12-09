import { model, Schema, type InferSchemaType } from 'mongoose';

// onHand is not range-checked here: a paid order is a fact and may drive it below zero.
// Reservations are the only path that checks availability, and it does so in the update filter.
const stockSchema = new Schema(
  {
    sku: { type: String, required: true, unique: true, trim: true },
    productId: { type: String },
    onHand: { type: Number, required: true, default: 0 },
    reserved: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

export type StockRecord = InferSchemaType<typeof stockSchema>;

export const StockModel = model('Stock', stockSchema);
