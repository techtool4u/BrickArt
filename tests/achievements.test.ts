import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, achievementStates, collectAchievement, readyToCollect } from '../src/meta/achievements';
import { PICTURE_ARTS } from '../src/game/levels';
import { loadSave, type SaveData } from '../src/meta/save';

const save = (over: Partial<SaveData> = {}) =>
  ({ coins: 0, stars: {}, gallery: [], streak: { count: 0, lastDay: '' }, stats: { levelsWon: 0 }, ...over }) as unknown as SaveData;

describe('achievements', () => {
  it('have unique ids and positive goals and rewards', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    expect(ACHIEVEMENTS.every((a) => a.goal > 0 && a.coins > 0)).toBe(true);
  });
  it('the full-gallery goal matches the number of pictures in the game', () => {
    expect(ACHIEVEMENTS.find((a) => a.id.startsWith('gallery_'))!.goal).toBe(PICTURE_ARTS.length);
  });
  it('unlock when the number reaches the goal, not before', () => {
    expect(readyToCollect(save({ stats: { levelsWon: 0 } as SaveData['stats'] }))).toEqual([]);
    expect(readyToCollect(save({ stats: { levelsWon: 10 } as SaveData['stats'] }))).toEqual(['wins_1', 'wins_10']);
    const s = save({ stars: { 0: 3, 1: 3, 2: 2 } });
    const st = achievementStates(s).find((x) => x.a.id === 'stars_30')!;
    expect(st.progress).toBe(8);
    expect(st.done).toBe(false);
  });
  it('pays each one once', () => {
    const s = save({ stats: { levelsWon: 1 } as SaveData['stats'] });
    expect(collectAchievement(s, 'wins_10')).toBe(0);
    expect(collectAchievement(s, 'wins_1')).toBe(50);
    expect(collectAchievement(s, 'wins_1')).toBe(0);
    expect(s.coins).toBe(50);
    expect(readyToCollect(s)).toEqual([]);
  });
  it('count the best streak even after it breaks', () => {
    const s = save({ streak: { count: 1, lastDay: '' }, stats: { levelsWon: 0, bestStreak: 7 } as SaveData['stats'] });
    expect(readyToCollect(s)).toEqual(['streak_3', 'streak_7']);
  });
  it('older saves without the new counters still load and work', () => {
    const store = new Map<string, string>();
    globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), clear: () => store.clear() } as unknown as Storage;
    localStorage.setItem('mosaic_rush_save_v1', JSON.stringify({ version: 1, coins: 9, stats: { levelsWon: 3, levelsLost: 0, rewardedViews: 0, interstitials: 0, purchases: 0 } }));
    const s = loadSave();
    expect(s.coins).toBe(9);
    expect(readyToCollect(s)).toEqual(['wins_1']);
    localStorage.clear();
  });
});
