const DAY_MS = 86_400_000;

export const RANGE_OPTIONS = [
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
  { days: 90, label: 'Last 90 days' },
] as const;

export type RangeDays = (typeof RANGE_OPTIONS)[number]['days'];

// The gateway accepts at most 90 days, so the presets above stay inside that limit.
export function rangeFor(days: RangeDays, now: Date): { from: string; to: string } {
  return {
    from: new Date(now.getTime() - days * DAY_MS).toISOString(),
    to: now.toISOString(),
  };
}

// Null means "no prefetches to divide by"; a dash says that better than 0%.
export function formatPercent(value: number | null): string {
  return value === null ? '—' : `${(value * 100).toFixed(1)}%`;
}

export function formatMs(value: number | null): string {
  return value === null ? '—' : `${Math.round(value)} ms`;
}

export function formatKb(value: number): string {
  return `${value.toFixed(1)} KB`;
}
