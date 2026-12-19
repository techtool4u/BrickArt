import { PICTURE_ARTS } from '../game/levels';
import type { SaveData } from './save';

/**
 * In-game achievements. Each one tracks a number from the save, unlocks at `goal` and pays
 * `coins` once the player taps Collect. Rewards scale with how long the goal takes.
 */
export interface Achievement {
  id: string;
  icon: string;
  title: string;
  desc: string;
  goal: number;
  coins: number;
  value: (s: SaveData) => number;
}

const wins = (s: SaveData) => s.stats.levelsWon;
const stars = (s: SaveData) => Object.values(s.stars).reduce((a, b) => a + b, 0);
const perfect = (s: SaveData) => Object.values(s.stars).filter((n) => n >= 3).length;
const pictures = (s: SaveData) => s.gallery.length;
const streak = (s: SaveData) => Math.max(s.stats.bestStreak ?? 0, s.streak.count);
const stat = (k: 'bossWins' | 'bestCombo' | 'boostersUsed' | 'dailyPuzzles' | 'spins') => (s: SaveData) => s.stats[k] ?? 0;

const tier = (id: string, icon: string, title: string, desc: (n: number) => string, value: Achievement['value'], steps: [number, number][]): Achievement[] =>
  steps.map(([goal, coins], i) => ({ id: `${id}_${goal}`, icon, title: steps.length > 1 ? `${title} ${['I', 'II', 'III', 'IV', 'V', 'VI'][i]}` : title, desc: desc(goal), goal, coins, value }));

export const ACHIEVEMENTS: Achievement[] = [
  ...tier('wins', '🏆', 'Sorter', (n) => (n === 1 ? 'Win your first level' : `Win ${n} levels`), wins, [[1, 50], [10, 100], [25, 200], [50, 300], [100, 500], [250, 1000]]),
  ...tier('stars', '⭐', 'Star collector', (n) => `Earn ${n} stars`, stars, [[30, 150], [100, 400], [300, 1000]]),
  ...tier('perfect', '🌟', 'Perfectionist', (n) => `Get 3 stars on ${n} levels`, perfect, [[10, 200], [50, 600]]),
  ...tier('pictures', '🖼️', 'Art lover', (n) => (n === 1 ? 'Finish your first picture' : `Collect ${n} pictures`), pictures, [[1, 50], [10, 200], [25, 400]]),
  ...tier('gallery', '🎨', 'Full gallery', () => 'Collect every picture', pictures, [[PICTURE_ARTS.length, 1500]]),
  ...tier('boss', '👑', 'Boss beater', (n) => (n === 1 ? 'Beat a boss level' : `Beat ${n} boss levels`), stat('bossWins'), [[1, 150], [5, 400]]),
  ...tier('combo', '⚡', 'Combo master', (n) => `Reach a ×${n} combo`, stat('bestCombo'), [[5, 100], [10, 300]]),
  ...tier('streak', '🔥', 'Regular', (n) => `Play ${n} days in a row`, streak, [[3, 100], [7, 300], [30, 1000]]),
  ...tier('boosters', '🧰', 'Handy helper', (n) => `Use ${n} boosters`, stat('boostersUsed'), [[10, 150]]),
  ...tier('daily', '📅', 'Daily puzzler', (n) => `Finish ${n} daily puzzles`, stat('dailyPuzzles'), [[5, 200], [20, 500]]),
  ...tier('spins', '🎡', 'Lucky one', (n) => `Spin the wheel ${n} times`, stat('spins'), [[10, 100]]),
];

export interface AchievementState {
  a: Achievement;
  progress: number;
  done: boolean;
  claimed: boolean;
}

export function achievementStates(s: SaveData, list = ACHIEVEMENTS): AchievementState[] {
  return list.map((a) => {
    const progress = Math.min(a.value(s), a.goal);
    return { a, progress, done: progress >= a.goal, claimed: !!s.achievements?.includes(a.id) };
  });
}

/** Ids finished but not yet collected. */
export function readyToCollect(s: SaveData): string[] {
  return achievementStates(s).filter((x) => x.done && !x.claimed).map((x) => x.a.id);
}

/** Pays one finished achievement; returns the coins paid, or 0 if it isn't ready. */
export function collectAchievement(s: SaveData, id: string): number {
  const st = achievementStates(s).find((x) => x.a.id === id);
  if (!st || !st.done || st.claimed) return 0;
  (s.achievements ??= []).push(id);
  s.coins += st.a.coins;
  return st.a.coins;
}
