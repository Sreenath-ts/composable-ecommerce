import type { ProductCategory, ProductDto, VariantPriceDto } from '@composable/shared-types';
import { Types } from 'mongoose';
import { ProductModel } from '../models/product.model.js';
import { toProductDto } from './product.mapper.js';
import type { ProductRecord } from './product.record.js';

export interface ProductListQuery {
  // Case-insensitive part of the product name; escaped before it becomes a regex.
  q?: string;
  category?: ProductCategory;
  minPricePaise?: number;
  maxPricePaise?: number;
  // Exclusive lower bound on _id, used as the cursor position.
  afterId?: string;
  limit: number;
}

// The interface is what the HTTP layer depends on, so route tests can swap storage out.
export interface ProductRepository {
  list(query: ProductListQuery): Promise<ProductDto[]>;
  findBySlug(slug: string): Promise<ProductDto | null>;
  findVariantsBySkus(skus: string[]): Promise<VariantPriceDto[]>;
}

export function createMongooseProductRepository(): ProductRepository {
  return {
    async list(query) {
      const records = await ProductModel.find(buildListFilter(query))
        .sort({ _id: 1 })
        .limit(query.limit)
        .lean<ProductRecord[]>();
      return records.map(toProductDto);
    },

    async findBySlug(slug) {
      const record = await ProductModel.findOne({ slug }).lean<ProductRecord>();
      return record ? toProductDto(record) : null;
    },

    async findVariantsBySkus(skus) {
      // One query for the whole batch; the filter on variants.sku uses the unique index.
      const records = await ProductModel.find({ 'variants.sku': { $in: skus } }).lean<
        ProductRecord[]
      >();
      const wanted = new Set(skus);
      return records.flatMap((record) =>
        record.variants
          .filter((variant) => wanted.has(variant.sku))
          .map((variant) => ({
            sku: variant.sku,
            productId: record._id.toString(),
            slug: record.slug,
            name: record.name,
            unitPricePaise: variant.priceOverridePaise ?? record.basePricePaise,
          })),
      );
    },
  };
}

// The search term is user input: escaping keeps characters like "." or "*" literal, so they cannot
// turn a substring search into an arbitrary pattern.
function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Filtering on category queries the base collection; the discriminator adds no extra query.
function buildListFilter(query: ProductListQuery): Record<string, unknown> {
  const filter: Record<string, unknown> = {};

  if (query.category !== undefined) {
    filter.category = query.category;
  }

  const priceRange: Record<string, number> = {};
  if (query.minPricePaise !== undefined) {
    priceRange.$gte = query.minPricePaise;
  }
  if (query.maxPricePaise !== undefined) {
    priceRange.$lte = query.maxPricePaise;
  }
  if (Object.keys(priceRange).length > 0) {
    filter.basePricePaise = priceRange;
  }

  if (query.q !== undefined) {
    filter.name = { $regex: escapeRegex(query.q), $options: 'i' };
  }

  if (query.afterId !== undefined) {
    filter._id = { $gt: new Types.ObjectId(query.afterId) };
  }

  return filter;
}
