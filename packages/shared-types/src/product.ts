export const PRODUCT_CATEGORIES = ['apparel', 'electronics', 'grocery'] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export type AttributeValue = string | number | boolean;

// Money is always an integer count of paise (1/100 rupee) to avoid float rounding.
export interface ProductVariantDto {
  sku: string;
  optionValues: Record<string, string>;
  priceOverridePaise?: number;
}

interface BaseProductDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  basePricePaise: number;
  variants: ProductVariantDto[];
  attributes: Record<string, AttributeValue>;
}

export interface ApparelProductDto extends BaseProductDto {
  category: 'apparel';
  material: string;
  careInstructions: string;
}

export interface ElectronicsProductDto extends BaseProductDto {
  category: 'electronics';
  warrantyMonths: number;
  voltage: string;
}

export interface GroceryProductDto extends BaseProductDto {
  category: 'grocery';
  weightGrams: number;
  expiresOn: string;
}

// Discriminated on category, so a frontend switch narrows to the right fields.
export type ProductDto = ApparelProductDto | ElectronicsProductDto | GroceryProductDto;

// What a service needs to price one SKU: the variant's effective price, not the product's base price.
export interface VariantPriceDto {
  sku: string;
  productId: string;
  slug: string;
  name: string;
  unitPricePaise: number;
}

// Batch answer: a SKU missing from `variants` is unknown to the catalog.
export interface VariantLookupDto {
  variants: VariantPriceDto[];
}
