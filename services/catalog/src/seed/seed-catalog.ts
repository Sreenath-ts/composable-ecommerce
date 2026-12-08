import { ProductModel } from '../models/product.model.js';

// Clears then inserts, so reruns give the same catalog. insertMany runs schema validators and
// uses each document's category to pick the discriminator model.
export async function seedCatalog(documents: unknown[]): Promise<number> {
  await ProductModel.deleteMany({});
  const inserted = await ProductModel.insertMany(documents);
  return inserted.length;
}
