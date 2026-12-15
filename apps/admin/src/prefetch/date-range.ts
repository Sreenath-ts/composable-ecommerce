const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_RANGE_DAYS = 7;

// The picker works in whole UTC days. The end day is included, so the query ends at the start of the next day.
export function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Presets stay within the 90-day window the shell's analytics tab allowed.
export const RANGE_PRESET_DAYS = [7, 30, 90] as const;

export function dayRangeFor(days: number, now: Date): { from: string; to: string } {
  return {
    from: toIsoDay(new Date(now.getTime() - (days - 1) * DAY_MS)),
    to: toIsoDay(now),
  };
}

export function defaultDayRange(now: Date): { from: string; to: string } {
  return dayRangeFor(DEFAULT_RANGE_DAYS, now);
}

export function isValidDay(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(`${day}T00:00:00.000Z`));
}

export function toMetricsQuery(range: { from: string; to: string }): URLSearchParams {
  const endExclusive = new Date(`${range.to}T00:00:00.000Z`).getTime() + DAY_MS;
  return new URLSearchParams({
    from: `${range.from}T00:00:00.000Z`,
    to: new Date(endExclusive).toISOString(),
  });
}
