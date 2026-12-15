import { describe, expect, it } from 'vitest';
import type { StockChangedEvent } from '@composable/shared-types';
import { lowStockAlert } from './low-stock.js';

const OCCURRED_AT = '2026-06-03T10:00:00.000Z';

function change(overrides: Partial<StockChangedEvent>): StockChangedEvent {
  return {
    sku: 'TEE-BLUE-M',
    onHand: 5,
    reserved: 0,
    delta: -1,
    reason: 'sold',
    occurredAt: OCCURRED_AT,
    ...overrides,
  };
}

describe('lowStockAlert', () => {
  it('raises an alert when a sale leaves fewer available units than the threshold', () => {
    const alert = lowStockAlert(change({ onHand: 2, reserved: 0 }), 3);

    expect(alert).toEqual({
      sku: 'TEE-BLUE-M',
      available: 2,
      threshold: 3,
      occurredAt: OCCURRED_AT,
    });
  });

  it('stays silent when available units are still at or above the threshold', () => {
    expect(lowStockAlert(change({ onHand: 3, reserved: 0 }), 3)).toBeNull();
  });

  it('never alerts on a restock, even when stock is low', () => {
    expect(lowStockAlert(change({ onHand: 2, delta: 4, reason: 'restocked' }), 3)).toBeNull();
  });

  it('counts reserved units as unavailable', () => {
    const alert = lowStockAlert(
      change({ onHand: 5, reserved: 4, delta: -1, reason: 'reserved' }),
      3,
    );

    expect(alert?.available).toBe(1);
  });
});
