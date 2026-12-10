import type { StockChangedEvent } from '@composable/shared-types';
import { describe, expect, it } from 'vitest';
import { toAdminUpdate, toStorefrontUpdate } from './payloads.js';

const event: StockChangedEvent = {
  sku: 'SKU-1',
  onHand: 10,
  reserved: 3,
  delta: -1,
  reason: 'reserved',
  occurredAt: '2026-01-01T00:00:00.000Z',
};

describe('stock payloads', () => {
  it('sends guests availability and no raw counters', () => {
    const update = toStorefrontUpdate(event);

    expect(update).toEqual({
      sku: 'SKU-1',
      available: 7,
      reason: 'reserved',
      occurredAt: '2026-01-01T00:00:00.000Z',
    });
    expect(update).not.toHaveProperty('onHand');
    expect(update).not.toHaveProperty('reserved');
  });

  it('adds the raw counters for admins', () => {
    expect(toAdminUpdate(event)).toMatchObject({ available: 7, onHand: 10, reserved: 3 });
  });
});
