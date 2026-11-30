/**
 * A box on the board. It starts FULL of content beads. Tapping it (when nothing covers it)
 * pours the content onto the conveyor.
 *  - Sorting box (frame.length > 0): it stays OPEN and accepts beads matching its frame colour
 *    (per slot, so a box can be two-coloured); when every slot is filled it is DONE and vanishes,
 *    uncovering the boxes below.
 *  - Source box (frame.length === 0, picture levels): it is DONE as soon as it is emptied.
 */
export interface BoxDef {
  id: number;
  /** position/size in slot units on the board grid */
  x: number;
  y: number;
  w: number;
  h: number;
  /** stacking layer; higher covers lower */
  z: number;
  /** frame colour per slot (palette index), row-major; empty for source boxes */
  frame: number[];
  /** content bead colour per slot (palette index) */
  content: number[];
  /** colour used to draw the box border */
  tint: number;
}

/** Picture levels: a pixel-art grid that the conveyor fills; it is saved to the gallery. */
export interface PictureDef {
  x: number;
  y: number;
  w: number;
  h: number;
  /** palette index per cell, row-major */
  cells: number[];
}

export interface LevelDef {
  index: number; // 0-based position on the map
  kind: 'normal' | 'hard' | 'boss' | 'picture';
  name: string;
  /** art shown in the gallery (picture levels only) */
  artId?: string;
  picture?: PictureDef;
  boardW: number;
  boardH: number;
  palette: string[];
  boxes: BoxDef[];
  /** how many beads the conveyor can carry */
  capacity: number;
}

export interface Bead {
  id: number;
  color: number;
}

/** A delivery target: a box slot, or (box === -1) a picture cell. */
export type GameEvent =
  | { type: 'tap'; box: number; ready: boolean }
  | { type: 'load'; box: number; beads: { bead: Bead; slot: number }[] }
  | { type: 'deliver'; beadId: number; color: number; box: number; slot: number }
  | { type: 'unload'; beadIds: number[] }
  | { type: 'boxDone'; box: number }
  | { type: 'combo'; combo: number; coins: number }
  | { type: 'won' }
  | { type: 'lost' };
