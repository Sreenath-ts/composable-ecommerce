import { getLogger } from '@composable/logger';
import type { AnalyticsEventDocument } from '../models/analytics-event.model.js';
import type { EventRepository } from '../repository/event.repository.js';

export interface InsertOutcome {
  // Stream entry ids, which equal the document _id.
  stored: string[];
  failed: string[];
}

// One bad document must not fail its whole batch. The bulk insert is tried first, because it is the
// fast path; only if it fails are documents retried one at a time, so the poison document fails alone.
export async function insertIsolatingFailures(
  repository: EventRepository,
  documents: readonly AnalyticsEventDocument[],
): Promise<InsertOutcome> {
  const ids = documents.map((document) => String(document._id));
  try {
    await repository.insertMany(documents);
    return { stored: ids, failed: [] };
  } catch (error: unknown) {
    getLogger().error(`bulk insert of ${documents.length} events failed, retrying one by one`, {
      error,
    });
  }

  const stored: string[] = [];
  const failed: string[] = [];
  for (const document of documents) {
    const id = String(document._id);
    try {
      await repository.insertMany([document]);
      stored.push(id);
    } catch (error: unknown) {
      getLogger().error(`event ${id} could not be stored`, { error });
      failed.push(id);
    }
  }
  return { stored, failed };
}
