import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/engine';
import { buildLevel } from '../src/game/levels';
import { ARTS } from '../src/game/art';
import type { LevelDef } from '../src/game/types';

/** Greedy bot: prefer pieces that can launch now; otherwise the piece whose color is needed soonest. */
function autoplay(level: LevelDef, maxTicks = 100000) {
  const g = new Game(level);
  for (let tick = 0; tick < maxTicks && g.status === 'playing'; tick++) {
    if (g.freeSlot() >= 0) {
      let col = g.columns.findIndex((c) => c.length > 0 && g.canLaunch(c[0].color));
      const trayIdle = !g.tray.some((t) => t && g.canLaunch(t.piece.color));
      if (col < 0 && trayIdle) col = g.columns.findIndex((c) => c.length > 0);
      if (col >= 0) {
        g.tap(col);
        continue;
      }
    }
    g.step();
  }
  return g;
}

function tiny(): LevelDef {
  // 3x3: border red (8), center blue (1)
  return {
    index: 0, artId: 't', name: 't', w: 3, h: 3, palette: ['#f00', '#00f'],
    cells: [0, 0, 0, 0, 1, 0, 0, 0, 0],
    columns: [[{ id: 0, color: 1, count: 1 }], [{ id: 1, color: 0, count: 8 }]],
    slots: 1, kind: 'normal',
  };
}

describe('Game rules', () => {
  it('fills from the edge inward', () => {
    const g = new Game(tiny());
    expect(g.canLaunch(1)).toBe(false); // center not reachable yet
    expect(g.canLaunch(0)).toBe(true);
  });

  it('loses when the tray is full and nothing can launch', () => {
    const g = new Game(tiny());
    const ev = g.tap(0); // blue piece first, 1 slot, center unreachable
    expect(ev.some((e) => e.type === 'lost')).toBe(true);
    expect(g.status).toBe('lost');
  });

  it('continue (+1 slot) revives and the level can still be won', () => {
    const g = new Game(tiny());
    g.tap(0);
    expect(g.addSlot()).toBe(true);
    expect(g.status).toBe('playing');
    g.tap(1);
    for (let i = 0; i < 20 && g.status === 'playing'; i++) g.step();
    expect(g.status).toBe('won');
  });

  it('magnet returns stuck pieces to the pool', () => {
    const g = new Game(tiny());
    g.tap(0);
    expect(g.magnet()).toBe(1);
    expect(g.status).toBe('playing');
    expect(g.freeSlot()).toBe(0);
  });

  it('paint keeps the bead invariant', () => {
    const g = new Game(buildLevel(5));
    g.paint(15);
    g.level.palette.forEach((_, c) => expect(g.beadsLeft(c)).toBe(g.remaining[c]));
  });
});

describe('Generated levels', () => {
  const count = ARTS.length * 2;
  for (let i = 0; i < count; i++) {
    it(`level ${i + 1} is consistent and beatable by a simple bot`, () => {
      const lvl = buildLevel(i);
      const g = new Game(lvl);
      lvl.palette.forEach((_, c) => expect(g.beadsLeft(c)).toBe(g.remaining[c]));
      const done = autoplay(lvl);
      expect(done.status).toBe('won');
    });
  }
});
