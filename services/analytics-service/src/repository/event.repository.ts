import type { Model } from 'mongoose';
import type { AnalyticsEventDocument } from '../models/analytics-event.model.js';

// Mongo's duplicate-key error code: the _id is already stored, which is fine on a replayed batch.
const DUPLICATE_KEY_CODE = 11000;

export interface EventRepository {
  insertMany(documents: readonly AnalyticsEventDocument[]): Promise<void>;
}

export function createMongooseEventRepository(
  model: Model<AnalyticsEventDocument>,
): EventRepository {
  return {
    async insertMany(documents) {
      try {
        // ordered: false keeps going past a failing document, so one bad row does not hold up the rest.
        await model.insertMany(documents, { ordered: false });
      } catch (error: unknown) {
        if (!onlyDuplicateKeyErrors(error)) {
          throw error;
        }
      }
    },
  };
}

function onlyDuplicateKeyErrors(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('writeErrors' in error)) {
    return false;
  }
  const writeErrors: unknown = error.writeErrors;
  const list: unknown[] = Array.isArray(writeErrors) ? writeErrors : [writeErrors];
  return list.length > 0 && list.every(isDuplicateKey);
}

function isDuplicateKey(item: unknown): boolean {
  return (
    typeof item === 'object' && item !== null && 'code' in item && item.code === DUPLICATE_KEY_CODE
  );
}
