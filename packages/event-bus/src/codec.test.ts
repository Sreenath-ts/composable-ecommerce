import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { decodePayload, encodePayload } from './codec.js';

const orderSchema = z.object({ orderId: z.string().min(1), qty: z.number().int() });

describe('decodePayload', () => {
  it('returns the parsed value when the JSON matches the schema', () => {
    const raw = encodePayload({ orderId: 'o-1', qty: 2 });

    expect(decodePayload(raw, orderSchema)).toEqual({ orderId: 'o-1', qty: 2 });
  });

  it('throws a handled error for text that is not JSON', () => {
    expect(() => decodePayload('{not json', orderSchema)).toThrow(/not valid JSON/);
  });

  it('throws a handled error when the shape does not match the schema', () => {
    expect(() => decodePayload(encodePayload({ orderId: '', qty: 1 }), orderSchema)).toThrow(
      /failed validation/,
    );
  });
});
