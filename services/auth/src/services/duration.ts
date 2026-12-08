const MS_PER_UNIT = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
} as const;

type DurationUnit = keyof typeof MS_PER_UNIT;

const DURATION_PATTERN = /^(\d+)([smhd])$/;

// Converts "15m" to milliseconds so cookie max-age and JWT expiry share one source of truth.
export function durationToMs(duration: string): number {
  const match = DURATION_PATTERN.exec(duration);
  if (!match) {
    throw new Error(`Unsupported duration: ${duration}`);
  }
  const [, amount = '', unit = ''] = match;
  return Number(amount) * MS_PER_UNIT[unit as DurationUnit];
}

export const DAY_MS = MS_PER_UNIT.d;
