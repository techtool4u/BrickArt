import { ARTS, COLORS, type Art } from './art';
import { overlaps } from './engine';
import { randInt, rng } from './rng';
import { isFair, playMindlessly } from './solver';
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
  big: number; // chance a box is a chunky 3x3
  kind: LevelDef['kind'];
}

/** Level flavours rotate from level 11 so long play doesn't feel the same every time. */
export const FLAVORS = ['classic', 'tall', 'rainbow', 'twotone', 'big'] as const;
export type Flavor = (typeof FLAVORS)[number];
export const FLAVOR_TITLES: Record<Flavor, string> = {
  classic: '',
  tall: 'Tall Pile',
  rainbow: 'Rainbow Rush',
  twotone: 'Two-Tone',
  big: 'Big Boxes',
};

/** Map worlds: a new name every 20 levels. */
export const WORLDS = ['Candy Coast', 'Pixel Safari', 'Bubble Bay', 'Cookie Canyon', 'Neon Night', 'Jelly Jungle', 'Frosty Peaks', 'Rainbow Reef', 'Toy Town', 'Starlight City'];
export function worldFor(index: number): string {
  const w = Math.floor(index / 20);
  return `World ${w + 1} · ${WORLDS[w % WORLDS.length]}`;
}

/**
 * Breather: the level right after every Boss or Hard level (11, 16, 21, 26, ...) is a quick,
 * relaxed win, so a tough level is always followed by a feel-good one.
 */
export function isBreather(index: number): boolean {
  return index >= 10 && index % 5 === 0;
}

export function flavorFor(index: number): Flavor {
  return index < 10 || isBreather(index) ? 'classic' : FLAVORS[index % FLAVORS.length];
}

/**
 * Difficulty curve for sorting levels. L1: two boxes that swap colours. L2: four boxes.
 * L3: boxes stacked on boxes. Two-coloured boxes from L7. First Hard level is 15.
 * From L11 a flavour tweaks each level: tall piles, many colours, two-tone boxes, big boxes.
 */
export function tuningFor(index: number): Tuning {
  const loop = Math.floor(index / 40);
  const boss = (index + 1) % 10 === 0;
  const hard = !boss && (index + 1) % 5 === 0 && index >= 14;
  const breather = isBreather(index);
  // a breather plays like an early level (about level 12); the first boss is a gentler intro boss
  const full = Math.min(index, 30) + loop * 6;
  const base = breather ? Math.min(full - 12, 12) : full;
  const firstBoss = index === 9;
  const kind: LevelDef['kind'] = isPictureLevel(index) ? 'picture' : boss ? 'boss' : hard ? 'hard' : 'normal';
  if (index === 0) return { boxes: 2, colors: 2, layers: 1, capacity: 12, window: 0, twoColor: 0, big: 0, kind };
  if (index === 1) return { boxes: 4, colors: 4, layers: 1, capacity: 18, window: 0, twoColor: 0, big: 0, kind };
  if (index === 2) return { boxes: 8, colors: 6, layers: 2, capacity: 20, window: 2, twoColor: 0, big: 0, kind };
  const t: Tuning = {
    boxes: Math.min(22, 8 + Math.floor(base * 0.6)) + (boss ? (firstBoss ? 2 : 4) : 0),
    colors: Math.min(BOX_COLORS.length, 5 + Math.floor(base / 4)),
    layers: index < 8 || breather ? 2 : 3,
    // early levels and breathers get extra conveyor room
    capacity: Math.max(14, 22 - Math.floor(base / 3)) - (hard ? 2 : 0) + (index < 10 ? 2 : 0) + (breather ? 4 : 0) + (firstBoss ? 2 : 0),
    window: Math.min(10, 3 + Math.floor(base / 3)) + (hard ? 2 : 0),
    twoColor: index < 6 ? 0 : Math.min(0.5, 0.15 + base * 0.02),
    big: 0,
    kind,
  };
  switch (flavorFor(index)) {
    case 'tall': // fewer boxes but piled four high
      t.layers = 4;
      t.boxes = Math.max(10, t.boxes - 2);
      break;
    case 'rainbow': // every colour in play, a little more conveyor room
      t.colors = BOX_COLORS.length;
      t.capacity += 2;
      break;
    case 'twotone': // most boxes are split in two colours
      t.twoColor = 0.75;
      break;
    case 'big': // chunky 3x3 boxes need more room on the belt
      t.big = 0.6;
      t.capacity += 4;
      break;
  }
  return t;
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

/** Width/height of the board area on a typical phone screen (the board is scaled to fit it). */
const SCREEN_ASPECT = 0.68;

/**
 * Board width (7..12 slots) whose shape best matches the phone screen. Big levels get a wider
 * board instead of a tall, thin one that would have to shrink to fit the screen height.
 * The bottom layer sets the height (upper layers only shift by a slot), so it is enough to
 * pack that layer's rows the way layoutPile does.
 */
export function boardWidthFor(sizes: [number, number][], layers: number): number {
  const bottom = sizes.slice(0, Math.ceil(sizes.length / layers));
  let best = 7;
  let bestScore = Infinity;
  for (let w = 7; w <= 12; w++) {
    let x = 0, y = 0, rowH = 0;
    for (const [bw, bh] of bottom) {
      if (x + bw > w) {
        x = 0;
        y += rowH + 1;
        rowH = 0;
      }
      x += bw + 1;
      rowH = Math.max(rowH, bh);
    }
    const h = y + rowH + 1;
    // same margins the board view adds around the board
    const score = Math.abs(Math.log((w + 3.2) / (h + 3.6) / SCREEN_ASPECT));
    if (score < bestScore - 0.05) {
      best = w;
      bestScore = score;
    }
  }
  return best;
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
  // the tutorial levels and breathers must also forgive mindless tapping
  const forgiving = index < 2 || isBreather(index);
  const fair = (l: LevelDef) => isFair(l) && (!forgiving || playMindlessly(l).status === 'won');
  let level = makeSorting(index, t, 0);
  for (let attempt = 1; !fair(level) && attempt < 60; attempt++) {
    // relax gradually: less disorder, a longer conveyor, then a lower, smaller pile
    level = makeSorting(index, {
      ...t,
      window: Math.max(0, t.window - Math.floor(attempt / 6)),
      capacity: t.capacity + Math.floor(attempt / 15) * 4,
      layers: attempt >= 30 ? Math.max(2, t.layers - 1) : t.layers,
      boxes: attempt >= 40 ? Math.max(8, t.boxes - Math.floor((attempt - 30) / 5) * 2) : t.boxes,
    }, attempt);
  }
  // last resort (rare): tidy order, two layers, roomy conveyor
  for (let attempt = 60; !fair(level) && attempt < 80; attempt++) {
    level = makeSorting(index, { ...t, window: 0, layers: 2, boxes: Math.min(t.boxes, 12), capacity: t.capacity + 10 }, attempt);
  }
  return level;
}

function makeSorting(index: number, t: Tuning, attempt: number): LevelDef {
  const r = rng(5000 + index * 7919 + attempt * 104729);
  const twoColor = Array.from({ length: t.boxes }, () => r() < t.twoColor);
  const sizes = twoColor.map((two): [number, number] => (two ? [2, 3] : r() < t.big ? [3, 3] : r() < 0.25 ? [2, 3] : [3, 2]));
  const boardW = boardWidthFor(sizes, t.layers);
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
  const flavor = FLAVOR_TITLES[flavorFor(index)];
  return { index, kind: t.kind, name: flavor ? `${flavor}` : `Level ${index + 1}`, boardW, boardH, palette: BOX_COLORS.slice(0, t.colors), boxes, capacity: t.capacity };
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

/**
 * Picture levels. The picture fills from the bottom up, so beads are cut into one-colour boxes
 * in that order (bottom rows first), and the boxes needed first are placed on top of the pile.
 * A careful player must be able to finish it; otherwise it is regenerated with more room.
 */
function pictureLevel(index: number): LevelDef {
  const n = Math.floor((index - 4) / 4); // how many picture levels came before
  const base = { window: Math.min(4, 1 + Math.floor(n / 2)), capacity: Math.max(18, 26 - n) };
  // the first picture level (level 5) is a gentle introduction that even mindless tapping wins
  if (n === 0) Object.assign(base, { window: 0, capacity: 32 });
  const fair = (l: LevelDef) => isFair(l) && (n > 0 || playMindlessly(l).status === 'won');
  let level = makePicture(index, base.window, base.capacity, 0);
  for (let attempt = 1; !fair(level) && attempt < 40; attempt++) {
    level = makePicture(index, Math.max(0, base.window - Math.floor(attempt / 6)), base.capacity + Math.floor(attempt / 10) * 4, attempt);
  }
  return level;
}

function makePicture(index: number, window: number, capacity: number, attempt: number): LevelDef {
  const art = pictureArtFor(index);
  const g = artGrid(art);
  const r = rng(9000 + index * 7919 + attempt * 104729);
  const boardW = Math.max(g.w, 8);
  const px = Math.floor((boardW - g.w) / 2);

  // colours in fill order: bottom row first, left to right
  const seq: number[] = [];
  for (let y = g.h - 1; y >= 0; y--) for (let x = 0; x < g.w; x++) seq.push(g.cells[y * g.w + x]);
  // cut into one-colour chunks of 4..12 beads, keeping each chunk's beads close in fill order
  const open = new Map<number, { first: number; last: number; beads: number; target: number }>();
  const chunks: { first: number; color: number; beads: number }[] = [];
  seq.forEach((color, pos) => {
    let o = open.get(color);
    if (o && pos - o.last > g.w * 2) {
      chunks.push({ first: o.first, color, beads: o.beads });
      o = undefined;
    }
    if (!o) {
      o = { first: pos, last: pos, beads: 0, target: [6, 8, 12][randInt(r, 0, 2)] };
      open.set(color, o);
    }
    o.last = pos;
    o.beads++;
    if (o.beads >= o.target) {
      chunks.push({ first: o.first, color, beads: o.beads });
      open.delete(color);
    }
  });
  for (const [color, o] of open) chunks.push({ first: o.first, color, beads: o.beads });
  chunks.sort((a, b) => a.first - b.first);
  for (let i = 0; i < chunks.length; i++) {
    const j = Math.min(chunks.length - 1, i + randInt(r, 0, window));
    [chunks[i], chunks[j]] = [chunks[j], chunks[i]];
  }

  // lay out the pile with the latest chunks at the bottom, then hand chunks out in tap order
  const sizeOf = (beads: number): [number, number] => (beads <= 6 ? [2, 3] : beads <= 8 ? [2, 4] : [3, 4]);
  const reversed = [...chunks].reverse();
  const placed = layoutPile(reversed.map((c) => sizeOf(c.beads)), boardW, g.h + 1, 3, r);
  const order = tapOrder(placed);
  const queue = [...chunks];
  const assigned = new Map<number, (typeof chunks)[number]>();
  for (const id of order) {
    const slots = placed[id].w * placed[id].h;
    const k = queue.findIndex((c) => c.beads <= slots);
    assigned.set(id, queue.splice(k >= 0 ? k : 0, 1)[0]);
  }
  const boxes: BoxDef[] = placed.map((p) => {
    const c = assigned.get(p.id)!;
    const [w, h] = c.beads > p.w * p.h ? sizeOf(c.beads) : [p.w, p.h];
    const content = Array.from({ length: w * h }, (_, i) => (i < c.beads ? c.color : -1));
    // a box that had to grow must still fit inside the board
    return { ...p, x: Math.min(p.x, boardW - w), w, h, frame: [], content, tint: c.color };
  });
  const boardH = Math.max(...boxes.map((b) => b.y + b.h));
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
    capacity: Math.max(capacity, 12),
  };
}
