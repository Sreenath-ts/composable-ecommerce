import { describe, expect, it } from 'vitest';
import { orderPaidSchema } from './event-schemas.js';

// Parses the way the consumer does: JSON text, then the schema. Schema output is what the handler gets.
function decode(payload: unknown) {
  return orderPaidSchema.safeParse(JSON.parse(JSON.stringify(payload)));
}

const base = {
  orderId: 'o-schema',
  userId: 'u-1',
  amountTotal: 49900,
  currency: 'INR',
  occurredAt: '2026-01-01T00:00:00.000Z',
};

describe('orderPaidSchema', () => {
  it('keeps reservedQty so the handler can clear only the units the order held', () => {
    const result = decode({ ...base, lines: [{ sku: 'SKU-R', qty: 2, reservedQty: 0 }] });

    expect(result.success).toBe(true);
    expect(result.data?.lines[0]?.reservedQty).toBe(0);
  });

  it('accepts events from before reservedQty existed', () => {
    const result = decode({ ...base, lines: [{ sku: 'SKU-R', qty: 2 }] });

    expect(result.success).toBe(true);
    expect(result.data?.lines[0]?.reservedQty).toBeUndefined();
  });

  it('rejects a negative reservedQty', () => {
    const result = decode({ ...base, lines: [{ sku: 'SKU-R', qty: 2, reservedQty: -1 }] });

    expect(result.success).toBe(false);
  });
});
