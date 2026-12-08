import type { ApiEnvelope } from '@composable/shared-types';

export function ok<T>(data: T): ApiEnvelope<T> {
  return { success: true, data, error: null };
}

export function fail(message: string): ApiEnvelope<null> {
  return { success: false, data: null, error: message };
}
