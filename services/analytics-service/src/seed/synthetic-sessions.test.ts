import { describe, expect, it } from 'vitest';
import type { AnalyticsEvent } from '@composable/shared-types';
import { buildSyntheticSessions, seededRandom, type SeedProduct } from './synthetic-sessions.js';

const PRODUCTS: SeedProduct[] = [
  { id: 'p-1', slug: 'tee-a', category: 'apparel' },
  { id: 'p-2', slug: 'tee-b', category: 'apparel' },
  { id: 'p-3', slug: 'tee-c', category: 'apparel' },
  { id: 'p-4', slug: 'phone-x', category: 'electronics' },
  { id: 'p-5', slug: 'phone-y', category: 'electronics' },
];

const NOW = new Date('2026-06-10T12:00:00.000Z');

function build(seed: number, sessions = 60): AnalyticsEvent[] {
  return buildSyntheticSessions(PRODUCTS, {
    sessions,
    days: 7,
    now: NOW,
    random: seededRandom(seed),
  });
}

function sessionOf(events: AnalyticsEvent[], sessionId: string): AnalyticsEvent[] {
  return events.filter((event) => event.sessionId === sessionId);
}

describe('buildSyntheticSessions', () => {
  it('produces the same events for the same seed', () => {
    expect(build(7)).toEqual(build(7));
  });

  it('never reports a hit for a product that was not prefetched in the same session', () => {
    const events = build(11);

    for (const hit of events.filter((event) => event.type === 'prefetch_hit')) {
      const session = sessionOf(events, hit.sessionId);
      const issued = session.find(
        (event) =>
          event.type === 'prefetch_issued' && event.slug === (hit as { slug: string }).slug,
      );
      expect(issued).toBeDefined();
    }
  });

  it('keeps each session in time order so the pairing window sees the real sequence', () => {
    const events = build(3);
    const sessionIds = [...new Set(events.map((event) => event.sessionId))];

    for (const sessionId of sessionIds) {
      const times = sessionOf(events, sessionId).map((event) => Date.parse(event.occurredAt));
      expect(times).toEqual([...times].sort((a, b) => a - b));
    }
  });

  it('only refers to products the catalog knows about', () => {
    const slugs = new Set(PRODUCTS.map((product) => product.slug));

    for (const event of build(5)) {
      if (event.type === 'product_view' || event.type === 'prefetch_issued') {
        expect(slugs.has(event.slug)).toBe(true);
      }
    }
  });

  it('creates both prefetched and unprefetched views, and some prefetches nobody opens', () => {
    const events = build(13, 200);
    const hits = events.filter((event) => event.type === 'prefetch_hit').length;
    const misses = events.filter(
      (event) => event.type === 'product_view' && 'loadMs' in event,
    ).length;
    const issued = events.filter((event) => event.type === 'prefetch_issued').length;

    expect(hits).toBeGreaterThan(0);
    expect(misses).toBeGreaterThan(0);
    expect(issued).toBeGreaterThan(hits);
  });

  it('refuses to build sessions from a catalog with fewer than two products', () => {
    expect(() =>
      buildSyntheticSessions([PRODUCTS[0]!], {
        sessions: 1,
        days: 1,
        now: NOW,
        random: seededRandom(1),
      }),
    ).toThrow('at least two products');
  });
});
