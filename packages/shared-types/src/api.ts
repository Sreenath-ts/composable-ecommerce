import type { ProductDto } from './product.js';

// Same envelope for every response so clients branch on `success`, not on status text.
export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: string | null;
}

export interface ProductPageDto {
  items: ProductDto[];
  nextCursor: string | null;
}
