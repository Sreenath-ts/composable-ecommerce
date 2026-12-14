import type { ApiEnvelope, ProductDto, ProductPageDto } from '@composable/shared-types';

export interface CatalogProductRef {
  id: string;
  slug: string;
  category: string;
}

export interface CatalogClient {
  // Null when the catalog has no product with this slug (the caller answers 404).
  findBySlug(slug: string): Promise<CatalogProductRef | null>;
  // The same-category pool used for the bestseller fallback.
  listCategory(category: string): Promise<CatalogProductRef[]>;
}

// The fallback pool is a ranking input, not a full listing: one page is enough to rank a category.
export const CATEGORY_POOL_LIMIT = 100;
const CATALOG_TIMEOUT_MS = 2000;

export function createCatalogClient(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): CatalogClient {
  async function getJson<T>(path: string): Promise<T | null> {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`catalog responded with status ${response.status}`);
    }
    const body = (await response.json()) as ApiEnvelope<T>;
    if (!body.success || body.data === null) {
      throw new Error(body.error ?? 'catalog returned an empty envelope');
    }
    return body.data;
  }

  return {
    async findBySlug(slug) {
      const product = await getJson<ProductDto>(
        `/api/catalog/products/${encodeURIComponent(slug)}`,
      );
      return product === null ? null : toRef(product);
    },

    async listCategory(category) {
      const query = new URLSearchParams({ category, limit: String(CATEGORY_POOL_LIMIT) });
      const page = await getJson<ProductPageDto>(`/api/catalog/products?${query.toString()}`);
      return page === null ? [] : page.items.map(toRef);
    },
  };
}

function toRef(product: ProductDto): CatalogProductRef {
  return { id: product.id, slug: product.slug, category: product.category };
}
