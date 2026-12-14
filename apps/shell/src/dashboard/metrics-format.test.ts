import { describe, expect, it } from 'vitest';
import { formatKb, formatMs, formatPercent, rangeFor } from './metrics-format';

describe('metrics formatting', () => {
  it('shows a dash instead of a percentage when there is nothing to divide by', () => {
    expect(formatPercent(null)).toBe('—');
    expect(formatMs(null)).toBe('—');
  });

  it('formats rates to one decimal and load times as whole milliseconds', () => {
    expect(formatPercent(0.4567)).toBe('45.7%');
    expect(formatMs(18.6)).toBe('19 ms');
    expect(formatKb(0.46)).toBe('0.5 KB');
  });
});

describe('rangeFor', () => {
  it('covers exactly the requested number of days ending now', () => {
    const now = new Date('2026-06-10T12:00:00.000Z');

    const range = rangeFor(7, now);

    expect(range.to).toBe('2026-06-10T12:00:00.000Z');
    expect(range.from).toBe('2026-06-03T12:00:00.000Z');
  });
});
