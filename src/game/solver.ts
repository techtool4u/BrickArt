import { Game } from './engine';
import type { LevelDef } from './types';

/**
 * Reference "careful player" used to guarantee every generated level is fair.
 * It only uses information a human can see on screen:
 *  - tap a piece whose colour fits on top of a column right now, if all of its beads (plus the
 *    beads of that colour already waiting in the tray) have a glowing cell to go to;
 *  - if nothing fits, wait for the tray to drain, then tap the colour that sits closest above
 *    the filled part of the picture.
 * One engine step = one bead launched; the player taps at most every `tapEvery` steps.
 */
export function playCarefully(level: LevelDef, tapEvery = 2, maxSteps = 200_000): Game {
  const g = new Game(level);
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t % tapEvery === 0 && g.freeSlot() >= 0) {
      const col = carefulMove(g);
      if (col >= 0) g.tap(col);
    }
    g.step();
  }
  return g;
}

/** Mindless player: taps the first available card as fast as possible. */
export function playMindlessly(level: LevelDef, tapEvery = 2, maxSteps = 200_000): Game {
  const g = new Game(level);
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t % tapEvery === 0 && g.freeSlot() >= 0) {
      const col = g.columns.findIndex((c) => c.length > 0);
      if (col >= 0) g.tap(col);
    }
    g.step();
  }
  return g;
}

/** Column the careful player would tap now, or -1 to wait. */
export function carefulMove(g: Game): number {
  const tops = g.columns.map((c, i) => ({ i, p: c[0] })).filter((x) => x.p);
  if (!tops.length) return -1;
  const inTray = (c: number) => g.tray.reduce((n, s) => n + (s && s.piece.color === c ? s.remaining : 0), 0);
  const fits = tops.find((x) => g.canLaunch(x.p.color) && inTray(x.p.color) + x.p.count <= g.frontier[x.p.color].size);
  if (fits) return fits.i;
  const trayBusy = g.tray.some((s) => s && g.canLaunch(s.piece.color));
  if (trayBusy) return -1;
  return tops.reduce((a, b) => (distanceAbove(g, b.p.color) < distanceAbove(g, a.p.color) ? b : a)).i;
}

/** How many empty cells above the filled part the nearest cell of colour c sits. */
export function distanceAbove(g: Game, c: number): number {
  const { w, h, cells } = g.level;
  let best = Infinity;
  for (let x = 0; x < w; x++) {
    let depth = 0;
    for (let y = h - 1; y >= 0; y--) {
      const i = y * w + x;
      if (g.filled[i]) continue;
      if (cells[i] === c) {
        best = Math.min(best, depth);
        break;
      }
      depth++;
    }
  }
  return best;
}
