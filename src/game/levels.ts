import { ARTS, COLORS, type Art } from './art';
import { overlaps } from './engine';
import { randInt, rng } from './rng';
import { playCarefully, playMindlessly } from './solver';
import type { BoxDef, LevelDef } from './types';

/** Bright, easy-to-tell-apart colours for sorting levels. */
export const BOX_COLORS = ['#ef3b4f', '#3d8bff', '#ffd23f', '#2fc46a', '#ff8a3d', '#ff7ac0', '#9b6bff', '#33d1c9', '#f2f0f7'];

/** Pictures used by picture levels (small enough to fill in a couple of minutes). */
export const PICTURE_ARTS: Art[] = ARTS.filter((a) => Math.max(a.rows.length, a.rows[0].length) <= 16);

/** Picture levels: level 5, then every 4th level (9, 13, 17, ...). */
export function isPictureLevel(index: number): boolean {
  return index >= 4 && (index - 4) % 4 === 0;
}

export function pictureArtFor(index: number): Art {
  return PICTURE_ARTS[Math.floor((index - 4) / 4) % PICTURE_ARTS.length];
}

/** Picture-level number (0-based) -> level index. */
export function pictureLevelIndex(n: number): number {
  return 4 + n * 4;
}

export interface Tuning {
  boxes: number;
  colors: number;
  layers: number;
  capacity: number;
  /** how far contents drift from the ideal order (higher = harder) */
  window: number;
  twoColor: number; // chance a box is two-coloured
  kind: LevelDef['kind'];
}

/**
 * Difficulty curve for sorting levels. L1: two boxes that swap colours. L2: four boxes.
 * L3: boxes stacked on boxes. Two-coloured boxes from L7. First Hard level is 15.
 */
export function tuningFor(index: number): Tuning {
  const loop = Math.floor(index / 40);
  const boss = (index + 1) % 10 === 0;
  const hard = !boss && (index + 1) % 5 === 0 && index >= 14;
  const base = Math.min(index, 30) + loop * 6;
  const kind: LevelDef['kind'] = isPictureLevel(index) ? 'picture' : boss ? 'boss' : hard ? 'hard' : 'normal';
  if (index === 0) return { boxes: 2, colors: 2, layers: 1, capacity: 12, window: 0, twoColor: 0, kind };
  if (index === 1) return { boxes: 4, colors: 4, layers: 1, capacity: 18, window: 0, twoColor: 0, kind };
  if (index === 2) return { boxes: 8, colors: 6, layers: 2, capacity: 20, window: 2, twoColor: 0, kind };
  return {
    boxes: Math.min(22, 8 + Math.floor(base * 0.6)) + (boss ? 4 : 0),
    colors: Math.min(BOX_COLORS.length, 5 + Math.floor(base / 4)),
    layers: index < 8 ? 2 : 3,
    capacity: Math.max(14, 22 - Math.floor(base / 3)) - (hard ? 2 : 0),
    window: Math.min(10, 3 + Math.floor(base / 3)) + (hard ? 2 : 0),
    twoColor: index < 6 ? 0 : Math.min(0.5, 0.15 + base * 0.02),
    kind,
  };
}

const cache = new Map<number, LevelDef>();

/**
 * Build level `index`. Sorting levels are played by the careful reference player (solver.ts)
 * at fast and slow tapping speeds and regenerated until they are fair.
 */
export function buildLevel(index: number): LevelDef {
  const hit = cache.get(index);
  if (hit) return structuredClone(hit);
  const level = isPictureLevel(index) ? pictureLevel(index) : sortingLevel(index);
  cache.set(index, structuredClone(level));
  return level;
}

// ---------------------------------------------------------------------------------------------
// layout

/** Place `sizes` boxes in stacked layers inside an area of width `areaW`, starting at `top`. */
function layoutPile(sizes: [number, number][], areaW: number, top: number, layers: number, r: () => number): Omit<BoxDef, 'frame' | 'content' | 'tint'>[] {
  const out: Omit<BoxDef, 'frame' | 'content' | 'tint'>[] = [];
  const perLayer = Math.ceil(sizes.length / layers);
  let k = 0;
  // bottom layer: tidy rows with 1-slot gaps
  const bottom = sizes.slice(0, perLayer);
  let x = 0, y = top, rowH = 0;
  for (const [w, h] of bottom) {
    if (x + w > areaW) {
      x = 0;
      y += rowH + 1;
      rowH = 0;
    }
    out.push({ id: k++, x, y, w, h, z: 0 });
    x += w + 1;
    rowH = Math.max(rowH, h);
  }
  // upper layers: each box sits on a lower box, shifted a little so the one below peeks out
  for (let i = perLayer; i < sizes.length; i++) {
    const [w, h] = sizes[i];
    const want = Math.min(layers - 1, 1 + Math.floor((i - perLayer) / perLayer));
    const below = out.filter((b) => b.z === want - 1);
    const pool = below.length ? below : out;
    const base = pool[(i - perLayer) % pool.length];
    const bx = Math.max(0, Math.min(areaW - w, base.x + randInt(r, -1, 1)));
    const by = Math.max(top, base.y + randInt(r, -1, 1));
    const rect = { x: bx, y: by, w, h };
    // sit on top of whatever it overlaps
    const zTop = out.filter((o) => overlaps(o, rect)).reduce((m, o) => Math.max(m, o.z + 1), 0);
    out.push({ id: k++, ...rect, z: zTop });
  }
  return out;
}

/** The order boxes become tappable when the pile is cleared top-down. */
function tapOrder(boxes: Pick<BoxDef, 'id' | 'x' | 'y' | 'w' | 'h' | 'z'>[]): number[] {
  const done = new Set<number>();
  const order: number[] = [];
  while (done.size < boxes.length) {
    const free = boxes.filter((b) => !done.has(b.id) && !boxes.some((u) => !done.has(u.id) && u.z > b.z && overlaps(u, b)));
    free.sort((a, b) => b.z - a.z || a.y - b.y || a.x - b.x);
    done.add(free[0].id);
    order.push(free[0].id);
  }
  return order;
}

// ---------------------------------------------------------------------------------------------
// sorting levels

function sortingLevel(index: number): LevelDef {
  const t = tuningFor(index);
  const fair = (l: LevelDef) =>
    playCarefully(l, 2).status === 'won' && playCarefully(l, 5).status === 'won' && (index >= 2 || playMindlessly(l).status === 'won');
  let level = makeSorting(index, t, 0);
  for (let attempt = 1; !fair(level) && attempt < 60; attempt++) {
    // relax gradually: less disorder, then a longer conveyor
    level = makeSorting(index, { ...t, window: Math.max(0, t.window - Math.floor(attempt / 6)), capacity: t.capacity + Math.floor(attempt / 15) * 4 }, attempt);
  }
  return level;
}

function makeSorting(index: number, t: Tuning, attempt: number): LevelDef {
  const r = rng(5000 + index * 7919 + attempt * 104729);
  const twoColor = Array.from({ length: t.boxes }, () => r() < t.twoColor);
  const sizes = twoColor.map((two): [number, number] => (two ? [2, 3] : r() < 0.25 ? [2, 3] : [3, 2]));
  const boardW = 7;
  const placed = layoutPile(sizes, boardW, 0, t.layers, r);
  const colors = Array.from({ length: t.colors }, (_, i) => i);

  // frame colours: cycle through the colours so every colour is used
  let c = randInt(r, 0, t.colors - 1);
  const frames = placed.map((p, i) => {
    const a = colors[c++ % t.colors];
    const b = twoColor[i] ? colors[(c + randInt(r, 0, t.colors - 2)) % t.colors] : a;
    const f: number[] = [];
    for (let yy = 0; yy < p.h; yy++) for (let xx = 0; xx < p.w; xx++) f.push(xx < p.w / 2 ? a : b);
    return f;
  });

  // contents: the frame tokens in tap order, locally shuffled, so each box mostly releases
  // beads that boxes opened around the same time need
  const order = tapOrder(placed);
  const tokens = order.flatMap((id) => frames[id]);
  for (let i = 0; i < tokens.length; i++) {
    const j = Math.min(tokens.length - 1, i + randInt(r, 0, t.window + 3));
    [tokens[i], tokens[j]] = [tokens[j], tokens[i]];
  }
  const content: number[][] = placed.map(() => []);
  let k = 0;
  for (const id of order) for (let s = 0; s < frames[id].length; s++) content[id].push(tokens[k++]);
  // avoid boxes that would refill themselves: swap own-colour beads with a neighbour's
  for (let oi = 0; oi < order.length; oi++) {
    const id = order[oi];
    for (let s = 0; s < content[id].length; s++) {
      if (!frames[id].includes(content[id][s])) continue;
      const other = order[(oi + 1) % order.length];
      const j = content[other].findIndex((x) => !frames[id].includes(x) && !frames[other].includes(content[id][s]));
      if (j >= 0) [content[id][s], content[other][j]] = [content[other][j], content[id][s]];
    }
  }

  const boxes: BoxDef[] = placed.map((p, i) => ({ ...p, frame: frames[i], content: content[i], tint: frames[i][0] }));
  const boardH = Math.max(...boxes.map((b) => b.y + b.h));
  return { index, kind: t.kind, name: `Level ${index + 1}`, boardW, boardH, palette: BOX_COLORS.slice(0, t.colors), boxes, capacity: t.capacity };
}

// ---------------------------------------------------------------------------------------------
// picture levels

/** Palette + cells for an art (also used for gallery thumbnails). */
export function artGrid(art: Art): { w: number; h: number; cells: number[]; palette: string[] } {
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
  return { w: art.rows[0].length, h: art.rows.length, cells, palette: chars.map((c) => COLORS[c]) };
}

function pictureLevel(index: number): LevelDef {
  const art = pictureArtFor(index);
  const g = artGrid(art);
  const r = rng(9000 + index * 7919);
  const boardW = Math.max(g.w, 8);
  const px = Math.floor((boardW - g.w) / 2);
  // one-colour source boxes holding exactly the picture's beads
  const counts = g.palette.map((_, c) => g.cells.filter((x) => x === c).length);
  const chunks: number[] = [];
  counts.forEach((n, color) => {
    while (n > 0) {
      const size = Math.min(n, randInt(r, 6, 12));
      for (let i = 0; i < size; i++) chunks.push(color);
      n -= size;
    }
  });
  // group the chunk list back into boxes of one colour each
  const boxesContent: number[][] = [];
  let cur: number[] = [];
  for (const color of chunks) {
    if (cur.length && (cur[0] !== color || cur.length >= 12)) {
      boxesContent.push(cur);
      cur = [];
    }
    cur.push(color);
  }
  if (cur.length) boxesContent.push(cur);
  for (let i = boxesContent.length - 1; i > 0; i--) {
    const j = randInt(r, 0, i);
    [boxesContent[i], boxesContent[j]] = [boxesContent[j], boxesContent[i]];
  }
  const sizes = boxesContent.map((c): [number, number] => (c.length <= 6 ? [2, 3] : c.length <= 8 ? [2, 4] : [3, 4]));
  const top = g.h + 1;
  const placed = layoutPile(sizes, boardW, top, 3, r);
  const boxes: BoxDef[] = placed.map((p, i) => {
    const content = [...boxesContent[i]];
    while (content.length < p.w * p.h) content.push(-1);
    return { ...p, frame: [], content, tint: boxesContent[i][0] };
  });
  const boardH = Math.max(...boxes.map((b) => b.y + b.h));
  const biggest = Math.max(...boxesContent.map((c) => c.length));
  return {
    index,
    kind: 'picture',
    name: art.name,
    artId: art.id,
    picture: { x: px, y: 0, w: g.w, h: g.h, cells: g.cells },
    boardW,
    boardH,
    palette: g.palette,
    boxes,
    capacity: Math.max(30, biggest * 2),
  };
}
