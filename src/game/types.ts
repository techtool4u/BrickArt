export interface Piece {
  id: number;
  /** index into LevelDef.palette */
  color: number;
  count: number;
}

/**
 * A tray on the board. Picture tiles (cover=false) tile the picture exactly and stay as the
 * painted picture when full. Crates (cover=true) sit on top (higher z), hide what is below them
 * and vanish when full.
 */
export interface TrayDef {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  cover: boolean;
  /** palette index per slot, row-major, length w*h */
  colors: number[];
}

export interface LevelDef {
  index: number; // 0-based position on the map
  artId: string;
  name: string;
  /** picture size in cells */
  w: number;
  h: number;
  palette: string[];
  /** picture: palette index per cell, row-major, length w*h */
  cells: number[];
  trays: TrayDef[];
  /** pool columns; index 0 is the top (tappable) piece */
  columns: Piece[][];
  /** how many beads the conveyor can carry */
  capacity: number;
  kind: 'normal' | 'hard' | 'boss';
}

export interface Bead {
  id: number;
  color: number;
}

export type GameEvent =
  | { type: 'tap'; column: number; piece: Piece; ready: boolean }
  | { type: 'load'; beads: Bead[] }
  | { type: 'deliver'; beadId: number; color: number; tray: number; slot: number }
  | { type: 'unload'; beadIds: number[] }
  | { type: 'trayDone'; tray: number; cover: boolean }
  | { type: 'combo'; combo: number; coins: number }
  | { type: 'won' }
  | { type: 'lost' };
