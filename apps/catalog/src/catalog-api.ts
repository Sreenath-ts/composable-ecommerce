import type {
  ApiEnvelope,
  NextProductDto,
  ProductDto,
  ProductPageDto,
} from '@composable/shared-types';

export interface ProductListParams {
  q?: string;
  category?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
  cursor?: string;
  limit: number;
}

// Relative URLs: the dev server and production proxy send /api to the gateway on the page's origin.
async function request<T>(path: string): Promise<T> {
  const response = await fetch(path, { credentials: 'include' });
  const body = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || !body.success || body.data === null) {
    throw new Error(body.error ?? `Request failed with status ${response.status}`);
  }
  return body.data;
}

export function listProducts(params: ProductListParams): Promise<ProductPageDto> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      query.set(key, String(value));
    }
  }
  return request<ProductPageDto>(`/api/catalog/products?${query.toString()}`);
}

export function getProduct(slug: string): Promise<ProductDto> {
  return request<ProductDto>(`/api/catalog/products/${encodeURIComponent(slug)}`);
}

// Predictions come from the analytics service through the gateway; the caller treats failure as "no prediction".
export function getNextProducts(slug: string): Promise<NextProductDto[]> {
  return request<NextProductDto[]>(`/api/analytics/next/${encodeURIComponent(slug)}`);
}
