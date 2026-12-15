import { describe, expect, it } from 'vitest';
import { kilobytes, milliseconds, percent } from './format';

describe('admin number formatting', () => {
  it('shows a dash instead of zero when there was nothing to measure', () => {
    expect(percent(null)).toBe('–');
    expect(milliseconds(null)).toBe('–');
  });

  it('formats rates as whole-number percentages with one decimal', () => {
    expect(percent(0.5)).toBe('50%');
    expect(percent(0.333)).toBe('33.3%');
  });

  it('rounds milliseconds and keeps two decimals for kilobytes', () => {
    expect(milliseconds(17.4)).toBe('17 ms');
    expect(kilobytes(1.024)).toBe('1.02 KB');
  });
});
