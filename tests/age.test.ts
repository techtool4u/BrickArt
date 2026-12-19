import { describe, expect, it } from 'vitest';
import { adSafety, ageGroup, loadBirthYear, saveBirthYear } from '../src/meta/age';

const now = new Date(2026, 11, 18);

describe('age screen', () => {
  it('groups players by the youngest age they could be', () => {
    expect(ageGroup(2014, now)).toBe('child'); // 11 or 12
    expect(ageGroup(now.getFullYear(), now)).toBe('child');
  });

  it('puts the 13 and 16 boundaries on the safe side', () => {
    expect(ageGroup(2013, now)).toBe('child'); // might still be 12
    expect(ageGroup(2012, now)).toBe('teen'); // 13 or 14
    expect(ageGroup(2010, now)).toBe('teen'); // 15 or 16
    expect(ageGroup(2009, now)).toBe('adult'); // 16 or 17
    expect(ageGroup(1980, now)).toBe('adult');
  });

  it('gives child-safe ads to children and teens, and also before an answer', () => {
    expect(adSafety('child')).toEqual({ childDirected: true, underAgeOfConsent: true, maxRating: 'General' });
    expect(adSafety('teen')).toMatchObject({ childDirected: false, underAgeOfConsent: true, maxRating: 'ParentalGuidance' });
    expect(adSafety(null)).toMatchObject({ underAgeOfConsent: true, maxRating: 'ParentalGuidance' });
    expect(adSafety('adult')).toMatchObject({ childDirected: false, underAgeOfConsent: false });
  });

  it('remembers the answer and ignores junk', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(loadBirthYear(store)).toBeNull();
    saveBirthYear(1995, store);
    expect(loadBirthYear(store)).toBe(1995);
    m.set('mosaic_rush_age_v1', 'abc');
    expect(loadBirthYear(store)).toBeNull();
  });
});
