import { Game, overlaps } from './engine';
import { rng } from './rng';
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

/**
 * Careful player with an irregular rhythm, like a real person: the gap between taps is a
 * random 1..maxGap steps (deterministic for a given seed).
 */
export function playCarefullyIrregular(level: LevelDef, seed: number, maxGap: number, maxSteps = 200_000): Game {
  const g = new Game(level);
  const r = rng(seed);
  let next = 0;
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t >= next) {
      const b = carefulMove(g);
      if (b >= 0) g.tap(b);
      next = t + 1 + Math.floor(r() * maxGap);
    }
    g.step();
  }
  return g;
}

/**
 * A level is fair when the careful player wins at steady fast, medium and slow rhythms and
 * with several irregular rhythms.
 */
export function isFair(level: LevelDef): boolean {
  if (![2, 3, 4, 5].every((speed) => playCarefully(level, speed).status === 'won')) return false;
  // human rhythms: quick, relaxed and slow irregular tapping, 5 rhythms each
  for (const maxGap of [3, 5, 8]) for (let s = 1; s <= 5; s++) if (playCarefullyIrregular(level, 7000 + s * 97 + maxGap, maxGap).status !== 'won') return false;
  return true;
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

/** Let the conveyor deliver until nothing on it fits anywhere (or the game ends). */
function settle(g: Game, maxSteps = 100_000) {
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) if (!g.step().some((e) => e.type === 'deliver')) break;
}

/** Careful player taking over a game that is already in progress. */
function finishCarefully(g: Game, tapEvery: number, maxSteps = 200_000): Game {
  for (let t = 0; t < maxSteps && g.status === 'playing'; t++) {
    if (t % tapEvery === 0) {
      const b = carefulMove(g);
      if (b >= 0) g.tap(b);
    }
    g.step();
  }
  return g;
}

/**
 * Quick necessary test for winning: with unlimited conveyor space and any tap order, can every
 * box still be opened and filled? A box can be filled once enough beads of each colour it still
 * needs are on the conveyor or inside boxes that can be opened (counts are not used up, so this
 * only ever over-estimates). When it says no, no amount of extra space or tap order can win;
 * this catches the typical deadlock of an open box waiting for beads locked underneath it.
 */
export function couldFinish(g: Game): boolean {
  const n = g.boxes.length;
  const done = g.boxes.map((b) => b.state === 'done');
  const opened = g.boxes.map((b) => b.state !== 'full');
  const supply = new Map<number, number>();
  const add = (c: number) => supply.set(c, (supply.get(c) ?? 0) + 1);
  for (const b of g.belt) add(b.color);
  const coveredNow = (i: number) => {
    const d = g.boxes[i].def;
    for (let j = 0; j < n; j++) if (j !== i && !done[j] && g.boxes[j].def.z > d.z && overlaps(g.boxes[j].def, d)) return true;
    return false;
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < n; i++) {
      const b = g.boxes[i];
      if (!opened[i] && !coveredNow(i)) {
        opened[i] = true;
        for (const c of b.content) if (c >= 0) add(c);
        if (b.def.frame.length === 0) done[i] = true;
        changed = true;
      }
      if (opened[i] && !done[i]) {
        const want = new Map<number, number>();
        b.def.frame.forEach((c, k) => !b.filled[k] && want.set(c, (want.get(c) ?? 0) + 1));
        if ([...want].every(([c, k]) => (supply.get(c) ?? 0) >= k)) {
          done[i] = true;
          changed = true;
        }
      }
    }
  }
  return done.every(Boolean);
}

const stateKey = (g: Game) =>
  g.boxes.map((b) => b.state[0] + b.count + ':' + b.content.join(',')).join('|') + '#' + g.belt.map((b) => b.color).join(',') + '#' + g.picture.join('');

/**
 * Can this game still be won from here? Searches every order of taps, tapping only once the
 * conveyor has delivered everything it can (waiting never costs space, so this loses nothing).
 * 'none' is a proof that no tap order wins; 'unknown' means the search ran out of budget.
 */
export function searchWin(start: Game, budget = 1500, deadline = Infinity): 'win' | 'none' | 'unknown' {
  const seen = new Set<string>();
  let nodes = 0;
  let cut = false;
  const dfs = (g: Game): boolean => {
    settle(g);
    if (g.status === 'won') return true;
    if (g.status !== 'playing') return false;
    const k = stateKey(g);
    if (seen.has(k)) return false;
    seen.add(k);
    if (!couldFinish(g)) return false;
    if (++nodes > budget || performance.now() > deadline) {
      cut = true;
      return false;
    }
    const pref = carefulMove(g);
    const moves = g.boxes.map((_, i) => i).filter((i) => g.tappable(g.boxes[i]) && g.fits(g.boxes[i]));
    moves.sort((a, b) => Number(b === pref) - Number(a === pref));
    for (const i of moves) {
      const next = g.clone();
      next.tap(i);
      if (dfs(next)) return true;
      if (cut) return false;
    }
    return false;
  };
  if (dfs(start.clone())) return 'win';
  return cut ? 'unknown' : 'none';
}

/**
 * Would `extra` more conveyor space let the player still finish this jammed level?
 * Used to offer a rescue (ad, coins or purchase) only when it can actually help.
 * When the search cannot decide within `maxMs`, the rescue is offered.
 */
export function rescueWorks(g: Game, extra: number, maxMs = 400): boolean {
  const deadline = performance.now() + maxMs;
  const c = g.clone();
  if (!c.addCapacity(extra) || c.isStuck() || !couldFinish(c)) return false;
  for (const every of [1, 2, 3]) if (finishCarefully(c.clone(), every).status === 'won') return true;
  return searchWin(c, 1500, deadline) !== 'none';
}

/**
 * Which of these extra-space amounts would still let the player win? More space never hurts
 * (every tap order that wins with less room also wins with more), so the largest is checked
 * first and the smaller ones only while the larger still helps.
 */
export function usefulRescues(g: Game, sizes: number[]): Set<number> {
  const ok = new Set<number>();
  for (const n of [...sizes].sort((x, y) => y - x)) {
    if (!rescueWorks(g, n)) break;
    ok.add(n);
  }
  return ok;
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
