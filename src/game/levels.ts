import { ARTS, COLORS, type Art } from './art';
import { randInt, rng } from './rng';
import { playCarefully, playMindlessly } from './solver';
import type { LevelDef, Piece } from './types';

interface Tuning {
  slots: number;
  minPiece: number;
  maxPiece: number;
  /** how far pieces can drift from the ideal fill order (higher = harder) */
  window: number;
  columns: number;
  kind: LevelDef['kind'];
}

export function tuningFor(index: number): Tuning {
  const loop = Math.floor(index / ARTS.length); // after all art is used, replay harder
  const boss = (index + 1) % 10 === 0;
  const hard = !boss && (index + 1) % 5 === 0 && index > 3;
  const base = Math.min(index, 20) + loop * 4;
  return {
    slots: index < 2 ? 6 : hard ? 4 : 5,
    minPiece: 2 + Math.min(2, Math.floor(base / 8)),
    maxPiece: 4 + Math.min(5, Math.floor(base / 3)),
    window: index < 2 ? 0 : Math.min(5, 1 + Math.floor(base / 4)) + (hard ? 1 : 0),
    columns: index < 2 ? 3 : index < 5 ? 4 : 5,
    kind: boss ? 'boss' : hard ? 'hard' : 'normal',
  };
}

/** Order cells become fillable under gravity: bottom row first, then upward. */
function fillOrder(w: number, h: number): number[] {
  const order: number[] = [];
  for (let y = h - 1; y >= 0; y--) for (let x = 0; x < w; x++) order.push(y * w + x);
  return order;
}

const cache = new Map<number, LevelDef>();

/**
 * Build level `index`. Every candidate is played by the careful reference player first
 * (see solver.ts); unfair candidates are regenerated, so each level shipped is beatable with
 * attention, while mindless tapping usually clogs the tray.
 */
export function buildLevel(index: number): LevelDef {
  const hit = cache.get(index);
  if (hit) return structuredClone(hit);
  const art: Art = ARTS[index % ARTS.length];
  const t = tuningFor(index);
  const h = art.rows.length, w = art.rows[0].length;

  // palette: only characters used by this art
  const chars: string[] = [];
  const cells: number[] = [];
  for (const row of art.rows) {
    for (let ch of row) {
      if (ch === '.' && art.bg) ch = art.bg;
      if (!(ch in COLORS)) ch = '.';
      let idx = chars.indexOf(ch);
      if (idx < 0) idx = chars.push(ch) - 1;
      cells.push(idx);
    }
  }
  const palette = chars.map((c) => COLORS[c]);
  const make = (attempt: number, window: number, slots: number): LevelDef => ({
    index, artId: art.id, name: art.name, w, h, palette, cells,
    columns: dealPieces(cells, w, h, t, window, rng(1000 + index * 7919 + attempt * 104729)),
    slots, kind: t.kind,
  });
  // fair for quick and for slow careful players; the first two levels even forgive mindless tapping
  const fair = (l: LevelDef) =>
    playCarefully(l, 2).status === 'won' && playCarefully(l, 5).status === 'won' && (index >= 2 || playMindlessly(l).status === 'won');

  let level = make(0, t.window, t.slots);
  for (let attempt = 1; !fair(level) && attempt < 40; attempt++) {
    // gradually relax: less disorder, and finally an extra tray slot
    const window = Math.max(0, t.window - Math.floor(attempt / 8));
    const slots = t.slots + (attempt >= 32 ? 1 : 0);
    level = make(attempt, window, slots);
  }
  cache.set(index, structuredClone(level));
  return level;
}

/** Cut the picture (in gravity fill order) into same-colour pieces and deal them into columns. */
function dealPieces(cells: number[], w: number, h: number, t: Tuning, window: number, r: () => number): Piece[][] {
  const order = fillOrder(w, h);
  const open = new Map<number, { first: number; last: number; count: number; target: number }>();
  const pieces: { first: number; color: number; count: number }[] = [];
  order.forEach((cell, pos) => {
    const color = cells[cell];
    let o = open.get(color);
    // keep a piece's beads close together in fill order, otherwise it would sit half-used in the tray
    if (o && pos - o.last > w) {
      pieces.push({ first: o.first, color, count: o.count });
      o = undefined;
    }
    if (!o) {
      o = { first: pos, last: pos, count: 0, target: randInt(r, t.minPiece, t.maxPiece) };
      open.set(color, o);
    }
    o.last = pos;
    o.count++;
    if (o.count >= o.target) {
      pieces.push({ first: o.first, color, count: o.count });
      open.delete(color);
    }
  });
  for (const [color, o] of open) pieces.push({ first: o.first, color, count: o.count });
  pieces.sort((a, b) => a.first - b.first);

  // controlled disorder: swap each piece with one up to `window` positions later
  for (let i = 0; i < pieces.length; i++) {
    const j = Math.min(pieces.length - 1, i + randInt(r, 0, window));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }

  const columns: Piece[][] = Array.from({ length: t.columns }, () => []);
  pieces.forEach((p, i) => columns[i % t.columns].push({ id: i, color: p.color, count: p.count }));
  return columns;
}
