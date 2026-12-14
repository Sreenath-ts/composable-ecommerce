import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { NextProductDto, ProductDto } from '@composable/shared-types';
import { productQueryKey } from '../product-query';
import { createPrefetchScheduler, type PrefetchSchedulerOptions } from './prefetch-scheduler';

const ALL_ALLOWED = { hover: true, idle: true };

function product(slug: string): ProductDto {
  return {
    id: `id-${slug}`,
    name: slug,
    slug,
    description: '',
    category: 'apparel',
    basePricePaise: 100,
    variants: [],
    attributes: {},
  } as unknown as ProductDto;
}

function setup(overrides: Partial<PrefetchSchedulerOptions> = {}) {
  const queryClient = new QueryClient();
  const track = vi.fn();
  const requestIdle = vi.fn((callback: () => void) => callback());
  const fetchNext = vi.fn(async (): Promise<NextProductDto[]> => []);
  const fetchProduct = vi.fn(async (slug: string) => product(slug));
  const scheduler = createPrefetchScheduler({
    queryClient,
    settings: { hoverDelayMs: 0, probabilityThreshold: 0.3, maxPerPage: 2 },
    permission: ALL_ALLOWED,
    fetchProduct,
    fetchNext,
    requestIdle,
    track,
    ...overrides,
  });
  return { queryClient, scheduler, track, requestIdle, fetchNext, fetchProduct };
}

describe('prefetch scheduler', () => {
  it('fetches a hovered product once and reports prefetch_issued with its size', async () => {
    const { scheduler, track, queryClient, fetchProduct } = setup();

    await scheduler.prefetch('tee-a', 'hover');
    await scheduler.prefetch('tee-a', 'hover');

    expect(fetchProduct).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(productQueryKey('tee-a'))).toBeDefined();
    expect(track).toHaveBeenCalledTimes(1);
    expect(track.mock.calls[0]?.[0]).toMatchObject({ type: 'prefetch_issued', slug: 'tee-a' });
    expect(track.mock.calls[0]?.[0].bytes).toBeGreaterThan(0);
    expect(track.mock.calls[0]?.[0]).not.toHaveProperty('probability');
    expect(scheduler.wasPrefetched('tee-a')).toBe(true);
  });

  it('never exceeds the per-page cap, however many hovers arrive', async () => {
    const { scheduler, track, fetchProduct } = setup();

    await Promise.all(['a', 'b', 'c', 'd'].map((slug) => scheduler.prefetch(slug, 'hover')));

    expect(fetchProduct).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenCalledTimes(2);
  });

  it('gives a new page a fresh budget after resetBudget', async () => {
    const { scheduler, track, fetchProduct } = setup();
    await Promise.all(['a', 'b'].map((slug) => scheduler.prefetch(slug, 'hover')));

    await scheduler.prefetch('c', 'hover');
    expect(fetchProduct).toHaveBeenCalledTimes(2);

    scheduler.resetBudget();
    await scheduler.prefetch('c', 'hover');

    expect(fetchProduct).toHaveBeenCalledTimes(3);
    expect(track).toHaveBeenCalledTimes(3);
  });

  it('keeps products prefetched on an earlier page known after resetBudget', async () => {
    const { scheduler, fetchProduct } = setup();
    await scheduler.prefetch('tee-a', 'hover');

    scheduler.resetBudget();
    await scheduler.prefetch('tee-a', 'hover');

    expect(scheduler.wasPrefetched('tee-a')).toBe(true);
    expect(fetchProduct).toHaveBeenCalledTimes(1);
  });

  it('skips idle prefetch when the connection does not allow it', async () => {
    const { scheduler, track, fetchProduct } = setup({ permission: { hover: true, idle: false } });

    await scheduler.prefetch('tee-a', 'idle', 0.9);

    expect(fetchProduct).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
  });

  it('queues only predictions at or above the threshold, each with its probability', async () => {
    const { scheduler, track, fetchNext, requestIdle } = setup();
    fetchNext.mockResolvedValueOnce([
      { slug: 'tee-b', p: 0.5 },
      { slug: 'tee-c', p: 0.1 },
    ]);

    await scheduler.predictFor('tee-a');
    // The idle callback starts an async fetch, so the event lands after predictFor resolves.
    await vi.waitFor(() => expect(track).toHaveBeenCalledTimes(1));

    expect(requestIdle).toHaveBeenCalledTimes(1);
    expect(track.mock.calls[0]?.[0]).toMatchObject({
      type: 'prefetch_issued',
      slug: 'tee-b',
      probability: 0.5,
    });
  });

  it('asks for predictions once per page, even when the effect runs twice', async () => {
    const { scheduler, fetchNext } = setup();

    await scheduler.predictFor('tee-a');
    await scheduler.predictFor('tee-a');

    expect(fetchNext).toHaveBeenCalledTimes(1);
  });

  it('reports a product once when two predictions queue it while it is still in flight', async () => {
    const { scheduler, track, fetchNext, fetchProduct } = setup();
    fetchNext.mockResolvedValueOnce([{ slug: 'tee-b', p: 0.9 }]);
    fetchNext.mockResolvedValueOnce([{ slug: 'tee-b', p: 0.9 }]);

    await Promise.all([scheduler.predictFor('tee-a'), scheduler.predictFor('tee-c')]);
    await vi.waitFor(() => expect(track).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(fetchProduct).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('does nothing when predictions cannot be loaded', async () => {
    const { scheduler, track, fetchNext } = setup();
    fetchNext.mockRejectedValueOnce(new Error('gateway down'));

    await expect(scheduler.predictFor('tee-a')).resolves.toBeUndefined();
    expect(track).not.toHaveBeenCalled();
  });
});
