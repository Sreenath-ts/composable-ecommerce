export const SESSION_ID_MAX_LENGTH = 64;
export const PATH_MAX_LENGTH = 512;
export const PRODUCT_ID_MAX_LENGTH = 64;
export const SLUG_MAX_LENGTH = 128;
// A page load longer than this is a broken client clock or a stuck request, not a real timing.
export const MAX_LOAD_MS = 600_000;
// Product responses are a few KB; anything past this is not a prefetch we would have sent.
export const MAX_PREFETCH_BYTES = 10_000_000;

// Mongo collection name for raw events; the model and the tests both read it from here.
export const ANALYTICS_COLLECTION = 'analytics_events';

// Mongo collection for pairing predictions, rebuilt by the learn job.
export const NEXT_PRODUCTS_COLLECTION = 'next_products';
// The endpoint and the stored predictions both return this many products per source product.
export const NEXT_PRODUCTS_PER_PRODUCT = 3;
