import { ECONOMY } from '../config';
import { dayKey } from '../ads/policy';
import type { Booster, SaveData } from './save';

/** One day's gift on the 7-day calendar. */
export interface Gift {
  coins: number;
  booster?: Booster;
}

/** Which calendar day (1-7) a login streak is on; day 8 starts the calendar again. */
export function giftDay(streak: number): number {
  return ((Math.max(1, streak) - 1) % 7) + 1;
}

export function giftFor(day: number): Gift {
  const coins = ECONOMY.dailyGiftCoins[Math.min(Math.max(day, 1), 7) - 1];
  return day === 7 ? { coins, booster: ECONOMY.dailyGiftDay7Booster } : { coins };
}

/** True when today's gift is waiting (call after touchStreak). Survives closing the app unclaimed. */
export function giftWaiting(save: SaveData, now = Date.now()): boolean {
  return save.streak.lastDay === dayKey(now) && save.giftClaimed !== dayKey(now);
}

/** Gives today's gift, `mult` times the coins (2 after a rewarded video). Only once a day. */
export function claimGift(save: SaveData, mult: 1 | 2, now = Date.now()): Gift | null {
  if (!giftWaiting(save, now)) return null;
  const gift = giftFor(giftDay(save.streak.count));
  save.coins += gift.coins * mult;
  if (gift.booster) save.boosters[gift.booster]++;
  save.giftClaimed = dayKey(now);
  return { ...gift, coins: gift.coins * mult };
}
