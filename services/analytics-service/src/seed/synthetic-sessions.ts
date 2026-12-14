import type { AnalyticsEvent } from '@composable/shared-types';

export interface SeedProduct {
  id: string;
  slug: string;
  category: string;
}

export interface SyntheticOptions {
  sessions: number;
  days: number;
  now: Date;
  // Injected so the same seed gives the same browsing pattern every run.
  random: () => number;
}

// Shapes the pattern a pairing model can learn: each product usually leads to its category companion.
const COMPANION_PROBABILITY = 0.6;
// Share of next views whose page had been prefetched; the rest load over the network.
const PREFETCH_HIT_RATE = 0.5;
// Chance that a step also prefetches a product the visitor never opens: the wasted prefetches.
const WASTED_PREFETCH_RATE = 0.3;
const MIN_STEPS = 2;
const MAX_STEPS = 5;
const MIN_GAP_MS = 5_000;
const MAX_GAP_MS = 60_000;
const DAY_MS = 86_400_000;

// Generates the events the browser client would send: page views, product views, the prefetches
// that were issued and whether each prefetched page was then used. Nothing here touches the network.
export function buildSyntheticSessions(
  products: readonly SeedProduct[],
  options: SyntheticOptions,
): AnalyticsEvent[] {
  if (products.length < 2) {
    throw new Error('need at least two products to build browsing sessions');
  }
  const events: AnalyticsEvent[] = [];
  for (let index = 0; index < options.sessions; index += 1) {
    events.push(...buildSession(products, options, `seed-${index}`));
  }
  return events;
}

function buildSession(
  products: readonly SeedProduct[],
  options: SyntheticOptions,
  sessionId: string,
): AnalyticsEvent[] {
  const { random } = options;
  const events: AnalyticsEvent[] = [];
  let clock = options.now.getTime() - random() * options.days * DAY_MS;
  const tick = (): string => {
    clock += MIN_GAP_MS + random() * (MAX_GAP_MS - MIN_GAP_MS);
    return new Date(clock).toISOString();
  };

  let current = pick(products, random);
  events.push({
    type: 'page_view',
    sessionId,
    occurredAt: new Date(clock).toISOString(),
    path: `/catalog/${current.slug}`,
  });
  events.push(productView(current, sessionId, new Date(clock).toISOString(), missLoadMs(random)));

  const steps = MIN_STEPS + Math.floor(random() * (MAX_STEPS - MIN_STEPS + 1));
  for (let step = 0; step < steps; step += 1) {
    const companion = companionOf(current, products);
    const followsCompanion = random() < COMPANION_PROBABILITY;
    const others = sameCategory(current, products);
    const next = followsCompanion || others.length === 0 ? companion : pick(others, random);
    const prefetched = next.id !== current.id && random() < PREFETCH_HIT_RATE;

    if (prefetched) {
      events.push(
        prefetchIssued(
          next,
          sessionId,
          tick(),
          followsCompanion ? COMPANION_PROBABILITY : undefined,
          random,
        ),
      );
    }
    if (random() < WASTED_PREFETCH_RATE) {
      const unopened = pick(
        products.filter((item) => item.id !== next.id),
        random,
      );
      events.push(prefetchIssued(unopened, sessionId, tick(), undefined, random));
    }

    const viewedAt = tick();
    if (prefetched) {
      events.push(productView(next, sessionId, viewedAt));
      events.push({
        type: 'prefetch_hit',
        sessionId,
        occurredAt: viewedAt,
        slug: next.slug,
        loadMs: 5 + Math.round(random() * 25),
      });
    } else {
      events.push(productView(next, sessionId, viewedAt, missLoadMs(random)));
    }
    current = next;
  }
  return events;
}

function productView(
  product: SeedProduct,
  sessionId: string,
  occurredAt: string,
  loadMs?: number,
): AnalyticsEvent {
  return {
    type: 'product_view',
    sessionId,
    occurredAt,
    productId: product.id,
    slug: product.slug,
    ...(loadMs === undefined ? {} : { loadMs }),
  };
}

function prefetchIssued(
  product: SeedProduct,
  sessionId: string,
  occurredAt: string,
  probability: number | undefined,
  random: () => number,
): AnalyticsEvent {
  return {
    type: 'prefetch_issued',
    sessionId,
    occurredAt,
    slug: product.slug,
    bytes: 3_000 + Math.round(random() * 2_000),
    ...(probability === undefined ? {} : { probability }),
  };
}

function missLoadMs(random: () => number): number {
  return 200 + Math.round(random() * 700);
}

function sameCategory(product: SeedProduct, products: readonly SeedProduct[]): SeedProduct[] {
  return products.filter((item) => item.category === product.category && item.id !== product.id);
}

// The companion is the next product in slug order within the category, wrapping at the end.
// A category with one product returns that product, and the pairing query ignores self-pairs.
function companionOf(product: SeedProduct, products: readonly SeedProduct[]): SeedProduct {
  const ordered = products
    .filter((item) => item.category === product.category)
    .sort((a, b) => a.slug.localeCompare(b.slug));
  const index = ordered.findIndex((item) => item.id === product.id);
  return ordered[(index + 1) % ordered.length] ?? product;
}

function pick<T>(items: readonly T[], random: () => number): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    throw new Error('cannot pick from an empty list');
  }
  return item;
}

// Small seeded generator (mulberry32): deterministic, so the same seed reproduces the same data.
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}
