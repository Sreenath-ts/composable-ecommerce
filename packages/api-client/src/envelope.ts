import type { ApiEnvelope } from '@composable/shared-types';
import type { FetchLike } from './renewing-fetch.js';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

// Reads the standard envelope and turns every failure into a message the page can show.
export async function requestEnvelope<T>(
  fetchImpl: FetchLike,
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetchImpl(path, init);
  } catch {
    return { ok: false, status: 0, error: 'Network error, try again' };
  }

  const body = await readEnvelope<T>(response);
  if (!response.ok || body === null || !body.success || body.data === null) {
    const error = body?.error ?? `Request failed with status ${response.status}`;
    return { ok: false, status: response.status, error };
  }
  return { ok: true, data: body.data };
}

async function readEnvelope<T>(response: Response): Promise<ApiEnvelope<T> | null> {
  try {
    return (await response.json()) as ApiEnvelope<T>;
  } catch {
    return null;
  }
}
