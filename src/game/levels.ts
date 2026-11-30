import { ARTS, COLORS, type Art } from './art';
import { overlaps } from './engine';
import { randInt, rng } from './rng';
import { playCarefully, playMindlessly } from './solver';
import type { LevelDef, Piece, TrayDef } from './types';

export interface Tuning {
  capacity: number;
  minPiece: number;
  maxPiece: number;
  /** how far pieces can drift from the ideal order (higher = harder) */
  window: number;
  columns: number;
  /** share of the picture hidden under the first layer of crates (0..1) */
  coverage: number;
  /** extra crates stacked on top of the first layer */
  upper: number;
  twoColorCrates: boolean;
  kind: LevelDef['kind'];
}

/**
 * Difficulty curve. Levels 1-2: just the picture, roomy conveyor. Crates hide part of the
 * picture from level 3, crates stack on crates from level 6, two-colour crates from level 7,
 * and from level 10 almost the whole picture starts hidden. First Hard level is 15.
 */
export function tuningFor(index: number): Tuning {
  const loop = Math.floor(index / ARTS.length); // after all art is used, replay harder
  const boss = (index + 1) % 10 === 0;
  const hard = !boss && (index + 1) % 5 === 0 && index >= 14;
  const base = Math.min(index, 20) + loop * 4;
  return {
    capacity: (index < 2 ? 30 : Math.max(12, 24 - base)) - (hard ? 2 : 0),
    minPiece: index < 2 ? 3 : 2 + Math.min(2, Math.floor(base / 8)),
    maxPiece: index < 2 ? 4 : 4 + Math.min(4, Math.floor(base / 4)),
    window: index < 3 ? 0 : Math.min(4, Math.floor(base / 4)) + (hard ? 1 : 0),
    columns: index < 2 ? 3 : index < 6 ? 4 : 5,
    coverage: index < 2 ? 0 : index < 5 ? 0.35 : index < 9 ? 0.6 : Math.min(1, 0.8 + loop * 0.1),
    upper: index < 5 ? 0 : Math.min(10, 1 + Math.floor((base - 5) / 2)) + (boss ? 3 : 0),
    twoColorCrates: index >= 6,
    kind: boss ? 'boss' : hard ? 'hard' : 'normal',
  };
}

const cache = new Map<number, LevelDef>();

/**
 * Build level `index`. Each candidate is played by the careful reference player (solver.ts) at
 * fast and slow tapping speeds; unfair candidates are regenerated with relaxed settings.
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

  const make = (attempt: number, window: number, capacity: number, coverage: number): LevelDef => {
    const r = rng(1000 + index * 7919 + attempt * 104729);
    const trays = [...tiles(w, h, cells), ...placeCrates(w, h, cells, palette.length, { ...t, coverage }, r)];
    trays.forEach((tr, i) => (tr.id = i));
    return { index, artId: art.id, name: art.name, w, h, palette, cells, trays, capacity, kind: t.kind, columns: dealPieces(trays, t, window, r) };
  };
  const fair = (l: LevelDef) =>
    playCarefully(l, 2).status === 'won' && playCarefully(l, 5).status === 'won' && (index >= 2 || playMindlessly(l).status === 'won');

  let level = make(0, t.window, t.capacity, t.coverage);
  for (let attempt = 1; !fair(level) && attempt < 48; attempt++) {
    // gradually relax: less disorder, a longer conveyor, then less of the picture hidden
    const window = Math.max(0, t.window - Math.floor(attempt / 8));
    const capacity = t.capacity + Math.floor(attempt / 12) * 4;
    const coverage = Math.max(0, t.coverage - Math.floor(attempt / 16) * 0.2);
    level = make(attempt, window, capacity, coverage);
  }
  cache.set(index, structuredClone(level));
  return level;
}

/** Split a length into chunks of `size` (a short remainder is merged into the last chunk). */
function chunks(len: number, size: number): [number, number][] {
  const out: [number, number][] = [];
  for (let s = 0; s < len; s += size) out.push([s, Math.min(size, len - s)]);
  if (out.length > 1 && out[out.length - 1][1] < 2) {
    const last = out.pop()!;
    out[out.length - 1][1] += last[1];
  }
  return out;
}

/** Picture tiles: multi-colour trays that cover the picture exactly. */
function tiles(w: number, h: number, cells: number[]): TrayDef[] {
  const size = Math.max(w, h) <= 10 ? 3 : 4;
  const out: TrayDef[] = [];
  for (const [y, th] of chunks(h, size)) {
    for (const [x, tw] of chunks(w, size)) {
      const colors: number[] = [];
      for (let yy = y; yy < y + th; yy++) for (let xx = x; xx < x + tw; xx++) colors.push(cells[yy * w + xx]);
      out.push({ id: 0, x, y, w: tw, h: th, z: 0, cover: false, colors });
    }
  }
  return out;
}

/**
 * Crates. Layer 1 tiles part of the picture (`coverage`) with 2x2..4x4 crates; `upper` more
 * crates are stacked on top of those. Crate colours are drawn from the picture's colours.
 */
function placeCrates(w: number, h: number, cells: number[], nColors: number, t: Tuning, r: () => number): TrayDef[] {
  const freq = Array.from({ length: nColors }, (_, c) => cells.filter((x) => x === c).length);
  const pickColor = () => {
    let k = r() * cells.length;
    for (let c = 0; c < nColors; c++) if ((k -= freq[c]) < 0) return c;
    return 0;
  };
  const crate = (x: number, y: number, cw: number, ch: number, z: number): TrayDef => {
    const a = pickColor();
    let b = a;
    if (t.twoColorCrates && r() < 0.5) for (let k = 0; k < 4 && b === a; k++) b = pickColor();
    const colors: number[] = [];
    for (let yy = 0; yy < ch; yy++) for (let xx = 0; xx < cw; xx++) colors.push(xx < cw / 2 ? a : b);
    return { id: 0, x, y, w: cw, h: ch, z, cover: true, colors };
  };
  const out: TrayDef[] = [];
  // bigger pictures get bigger crates so the board stays readable
  const [lo, hi] = Math.max(w, h) > 14 ? [3, 4] : [2, 3];
  const size = () => randInt(r, lo, hi);
  if (t.coverage > 0) {
    let y = 0;
    while (y < h) {
      const ch = Math.min(size(), h - y);
      let x = 0;
      while (x < w) {
        const cw = Math.min(size(), w - x);
        if (r() < t.coverage) out.push(crate(x, y, cw, ch, 1));
        x += cw;
      }
      y += ch;
    }
  }
  for (let i = 0; i < t.upper && out.length; i++) {
    const base = out[randInt(r, 0, out.length - 1)];
    const cw = size(), ch = size();
    const x = Math.max(0, Math.min(w - cw, base.x + randInt(r, -1, 1)));
    const y = Math.max(0, Math.min(h - ch, base.y + randInt(r, -1, 1)));
    const probe: TrayDef = { id: 0, x, y, w: cw, h: ch, z: 0, cover: true, colors: [] };
    const below = out.filter((o) => overlaps(o, probe)).reduce((m, o) => Math.max(m, o.z), 0);
    out.push(crate(x, y, cw, ch, below + 1));
  }
  return out;
}

/**
 * Order in which slots become fillable when trays are finished one by one (crates top-down,
 * then tiles bottom-up); cut that order into same-colour pieces and deal them into columns.
 */
function dealPieces(trays: TrayDef[], t: Tuning, window: number, r: () => number): Piece[][] {
  const done = new Set<number>();
  const exposed = (tr: TrayDef) => !done.has(tr.id) && !trays.some((u) => u.cover && !done.has(u.id) && u.z > tr.z && overlaps(u, tr));
  const seq: number[] = [];
  while (done.size < trays.length) {
    const open = trays.filter(exposed);
    open.sort((a, b) => Number(b.cover) - Number(a.cover) || b.z - a.z || b.y - a.y || a.x - b.x);
    seq.push(...open[0].colors);
    done.add(open[0].id);
  }

  const gap = 12;
  const open = new Map<number, { first: number; last: number; count: number; target: number }>();
  const pieces: { first: number; color: number; count: number }[] = [];
  seq.forEach((color, pos) => {
    let o = open.get(color);
    if (o && pos - o.last > gap) {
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

  for (let i = 0; i < pieces.length; i++) {
    const j = Math.min(pieces.length - 1, i + randInt(r, 0, window));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }
  const columns: Piece[][] = Array.from({ length: t.columns }, () => []);
  pieces.forEach((p, i) => columns[i % t.columns].push({ id: i, color: p.color, count: p.count }));
  return columns;
}
