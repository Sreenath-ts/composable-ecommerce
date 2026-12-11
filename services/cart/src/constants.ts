// Catalog answers in milliseconds on the local network; a longer wait means it is effectively down.
export const CATALOG_TIMEOUT_MS = 2000;

// Caps one guest merge so a single request cannot write an unbounded cart.
export const MAX_MERGE_LINES = 50;
