import type { AnalyticsBatch } from '@composable/shared-types';

export type SendOutcome = 'sent' | 'retry' | 'dropped';

export type FetchLike = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string },
) => Promise<{ status: number }>;

export type BeaconLike = (url: string, data: Blob) => boolean;

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 299;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR_MIN = 500;

// Normal flushes use fetch because it reports the status: a 5xx or 429 means "try again later",
// while a 4xx means the batch itself is bad and retrying it would never succeed.
export async function postBatch(
  fetchImpl: FetchLike,
  endpoint: string,
  batch: AnalyticsBatch,
): Promise<SendOutcome> {
  let status: number;
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(batch),
    });
    status = response.status;
  } catch {
    return 'retry';
  }
  if (status >= HTTP_OK_MIN && status <= HTTP_OK_MAX) {
    return 'sent';
  }
  if (status === HTTP_TOO_MANY_REQUESTS || status >= HTTP_SERVER_ERROR_MIN) {
    return 'retry';
  }
  return 'dropped';
}

// sendBeacon survives page unload, but it returns only "queued" or "refused", never a status.
// Use it only when the page is going away, where fetch could be cancelled mid-request.
export function beaconBatch(beacon: BeaconLike, endpoint: string, batch: AnalyticsBatch): boolean {
  return beacon(endpoint, new Blob([JSON.stringify(batch)], { type: 'application/json' }));
}
