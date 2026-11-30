import { Game } from './engine';
import type { LevelDef } from './types';

/**
 * Reference "careful player" used to guarantee every generated level is fair. It only uses
 * what a human sees: which boxes are uncovered, what they hold, which boxes are open, and what
 * is riding the conveyor. It taps the uncovered box that helps most right now:
 *  - beads it releases that an open box is waiting for, plus
 *  - beads already stuck on the conveyor that its frame would accept once opened.
 * If nothing helps and the conveyor is still delivering, it waits.
 * One engine step = one bead delivered; the player taps at most every `tapEvery` steps.
 */
export function playCarefully(level: LevelDef, tapEvery = 2, maxSteps = 200_000): Game {
  const g = new Game(level);
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t % tapEvery === 0) {
      const b = carefulMove(g);
      if (b >= 0) g.tap(b);
    }
    g.step();
  }
  return g;
}

/** Mindless player: taps the first uncovered box that fits, as fast as possible. */
export function playMindlessly(level: LevelDef, tapEvery = 2, maxSteps = 200_000): Game {
  const g = new Game(level);
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t % tapEvery === 0) {
      const b = g.boxes.findIndex((x) => g.tappable(x) && g.fits(x));
      if (b >= 0) g.tap(b);
    }
    g.step();
  }
  return g;
}

/** Index of the box the careful player would tap now, or -1 to wait. */
export function carefulMove(g: Game): number {
  const options = g.boxes.map((b, i) => ({ b, i })).filter(({ b }) => g.tappable(b) && g.fits(b));
  if (!options.length) return -1;
  const spare = (c: number) => g.need(c) - g.onBelt(c);
  const stuck = g.belt.filter((x) => !g.canDeliver(x.color));
  const score = ({ b }: (typeof options)[number]) => {
    const want = new Map<number, number>();
    let s = 0;
    for (const c of b.content) {
      if (c < 0) continue;
      const used = want.get(c) ?? 0;
      if (used < spare(c)) s++;
      want.set(c, used + 1);
    }
    const frame = [...b.def.frame];
    for (const x of stuck) {
      const k = frame.indexOf(x.color);
      if (k >= 0) {
        s += 1.5;
        frame.splice(k, 1);
      }
    }
    return s - g.load(b) * 0.01;
  };
  options.sort((a, c) => score(c) - score(a));
  const best = options[0];
  if (score(best) <= 0 && g.belt.some((x) => g.canDeliver(x.color))) return -1;
  return best.i;
}
