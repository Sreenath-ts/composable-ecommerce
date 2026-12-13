import type { RawEntry } from '@composable/event-bus';
import { describe, expect, it } from 'vitest';
import { decodeEntries } from './decode-batch.js';

const RECEIVED_AT = new Date('2026-01-02T00:00:00.000Z');

function entry(id: string, payload: string | undefined): RawEntry {
  return { id, fields: payload === undefined ? {} : { payload } };
}

const validPayload = JSON.stringify({
  type: 'add_to_cart',
  sessionId: 's-1',
  occurredAt: '2026-01-01T10:00:00.000Z',
  sku: 'SKU-9',
  qty: 3,
});

describe('decodeEntries', () => {
  it('turns a valid entry into a document keyed by the stream entry id', () => {
    const { documents, malformed } = decodeEntries([entry('1-0', validPayload)], RECEIVED_AT);

    expect(malformed).toEqual([]);
    expect(documents).toEqual([
      {
        _id: '1-0',
        type: 'add_to_cart',
        occurredAt: new Date('2026-01-01T10:00:00.000Z'),
        receivedAt: RECEIVED_AT,
        sessionId: 's-1',
        sku: 'SKU-9',
        qty: 3,
      },
    ]);
  });

  it('keeps only the fields that belong to the event type', () => {
    const payload = JSON.stringify({
      type: 'checkout_start',
      sessionId: 's-2',
      occurredAt: '2026-01-01T10:00:00.000Z',
      sku: 'should-not-be-stored',
    });

    const { documents } = decodeEntries([entry('2-0', payload)], RECEIVED_AT);

    expect(documents[0]).not.toHaveProperty('sku');
  });

  it('flags entries that are not JSON or fail validation as malformed', () => {
    const entries = [
      entry('3-0', '{not json'),
      entry('4-0', JSON.stringify({ type: 'page_view', sessionId: 's-3' })),
      entry('5-0', undefined),
    ];

    const { documents, malformed } = decodeEntries(entries, RECEIVED_AT);

    expect(documents).toEqual([]);
    expect(malformed.map((item) => item.id)).toEqual(['3-0', '4-0', '5-0']);
  });

  it('keeps valid entries when others in the same batch are malformed', () => {
    const { documents, malformed } = decodeEntries(
      [entry('6-0', validPayload), entry('7-0', '{')],
      RECEIVED_AT,
    );

    expect(documents.map((document) => document._id)).toEqual(['6-0']);
    expect(malformed.map((item) => item.id)).toEqual(['7-0']);
  });
});
