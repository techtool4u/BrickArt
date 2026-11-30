import type { GameEvent, LevelDef, Piece, TrayPiece } from './types';

/**
 * Core rules (pure logic, no rendering):
 *  - The picture fills from the outside in: a cell can receive a bead only if it is on the
 *    board edge or orthogonally next to an already-filled cell ("frontier").
 *  - Tapping the top piece of a pool column moves it into a free tray slot.
 *  - Each step, the oldest tray piece whose color has a frontier cell launches one bead.
 *  - Tray full and no piece can launch -> level lost.
 *  - Invariant: beads of color c in pool + tray === unfilled cells of color c.
 */
export class Game {
  readonly level: LevelDef;
  readonly total: number;
  filled: Uint8Array;
  filledCount = 0;
  remaining: number[];
  frontier: Set<number>[];
  columns: Piece[][];
  tray: (TrayPiece | null)[];
  status: 'playing' | 'won' | 'lost' = 'playing';
  combo = 0;
  maxCombo = 0;
  waits = 0;
  coins = 0;
  private seq = 0;
  static readonly MAX_COMBO_COINS = 40;

  constructor(level: LevelDef) {
    this.level = level;
    const { w, h, cells, palette } = level;
    this.total = w * h;
    this.filled = new Uint8Array(this.total);
    this.remaining = palette.map(() => 0);
    for (const c of cells) this.remaining[c]++;
    this.frontier = palette.map(() => new Set<number>());
    for (let i = 0; i < this.total; i++) {
      const x = i % w, y = (i / w) | 0;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) this.frontier[cells[i]].add(i);
    }
    this.columns = level.columns.map((col) => col.map((p) => ({ ...p })));
    this.tray = Array.from({ length: level.slots }, () => null);
  }

  canLaunch(color: number): boolean {
    return this.frontier[color].size > 0;
  }

  freeSlot(): number {
    return this.tray.indexOf(null);
  }

  /** Tap the top piece of a column. Returns events (empty if the tap is not allowed). */
  tap(column: number): GameEvent[] {
    if (this.status !== 'playing') return [];
    const col = this.columns[column];
    if (!col || col.length === 0) return [];
    const slot = this.freeSlot();
    if (slot < 0) return [];
    const piece = col.shift()!;
    this.tray[slot] = { piece, remaining: piece.count, seq: this.seq++ };
    const ready = this.canLaunch(piece.color);
    const events: GameEvent[] = [{ type: 'tap', column, slot, piece, ready }];
    if (ready) {
      this.combo++;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      if (this.combo >= 3) {
        // small, capped bonus so coins stay meaningful for the shop economy
        const coins = Math.min(Math.floor(this.combo / 3), 3, Game.MAX_COMBO_COINS - this.coins);
        this.coins += Math.max(0, coins);
        events.push({ type: 'combo', combo: this.combo, coins: Math.max(0, coins) });
      }
    } else {
      this.combo = 0;
      this.waits++;
    }
    return events.concat(this.checkEnd());
  }

  /** Launch one bead from the oldest tray piece that can launch. */
  step(): GameEvent[] {
    if (this.status !== 'playing') return [];
    let best = -1;
    for (let s = 0; s < this.tray.length; s++) {
      const t = this.tray[s];
      if (t && this.canLaunch(t.piece.color) && (best < 0 || t.seq < this.tray[best]!.seq)) best = s;
    }
    if (best < 0) return this.checkEnd();
    const t = this.tray[best]!;
    const cell = this.fillOne(t.piece.color);
    t.remaining--;
    const events: GameEvent[] = [{ type: 'bead', cell, color: t.piece.color, slot: best }];
    if (t.remaining === 0) {
      this.tray[best] = null;
      events.push({ type: 'pieceDone', slot: best });
    }
    return events.concat(this.checkEnd());
  }

  private fillOne(color: number): number {
    const it = this.frontier[color].values().next();
    const cell = it.value as number;
    this.markFilled(cell);
    return cell;
  }

  private markFilled(cell: number) {
    const { w, h, cells } = this.level;
    this.frontier[cells[cell]].delete(cell);
    this.filled[cell] = 1;
    this.filledCount++;
    this.remaining[cells[cell]]--;
    const x = cell % w, y = (cell / w) | 0;
    const nb = [x > 0 ? cell - 1 : -1, x < w - 1 ? cell + 1 : -1, y > 0 ? cell - w : -1, y < h - 1 ? cell + w : -1];
    for (const n of nb) if (n >= 0 && !this.filled[n]) this.frontier[cells[n]].add(n);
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

  /** True when nothing in the tray can launch and no new piece can be placed. */
  isStuck(): boolean {
    const anyLaunch = this.tray.some((t) => t && this.canLaunch(t.piece.color));
    if (anyLaunch) return false;
    const poolLeft = this.columns.some((c) => c.length > 0);
    return this.freeSlot() < 0 || !poolLeft;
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

  /** Revive after a loss (used by rewarded ad / coin continue). */
  revive() {
    if (this.status === 'lost') this.status = 'playing';
  }

  /** +1 tray slot (max 8). */
  addSlot(): boolean {
    if (this.tray.length >= 8) return false;
    this.tray.push(null);
    this.revive();
    return true;
  }

  /** Magnet: send every stuck tray piece back to the bottom of the pool. */
  magnet(): number {
    let moved = 0;
    for (let s = 0; s < this.tray.length; s++) {
      const t = this.tray[s];
      if (t && !this.canLaunch(t.piece.color)) {
        const target = this.columns.reduce((best, c, i) => (c.length < this.columns[best].length ? i : best), 0);
        this.columns[target].push({ ...t.piece, count: t.remaining });
        this.tray[s] = null;
        moved++;
      }
    }
    if (moved) this.revive();
    return moved;
  }

  /** Shuffle: bring launchable pieces to the top of their columns. */
  shuffle(): number {
    let changed = 0;
    for (const col of this.columns) {
      const idx = col.findIndex((p) => this.canLaunch(p.color));
      if (idx > 0) {
        const [p] = col.splice(idx, 1);
        col.unshift(p);
        changed++;
      }
    }
    return changed;
  }

  /**
   * Paint: instantly fill up to n frontier cells of any color. Each filled cell consumes one
   * bead of its color from the deepest pool piece (or the tray) to keep the bead invariant.
   */
  paint(n: number): GameEvent[] {
    if (this.status === 'won') return [];
    const events: GameEvent[] = [];
    for (let k = 0; k < n; k++) {
      let color = -1;
      for (let c = 0; c < this.frontier.length; c++) if (this.frontier[c].size > 0 && (color < 0 || this.frontier[c].size > this.frontier[color].size)) color = c;
      if (color < 0) break;
      this.consumeBead(color);
      const cell = this.fillOne(color);
      events.push({ type: 'bead', cell, color, slot: -1 });
    }
    this.revive();
    if (this.status === 'playing') events.push(...this.checkEnd());
    return events;
  }

  private consumeBead(color: number) {
    for (const col of this.columns) {
      for (let i = col.length - 1; i >= 0; i--) {
        if (col[i].color === color) {
          if (--col[i].count === 0) col.splice(i, 1);
          return;
        }
      }
    }
    for (let s = 0; s < this.tray.length; s++) {
      const t = this.tray[s];
      if (t && t.piece.color === color) {
        if (--t.remaining === 0) this.tray[s] = null;
        return;
      }
    }
  }

  /** Beads of a color still in pool + tray (used by tests to verify the invariant). */
  beadsLeft(color: number): number {
    let n = 0;
    for (const col of this.columns) for (const p of col) if (p.color === color) n += p.count;
    for (const t of this.tray) if (t && t.piece.color === color) n += t.remaining;
    return n;
  }
}
