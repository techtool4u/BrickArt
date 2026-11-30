import { ARTS, COLORS, type Art } from './art';
import { randInt, rng } from './rng';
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
    slots: hard ? 4 : 5,
    minPiece: 2 + Math.min(2, Math.floor(base / 8)),
    maxPiece: 4 + Math.min(5, Math.floor(base / 3)),
    window: index < 2 ? 0 : Math.min(6, 1 + Math.floor(base / 3)) + (hard ? 2 : 0),
    columns: index < 2 ? 3 : index < 5 ? 4 : 5,
    kind: boss ? 'boss' : hard ? 'hard' : 'normal',
  };
}

/** Breadth-first order from the board edge inward: the order cells become fillable. */
function fillOrder(w: number, h: number): number[] {
  const seen = new Uint8Array(w * h);
  const q: number[] = [];
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = (i / w) | 0;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
      seen[i] = 1;
      q.push(i);
    }
  }
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % w, y = (i / w) | 0;
    for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
      if (n >= 0 && !seen[n]) {
        seen[n] = 1;
        q.push(n);
      }
    }
  }
  return q;
}

export function buildLevel(index: number): LevelDef {
  const art: Art = ARTS[index % ARTS.length];
  const t = tuningFor(index);
  const r = rng(1000 + index * 7919);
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

  // chunk cells (in fill order) into same-color pieces
  const order = fillOrder(w, h);
  const open = new Map<number, { first: number; count: number; target: number }>();
  const pieces: { first: number; color: number; count: number }[] = [];
  order.forEach((cell, pos) => {
    const color = cells[cell];
    let o = open.get(color);
    if (!o) {
      o = { first: pos, count: 0, target: randInt(r, t.minPiece, t.maxPiece) };
      open.set(color, o);
    }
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
    const j = Math.min(pieces.length - 1, i + randInt(r, 0, t.window));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }

  const columns: Piece[][] = Array.from({ length: t.columns }, () => []);
  pieces.forEach((p, i) => columns[i % t.columns].push({ id: i, color: p.color, count: p.count }));

  return {
    index,
    artId: art.id,
    name: art.name,
    w,
    h,
    palette,
    cells,
    columns,
    slots: t.slots,
    kind: t.kind,
  };
}
