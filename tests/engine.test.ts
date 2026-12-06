import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { buildLevel, isPictureLevel, PICTURE_ARTS } from '../src/game/levels';
import { playCarefully } from '../src/game/solver';
import type { LevelDef } from '../src/game/types';

/** Level 1 shape: box A (frame 0) holds colour 1, box B (frame 1) holds colour 0. */
function swap(capacity: number): LevelDef {
  return {
    index: 0, kind: 'normal', name: 't', boardW: 7, boardH: 5, palette: ['#f00', '#00f'], capacity,
    boxes: [
      { id: 0, x: 0, y: 0, w: 3, h: 2, z: 0, frame: [0, 0, 0, 0, 0, 0], content: [1, 1, 1, 1, 1, 1], tint: 0 },
      { id: 1, x: 0, y: 3, w: 3, h: 2, z: 0, frame: [1, 1, 1, 1, 1, 1], content: [0, 0, 0, 0, 0, 0], tint: 1 },
    ],
  };
}

describe('Game rules', () => {
  it('tapping a box pours its beads onto the conveyor and opens it for its frame colour', () => {
    const g = new Game(swap(12));
    g.tap(0);
    expect(g.belt.length).toBe(6);
    expect(g.boxes[0].state).toBe('open');
    expect(g.canDeliver(0)).toBe(true);
    expect(g.canDeliver(1)).toBe(false);
  });

  it('two boxes swap colours and the level is won', () => {
    const g = new Game(swap(12));
    g.tap(0);
    g.tap(1);
    for (let i = 0; i < 40 && g.status === 'playing'; i++) g.step();
    expect(g.status).toBe('won');
  });

  it('a box only taps when all its beads fit; jam when nothing can move', () => {
    const g = new Game(swap(6));
    g.tap(0); // 6 beads of colour 1, nowhere to go, conveyor full
    expect(g.tap(1)).toEqual([]);
    expect(g.status).toBe('lost');
    expect(g.addCapacity(6)).toBe(true);
    expect(g.status).toBe('playing');
    g.tap(1);
    for (let i = 0; i < 40 && g.status === 'playing'; i++) g.step();
    expect(g.status).toBe('won');
  });

  it('covered boxes cannot be tapped until the box on top is done', () => {
    const l = swap(12);
    l.boxes[1] = { ...l.boxes[1], y: 0, z: 1 };
    const g = new Game(l);
    expect(g.tappable(g.boxes[0])).toBe(false);
    expect(g.tappable(g.boxes[1])).toBe(true);
  });

  it('fill booster keeps the bead invariant', () => {
    const g = new Game(buildLevel(3));
    const first = g.boxes.findIndex((b) => g.tappable(b) && g.fits(b));
    g.tap(first);
    g.fillSlots(4);
    g.level.palette.forEach((_, c) => expect(g.beadsLeft(c)).toBe(g.emptySlots(c)));
  });
});

describe('Picture levels', () => {
  it('picture cells fill from the bottom up', () => {
    const l = buildLevel(4);
    const g = new Game(l);
    const p = l.picture!;
    // only bottom-row cells are open at the start
    for (let i = 0; i < p.cells.length; i++) expect(g.cellOpen(i)).toBe(i >= p.cells.length - p.w);
    const first = g.boxes.findIndex((b) => g.tappable(b) && g.fits(b));
    g.tap(first);
    for (let k = 0; k < 200; k++) g.step();
    // every filled cell sits on the bottom row or on another filled cell
    for (let i = 0; i < p.cells.length - p.w; i++) if (g.picture[i]) expect(g.picture[i + p.w]).toBe(1);
  });
});

describe('Generated levels', () => {
  for (let i = 0; i < 60; i++) {
    it(`level ${i + 1} (${isPictureLevel(i) ? 'picture' : 'sorting'}) is consistent and beatable by careful play`, () => {
      const lvl = buildLevel(i);
      const g = new Game(lvl);
      lvl.palette.forEach((_, c) => expect(g.beadsLeft(c)).toBe(g.emptySlots(c)));
      // every box lies inside the board, and something can be tapped at the start
      for (const b of lvl.boxes) expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= lvl.boardW && b.y + b.h <= lvl.boardH).toBe(true);
      expect(g.boxes.some((b) => g.tappable(b) && g.fits(b))).toBe(true);
      expect(playCarefully(lvl).status).toBe('won');
    });
  }

  it('starts simple: 2 boxes, then 4, then stacking', () => {
    expect(buildLevel(0).boxes.length).toBe(2);
    expect(buildLevel(1).boxes.length).toBe(4);
    expect(buildLevel(1).boxes.every((b) => b.z === 0)).toBe(true);
    expect(buildLevel(2).boxes.some((b) => b.z > 0)).toBe(true);
  });

  it('level flavours rotate from level 11 and change the pile', () => {
    const tall = buildLevel(11); // index 11 -> 'tall'
    expect(tall.name).toBe('Tall Pile');
    expect(Math.max(...tall.boxes.map((b) => b.z))).toBeGreaterThanOrEqual(2);
    const big = buildLevel(14); // 'big'
    expect(big.boxes.some((b) => b.w === 3 && b.h === 3)).toBe(true);
  });

  it('there are enough pictures for 45 unique picture levels', () => {
    expect(PICTURE_ARTS.length).toBeGreaterThanOrEqual(45);
    expect(new Set(PICTURE_ARTS.map((a) => a.id)).size).toBe(PICTURE_ARTS.length);
  });

  it('picture levels start at level 5 and come every 4 levels', () => {
    expect([4, 8, 12].every(isPictureLevel)).toBe(true);
    expect([0, 1, 2, 3, 5, 9].some(isPictureLevel)).toBe(false);
    expect(buildLevel(4).picture).toBeTruthy();
  });
});
