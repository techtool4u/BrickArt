import { describe, expect, it } from 'vitest';
import { playCarefully, playMindlessly } from '../src/game/solver';
import { buildLevel } from '../src/game/levels';
import { ARTS } from '../src/game/art';

/**
 * Difficulty guard-rails. One engine `step` launches one bead; a player taps roughly every
 * `tapEvery` steps.
 *  - "spammer": taps the first available card as fast as possible, without thinking.
 *  - "thinker": only taps a piece whose colour can be placed now and isn't already over-stocked
 *    in the tray; when none qualifies, waits for the tray to drain before tapping anything.
 * The tray only matters if spamming fails while thinking succeeds.
 */
function simulate(index: number, strategy: 'spammer' | 'thinker') {
  const lvl = buildLevel(index);
  return (strategy === 'thinker' ? playCarefully(lvl) : playMindlessly(lvl)).status;
}

const LEVELS = Array.from({ length: ARTS.length * 2 }, (_, i) => i);

describe('difficulty', () => {
  it('a thinking player can beat every level', () => {
    const lost = LEVELS.filter((i) => simulate(i, 'thinker') !== 'won');
    expect(lost.map((i) => i + 1)).toEqual([]);
  });

  it('mindless fast tapping fails on most levels after the tutorial', () => {
    const after = LEVELS.filter((i) => i >= 3);
    const spamLosses = after.filter((i) => simulate(i, 'spammer') === 'lost');
    // report for tuning
    console.log(`spammer lost ${spamLosses.length}/${after.length} levels`);
    expect(spamLosses.length / after.length).toBeGreaterThanOrEqual(0.6);
  });

  it('the first two tutorial levels are forgiving', () => {
    expect(simulate(0, 'spammer')).toBe('won');
    expect(simulate(1, 'spammer')).toBe('won');
  });
});
