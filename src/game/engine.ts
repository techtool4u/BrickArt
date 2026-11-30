import type { Bead, GameEvent, LevelDef, Piece, TrayDef } from './types';

export interface Tray {
  def: TrayDef;
  filled: Uint8Array;
  count: number;
  done: boolean;
}

export function overlaps(a: TrayDef, b: TrayDef): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Core rules (pure logic, no rendering):
 *  - The board is a pile of trays: picture tiles at the bottom, crates stacked on top.
 *    A tray accepts beads only when no unfinished crate above it overlaps it ("exposed").
 *  - Tapping the top piece of a pool column loads its beads onto the conveyor, if they fit.
 *  - Each step, the oldest conveyor bead that has an exposed empty slot of its colour is
 *    delivered. Full crates vanish (uncovering what is below); full tiles become picture.
 *  - Conveyor can't take any top piece and no bead on it can be delivered -> jammed (lost).
 *  - Invariant: beads of colour c in pool + conveyor === empty slots of colour c in trays.
 */
export class Game {
  static readonly MAX_COMBO_COINS = 40;
  readonly level: LevelDef;
  readonly total: number;
  trays: Tray[];
  belt: Bead[] = [];
  capacity: number;
  columns: Piece[][];
  filledCount = 0;
  status: 'playing' | 'won' | 'lost' = 'playing';
  combo = 0;
  maxCombo = 0;
  waits = 0;
  coins = 0;
  private nextBead = 1;

  constructor(level: LevelDef) {
    this.level = level;
    this.trays = level.trays.map((def) => ({ def, filled: new Uint8Array(def.colors.length), count: 0, done: false }));
    this.total = level.trays.reduce((n, t) => n + t.colors.length, 0);
    this.capacity = level.capacity;
    this.columns = level.columns.map((col) => col.map((p) => ({ ...p })));
  }

  isExposed(t: Tray): boolean {
    if (t.done) return false;
    for (const u of this.trays) {
      if (!u.done && u.def.cover && u.def.z > t.def.z && overlaps(u.def, t.def)) return false;
    }
    return true;
  }

  /** Number of exposed empty slots of a colour. */
  need(color: number): number {
    let n = 0;
    for (const t of this.trays) {
      if (!this.isExposed(t)) continue;
      t.def.colors.forEach((c, i) => {
        if (c === color && !t.filled[i]) n++;
      });
    }
    return n;
  }

  canDeliver(color: number): boolean {
    return this.need(color) > 0;
  }

  onBelt(color: number): number {
    return this.belt.reduce((n, b) => n + (b.color === color ? 1 : 0), 0);
  }

  space(): number {
    return this.capacity - this.belt.length;
  }

  fits(piece: Piece): boolean {
    return piece.count <= this.space();
  }

  /** Tap the top piece of a column. Returns events (empty if the tap is not allowed). */
  tap(column: number): GameEvent[] {
    if (this.status !== 'playing') return [];
    const col = this.columns[column];
    if (!col || col.length === 0 || !this.fits(col[0])) return [];
    const piece = col.shift()!;
    const beads: Bead[] = Array.from({ length: piece.count }, () => ({ id: this.nextBead++, color: piece.color }));
    this.belt.push(...beads);
    const ready = this.canDeliver(piece.color);
    const events: GameEvent[] = [{ type: 'tap', column, piece, ready }, { type: 'load', beads }];
    if (ready) {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      if (this.combo >= 3) {
        const coins = Math.max(0, Math.min(Math.floor(this.combo / 3), 3, Game.MAX_COMBO_COINS - this.coins));
        this.coins += coins;
        events.push({ type: 'combo', combo: this.combo, coins });
      }
    } else {
      this.combo = 0;
      this.waits++;
    }
    return events.concat(this.checkEnd());
  }

  /** Deliver one bead from the conveyor. */
  step(): GameEvent[] {
    if (this.status !== 'playing') return [];
    for (let i = 0; i < this.belt.length; i++) {
      const bead = this.belt[i];
      const target = this.target(bead.color);
      if (!target) continue;
      this.belt.splice(i, 1);
      return this.fill(target[0], target[1], bead).concat(this.checkEnd());
    }
    return this.checkEnd();
  }

  /** Best exposed slot for a colour: the tray closest to being finished. */
  private target(color: number): [number, number] | null {
    let best: [number, number] | null = null;
    let bestScore = -1;
    this.trays.forEach((t, ti) => {
      if (!this.isExposed(t)) return;
      const slot = t.def.colors.findIndex((c, i) => c === color && !t.filled[i]);
      if (slot < 0) return;
      const score = t.count / t.def.colors.length + (t.def.cover ? 1 : 0); // crates first: they uncover more
      if (score > bestScore) {
        bestScore = score;
        best = [ti, slot];
      }
    });
    return best;
  }

  private fill(ti: number, slot: number, bead: Bead | null): GameEvent[] {
    const t = this.trays[ti];
    t.filled[slot] = 1;
    t.count++;
    this.filledCount++;
    const events: GameEvent[] = [{ type: 'deliver', beadId: bead ? bead.id : -1, color: t.def.colors[slot], tray: ti, slot }];
    if (t.count === t.def.colors.length) {
      t.done = true;
      events.push({ type: 'trayDone', tray: ti, cover: t.def.cover });
    }
    return events;
  }

  private checkEnd(): GameEvent[] {
    if (this.status !== 'playing') return [];
    if (this.filledCount === this.total) {
      this.status = 'won';
      return [{ type: 'won' }];
    }
    if (this.isStuck()) {
      this.status = 'lost';
      return [{ type: 'lost' }];
    }
    return [];
  }

  /** Nothing on the conveyor can be delivered and no top piece can be loaded. */
  isStuck(): boolean {
    if (this.belt.some((b) => this.canDeliver(b.color))) return false;
    return !this.columns.some((c) => c.length > 0 && this.fits(c[0]));
  }

  progress(): number {
    return this.filledCount / this.total;
  }

  stars(): number {
    if (this.waits <= 2) return 3;
    if (this.waits <= 6) return 2;
    return 1;
  }

  // ---------------- continues & boosters ----------------

  revive() {
    if (this.status === 'lost') this.status = 'playing';
  }

  /** Make the conveyor longer (continue / booster). */
  addCapacity(n: number): boolean {
    if (this.capacity >= 60) return false;
    this.capacity += n;
    this.revive();
    return true;
  }

  /** Magnet: take every bead that can't be delivered off the conveyor and put it back in the pool. */
  magnet(): GameEvent[] {
    const stuck = this.belt.filter((b) => !this.canDeliver(b.color));
    if (!stuck.length) return [];
    this.belt = this.belt.filter((b) => this.canDeliver(b.color));
    const byColor = new Map<number, number>();
    for (const b of stuck) byColor.set(b.color, (byColor.get(b.color) ?? 0) + 1);
    for (const [color, count] of byColor) {
      const target = this.columns.reduce((best, c, i) => (c.length < this.columns[best].length ? i : best), 0);
      this.columns[target].push({ id: -this.nextBead++, color, count });
    }
    this.revive();
    return [{ type: 'unload', beadIds: stuck.map((b) => b.id) }];
  }

  /** Shuffle: bring deliverable pieces to the top of their columns. */
  shuffle(): number {
    let changed = 0;
    for (const col of this.columns) {
      const idx = col.findIndex((p) => this.canDeliver(p.color));
      if (idx > 0) {
        const [p] = col.splice(idx, 1);
        col.unshift(p);
        changed++;
      }
    }
    return changed;
  }

  /**
   * Paint: instantly fill up to n exposed empty slots. Each filled slot consumes one bead of
   * its colour from the deepest pool piece (or the conveyor) to keep the bead invariant.
   */
  paint(n: number): GameEvent[] {
    if (this.status === 'won') return [];
    const events: GameEvent[] = [];
    for (let k = 0; k < n; k++) {
      let pick: [number, number] | null = null;
      for (let ti = 0; ti < this.trays.length && !pick; ti++) {
        const t = this.trays[ti];
        if (!this.isExposed(t)) continue;
        const slot = t.filled.indexOf(0);
        if (slot >= 0) pick = [ti, slot];
      }
      if (!pick) break;
      const color = this.trays[pick[0]].def.colors[pick[1]];
      const removed = this.consumeBead(color);
      if (removed !== null) events.push({ type: 'unload', beadIds: [removed] });
      events.push(...this.fill(pick[0], pick[1], null));
    }
    this.revive();
    events.push(...this.checkEnd());
    return events;
  }

  /** Remove one bead of a colour from the pool (deepest first) or conveyor; returns a conveyor bead id if used. */
  private consumeBead(color: number): number | null {
    for (const col of this.columns) {
      for (let i = col.length - 1; i >= 0; i--) {
        if (col[i].color === color) {
          if (--col[i].count === 0) col.splice(i, 1);
          return null;
        }
      }
    }
    const i = this.belt.findIndex((b) => b.color === color);
    if (i >= 0) return this.belt.splice(i, 1)[0].id;
    return null;
  }

  /** Beads of a colour still in pool + conveyor. */
  beadsLeft(color: number): number {
    let n = this.onBelt(color);
    for (const col of this.columns) for (const p of col) if (p.color === color) n += p.count;
    return n;
  }

  /** Empty slots of a colour in all unfinished trays. */
  emptySlots(color: number): number {
    let n = 0;
    for (const t of this.trays) t.def.colors.forEach((c, i) => c === color && !t.filled[i] && n++);
    return n;
  }
}
