import { describe, expect, it, vi } from 'vitest';
import type { AnalyticsEventDocument } from '../models/analytics-event.model.js';
import type { EventRepository } from '../repository/event.repository.js';
import { insertIsolatingFailures } from './insert-isolated.js';

const RECEIVED_AT = new Date('2026-01-02T00:00:00.000Z');

function doc(id: string, sessionId: string): AnalyticsEventDocument {
  return {
    _id: id,
    type: 'checkout_start',
    occurredAt: new Date('2026-01-01T10:00:00.000Z'),
    receivedAt: RECEIVED_AT,
    sessionId,
  };
}

// Rejects any batch that contains a "poison" session, the way Mongo rejects a document it cannot store.
function repositoryRejecting(sessionId: string): EventRepository & { calls: number } {
  const repository = {
    calls: 0,
    async insertMany(documents: readonly AnalyticsEventDocument[]) {
      repository.calls += 1;
      if (documents.some((document) => document.sessionId === sessionId)) {
        throw new Error('document rejected');
      }
    },
  };
  return repository;
}

describe('insertIsolatingFailures', () => {
  it('uses one bulk insert when every document stores', async () => {
    const repository = repositoryRejecting('poison');
    const documents = [doc('1-0', 'a'), doc('2-0', 'b')];

    const outcome = await insertIsolatingFailures(repository, documents);

    expect(outcome).toEqual({ stored: ['1-0', '2-0'], failed: [] });
    expect(repository.calls).toBe(1);
  });

  it('stores the good documents and reports only the poison one as failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const repository = repositoryRejecting('poison');
    const documents = [doc('1-0', 'a'), doc('2-0', 'poison'), doc('3-0', 'b')];

    const outcome = await insertIsolatingFailures(repository, documents);

    expect(outcome).toEqual({ stored: ['1-0', '3-0'], failed: ['2-0'] });
    // One failed bulk call, then one call per document.
    expect(repository.calls).toBe(4);
    vi.restoreAllMocks();
  });

  it('reports every document as failed when the store is unavailable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const repository: EventRepository = {
      async insertMany() {
        throw new Error('mongo unavailable');
      },
    };

    const outcome = await insertIsolatingFailures(repository, [doc('1-0', 'a'), doc('2-0', 'b')]);

    expect(outcome).toEqual({ stored: [], failed: ['1-0', '2-0'] });
    vi.restoreAllMocks();
  });
});
