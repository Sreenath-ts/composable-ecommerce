import { Schema } from 'mongoose';

// No _id on variants: the SKU is the identity, and a unique index on variants.sku enforces it.
export const variantSchema = new Schema(
  {
    sku: { type: String, required: true, trim: true },
    optionValues: { type: Map, of: String, default: {} },
    priceOverridePaise: {
      type: Number,
      min: 0,
      validate: { validator: Number.isInteger, message: 'priceOverridePaise must be an integer' },
    },
  },
  { _id: false },
);
