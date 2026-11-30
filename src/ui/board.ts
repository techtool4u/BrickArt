import type { Game } from '../game/engine';
import type { Bead, LevelDef } from '../game/types';

interface Flight {
  tray: number;
  slot: number;
  color: number;
  start: number;
  from: [number, number];
  dur: number;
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

/** Darken (amt<0) or lighten (amt>0) a #rrggbb colour. */
function shadeHex(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

/**
 * Canvas renderer: the pile of trays (picture tiles + stacked crates) and the conveyor ring
 * around it with one socket per bead of capacity. Beads hop from their socket into a slot.
 */
export class BoardView {
  readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private game!: Game;
  private level!: LevelDef;
  /** what has visually landed, per tray */
  private visual: Uint8Array[] = [];
  private popAt: Float64Array[] = [];
  private vanishAt: number[] = [];
  private sockets: (Bead | null)[] = [];
  private flights: Flight[] = [];
  private size = 300;
  private dpr = 1;
  private cs = 10;
  private bx = 0;
  private by = 0;
  private ring = { x: 0, y: 0, w: 0, h: 0 };
  speed = 1;
  onLand?: () => void;

  setGame(game: Game) {
    this.game = game;
    this.level = game.level;
    this.visual = game.trays.map((t) => new Uint8Array(t.def.colors.length));
    this.popAt = game.trays.map((t) => new Float64Array(t.def.colors.length));
    this.vanishAt = game.trays.map(() => 0);
    this.sockets = Array.from({ length: game.capacity }, () => null);
    this.flights = [];
    this.layout();
  }

  resize(size: number) {
    this.size = Math.max(160, Math.floor(size));
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = this.size * this.dpr;
    this.canvas.style.width = this.canvas.style.height = this.size + 'px';
    if (this.level) this.layout();
  }

  private layout() {
    const { w, h } = this.level;
    const frame = Math.round(this.size * 0.1);
    this.cs = Math.floor((this.size - frame * 2) / Math.max(w, h));
    this.bx = Math.round((this.size - this.cs * w) / 2);
    this.by = Math.round((this.size - this.cs * h) / 2);
    const off = frame * 0.55;
    this.ring = { x: this.bx - off, y: this.by - off, w: this.cs * w + off * 2, h: this.cs * h + off * 2 };
  }

  get busy() {
    return this.flights.length > 0 || this.vanishAt.some((t, i) => t > 0 && performance.now() - t < 350 && this.game.trays[i].def.cover);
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
    const P = this.perim();
    return this.ringPoint((k / this.sockets.length) * P + (now / 40) * this.speed);
  }

  load(beads: Bead[]) {
    while (this.sockets.length < this.game.capacity) this.sockets.push(null);
    for (const b of beads) {
      const k = this.sockets.indexOf(null);
      if (k >= 0) this.sockets[k] = b;
    }
  }

  unload(ids: number[]) {
    this.sockets = this.sockets.map((s) => (s && ids.includes(s.id) ? null : s));
  }

  deliver(beadId: number, tray: number, slot: number, color: number, now: number) {
    const k = this.sockets.findIndex((s) => s?.id === beadId);
    const from = k >= 0 ? this.socketPos(k, now) : this.launcher();
    if (k >= 0) this.sockets[k] = null;
    this.flights.push({ tray, slot, color, start: now, from, dur: (k >= 0 ? 260 : 380) / this.speed });
  }

  private launcher(): [number, number] {
    return [this.ring.x + this.ring.w / 2, this.ring.y];
  }

  private slotCenter(tray: number, slot: number): [number, number] {
    const d = this.level.trays[tray];
    return [this.bx + (d.x + (slot % d.w)) * this.cs + this.cs / 2, this.by + (d.y + Math.floor(slot / d.w)) * this.cs + this.cs / 2];
  }

  // ---------------- drawing ----------------
  draw(now: number) {
    const g = this.g;
    const { palette } = this.level;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.size, this.size);

    // conveyor body
    const r = this.ring;
    const track = this.size * 0.07;
    roundRect(g, r.x - track / 2, r.y - track / 2, r.w + track, r.h + track, track * 0.9);
    g.fillStyle = '#3a2f6b';
    g.fill();
    roundRect(g, r.x + track / 2, r.y + track / 2, r.w - track, r.h - track, track * 0.4);
    g.fillStyle = '#efecfb';
    g.fill();

    // board background
    roundRect(g, this.bx - 4, this.by - 4, this.cs * this.level.w + 8, this.cs * this.level.h + 8, 8);
    g.fillStyle = '#ffffff';
    g.fill();

    // picture tiles first, then crates from the bottom layer up
    const order = this.game.trays.map((_, i) => i).sort((a, b) => this.level.trays[a].z - this.level.trays[b].z);
    for (const ti of order) this.drawTray(ti, now);

    // sockets + beads riding the conveyor
    const ssz = Math.min(track * 0.78, (this.perim() / this.sockets.length) * 0.8);
    for (let k = 0; k < this.sockets.length; k++) {
      const [px, py] = this.socketPos(k, now);
      const b = this.sockets[k];
      if (b) g.drawImage(beadSprite(palette[b.color], Math.ceil(ssz * this.dpr)), px - ssz / 2, py - ssz / 2, ssz, ssz);
      else {
        g.fillStyle = 'rgba(255,255,255,0.10)';
        roundRect(g, px - ssz * 0.35, py - ssz * 0.35, ssz * 0.7, ssz * 0.7, ssz * 0.15);
        g.fill();
      }
    }

    // loader box with the conveyor load
    const [lx, ly] = this.launcher();
    const used = this.sockets.filter(Boolean).length;
    const bw = this.size * 0.16, bh = this.size * 0.075;
    roundRect(g, lx - bw / 2, ly - bh / 2, bw, bh, 6);
    g.fillStyle = used >= this.sockets.length - 2 ? '#ff3d8b' : '#ffc83d';
    g.fill();
    g.fillStyle = used >= this.sockets.length - 2 ? '#fff' : '#5a3200';
    g.font = `700 ${Math.round(bh * 0.55)}px Fredoka, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${used}/${this.sockets.length}`, lx, ly + 1);

    // flights
    const keep: Flight[] = [];
    for (const f of this.flights) {
      const k = Math.min(1, (now - f.start) / f.dur);
      const [tx, ty] = this.slotCenter(f.tray, f.slot);
      const e = k * k * (3 - 2 * k);
      const px = f.from[0] + (tx - f.from[0]) * e;
      const py = f.from[1] + (ty - f.from[1]) * e - Math.sin(k * Math.PI) * this.cs;
      if (k >= 1) {
        this.visual[f.tray][f.slot] = 1;
        this.popAt[f.tray][f.slot] = now;
        if (this.visual[f.tray].every(Boolean)) this.vanishAt[f.tray] = now;
        this.onLand?.();
        continue;
      }
      keep.push(f);
      const fsz = Math.max(8, this.cs * 0.95);
      g.drawImage(beadSprite(palette[f.color], Math.ceil(fsz * this.dpr)), px - fsz / 2, py - fsz / 2, fsz, fsz);
    }
    this.flights = keep;
  }

  private drawTray(ti: number, now: number) {
    const g = this.g;
    const t = this.game.trays[ti];
    const d = t.def;
    const { palette } = this.level;
    const cs = this.cs;
    const x0 = this.bx + d.x * cs, y0 = this.by + d.y * cs;
    const vis = this.visual[ti];
    const complete = vis.every(Boolean);
    const exposed = this.game.isExposed(t) || (t.done && !complete);

    if (d.cover) {
      // crates vanish with a pop once their last bead has landed
      let scale = 1, alpha = 1;
      if (complete) {
        const age = now - this.vanishAt[ti];
        if (age > 350) return;
        scale = 1 + (age / 350) * 0.25;
        alpha = 1 - age / 350;
      }
      g.save();
      g.globalAlpha = alpha;
      const cx = x0 + (d.w * cs) / 2, cy = y0 + (d.h * cs) / 2;
      g.translate(cx, cy);
      g.scale(scale, scale);
      g.translate(-cx, -cy);
      const pad = Math.max(2, cs * 0.12);
      const lift = Math.max(2, cs * 0.15) * d.z;
      // shadow, then frame in the crate colour(s)
      g.fillStyle = 'rgba(30,20,70,0.25)';
      roundRect(g, x0 - pad + 2, y0 - pad + lift * 0.3 + 3, d.w * cs + pad * 2, d.h * cs + pad * 2, cs * 0.3);
      g.fill();
      const left = palette[d.colors[0]], right = palette[d.colors[d.w - 1]];
      const grad = g.createLinearGradient(x0, 0, x0 + d.w * cs, 0);
      grad.addColorStop(0, left);
      grad.addColorStop(0.5, left);
      grad.addColorStop(0.5, right);
      grad.addColorStop(1, right);
      g.fillStyle = grad;
      roundRect(g, x0 - pad, y0 - pad, d.w * cs + pad * 2, d.h * cs + pad * 2, cs * 0.3);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.18)';
      g.lineWidth = 2;
      g.stroke();
      for (let i = 0; i < d.colors.length; i++) {
        const sx = x0 + (i % d.w) * cs, sy = y0 + Math.floor(i / d.w) * cs;
        this.slot(sx, sy, palette[d.colors[i]], vis[i], this.popAt[ti][i], now, true);
      }
      if (!exposed) {
        g.fillStyle = 'rgba(40,30,80,0.45)';
        roundRect(g, x0 - pad, y0 - pad, d.w * cs + pad * 2, d.h * cs + pad * 2, cs * 0.3);
        g.fill();
      }
      g.restore();
      return;
    }

    // picture tile
    for (let i = 0; i < d.colors.length; i++) {
      const sx = x0 + (i % d.w) * cs, sy = y0 + Math.floor(i / d.w) * cs;
      if (vis[i]) this.slot(sx, sy, palette[d.colors[i]], 1, this.popAt[ti][i], now, false);
      else {
        g.fillStyle = exposed ? '#ebe7f8' : '#dedaee';
        roundRect(g, sx + 0.5, sy + 0.5, cs - 1, cs - 1, Math.max(1, cs * 0.18));
        g.fill();
        if (exposed) {
          // colour hint; the outline keeps very light colours (white, cream) visible
          g.fillStyle = palette[d.colors[i]];
          g.strokeStyle = 'rgba(43,35,80,0.35)';
          g.lineWidth = 1;
          g.beginPath();
          g.arc(sx + cs / 2, sy + cs / 2, cs * 0.2, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      }
    }
    if (!complete) {
      g.strokeStyle = exposed ? `rgba(123,77,255,${0.55 + 0.35 * Math.sin(now / 250)})` : 'rgba(150,140,190,0.5)';
      g.lineWidth = exposed ? 2 : 1;
      roundRect(g, x0 + 1, y0 + 1, d.w * cs - 2, d.h * cs - 2, cs * 0.25);
      g.stroke();
    }
  }

  /** One slot: a bead if filled, otherwise an empty socket tinted with the slot colour. */
  private slot(x: number, y: number, color: string, filled: number, popAt: number, now: number, crate: boolean) {
    const g = this.g;
    const cs = this.cs;
    if (filled) {
      const age = now - popAt;
      const s = age < 160 ? 1 + 0.22 * Math.sin((age / 160) * Math.PI) : 1;
      const sz = (cs - 1) * s;
      g.drawImage(beadSprite(color, Math.ceil((cs - 1) * this.dpr)), x + (cs - sz) / 2, y + (cs - sz) / 2, sz, sz);
      return;
    }
    if (crate) {
      g.fillStyle = shadeHex(color, 0.55);
      g.beginPath();
      g.arc(x + cs / 2, y + cs / 2, cs * 0.38, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = shadeHex(color, -0.25);
      g.beginPath();
      g.arc(x + cs / 2, y + cs / 2, cs * 0.14, 0, Math.PI * 2);
      g.fill();
    }
  }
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
