import { Schema, model } from 'mongoose';
import { apparelSchema } from './apparel.schema.js';
import { electronicsSchema } from './electronics.schema.js';
import { grocerySchema } from './grocery.schema.js';
import { variantSchema } from './variant.schema.js';

// Attribute values are Mixed because a Map of string|number|boolean is not expressible
// in Mongoose; the write path (seed now, admin API later) is where values get checked.
const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '' },
    basePricePaise: { type: Number, required: true, min: 0, validate: Number.isInteger },
    variants: { type: [variantSchema], default: [] },
    attributes: { type: Map, of: Schema.Types.Mixed, default: {} },
  },
  { discriminatorKey: 'category', timestamps: true },
);

productSchema.index({ 'variants.sku': 1 }, { unique: true });
productSchema.index({ name: 'text' });

export const ProductModel = model('Product', productSchema);

ProductModel.discriminator('apparel', apparelSchema);
ProductModel.discriminator('electronics', electronicsSchema);
ProductModel.discriminator('grocery', grocerySchema);
