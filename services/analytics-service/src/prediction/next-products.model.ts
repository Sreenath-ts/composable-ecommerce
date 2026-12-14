import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { NEXT_PRODUCTS_COLLECTION } from '../constants.js';

// One document per source product. _id is the productId, so a rebuild overwrites in place.
const nextProductsSchema = new Schema(
  {
    _id: { type: String, required: true },
    slug: { type: String, required: true },
    next: {
      type: [
        new Schema(
          {
            productId: { type: String, required: true },
            slug: { type: String, required: true },
            p: { type: Number, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    updatedAt: { type: Date, required: true },
  },
  { collection: NEXT_PRODUCTS_COLLECTION, versionKey: false },
);

export type NextProductsDocument = InferSchemaType<typeof nextProductsSchema>;

export function createNextProductsModel(): Model<NextProductsDocument> {
  return mongoose.model<NextProductsDocument>('NextProducts', nextProductsSchema);
}
