import { Game, overlaps } from './engine';
import type { LevelDef } from './types';

/**
 * Reference "careful player" used to guarantee every generated level is fair.
 * It only uses information a human can see on screen:
 *  - tap a piece if all of its beads (plus the same-colour beads already on the conveyor) have
 *    an open slot of that colour waiting for them;
 *  - otherwise wait for the conveyor to deliver; when it can't, tap the colour of the tray that
 *    is closest to being uncovered.
 * One engine step = one bead delivered; the player taps at most every `tapEvery` steps.
 */
export function playCarefully(level: LevelDef, tapEvery = 2, maxSteps = 200_000): Game {
  const g = new Game(level);
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t % tapEvery === 0) {
      const col = carefulMove(g);
      if (col >= 0) g.tap(col);
    }
    g.step();
  }
  return g;
}

/** Mindless player: taps the first card that fits on the conveyor, as fast as possible. */
export function playMindlessly(level: LevelDef, tapEvery = 2, maxSteps = 200_000): Game {
  const g = new Game(level);
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t % tapEvery === 0) {
      const col = g.columns.findIndex((c) => c.length > 0 && g.fits(c[0]));
      if (col >= 0) g.tap(col);
    }
    g.step();
  }
  return g;
}

/** Column the careful player would tap now, or -1 to wait. */
export function carefulMove(g: Game): number {
  const tops = g.columns.map((c, i) => ({ i, p: c[0] })).filter((x) => x.p && g.fits(x.p));
  if (!tops.length) return -1;
  const fits = tops.find((x) => g.need(x.p.color) - g.onBelt(x.p.color) >= x.p.count);
  if (fits) return fits.i;
  if (g.belt.some((b) => g.canDeliver(b.color))) return -1;
  return tops.reduce((a, b) => (depth(g, b.p.color) < depth(g, a.p.color) ? b : a)).i;
}

/** How many unfinished crates sit above the most accessible empty slot of colour c. */
export function depth(g: Game, c: number): number {
  let best = Infinity;
  for (const t of g.trays) {
    if (t.done || !t.def.colors.some((col, i) => col === c && !t.filled[i])) continue;
    const above = g.trays.filter((u) => !u.done && u.def.cover && u.def.z > t.def.z && overlaps(u.def, t.def)).length;
    best = Math.min(best, above);
  }
  return best;
}
