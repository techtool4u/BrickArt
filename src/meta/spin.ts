import { dayKey } from '../ads/policy';
import type { Booster, SaveData } from './save';

/**
 * Lucky spin wheel: one free spin a day, plus a few more by watching a video. Spins are never
 * sold, so it stays a free daily bonus (not a paid random reward / loot box under store rules).
 */
export interface SpinPrize {
  coins: number;
  booster?: Booster;
  /** relative chance */
  weight: number;
  color: string;
}

/** Wheel segments clockwise from the top. Small prizes are common, the big ones rare. */
export const SPIN_PRIZES: SpinPrize[] = [
  { coins: 25, weight: 22, color: '#3d8bff' },
  { coins: 100, weight: 12, color: '#ff7ac0' },
  { coins: 50, weight: 20, color: '#2fc46a' },
  { coins: 0, booster: 'shuffle', weight: 10, color: '#ff8a3d' },
  { coins: 30, weight: 20, color: '#33d1c9' },
  { coins: 200, weight: 6, color: '#7b4dff' },
  { coins: 75, weight: 8, color: '#ef3b4f' },
  { coins: 500, weight: 2, color: '#ffc83d' },
];

export const SPIN_RULES = { freePerDay: 1, adSpinsPerDay: 3 };

/** Picks a segment index; `r` is a random number in [0, 1). */
export function pickPrize(r: number, prizes = SPIN_PRIZES): number {
  const total = prizes.reduce((a, p) => a + p.weight, 0);
  let x = r * total;
  for (let i = 0; i < prizes.length; i++) {
    x -= prizes[i].weight;
    if (x < 0) return i;
  }
  return prizes.length - 1;
}

/** Spins left today: free ones and video ones. */
export function spinsLeft(save: SaveData, now = Date.now()): { free: number; ads: number } {
  const s = save.spin?.day === dayKey(now) ? save.spin : { day: '', free: 0, ads: 0 };
  return { free: Math.max(0, SPIN_RULES.freePerDay - s.free), ads: Math.max(0, SPIN_RULES.adSpinsPerDay - s.ads) };
}

/** Spends a spin and pays its prize. Returns the segment index, or null if none of that kind is left. */
export function spin(save: SaveData, kind: 'free' | 'ads', r: number, now = Date.now()): number | null {
  if (spinsLeft(save, now)[kind] <= 0) return null;
  const today = dayKey(now);
  if (save.spin?.day !== today) save.spin = { day: today, free: 0, ads: 0 };
  save.spin![kind]++;
  save.stats.spins = (save.stats.spins ?? 0) + 1;
  const i = pickPrize(r);
  const p = SPIN_PRIZES[i];
  save.coins += p.coins;
  if (p.booster) save.boosters[p.booster]++;
  return i;
}

/** Wheel rotation (degrees) that brings segment `i` under the top pointer after `turns` full turns. */
export function spinAngle(i: number, turns = 5, n = SPIN_PRIZES.length): number {
  const seg = 360 / n;
  return turns * 360 + (360 - (i * seg + seg / 2));
}
