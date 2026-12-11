import { model, Schema, type InferSchemaType } from 'mongoose';

const lineSchema = new Schema(
  {
    sku: { type: String, required: true, trim: true },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

// One cart per user. The unique index makes the upsert in the repository safe under concurrent writes.
const cartSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true },
    lines: { type: [lineSchema], default: [] },
  },
  { timestamps: true, versionKey: false },
);

export type CartRecord = InferSchemaType<typeof cartSchema>;

export const CartModel = model('Cart', cartSchema);
