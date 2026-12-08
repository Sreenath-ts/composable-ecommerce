import type { ProductDto, ProductVariantDto } from '@composable/shared-types';
import type { ProductRecord, VariantRecord } from './product.record.js';

// Maps storage shapes to the public DTO so Mongo internals (_id, __v, Map storage) never leak.
export function toProductDto(record: ProductRecord): ProductDto {
  const common = {
    id: record._id.toHexString(),
    name: record.name,
    slug: record.slug,
    description: record.description,
    basePricePaise: record.basePricePaise,
    variants: record.variants.map(toVariantDto),
    attributes: record.attributes,
  };

  switch (record.category) {
    case 'apparel':
      return {
        ...common,
        category: 'apparel',
        material: record.material,
        careInstructions: record.careInstructions,
      };
    case 'electronics':
      return {
        ...common,
        category: 'electronics',
        warrantyMonths: record.warrantyMonths,
        voltage: record.voltage,
      };
    case 'grocery':
      return {
        ...common,
        category: 'grocery',
        weightGrams: record.weightGrams,
        expiresOn: record.expiresOn.toISOString(),
      };
  }
}

function toVariantDto(variant: VariantRecord): ProductVariantDto {
  return {
    sku: variant.sku,
    optionValues: variant.optionValues,
    priceOverridePaise: variant.priceOverridePaise,
  };
}
