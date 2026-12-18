import type { Bead, BoxDef, GameEvent, LevelDef } from './types';

export interface Box {
  def: BoxDef;
  state: 'full' | 'open' | 'done';
  /** content still inside a full box (-1 = removed by a booster) */
  content: number[];
  /** filled slots of an open box */
  filled: Uint8Array;
  count: number;
}

export function overlaps(a: Pick<BoxDef, 'x' | 'y' | 'w' | 'h'>, b: Pick<BoxDef, 'x' | 'y' | 'w' | 'h'>): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * Core rules (pure logic, no rendering):
 *  - Tap an uncovered full box: its content beads go onto the conveyor (if they all fit) and
 *    the box becomes open (sorting box) or done (source box on picture levels).
 *  - Each step the oldest conveyor bead that matches an empty slot of an open box (by frame
 *    colour) or an open picture cell jumps in. Picture cells fill from the bottom up: a cell
 *    is open only when it is in the bottom row or the cell below it is filled.
 *    A completely filled box is done and vanishes.
 *  - Lost when no bead on the conveyor can be delivered and no uncovered box can be tapped.
 *  - Invariant: beads of colour c on the conveyor + inside full boxes === empty slots of c
 *    (open/full box frames + picture cells).
 */
export class Game {
  static readonly MAX_COMBO_COINS = 40;
  readonly level: LevelDef;
  readonly total: number;
  boxes: Box[];
  belt: Bead[] = [];
  capacity: number;
  /** picture levels: which picture cells are filled */
  picture: Uint8Array;
  private pictureOrder: number[];
  filledCount = 0;
  status: 'playing' | 'won' | 'lost' = 'playing';
  combo = 0;
  maxCombo = 0;
  waits = 0;
  coins = 0;
  private nextBead = 1;

  constructor(level: LevelDef) {
    this.level = level;
    this.boxes = level.boxes.map((def) => ({ def, state: 'full', content: [...def.content], filled: new Uint8Array(def.frame.length), count: 0 }));
    const pic = level.picture;
    this.picture = new Uint8Array(pic ? pic.cells.length : 0);
    // picture fills from the bottom row up, left to right
    this.pictureOrder = pic ? Array.from({ length: pic.cells.length }, (_, i) => (pic.h - 1 - Math.floor(i / pic.w)) * pic.w + (i % pic.w)) : [];
    this.total = level.boxes.reduce((n, b) => n + b.frame.length, 0) + this.picture.length;
    this.capacity = level.capacity;
  }

  isCovered(b: Box): boolean {
    return this.boxes.some((u) => u !== b && u.state !== 'done' && u.def.z > b.def.z && overlaps(u.def, b.def));
  }

  tappable(b: Box): boolean {
    return b.state === 'full' && !this.isCovered(b);
  }

  /** Beads a box would put on the conveyor. */
  load(b: Box): number {
    return b.content.filter((c) => c >= 0).length;
  }

  fits(b: Box): boolean {
    return this.load(b) <= this.capacity - this.belt.length;
  }

  /** Empty open slots waiting for colour c. */
  /** Picture cell that can take a bead now (gravity: bottom row, or the cell below is filled). */
  cellOpen(i: number): boolean {
    const p = this.level.picture!;
    return !this.picture[i] && (i + p.w >= p.cells.length || this.picture[i + p.w] === 1);
  }

  need(color: number): number {
    let n = 0;
    for (const b of this.boxes) if (b.state === 'open') b.def.frame.forEach((f, i) => f === color && !b.filled[i] && n++);
    const cells = this.level.picture?.cells;
    if (cells) for (let i = 0; i < cells.length; i++) if (cells[i] === color && this.cellOpen(i)) n++;
    return n;
  }

  /** Same as need(color) > 0, but stops at the first open slot (hot path for the solver). */
  canDeliver(color: number): boolean {
    for (const b of this.boxes) {
      if (b.state !== 'open') continue;
      const f = b.def.frame;
      for (let i = 0; i < f.length; i++) if (f[i] === color && !b.filled[i]) return true;
    }
    const cells = this.level.picture?.cells;
    if (cells) for (let i = 0; i < cells.length; i++) if (cells[i] === color && this.cellOpen(i)) return true;
    return false;
  }

  onBelt(color: number): number {
    return this.belt.reduce((n, b) => n + (b.color === color ? 1 : 0), 0);
  }

  tap(index: number): GameEvent[] {
    if (this.status !== 'playing') return [];
    const box = this.boxes[index];
    if (!box || !this.tappable(box) || !this.fits(box)) return [];
    const beads: { bead: Bead; slot: number }[] = [];
    box.content.forEach((c, slot) => {
      if (c < 0) return;
      const bead = { id: this.nextBead++, color: c };
      this.belt.push(bead);
      beads.push({ bead, slot });
    });
    box.content = box.content.map(() => -1);
    const source = box.def.frame.length === 0;
    box.state = source ? 'done' : 'open';
    // a good tap releases beads that already have somewhere to go (or opens a box the conveyor needs)
    const ready = beads.some(({ bead }) => this.canDeliver(bead.color));
    const events: GameEvent[] = [{ type: 'tap', box: index, ready }, { type: 'load', box: index, beads }];
    if (source) events.push({ type: 'boxDone', box: index });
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
      return this.fill(target[0], target[1], bead.id).concat(this.checkEnd());
    }
    return this.checkEnd();
  }

  /** Open slot for a colour, preferring the box closest to completion. */
  private target(color: number): [number, number] | null {
    let best: [number, number] | null = null;
    let bestScore = -1;
    this.boxes.forEach((b, bi) => {
      if (b.state !== 'open') return;
      const slot = b.def.frame.findIndex((f, i) => f === color && !b.filled[i]);
      if (slot < 0) return;
      const score = b.count / b.def.frame.length;
      if (score > bestScore) {
        bestScore = score;
        best = [bi, slot];
      }
    });
    if (best) return best;
    const cells = this.level.picture?.cells;
    if (cells) for (const i of this.pictureOrder) if (cells[i] === color && this.cellOpen(i)) return [-1, i];
    return null;
  }

  private fill(bi: number, slot: number, beadId: number): GameEvent[] {
    if (bi < 0) {
      this.picture[slot] = 1;
      this.filledCount++;
      return [{ type: 'deliver', beadId, color: this.level.picture!.cells[slot], box: -1, slot }];
    }
    const b = this.boxes[bi];
    b.filled[slot] = 1;
    b.count++;
    this.filledCount++;
    const events: GameEvent[] = [{ type: 'deliver', beadId, color: b.def.frame[slot], box: bi, slot }];
    if (b.count === b.def.frame.length) {
      b.state = 'done';
      events.push({ type: 'boxDone', box: bi });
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

  isStuck(): boolean {
    if (this.belt.some((b) => this.canDeliver(b.color))) return false;
    return !this.boxes.some((b) => this.tappable(b) && this.fits(b));
  }

  progress(): number {
    return this.filledCount / this.total;
  }

  boxesDone(): number {
    return this.boxes.filter((b) => b.state === 'done').length;
  }

  stars(): number {
    if (this.waits <= 2) return 3;
    if (this.waits <= 6) return 2;
    return 1;
  }

  /** Independent copy of the current state (used to try out a rescue before offering it). */
  clone(): Game {
    const g = new Game(this.level);
    g.boxes = this.boxes.map((b) => ({ def: b.def, state: b.state, content: [...b.content], filled: b.filled.slice(), count: b.count }));
    g.belt = this.belt.map((b) => ({ ...b }));
    g.capacity = this.capacity;
    g.picture = this.picture.slice();
    g.filledCount = this.filledCount;
    g.status = this.status;
    g.combo = this.combo;
    g.maxCombo = this.maxCombo;
    g.waits = this.waits;
    g.coins = this.coins;
    g.nextBead = this.nextBead;
    return g;
  }

  // ---------------- continues & boosters ----------------

  revive() {
    if (this.status === 'lost') this.status = 'playing';
  }

  addCapacity(n: number): boolean {
    if (this.capacity >= 60) return false;
    this.capacity += n;
    this.revive();
    return true;
  }

  /** Shuffle: mix the content of all uncovered full boxes (same sizes, same beads). */
  shuffle(rand: () => number = Math.random): boolean {
    const boxes = this.boxes.filter((b) => this.tappable(b));
    const pool = boxes.flatMap((b) => b.content.filter((c) => c >= 0));
    if (boxes.length < 2 || new Set(pool).size < 2) return false;
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let k = 0;
    for (const b of boxes) b.content = b.content.map((c) => (c >= 0 ? pool[k++] : c));
    this.revive();
    return true;
  }

  /**
   * Fill: instantly fill up to n open slots. Each filled slot uses one bead of that colour,
   * taken from the conveyor if possible, otherwise from the most covered full box.
   */
  fillSlots(n: number): GameEvent[] {
    if (this.status === 'won') return [];
    const events: GameEvent[] = [];
    for (let k = 0; k < n; k++) {
      let bi = this.boxes.findIndex((b) => b.state === 'open' && b.count < b.def.frame.length);
      let slot: number, color: number;
      if (bi >= 0) {
        slot = this.boxes[bi].filled.indexOf(0);
        color = this.boxes[bi].def.frame[slot];
      } else {
        const cell = this.pictureOrder.find((i) => this.cellOpen(i));
        if (cell === undefined) break;
        bi = -1;
        slot = cell;
        color = this.level.picture!.cells[cell];
      }
      const onBelt = this.belt.findIndex((x) => x.color === color);
      if (onBelt >= 0) events.push({ type: 'unload', beadIds: [this.belt.splice(onBelt, 1)[0].id] });
      else {
        const src = this.boxes
          .filter((x) => x.state === 'full' && x.content.includes(color))
          .sort((a, c) => a.def.z - c.def.z)[0];
        if (!src) break;
        src.content[src.content.indexOf(color)] = -1;
      }
      events.push(...this.fill(bi, slot, -1));
    }
    this.revive();
    events.push(...this.checkEnd());
    return events;
  }

  beadsLeft(color: number): number {
    let n = this.onBelt(color);
    for (const b of this.boxes) if (b.state === 'full') n += b.content.filter((c) => c === color).length;
    return n;
  }

  emptySlots(color: number): number {
    let n = 0;
    for (const b of this.boxes) if (b.state !== 'done') b.def.frame.forEach((f, i) => f === color && !b.filled[i] && n++);
    const cells = this.level.picture?.cells;
    if (cells) for (let i = 0; i < cells.length; i++) if (cells[i] === color && !this.picture[i]) n++;
    return n;
  }
}
