import type { LevelDef } from '../game/types';

interface Flight {
  cell: number;
  color: number;
  start: number;
  t0: number; // ring distance where the bead starts
  dist: number; // ring distance to travel
  travel: number; // ms on the ring
  hop: number; // ms from ring to cell
}

const sprites = new Map<string, HTMLCanvasElement>();
function beadSprite(color: string, size: number): HTMLCanvasElement {
  const key = color + size;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = size / 2;
  g.fillStyle = color;
  g.beginPath();
  g.arc(r, r, r * 0.94, 0, Math.PI * 2);
  g.fill();
  const shade = g.createLinearGradient(0, 0, 0, size);
  shade.addColorStop(0.55, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  g.fillStyle = shade;
  g.fill();
  const hl = g.createRadialGradient(r * 0.7, r * 0.6, 0, r * 0.7, r * 0.6, r * 0.7);
  hl.addColorStop(0, 'rgba(255,255,255,0.85)');
  hl.addColorStop(0.35, 'rgba(255,255,255,0.25)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = hl;
  g.fill();
  sprites.set(key, c);
  return c;
}

/**
 * Canvas renderer: the picture, the conveyor ring around it and beads flying from the
 * launcher (top centre) clockwise around the ring into their cells.
 */
export class BoardView {
  readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private level!: LevelDef;
  private visual!: Uint8Array;
  private popAt!: Float64Array;
  private flights: Flight[] = [];
  private size = 300;
  private dpr = 1;
  // geometry (CSS px)
  private cs = 10;
  private bx = 0;
  private by = 0;
  private ring = { x: 0, y: 0, w: 0, h: 0 };
  speed = 1;
  onLand?: (cell: number) => void;

  setLevel(level: LevelDef) {
    this.level = level;
    this.visual = new Uint8Array(level.w * level.h);
    this.popAt = new Float64Array(level.w * level.h);
    this.flights = [];
    this.layout();
  }

  resize(size: number) {
    this.size = Math.max(160, Math.floor(size));
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = this.size * this.dpr;
    this.canvas.height = this.size * this.dpr;
    this.canvas.style.width = this.canvas.style.height = this.size + 'px';
    if (this.level) this.layout();
  }

  private layout() {
    const { w, h } = this.level;
    const frame = Math.round(this.size * 0.075);
    const inner = this.size - frame * 2;
    this.cs = Math.floor(inner / Math.max(w, h));
    this.bx = Math.round((this.size - this.cs * w) / 2);
    this.by = Math.round((this.size - this.cs * h) / 2);
    const off = frame * 0.5;
    this.ring = { x: this.bx - off, y: this.by - off, w: this.cs * w + off * 2, h: this.cs * h + off * 2 };
  }

  get busy() {
    return this.flights.length > 0;
  }

  private perim() {
    return 2 * (this.ring.w + this.ring.h);
  }

  /** point on the ring at distance d, clockwise from the top-left corner */
  private ringPoint(d: number): [number, number] {
    const { x, y, w, h } = this.ring;
    const P = this.perim();
    d = ((d % P) + P) % P;
    if (d < w) return [x + d, y];
    if (d < w + h) return [x + w, y + d - w];
    if (d < 2 * w + h) return [x + w - (d - w - h), y + h];
    return [x, y + h - (d - 2 * w - h)];
  }

  private nearestRingDist(cx: number, cy: number): number {
    const { x, y, w, h } = this.ring;
    const dl = cx - x, dr = x + w - cx, dt = cy - y, db = y + h - cy;
    const m = Math.min(dl, dr, dt, db);
    if (m === dt) return cx - x;
    if (m === dr) return w + (cy - y);
    if (m === db) return w + h + (x + w - cx);
    return 2 * w + h + (y + h - cy);
  }

  private cellCenter(cell: number): [number, number] {
    const { w } = this.level;
    return [this.bx + (cell % w) * this.cs + this.cs / 2, this.by + Math.floor(cell / w) * this.cs + this.cs / 2];
  }

  launch(cell: number, color: number, now: number, fromRing = true) {
    const launcher = this.ring.w / 2;
    const [cx, cy] = this.cellCenter(cell);
    const target = this.nearestRingDist(cx, cy);
    const P = this.perim();
    const dist = fromRing ? (((target - launcher) % P) + P) % P : 0;
    const pxPerMs = (0.55 + this.size / 1400) * this.speed;
    this.flights.push({ cell, color, start: now, t0: launcher, dist, travel: dist / pxPerMs, hop: fromRing ? 110 / this.speed : 260 });
  }

  /** instantly show cells (e.g. when restoring) */
  fillInstant(cell: number) {
    this.visual[cell] = 1;
  }

  draw(now: number) {
    const g = this.g;
    const { w, h, cells, palette } = this.level;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.size, this.size);

    // frame
    roundRect(g, 2, 2, this.size - 4, this.size - 4, this.size * 0.07);
    g.fillStyle = '#3a2f6b';
    g.fill();
    // conveyor track with moving chevrons
    const r = this.ring;
    g.save();
    g.strokeStyle = '#4b3f86';
    g.lineWidth = this.size * 0.06;
    g.strokeRect(r.x, r.y, r.w, r.h);
    g.setLineDash([4, 10]);
    g.lineDashOffset = -((now / 25) * this.speed) % 14;
    g.strokeStyle = 'rgba(255,224,102,0.55)';
    g.lineWidth = 2;
    g.strokeRect(r.x, r.y, r.w, r.h);
    g.restore();

    // board background
    g.fillStyle = '#ffffff';
    roundRect(g, this.bx - 3, this.by - 3, this.cs * w + 6, this.cs * h + 6, 6);
    g.fill();

    const cs = this.cs;
    const bead = cs - 1;
    for (let i = 0; i < w * h; i++) {
      const x = this.bx + (i % w) * cs, y = this.by + Math.floor(i / w) * cs;
      if (this.visual[i]) {
        const age = now - this.popAt[i];
        const s = age < 160 ? 1 + 0.22 * Math.sin((age / 160) * Math.PI) : 1;
        const sz = bead * s;
        g.drawImage(beadSprite(palette[cells[i]], Math.ceil(bead * this.dpr)), x + (cs - sz) / 2, y + (cs - sz) / 2, sz, sz);
      } else {
        // the lowest empty cell of each column can take a bead now: make it glow
        const open = i + w >= w * h || this.visual[i + w];
        g.fillStyle = open ? '#ffffff' : '#e4e0f2';
        roundRect(g, x + 0.5, y + 0.5, cs - 1, cs - 1, Math.max(1, cs * 0.18));
        g.fill();
        if (open) {
          g.strokeStyle = palette[cells[i]];
          g.lineWidth = Math.max(1.5, cs * 0.12);
          g.globalAlpha = 0.6 + 0.4 * Math.sin(now / 220);
          g.stroke();
        }
        g.globalAlpha = open ? 1 : 0.5;
        g.fillStyle = palette[cells[i]];
        g.beginPath();
        g.arc(x + cs / 2, y + cs / 2, cs * (open ? 0.24 : 0.16), 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
    }

    // launcher
    const lx = r.x + r.w / 2, ly = r.y;
    g.fillStyle = '#ffc83d';
    roundRect(g, lx - this.size * 0.05, ly - this.size * 0.035, this.size * 0.1, this.size * 0.07, 6);
    g.fill();

    // flights
    const fsz = Math.max(8, Math.min(cs * 1.15, this.size * 0.045));
    const keep: Flight[] = [];
    for (const f of this.flights) {
      const el = now - f.start;
      let px: number, py: number;
      if (el < f.travel) {
        [px, py] = this.ringPoint(f.t0 + f.dist * (el / f.travel));
      } else {
        const k = Math.min(1, (el - f.travel) / f.hop);
        const [ax, ay] = f.travel > 0 ? this.ringPoint(f.t0 + f.dist) : [lx, ly];
        const [cx, cy] = this.cellCenter(f.cell);
        const e = k * k * (3 - 2 * k);
        px = ax + (cx - ax) * e;
        py = ay + (cy - ay) * e - Math.sin(k * Math.PI) * cs * 0.8;
        if (k >= 1) {
          this.visual[f.cell] = 1;
          this.popAt[f.cell] = now;
          this.onLand?.(f.cell);
          continue;
        }
      }
      keep.push(f);
      g.drawImage(beadSprite(palette[f.color], Math.ceil(fsz * this.dpr)), px - fsz / 2, py - fsz / 2, fsz, fsz);
    }
    this.flights = keep;
  }
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Static thumbnail of a finished (or partially finished) picture. */
export function thumbnail(level: Pick<LevelDef, 'w' | 'h' | 'cells' | 'palette'>, px: number, filled?: (i: number) => boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  c.width = c.height = px * dpr;
  c.style.width = c.style.height = px + 'px';
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const cs = px / Math.max(level.w, level.h);
  const ox = (px - cs * level.w) / 2, oy = (px - cs * level.h) / 2;
  for (let i = 0; i < level.w * level.h; i++) {
    const x = ox + (i % level.w) * cs, y = oy + Math.floor(i / level.w) * cs;
    if (!filled || filled(i)) g.drawImage(beadSprite(level.palette[level.cells[i]], Math.ceil(cs * dpr)), x, y, cs, cs);
    else {
      g.fillStyle = '#e4e0f2';
      g.fillRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
    }
  }
  return c;
}
