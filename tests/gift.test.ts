import { describe, expect, it } from 'vitest';
import { claimGift, giftDay, giftFor, giftWaiting } from '../src/meta/gift';
import { dayKey } from '../src/ads/policy';
import { touchStreak, type SaveData } from '../src/meta/save';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 12);
const save = () =>
  ({ coins: 0, stats: {}, streak: { count: 0, lastDay: '' }, boosters: { magnet: 0, shuffle: 0, slot: 0, paint: 0 } }) as unknown as SaveData;

describe('daily login gift', () => {
  it('walks a 7-day calendar, then starts again', () => {
    expect([1, 2, 6, 7, 8, 14, 15].map(giftDay)).toEqual([1, 2, 6, 7, 1, 7, 1]);
  });
  it('grows each day and adds a booster on day 7', () => {
    const coins = [1, 2, 3, 4, 5, 6, 7].map((d) => giftFor(d).coins);
    expect(coins.every((c, i) => i === 0 || c > coins[i - 1])).toBe(true);
    expect(giftFor(6).booster).toBeUndefined();
    expect(giftFor(7).booster).toBe('paint');
  });
  it('gives the gift once a day, and doubles it after a video', () => {
    const s = save();
    touchStreak(s, T0);
    expect(giftWaiting(s, T0)).toBe(true);
    expect(claimGift(s, 2, T0)?.coins).toBe(giftFor(1).coins * 2);
    expect(s.coins).toBe(giftFor(1).coins * 2);
    expect(claimGift(s, 1, T0 + 1000)).toBeNull();
    expect(touchStreak(s, T0 + 1000)).toBe(false);
    expect(giftWaiting(s, T0 + 1000)).toBe(false);
  });
  it('keeps an unclaimed gift waiting if the app is closed and reopened the same day', () => {
    const s = save();
    touchStreak(s, T0);
    touchStreak(s, T0 + 60_000);
    expect(giftWaiting(s, T0 + 60_000)).toBe(true);
  });
  it('gives the day-7 booster, and a missed day restarts at day 1', () => {
    const s = save();
    for (let d = 0; d < 7; d++) {
      touchStreak(s, T0 + d * DAY);
      claimGift(s, 1, T0 + d * DAY);
    }
    expect(s.streak.count).toBe(7);
    expect(s.boosters.paint).toBe(1);
    touchStreak(s, T0 + 9 * DAY);
    expect(giftDay(s.streak.count)).toBe(1);
    expect(s.giftClaimed).toBe(dayKey(T0 + 6 * DAY));
  });
});
