import { describe, expect, it } from 'vitest';
import { prefetchPermission, readNetworkHints } from './prefetch-policy';

describe('prefetchPermission', () => {
  it('allows hover and idle prefetch on a fast connection', () => {
    expect(prefetchPermission({ effectiveType: '4g', saveData: false })).toEqual({
      hover: true,
      idle: true,
    });
  });

  it('turns everything off when the visitor asked to save data', () => {
    expect(prefetchPermission({ saveData: true, effectiveType: '4g' })).toEqual({
      hover: false,
      idle: false,
    });
  });

  it('turns everything off on 2g and slow-2g connections', () => {
    expect(prefetchPermission({ effectiveType: '2g' })).toEqual({ hover: false, idle: false });
    expect(prefetchPermission({ effectiveType: 'slow-2g' })).toEqual({
      hover: false,
      idle: false,
    });
  });

  it('allows hover only when the browser gives no connection information', () => {
    expect(prefetchPermission(undefined)).toEqual({ hover: true, idle: false });
  });
});

describe('readNetworkHints', () => {
  it('returns undefined when the browser has no connection object', () => {
    expect(readNetworkHints({})).toBeUndefined();
  });

  it('reads saveData and effectiveType and ignores other fields', () => {
    expect(
      readNetworkHints({ connection: { saveData: true, effectiveType: '3g', downlink: 9 } }),
    ).toEqual({ saveData: true, effectiveType: '3g' });
  });
});
