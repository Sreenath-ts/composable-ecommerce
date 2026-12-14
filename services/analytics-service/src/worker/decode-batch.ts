import type { RawEntry } from '@composable/event-bus';
import type { AnalyticsEventDocument } from '../models/analytics-event.model.js';
import { analyticsEventSchema, type AnalyticsEventInput } from '../routes/analytics.schemas.js';

export interface DecodedBatch {
  documents: AnalyticsEventDocument[];
  // Entries that cannot be stored. The worker dead-letters these at once: retrying cannot fix them.
  malformed: RawEntry[];
}

// Events were validated at ingest, but the stream is a shared store, so the worker checks again.
export function decodeEntries(entries: readonly RawEntry[], receivedAt: Date): DecodedBatch {
  const documents: AnalyticsEventDocument[] = [];
  const malformed: RawEntry[] = [];
  for (const entry of entries) {
    const event = parseEvent(entry.fields.payload);
    if (event === null) {
      malformed.push(entry);
    } else {
      documents.push(toDocument(entry.id, event, receivedAt));
    }
  }
  return { documents, malformed };
}

function parseEvent(payload: string | undefined): AnalyticsEventInput | null {
  if (payload === undefined) {
    return null;
  }
  const parsed = analyticsEventSchema.safeParse(parseJson(payload));
  return parsed.success ? parsed.data : null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function toDocument(
  entryId: string,
  event: AnalyticsEventInput,
  receivedAt: Date,
): AnalyticsEventDocument {
  const base = {
    _id: entryId,
    type: event.type,
    occurredAt: new Date(event.occurredAt),
    receivedAt,
    sessionId: event.sessionId,
  };
  switch (event.type) {
    case 'page_view':
      return { ...base, path: event.path };
    case 'product_view':
      return { ...base, productId: event.productId, slug: event.slug, loadMs: event.loadMs };
    case 'add_to_cart':
      return { ...base, sku: event.sku, qty: event.qty };
    case 'checkout_start':
      return base;
    case 'prefetch_issued':
      return {
        ...base,
        slug: event.slug,
        bytes: event.bytes,
        probability: event.probability,
      };
    case 'prefetch_hit':
      return { ...base, slug: event.slug, loadMs: event.loadMs };
  }
}
