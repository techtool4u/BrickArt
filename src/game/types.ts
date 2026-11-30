export interface Piece {
  id: number;
  /** index into LevelDef.palette */
  color: number;
  count: number;
}

export interface LevelDef {
  index: number; // 0-based position on the map
  artId: string;
  name: string;
  w: number;
  h: number;
  palette: string[];
  /** palette index per cell, row-major, length w*h */
  cells: number[];
  /** pool columns; index 0 is the top (tappable) piece */
  columns: Piece[][];
  slots: number;
  kind: 'normal' | 'hard' | 'boss';
}

export interface TrayPiece {
  piece: Piece;
  remaining: number;
  /** order the piece entered the tray (oldest dispenses first) */
  seq: number;
}

export type GameEvent =
  | { type: 'tap'; column: number; slot: number; piece: Piece; ready: boolean }
  | { type: 'bead'; cell: number; color: number; slot: number }
  | { type: 'pieceDone'; slot: number }
  | { type: 'combo'; combo: number; coins: number }
  | { type: 'won' }
  | { type: 'lost' };
