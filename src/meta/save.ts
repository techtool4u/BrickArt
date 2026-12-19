import { defaultAdState, dayKey, type AdPolicyState } from '../ads/policy';
import { ECONOMY } from '../config';

export type Booster = 'magnet' | 'shuffle' | 'slot' | 'paint';

export interface SaveData {
  version: 1;
  coins: number;
  /** highest unlocked level index (0-based) */
  unlocked: number;
  stars: Record<number, number>;
  /** losses in a row per level index (cleared on a win); drives the after-two-losses help */
  fails: Record<number, number>;
  lives: number;
  livesAt: number; // timestamp the life timer last advanced
  boosters: Record<Booster, number>;
  gallery: string[]; // completed art ids
  purchased: string[]; // product ids bought (one-time offers)
  /** store review asks so far and when the last one was (see meta/review.ts) */
  review?: { asks: number; lastAt: number };
  streak: { count: number; lastDay: string };
  /** dayKey of the last daily login gift collected (see meta/gift.ts) */
  giftClaimed?: string;
  /** lucky spins used today (see meta/spin.ts) */
  spin?: { day: string; free: number; ads: number };
  dailyDone: string; // dayKey of the last finished daily puzzle
  ads: AdPolicyState;
  settings: { sound: boolean; haptics: boolean; speed: 1 | 2 | 3 };
  stats: {
    levelsWon: number; levelsLost: number; rewardedViews: number; interstitials: number; purchases: number;
    /** counters for achievements (meta/achievements.ts); missing in older saves */
    bossWins?: number; bestCombo?: number; boostersUsed?: number; dailyPuzzles?: number; spins?: number; bestStreak?: number;
  };
  /** ids of achievements already collected */
  achievements?: string[];
}

const KEY = 'mosaic_rush_save_v1';

function fresh(now: number): SaveData {
  return {
    version: 1,
    coins: ECONOMY.startCoins,
    unlocked: 0,
    stars: {},
    fails: {},
    lives: ECONOMY.maxLives,
    livesAt: now,
    boosters: { magnet: 1, shuffle: 1, slot: 1, paint: 1 },
    gallery: [],
    purchased: [],
    streak: { count: 0, lastDay: '' },
    dailyDone: '',
    ads: defaultAdState(now),
    settings: { sound: true, haptics: true, speed: 1 },
    stats: { levelsWon: 0, levelsLost: 0, rewardedViews: 0, interstitials: 0, purchases: 0 },
  };
}

export function loadSave(now = Date.now()): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as SaveData;
      if (d.version === 1) {
        const f = fresh(now);
        return { ...f, ...d, ads: { ...defaultAdState(now), ...d.ads }, stats: { ...f.stats, ...d.stats } };
      }
    }
  } catch {
    /* storage unavailable: play without persistence */
  }
  return fresh(now);
}

export function persist(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

/** Extra conveyor space for a level the player keeps losing: +2 after 2 losses in a row, +4 after 4. */
export function helpSpace(d: SaveData, index: number): number {
  const n = d.fails[index] ?? 0;
  return n >= 4 ? 4 : n >= 2 ? 2 : 0;
}

/** Regenerate lives over time. Returns ms until the next life (0 if full). */
export function tickLives(d: SaveData, now = Date.now()): number {
  const period = ECONOMY.lifeRegenMinutes * 60_000;
  if (d.lives >= ECONOMY.maxLives) {
    d.livesAt = now;
    return 0;
  }
  const gained = Math.floor((now - d.livesAt) / period);
  if (gained > 0) {
    d.lives = Math.min(ECONOMY.maxLives, d.lives + gained);
    d.livesAt += gained * period;
  }
  return d.lives >= ECONOMY.maxLives ? 0 : period - (now - d.livesAt);
}

/** Daily login streak: call once on app open. Returns true if today's reward is new. */
export function touchStreak(d: SaveData, now = Date.now()): boolean {
  const today = dayKey(now);
  if (d.streak.lastDay === today) return false;
  const yesterday = dayKey(now - 86_400_000);
  d.streak.count = d.streak.lastDay === yesterday ? d.streak.count + 1 : 1;
  d.stats.bestStreak = Math.max(d.stats.bestStreak ?? 0, d.streak.count);
  d.streak.lastDay = today;
  return true;
}
