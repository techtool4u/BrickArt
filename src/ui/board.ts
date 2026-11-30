import type { Game } from '../game/engine';
import type { Bead } from '../game/types';

interface Flight {
  box: number; // -1 = picture cell
  slot: number;
  color: number;
  start: number;
  from: [number, number];
  dur: number;
}

interface SocketBead {
  bead: Bead;
  enter: number;
  from: [number, number];
}

const sprites = new Map<string, HTMLCanvasElement>();
export function beadSprite(color: string, size: number): HTMLCanvasElement {
  const key = color + size;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const r = size / 2;
  g.fillStyle = color;
  g.beginPath();
  g.arc(r, r, r * 0.92, 0, Math.PI * 2);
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
  // thin dark rim: keeps white/cream/pastel beads readable on light boxes and boards
  g.beginPath();
  g.arc(r, r, r * 0.92 - Math.max(0.5, size * 0.025), 0, Math.PI * 2);
  g.strokeStyle = 'rgba(30,20,60,0.32)';
  g.lineWidth = Math.max(1, size * 0.05);
  g.stroke();
  sprites.set(key, c);
  return c;
}

/** Perceived brightness 0..1 of a #rrggbb colour. */
function lum(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function shadeHex(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/**
 * Canvas renderer: picture grid (picture levels), the pile of boxes and the conveyor ring
 * around everything, with one socket per bead of capacity.
 */
export class BoardView {
  readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private game!: Game;
  private vw = 300;
  private vh = 300;
  private dpr = 1;
  private cs = 10;
  private bx = 0;
  private by = 0;
  private ring = { x: 0, y: 0, w: 0, h: 0 };
  private sockets: (SocketBead | null)[] = [];
  private flights: Flight[] = [];
  private visual: Uint8Array[] = [];
  private visualPic = new Uint8Array(0);
  private popBox: Float64Array[] = [];
  private popPic = new Float64Array(0);
  private vanishAt: number[] = [];
  speed = 1;
  /** highlight boxes worth tapping (tutorial) */
  hint = false;
  onLand?: () => void;
  onTap?: (box: number) => void;

  constructor() {
    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const r = this.canvas.getBoundingClientRect();
      const box = this.boxAt(e.clientX - r.left, e.clientY - r.top);
      if (box >= 0) this.onTap?.(box);
    });
  }

  setGame(game: Game) {
    this.game = game;
    this.visual = game.boxes.map((b) => new Uint8Array(b.def.frame.length));
    this.popBox = game.boxes.map((b) => new Float64Array(b.def.frame.length));
    this.visualPic = new Uint8Array(game.picture.length);
    this.popPic = new Float64Array(game.picture.length);
    this.vanishAt = game.boxes.map(() => 0);
    this.sockets = Array.from({ length: game.capacity }, () => null);
    this.flights = [];
    this.layout();
  }

  /** Fit the board into a w×h area (CSS px). */
  resize(w: number, h: number) {
    const L = this.game.level;
    const unitsW = L.boardW + 3.2, unitsH = L.boardH + 3.6;
    this.cs = Math.max(6, Math.floor(Math.min(w / unitsW, h / unitsH)));
    this.vw = Math.ceil(unitsW * this.cs);
    this.vh = Math.ceil(unitsH * this.cs);
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = this.vw * this.dpr;
    this.canvas.height = this.vh * this.dpr;
    this.canvas.style.width = this.vw + 'px';
    this.canvas.style.height = this.vh + 'px';
    this.layout();
  }

  private layout() {
    const L = this.game.level;
    this.bx = Math.round((this.vw - L.boardW * this.cs) / 2);
    this.by = Math.round((this.vh - L.boardH * this.cs) / 2 + this.cs * 0.2);
    const off = this.cs * 1.05;
    this.ring = { x: this.bx - off, y: this.by - off, w: L.boardW * this.cs + off * 2, h: L.boardH * this.cs + off * 2 };
  }

  get busy() {
    const now = performance.now();
    return this.flights.length > 0 || this.vanishAt.some((t) => t > 0 && now - t < 380);
  }

  private boxAt(px: number, py: number): number {
    const order = this.game.boxes.map((_, i) => i).sort((a, b) => this.game.boxes[b].def.z - this.game.boxes[a].def.z);
    for (const i of order) {
      const b = this.game.boxes[i];
      if (b.state === 'done') continue;
      const d = b.def;
      const x = this.bx + d.x * this.cs, y = this.by + d.y * this.cs;
      if (px >= x - 4 && px <= x + d.w * this.cs + 4 && py >= y - 4 && py <= y + d.h * this.cs + 4) return i;
    }
    return -1;
  }

  // ---------------- conveyor ----------------
  private perim() {
    return 2 * (this.ring.w + this.ring.h);
  }

  private ringPoint(d: number): [number, number] {
    const { x, y, w, h } = this.ring;
    const P = this.perim();
    d = ((d % P) + P) % P;
    if (d < w) return [x + d, y];
    if (d < w + h) return [x + w, y + d - w];
    if (d < 2 * w + h) return [x + w - (d - w - h), y + h];
    return [x, y + h - (d - 2 * w - h)];
  }

  private socketPos(k: number, now: number): [number, number] {
    return this.ringPoint((k / this.sockets.length) * this.perim() + this.ring.w / 2 + (now / 30) * this.speed);
  }

  private slotPos(box: number, slot: number): [number, number] {
    const L = this.game.level;
    const cs = this.cs;
    if (box < 0) {
      const p = L.picture!;
      return [this.bx + (p.x + (slot % p.w)) * cs + cs / 2, this.by + (p.y + Math.floor(slot / p.w)) * cs + cs / 2];
    }
    const d = L.boxes[box];
    return [this.bx + (d.x + (slot % d.w)) * cs + cs / 2, this.by + (d.y + Math.floor(slot / d.w)) * cs + cs / 2];
  }

  syncCapacity() {
    while (this.sockets.length < this.game.capacity) this.sockets.push(null);
  }

  load(box: number, beads: { bead: Bead; slot: number }[], now: number) {
    this.syncCapacity();
    for (const { bead, slot } of beads) {
      const k = this.sockets.indexOf(null);
      if (k >= 0) this.sockets[k] = { bead, enter: now, from: this.slotPos(box, slot) };
    }
  }

  unload(ids: number[]) {
    this.sockets = this.sockets.map((s) => (s && ids.includes(s.bead.id) ? null : s));
  }

  deliver(beadId: number, box: number, slot: number, color: number, now: number) {
    const k = this.sockets.findIndex((s) => s?.bead.id === beadId);
    const from = k >= 0 ? this.socketPos(k, now) : [this.ring.x + this.ring.w / 2, this.ring.y] as [number, number];
    if (k >= 0) this.sockets[k] = null;
    this.flights.push({ box, slot, color, start: now, from, dur: (k >= 0 ? 240 : 380) / this.speed });
  }

  boxDone(box: number, now: number) {
    // source boxes vanish right away; sorting boxes vanish once their last bead lands
    if (this.game.boxes[box].def.frame.length === 0) this.vanishAt[box] = now;
  }

  // ---------------- drawing ----------------
  draw(now: number) {
    const g = this.g;
    const L = this.game.level;
    const cs = this.cs;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.vw, this.vh);

    // conveyor
    const r = this.ring;
    const track = cs * 1.15;
    roundRect(g, r.x - track / 2, r.y - track / 2, r.w + track, r.h + track, track * 1.1);
    g.fillStyle = '#4a4386';
    g.fill();
    roundRect(g, r.x + track / 2, r.y + track / 2, r.w - track, r.h - track, track * 0.5);
    g.fillStyle = '#f3f1fb';
    g.fill();
    // moving chevrons on the belt
    g.fillStyle = 'rgba(255,255,255,0.18)';
    const P = this.perim();
    for (let d = ((now / 30) * this.speed) % (cs * 3); d < P; d += cs * 3) {
      const [x, y] = this.ringPoint(d);
      g.beginPath();
      g.arc(x, y, cs * 0.12, 0, Math.PI * 2);
      g.fill();
    }

    // picture
    if (L.picture) {
      const p = L.picture;
      roundRect(g, this.bx + p.x * cs - 4, this.by + p.y * cs - 4, p.w * cs + 8, p.h * cs + 8, 8);
      g.fillStyle = '#ffffff';
      g.fill();
      for (let i = 0; i < p.cells.length; i++) {
        const [cx, cy] = this.slotPos(-1, i);
        if (this.visualPic[i]) this.bead(cx, cy, L.palette[p.cells[i]], this.popPic[i], now, cs - 1);
        else {
          // a cell can be filled once the cell below has (visually) landed
          const open = i + p.w >= p.cells.length || this.visualPic[i + p.w] === 1;
          g.fillStyle = open ? '#ffffff' : '#e3dff0';
          roundRect(g, cx - cs / 2 + 0.5, cy - cs / 2 + 0.5, cs - 1, cs - 1, cs * 0.2);
          g.fill();
          if (open) {
            g.strokeStyle = 'rgba(123,77,255,0.45)';
            g.lineWidth = 1.5;
            g.stroke();
          }
          g.globalAlpha = open ? 1 : 0.55;
          g.fillStyle = L.palette[p.cells[i]];
          g.strokeStyle = 'rgba(30,20,60,0.35)';
          g.lineWidth = 1;
          g.beginPath();
          g.arc(cx, cy, cs * (open ? 0.22 : 0.15), 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.globalAlpha = 1;
        }
      }
    }

    // boxes, bottom layer first
    const order = this.game.boxes.map((_, i) => i).sort((a, b) => this.game.boxes[a].def.z - this.game.boxes[b].def.z);
    for (const i of order) this.drawBox(i, now);

    // conveyor sockets + riding beads
    const ssz = Math.min(track * 0.8, (P / this.sockets.length) * 0.85);
    for (let k = 0; k < this.sockets.length; k++) {
      const [px, py] = this.socketPos(k, now);
      const s = this.sockets[k];
      if (!s) {
        g.fillStyle = 'rgba(255,255,255,0.10)';
        roundRect(g, px - ssz * 0.32, py - ssz * 0.32, ssz * 0.64, ssz * 0.64, ssz * 0.15);
        g.fill();
        continue;
      }
      const t = Math.min(1, (now - s.enter) / (300 / this.speed));
      const e = t * t * (3 - 2 * t);
      const x = s.from[0] + (px - s.from[0]) * e;
      const y = s.from[1] + (py - s.from[1]) * e - Math.sin(t * Math.PI) * cs * 1.2;
      g.drawImage(beadSprite(L.palette[s.bead.color], Math.ceil(ssz * this.dpr)), x - ssz / 2, y - ssz / 2, ssz, ssz);
    }

    // loader with the conveyor load
    const used = this.sockets.filter(Boolean).length;
    const lx = r.x + r.w / 2, ly = r.y;
    const bw = cs * 3.4, bh = cs * 1.5;
    const danger = used >= this.sockets.length - 2;
    roundRect(g, lx - bw / 2, ly - bh / 2, bw, bh, cs * 0.35);
    g.fillStyle = danger ? '#ff3d8b' : '#e9e6f7';
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.15)';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = danger ? '#fff' : '#3a3470';
    g.font = `700 ${Math.round(bh * 0.6)}px Fredoka, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${used}/${this.sockets.length}`, lx, ly + 1);

    // beads flying into boxes / the picture
    const keep: Flight[] = [];
    for (const f of this.flights) {
      const k = Math.min(1, (now - f.start) / f.dur);
      const [tx, ty] = this.slotPos(f.box, f.slot);
      const e = k * k * (3 - 2 * k);
      const px = f.from[0] + (tx - f.from[0]) * e;
      const py = f.from[1] + (ty - f.from[1]) * e - Math.sin(k * Math.PI) * cs;
      if (k >= 1) {
        if (f.box < 0) {
          this.visualPic[f.slot] = 1;
          this.popPic[f.slot] = now;
        } else {
          this.visual[f.box][f.slot] = 1;
          this.popBox[f.box][f.slot] = now;
          if (this.visual[f.box].every(Boolean)) this.vanishAt[f.box] = now;
        }
        this.onLand?.();
        continue;
      }
      keep.push(f);
      g.drawImage(beadSprite(L.palette[f.color], Math.ceil(cs * this.dpr)), px - cs / 2, py - cs / 2, cs, cs);
    }
    this.flights = keep;
  }

  private bead(cx: number, cy: number, color: string, popAt: number, now: number, size: number) {
    const age = now - popAt;
    const s = age < 160 ? 1 + 0.22 * Math.sin((age / 160) * Math.PI) : 1;
    const sz = size * s;
    this.g.drawImage(beadSprite(color, Math.ceil(size * this.dpr)), cx - sz / 2, cy - sz / 2, sz, sz);
  }

  private drawBox(i: number, now: number) {
    const g = this.g;
    const game = this.game;
    const b = game.boxes[i];
    const d = b.def;
    const L = game.level;
    const cs = this.cs;
    let scale = 1, alpha = 1;
    if (this.vanishAt[i]) {
      const age = now - this.vanishAt[i];
      if (age > 380) return;
      scale = 1 + (age / 380) * 0.3;
      alpha = 1 - age / 380;
    } else if (b.state === 'done' && d.frame.length === 0) return;
    const covered = b.state !== 'done' && game.isCovered(b);
    const x0 = this.bx + d.x * cs, y0 = this.by + d.y * cs, w = d.w * cs, h = d.h * cs;
    const pad = cs * 0.22;
    g.save();
    g.globalAlpha = alpha;
    const cx = x0 + w / 2, cy = y0 + h / 2;
    g.translate(cx, cy);
    g.scale(scale, scale);
    g.translate(-cx, -cy);

    // body: shadow, then frame colour(s)
    g.fillStyle = 'rgba(30,20,70,0.22)';
    roundRect(g, x0 - pad, y0 - pad + cs * 0.25, w + pad * 2, h + pad * 2, cs * 0.35);
    g.fill();
    // source boxes hold beads of their own colour, so draw the box darker to make beads pop
    const body = (hex: string) => (d.frame.length ? hex : shadeHex(hex, lum(hex) > 0.8 ? -0.42 : -0.3));
    const left = body(L.palette[d.frame.length ? d.frame[0] : d.tint]);
    const right = body(L.palette[d.frame.length ? d.frame[d.w - 1] : d.tint]);
    const grad = g.createLinearGradient(x0, 0, x0 + w, 0);
    grad.addColorStop(0, left);
    grad.addColorStop(0.5, left);
    grad.addColorStop(0.5, right);
    grad.addColorStop(1, right);
    g.fillStyle = grad;
    roundRect(g, x0 - pad, y0 - pad, w + pad * 2, h + pad * 2, cs * 0.35);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.12)';
    roundRect(g, x0 - pad, y0 + h + pad * 0.2, w + pad * 2, pad * 0.8, cs * 0.2);
    g.fill();

    // slots
    for (let s = 0; s < d.w * d.h; s++) {
      const sx = x0 + (s % d.w) * cs + cs / 2, sy = y0 + Math.floor(s / d.w) * cs + cs / 2;
      if (b.state === 'full') {
        const c = b.content[s];
        g.fillStyle = 'rgba(20,10,50,0.28)';
        g.beginPath();
        g.arc(sx, sy + cs * 0.04, cs * 0.45, 0, Math.PI * 2);
        g.fill();
        // an unused slot is just the empty dark hole (never a white socket that looks like a bead)
        if (c >= 0) this.bead(sx, sy, L.palette[c], 0, now, cs * 0.86);
      } else if (d.frame.length) {
        if (this.visual[i][s]) this.bead(sx, sy, L.palette[d.frame[s]], this.popBox[i][s], now, cs * 0.9);
        else this.socket(sx, sy, L.palette[d.frame[s]]);
      }
    }

    if (covered) {
      g.fillStyle = 'rgba(243,241,251,0.55)';
      roundRect(g, x0 - pad, y0 - pad, w + pad * 2, h + pad * 2, cs * 0.35);
      g.fill();
    } else if (this.hint && b.state === 'full' && game.fits(b)) {
      g.strokeStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(now / 200)})`;
      g.lineWidth = 3;
      roundRect(g, x0 - pad - 3, y0 - pad - 3, w + pad * 2 + 6, h + pad * 2 + 6, cs * 0.45);
      g.stroke();
    }
    g.restore();
  }

  private socket(x: number, y: number, color: string) {
    const g = this.g;
    const cs = this.cs;
    g.fillStyle = shadeHex(color.startsWith('#') ? color : '#ffffff', 0.6);
    g.beginPath();
    g.arc(x, y, cs * 0.38, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.beginPath();
    g.arc(x, y + cs * 0.04, cs * 0.17, 0, Math.PI * 2);
    g.fill();
  }
}

/** Static thumbnail of a picture. */
export function thumbnail(art: { w: number; h: number; cells: number[]; palette: string[] }, px: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  c.width = c.height = px * dpr;
  c.style.width = c.style.height = px + 'px';
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  const cs = px / Math.max(art.w, art.h);
  const ox = (px - cs * art.w) / 2, oy = (px - cs * art.h) / 2;
  for (let i = 0; i < art.w * art.h; i++) {
    g.drawImage(beadSprite(art.palette[art.cells[i]], Math.ceil(cs * dpr)), ox + (i % art.w) * cs, oy + Math.floor(i / art.w) * cs, cs, cs);
  }
  return c;
}
