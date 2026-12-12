import { PRODUCT_CATEGORIES } from '@composable/shared-types';
import type { ProductListParams } from './catalog-api';

export const PAGE_SIZE = 12;
// Marks the first page in the cursor trail, because the first page has no cursor of its own.
export const FIRST_PAGE_MARKER = 'start';
const TRAIL_SEPARATOR = '.';

export interface CatalogFilters {
  q: string;
  category: string;
  minRupees: string;
  maxRupees: string;
}

export function readFilters(searchParams: URLSearchParams): CatalogFilters {
  const category = searchParams.get('category') ?? '';
  return {
    q: searchParams.get('q') ?? '',
    category: PRODUCT_CATEGORIES.includes(category as (typeof PRODUCT_CATEGORIES)[number])
      ? category
      : '',
    minRupees: paiseToRupeeText(searchParams.get('minPricePaise')),
    maxRupees: paiseToRupeeText(searchParams.get('maxPricePaise')),
  };
}

// Prices enter as rupees and are sent as integer paise, the same unit the API uses.
export function filtersToQuery(
  filters: CatalogFilters,
  trail: string[],
  cursor: string | null,
): URLSearchParams {
  const next = new URLSearchParams();
  setIfPresent(next, 'q', filters.q.trim());
  setIfPresent(next, 'category', filters.category);
  setIfPresent(next, 'minPricePaise', rupeeTextToPaise(filters.minRupees));
  setIfPresent(next, 'maxPricePaise', rupeeTextToPaise(filters.maxRupees));
  setIfPresent(next, 'cursor', cursor ?? '');
  setIfPresent(next, 'trail', trail.join(TRAIL_SEPARATOR));
  return next;
}

export function readTrail(searchParams: URLSearchParams): string[] {
  const raw = searchParams.get('trail') ?? '';
  return raw === '' ? [] : raw.split(TRAIL_SEPARATOR);
}

export function toApiParams(searchParams: URLSearchParams): ProductListParams {
  const filters = readFilters(searchParams);
  const minPaise = rupeeTextToPaise(filters.minRupees);
  const maxPaise = rupeeTextToPaise(filters.maxRupees);
  return {
    q: filters.q.trim() || undefined,
    category: filters.category || undefined,
    minPricePaise: minPaise === '' ? undefined : Number(minPaise),
    maxPricePaise: maxPaise === '' ? undefined : Number(maxPaise),
    cursor: searchParams.get('cursor') ?? undefined,
    limit: PAGE_SIZE,
  };
}

function setIfPresent(target: URLSearchParams, key: string, value: string): void {
  if (value !== '') {
    target.set(key, value);
  }
}

function paiseToRupeeText(raw: string | null): string {
  if (raw === null || !/^\d+$/.test(raw)) {
    return '';
  }
  return String(Number(raw) / 100);
}

function rupeeTextToPaise(text: string): string {
  const rupees = Number(text);
  if (text.trim() === '' || !Number.isFinite(rupees) || rupees < 0) {
    return '';
  }
  return String(Math.round(rupees * 100));
}
