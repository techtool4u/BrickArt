import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { buildLevel } from '../src/game/levels';
import { ARTS } from '../src/game/art';
import { playCarefully } from '../src/game/solver';
import type { LevelDef } from '../src/game/types';

/** 2x2 picture tile (all blue) under a 2x1 red crate; conveyor holds `capacity` beads. */
function tiny(capacity: number, columns: LevelDef['columns']): LevelDef {
  return {
    index: 0, artId: 't', name: 't', w: 2, h: 2, palette: ['#f00', '#00f'], cells: [1, 1, 1, 1],
    trays: [
      { id: 0, x: 0, y: 0, w: 2, h: 2, z: 0, cover: false, colors: [1, 1, 1, 1] },
      { id: 1, x: 0, y: 0, w: 2, h: 1, z: 1, cover: true, colors: [0, 0] },
    ],
    columns, capacity, kind: 'normal',
  };
}

describe('Game rules', () => {
  it('covered trays accept nothing until the crate on top is filled', () => {
    const g = new Game(tiny(10, [[{ id: 0, color: 1, count: 4 }], [{ id: 1, color: 0, count: 2 }]]));
    expect(g.canDeliver(1)).toBe(false);
    expect(g.canDeliver(0)).toBe(true);
    g.tap(1);
    const ev = [...g.step(), ...g.step()];
    expect(ev.some((e) => e.type === 'trayDone' && e.cover)).toBe(true);
    expect(g.canDeliver(1)).toBe(true);
  });

  it('jams when the conveyor holds only undeliverable beads and nothing else fits', () => {
    const g = new Game(tiny(4, [[{ id: 0, color: 1, count: 4 }], [{ id: 1, color: 0, count: 2 }]]));
    const ev = g.tap(0); // 4 blue beads, tile still covered, no room for the red piece
    expect(ev.some((e) => e.type === 'lost')).toBe(true);
  });

  it('a longer conveyor (continue) revives and the level can be won', () => {
    const g = new Game(tiny(4, [[{ id: 0, color: 1, count: 4 }], [{ id: 1, color: 0, count: 2 }]]));
    g.tap(0);
    expect(g.addCapacity(5)).toBe(true);
    expect(g.status).toBe('playing');
    g.tap(1);
    for (let i = 0; i < 20 && g.status === 'playing'; i++) g.step();
    expect(g.status).toBe('won');
  });

  it('magnet returns stuck beads to the pool', () => {
    const g = new Game(tiny(4, [[{ id: 0, color: 1, count: 4 }], [{ id: 1, color: 0, count: 2 }]]));
    g.tap(0);
    const ev = g.magnet();
    expect(ev[0].type === 'unload' && ev[0].beadIds.length).toBe(4);
    expect(g.belt.length).toBe(0);
    expect(g.status).toBe('playing');
  });

  it('paint keeps the bead invariant', () => {
    const g = new Game(buildLevel(5));
    g.paint(15);
    g.level.palette.forEach((_, c) => expect(g.beadsLeft(c)).toBe(g.emptySlots(c)));
  });
});

describe('Generated levels', () => {
  const count = ARTS.length * 2;
  for (let i = 0; i < count; i++) {
    it(`level ${i + 1} is consistent and beatable by careful play`, () => {
      const lvl = buildLevel(i);
      const g = new Game(lvl);
      lvl.palette.forEach((_, c) => expect(g.beadsLeft(c)).toBe(g.emptySlots(c)));
      // picture tiles cover every picture cell exactly once
      const covered = new Array(lvl.w * lvl.h).fill(0);
      for (const t of lvl.trays.filter((t) => !t.cover)) for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) covered[y * lvl.w + x]++;
      expect(covered.every((n) => n === 1)).toBe(true);
      expect(playCarefully(lvl).status).toBe('won');
    });
  }

  it('first two levels have no crates and a roomy conveyor', () => {
    for (const i of [0, 1]) {
      const l = buildLevel(i);
      expect(l.trays.some((t) => t.cover)).toBe(false);
      expect(l.capacity).toBeGreaterThanOrEqual(28);
    }
    expect(buildLevel(2).trays.some((t) => t.cover)).toBe(true);
  });
});
