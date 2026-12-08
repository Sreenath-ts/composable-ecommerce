import type { AttributeValue } from '@composable/shared-types';
import type { Types } from 'mongoose';

// Shape of a lean (plain object) product document. The category field decides which
// discriminator fields are present, so the union mirrors the Mongoose discriminators.
export interface VariantRecord {
  sku: string;
  optionValues: Record<string, string>;
  priceOverridePaise?: number;
}

interface BaseProductRecord {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  description: string;
  basePricePaise: number;
  variants: VariantRecord[];
  attributes: Record<string, AttributeValue>;
}

export type ProductRecord =
  | (BaseProductRecord & {
      category: 'apparel';
      material: string;
      careInstructions: string;
    })
  | (BaseProductRecord & {
      category: 'electronics';
      warrantyMonths: number;
      voltage: string;
    })
  | (BaseProductRecord & {
      category: 'grocery';
      weightGrams: number;
      expiresOn: Date;
    });
