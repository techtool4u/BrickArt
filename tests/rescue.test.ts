import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { buildLevel } from '../src/game/levels';
import { rng } from '../src/game/rng';
import { rescueWorks, searchWin, usefulRescues } from '../src/game/solver';

/** Jam a level the way a hasty player does: tap random uncovered boxes that fit. */
function jam(index: number, seed: number, tapEvery: number): Game | null {
  const g = new Game(buildLevel(index));
  const r = rng(seed);
  for (let t = 0; t < 200_000 && g.status === 'playing'; t++) {
    if (t % tapEvery === 0) {
      const opts = g.boxes.map((b, i) => i).filter((i) => g.tappable(g.boxes[i]) && g.fits(g.boxes[i]));
      if (opts.length) g.tap(opts[Math.floor(r() * opts.length)]);
    }
    g.step();
  }
  return g.status === 'lost' ? g : null;
}

/** Many random players after the rescue: if any of them wins, the rescue clearly helps. */
function randomPlayersWin(g: Game, extra: number): boolean {
  for (let s = 0; s < 40; s++) {
    const c = g.clone();
    if (!c.addCapacity(extra)) return false;
    const r = rng(9000 + s);
    for (let t = 0; t < 200_000 && c.status === 'playing'; t++) {
      if (r() < 0.3) {
        const opts = c.boxes.map((b, i) => i).filter((i) => c.tappable(c.boxes[i]) && c.fits(c.boxes[i]));
        if (opts.length) c.tap(opts[Math.floor(r() * opts.length)]);
      }
      c.step();
    }
    if (c.status === 'won') return true;
  }
  return false;
}

const LEVELS = Array.from({ length: 120 }, (_, i) => i);

describe('conveyor-jam rescue offers', () => {
  it('across every level, a rescue is offered only when it can still win, and never when nothing can', () => {
    let jams = 0;
    let hidden = 0;
    let slowest = 0;
    const wrongHide: string[] = [];
    const wrongOffer: string[] = [];
    for (const i of LEVELS) {
      for (const [seed, every] of [[1, 1], [2, 2], [3, 1], [4, 3]] as const) {
        const g = jam(i, i * 1000 + seed, every);
        if (!g) continue;
        jams++;
        const t0 = performance.now();
        const useful = usefulRescues(g, [5, 10, 15]);
        const offers = [5, 10, 15].map((n) => useful.has(n));
        slowest = Math.max(slowest, performance.now() - t0);
        if (!offers.some(Boolean)) hidden++;
        // the jammed game itself is untouched by the checks
        expect(g.status).toBe('lost');
        [5, 10, 15].forEach((n, k) => {
          const tag = `level ${i + 1} seed ${seed} +${n}`;
          if (!offers[k] && randomPlayersWin(g, n)) wrongHide.push(tag);
          if (offers[k]) {
            const c = g.clone();
            c.addCapacity(n);
            if (searchWin(c, 20_000) === 'none') wrongOffer.push(tag);
          }
        });
      }
    }
    console.log(`jams ${jams}, rescue hidden on ${hidden}, slowest check ${slowest.toFixed(0)} ms`);
    expect(jams).toBeGreaterThan(100);
    expect(wrongHide).toEqual([]);
    expect(wrongOffer).toEqual([]);
  }, 600_000);

  it('a conveyor already at its maximum length is never sold more space', () => {
    const g = jam(20, 1, 1) ?? jam(30, 2, 1)!;
    g.capacity = 60;
    expect([5, 10, 15].some((n) => rescueWorks(g, n))).toBe(false);
  });

  it('a deadlock (every closed box covered by boxes waiting for its beads) offers no rescue', () => {
    // two-colour level: red box on top needs red beads that sit only in the blue box under it
    const g = new Game({
      index: 0, kind: 'normal', name: 't', boardW: 4, boardH: 4, palette: ['#f00', '#00f'], capacity: 4,
      boxes: [
        { id: 0, x: 0, y: 0, w: 2, h: 1, z: 0, frame: [1, 1], content: [0, 0], tint: 1 },
        { id: 1, x: 0, y: 0, w: 2, h: 1, z: 1, frame: [0, 0], content: [1, 1], tint: 0 },
      ],
    });
    g.tap(1); // blue beads go out, the red box opens and waits for red beads locked underneath
    for (let t = 0; t < 10; t++) g.step();
    expect(g.status).toBe('lost');
    expect([5, 10, 15].some((n) => rescueWorks(g, n))).toBe(false);
  });
});
