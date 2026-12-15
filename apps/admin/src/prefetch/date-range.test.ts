import { describe, expect, it } from 'vitest';
import { dayRangeFor, defaultDayRange, isValidDay, toMetricsQuery } from './date-range';

describe('date range', () => {
  it('quick ranges cover exactly the requested number of days ending today', () => {
    const now = new Date('2026-06-10T12:00:00.000Z');

    expect(dayRangeFor(30, now)).toEqual({ from: '2026-05-12', to: '2026-06-10' });
    expect(dayRangeFor(1, now)).toEqual({ from: '2026-06-10', to: '2026-06-10' });
  });

  it('defaults to seven UTC days ending today', () => {
    expect(defaultDayRange(new Date('2026-06-10T12:00:00.000Z'))).toEqual({
      from: '2026-06-04',
      to: '2026-06-10',
    });
  });

  it('makes the end day inclusive by querying up to the start of the next day', () => {
    const query = toMetricsQuery({ from: '2026-06-01', to: '2026-06-07' });

    expect(query.get('from')).toBe('2026-06-01T00:00:00.000Z');
    expect(query.get('to')).toBe('2026-06-08T00:00:00.000Z');
  });

  it('rejects partial or impossible dates before any request is built', () => {
    expect(isValidDay('')).toBe(false);
    expect(isValidDay('2026-06')).toBe(false);
    expect(isValidDay('2026-06-01')).toBe(true);
  });
});
