import type { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { startTestDatabase, stopTestDatabase } from '../test/mongo-memory.js';
import { ProductModel } from './product.model.js';

const DUPLICATE_KEY_CODE = 11000;

function apparelDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    category: 'apparel',
    name: 'Test Tee',
    slug: 'test-tee',
    basePricePaise: 49900,
    material: 'cotton',
    variants: [{ sku: 'TEE-1', optionValues: { size: 'M' } }],
    ...overrides,
  };
}

function electronicsDoc(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    category: 'electronics',
    name: 'Test Lamp',
    slug: 'test-lamp',
    basePricePaise: 399900,
    warrantyMonths: 12,
    voltage: '220V',
    variants: [{ sku: 'LMP-1', optionValues: {} }],
    ...overrides,
  };
}

describe('ProductModel', () => {
  let server: MongoMemoryServer;

  beforeAll(async () => {
    server = await startTestDatabase();
    // Unique indexes must exist before the duplicate-key assertions below.
    await ProductModel.createIndexes();
  });

  afterEach(async () => {
    await ProductModel.deleteMany({});
  });

  afterAll(async () => {
    await stopTestDatabase(server);
  });

  it('stores each category with its own discriminator fields', async () => {
    await ProductModel.create(apparelDoc());
    await ProductModel.create(electronicsDoc());

    const apparel = await ProductModel.findOne({ category: 'apparel' }).lean();
    const electronics = await ProductModel.findOne({ category: 'electronics' }).lean();

    expect(apparel).toMatchObject({ material: 'cotton' });
    expect(apparel).not.toHaveProperty('warrantyMonths');
    expect(electronics).toMatchObject({ warrantyMonths: 12, voltage: '220V' });
    expect(electronics).not.toHaveProperty('material');
  });

  it('keeps every category in one collection', async () => {
    await ProductModel.create(apparelDoc());
    await ProductModel.create(
      electronicsDoc({ slug: 'test-lamp-2', variants: [{ sku: 'LMP-2' }] }),
    );

    const total = await ProductModel.countDocuments({});
    const apparelOnly = await ProductModel.countDocuments({ category: 'apparel' });

    expect(total).toBe(2);
    expect(apparelOnly).toBe(1);
  });

  it('rejects a duplicate slug', async () => {
    await ProductModel.create(apparelDoc());

    const duplicate = ProductModel.create(apparelDoc({ variants: [{ sku: 'TEE-2' }] }));

    await expect(duplicate).rejects.toMatchObject({ code: DUPLICATE_KEY_CODE });
  });

  it('rejects a SKU already used by another product', async () => {
    await ProductModel.create(apparelDoc());

    const duplicate = ProductModel.create(
      electronicsDoc({ slug: 'other-slug', variants: [{ sku: 'TEE-1' }] }),
    );

    await expect(duplicate).rejects.toMatchObject({ code: DUPLICATE_KEY_CODE });
  });

  it('rejects a non-integer base price', async () => {
    await expect(ProductModel.create(apparelDoc({ basePricePaise: 499.5 }))).rejects.toThrow(
      /basePricePaise/,
    );
  });

  it('rejects a non-integer variant price override', async () => {
    const withOverride = apparelDoc({
      variants: [{ sku: 'TEE-3', priceOverridePaise: 52900.25 }],
    });

    await expect(ProductModel.create(withOverride)).rejects.toThrow(/priceOverridePaise/);
  });

  it('round-trips dynamic attributes stored as a Map', async () => {
    await ProductModel.create(apparelDoc({ attributes: { fit: 'slim', gsm: 180 } }));

    const stored = await ProductModel.findOne({ slug: 'test-tee' }).lean();

    expect(stored?.attributes).toEqual({ fit: 'slim', gsm: 180 });
  });
});
