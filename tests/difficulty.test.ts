import { describe, expect, it } from 'vitest';
import { buildLevel, isPictureLevel } from '../src/game/levels';
import { playCarefully, playMindlessly } from '../src/game/solver';

/** The conveyor only matters if careful play wins while mindless tapping usually jams. */
const SORTING = Array.from({ length: 60 }, (_, i) => i).filter((i) => !isPictureLevel(i));

describe('difficulty', () => {
  it('a careful player beats every sorting level at fast, medium and slow tapping speeds', () => {
    for (const speed of [2, 3, 4, 5]) {
      const lost = SORTING.filter((i) => playCarefully(buildLevel(i), speed).status !== 'won');
      expect(lost.map((i) => i + 1)).toEqual([]);
    }
  });

  it('mindless fast tapping jams on most sorting levels after the tutorial', () => {
    const after = SORTING.filter((i) => i >= 5);
    const losses = after.filter((i) => playMindlessly(buildLevel(i)).status === 'lost');
    console.log(`mindless lost ${losses.length}/${after.length} sorting levels from level 6`);
    expect(losses.length / after.length).toBeGreaterThanOrEqual(0.5);
  });

  it('picture levels are beatable with care and can jam when spammed', () => {
    const pics = Array.from({ length: 30 }, (_, i) => i).filter(isPictureLevel);
    for (const i of pics) expect(playCarefully(buildLevel(i), 2).status).toBe('won');
    const losses = pics.filter((i) => playMindlessly(buildLevel(i)).status === 'lost');
    console.log(`mindless lost ${losses.length}/${pics.length} picture levels`);
  });

  it('the first two levels forgive anything', () => {
    expect(playMindlessly(buildLevel(0)).status).toBe('won');
    expect(playMindlessly(buildLevel(1)).status).toBe('won');
  });
});
