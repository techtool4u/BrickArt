import { describe, expect, it } from 'vitest';
import { usableRcKey } from '../src/config';

describe('usableRcKey', () => {
  it('drops RevenueCat Test Store keys in release builds', () => {
    expect(usableRcKey('test_abc', true)).toBe('');
  });
  it('keeps Test Store keys in debug builds', () => {
    expect(usableRcKey('test_abc', false)).toBe('test_abc');
  });
  it('keeps production keys in release builds', () => {
    expect(usableRcKey(' goog_abc ', true)).toBe('goog_abc');
    expect(usableRcKey('appl_abc', true)).toBe('appl_abc');
  });
  it('treats a missing key as empty', () => {
    expect(usableRcKey(undefined, true)).toBe('');
  });
});
