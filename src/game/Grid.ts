import {
  COLOR_HUD_BG,
  COLOR_SKY,
  DIG_FULL_OPEN,
  DIG_MASK_NONE,
  DIG_MASK_SUBCELLS,
  DIG_OPEN_DOWN,
  DIG_OPEN_LEFT,
  DIG_OPEN_RIGHT,
  DIG_OPEN_UP,
  DIRT_LAYERS,
  DIRT_START_ROW,
  GRID_COLS,
  GRID_ROWS,
  HUD_END_ROW,
  SKY_ROW,
  SUB_TILE_DIVISIONS,
  SUB_TILE_SIZE,
} from '../constants';
import type { DirtLayerSpec, Direction, RegionType, TunnelSegment } from '../types';

const EDGE_EPSILON = 1e-6;

/**
 * Manages the 14x18 logical tile map, 4 underground strata metadata,
 * and 16-bit (4x4 sub-cell) + directional bitflag excavation state.
 * Pure TypeScript class with zero DOM/Canvas dependencies.
 */
export class Grid {
  public readonly cols: number = GRID_COLS;
  public readonly rows: number = GRID_ROWS;
  private readonly tiles: Uint32Array;

  public constructor() {
    this.tiles = new Uint32Array(this.cols * this.rows);
    this.reset();
  }

  /**
   * Resets the grid: rows 0..2 (HUD & Sky) are open space, rows 3..17 are intact dirt.
   */
  public reset(): void {
    for (let row = 0; row < this.rows; row++) {
      const initialValue = row < DIRT_START_ROW ? DIG_FULL_OPEN : DIG_MASK_NONE;
      for (let col = 0; col < this.cols; col++) {
        this.tiles[this.toIndex(col, row)] = initialValue;
      }
    }
  }

  public isValidCell(col: number, row: number): boolean {
    return col >= 0 && col < this.cols && row >= 0 && row < this.rows;
  }

  public getRegionType(row: number): RegionType {
    if (row <= HUD_END_ROW) {
      return 'HUD';
    }
    if (row === SKY_ROW) {
      return 'SKY';
    }
    const layer = this.getDirtLayer(row);
    return layer ? layer.region : 'DIRT_LAYER_4';
  }

  public getDirtLayer(row: number): DirtLayerSpec | null {
    for (const layer of DIRT_LAYERS) {
      if (row >= layer.startRow && row <= layer.endRow) {
        return layer;
      }
    }
    return null;
  }

  public getLayerColor(row: number): string {
    if (row <= HUD_END_ROW) {
      return COLOR_HUD_BG;
    }
    if (row === SKY_ROW) {
      return COLOR_SKY;
    }
    return this.getDirtLayer(row)?.color ?? COLOR_HUD_BG;
  }

  public getScoreMultiplier(row: number): number {
    return this.getDirtLayer(row)?.scoreMultiplier ?? 0;
  }

  public getTileFlags(col: number, row: number): number {
    if (!this.isValidCell(col, row)) {
      return DIG_MASK_NONE;
    }
    return this.tiles[this.toIndex(col, row)] ?? DIG_MASK_NONE;
  }

  public getSubCellMask(col: number, row: number): number {
    return this.getTileFlags(col, row) & DIG_MASK_SUBCELLS;
  }

  public isSubCellDug(col: number, row: number, subCol: number, subRow: number): boolean {
    if (
      !this.isValidCell(col, row) ||
      subCol < 0 ||
      subCol >= SUB_TILE_DIVISIONS ||
      subRow < 0 ||
      subRow >= SUB_TILE_DIVISIONS
    ) {
      return false;
    }
    const bit = 1 << (subRow * SUB_TILE_DIVISIONS + subCol);
    return (this.getSubCellMask(col, row) & bit) !== 0;
  }

  public isFullyDug(col: number, row: number): boolean {
    if (!this.isValidCell(col, row)) {
      return false;
    }
    return this.getSubCellMask(col, row) === DIG_MASK_SUBCELLS;
  }

  public isPartiallyDug(col: number, row: number): boolean {
    if (!this.isValidCell(col, row)) {
      return false;
    }
    return this.getSubCellMask(col, row) !== DIG_MASK_NONE;
  }

  public hasDirectionalOpening(col: number, row: number, direction: Direction): boolean {
    const flags = this.getTileFlags(col, row);
    return (flags & this.directionToFlag(direction)) !== 0;
  }

  public setTileDug(col: number, row: number, flags: number = DIG_MASK_SUBCELLS): void {
    if (!this.isValidCell(col, row)) {
      return;
    }
    const idx = this.toIndex(col, row);
    this.tiles[idx] = (this.tiles[idx] ?? 0) | flags;
  }

  /**
   * Carves a straight horizontal or vertical tunnel segment and links directional flags.
   */
  public carveTunnelSegment(segment: TunnelSegment): void {
    const minCol = Math.max(0, Math.min(segment.startCol, segment.endCol));
    const maxCol = Math.min(this.cols - 1, Math.max(segment.startCol, segment.endCol));
    const minRow = Math.max(0, Math.min(segment.startRow, segment.endRow));
    const maxRow = Math.min(this.rows - 1, Math.max(segment.startRow, segment.endRow));

    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        let flags = DIG_MASK_SUBCELLS;
        if (col > minCol) {
          flags |= DIG_OPEN_LEFT;
        }
        if (col < maxCol) {
          flags |= DIG_OPEN_RIGHT;
        }
        if (row > minRow) {
          flags |= DIG_OPEN_UP;
        }
        if (row < maxRow) {
          flags |= DIG_OPEN_DOWN;
        }
        this.setTileDug(col, row, flags);
      }
    }
  }

  /**
   * Checks whether any 4x4 dirt sub-cell (in rows >= DIRT_START_ROW) overlapped by
   * [x, x + width) x [y, y + height) is still undug.
   */
  public hasDirtInRect(x: number, y: number, width: number, height: number): boolean {
    if (width <= 0 || height <= 0) {
      return false;
    }
    const maxSubCols = this.cols * SUB_TILE_DIVISIONS;
    const maxSubRows = this.rows * SUB_TILE_DIVISIONS;
    const minDirtSubRow = DIRT_START_ROW * SUB_TILE_DIVISIONS;

    const startGlobalSubCol = Math.max(0, Math.floor(x / SUB_TILE_SIZE));
    const endGlobalSubCol = Math.min(
      maxSubCols - 1,
      Math.floor((x + width - EDGE_EPSILON) / SUB_TILE_SIZE),
    );
    const startGlobalSubRow = Math.max(minDirtSubRow, Math.floor(y / SUB_TILE_SIZE));
    const endGlobalSubRow = Math.min(
      maxSubRows - 1,
      Math.floor((y + height - EDGE_EPSILON) / SUB_TILE_SIZE),
    );

    if (startGlobalSubCol > endGlobalSubCol || startGlobalSubRow > endGlobalSubRow) {
      return false;
    }

    for (let gRow = startGlobalSubRow; gRow <= endGlobalSubRow; gRow++) {
      const row = Math.floor(gRow / SUB_TILE_DIVISIONS);
      const subRow = gRow % SUB_TILE_DIVISIONS;
      for (let gCol = startGlobalSubCol; gCol <= endGlobalSubCol; gCol++) {
        const col = Math.floor(gCol / SUB_TILE_DIVISIONS);
        const subCol = gCol % SUB_TILE_DIVISIONS;
        if (!this.isSubCellDug(col, row, subCol, subRow)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Excavates all 4x4 sub-cells overlapped by [x, x + width) x [y, y + height) in dirt rows.
   * Also updates directional connection bitflags across crossed tile boundaries.
   * @returns true if at least one previously undug sub-cell bit was excavated.
   */
  public digRect(x: number, y: number, width: number, height: number): boolean {
    if (width <= 0 || height <= 0) {
      return false;
    }

    const maxSubCols = this.cols * SUB_TILE_DIVISIONS;
    const maxSubRows = this.rows * SUB_TILE_DIVISIONS;
    const minDirtSubRow = DIRT_START_ROW * SUB_TILE_DIVISIONS;

    const startGlobalSubCol = Math.max(0, Math.floor(x / SUB_TILE_SIZE));
    const endGlobalSubCol = Math.min(
      maxSubCols - 1,
      Math.floor((x + width - EDGE_EPSILON) / SUB_TILE_SIZE),
    );
    const startGlobalSubRow = Math.max(minDirtSubRow, Math.floor(y / SUB_TILE_SIZE));
    const endGlobalSubRow = Math.min(
      maxSubRows - 1,
      Math.floor((y + height - EDGE_EPSILON) / SUB_TILE_SIZE),
    );

    let newlyDug = false;

    if (startGlobalSubCol <= endGlobalSubCol && startGlobalSubRow <= endGlobalSubRow) {
      for (let gRow = startGlobalSubRow; gRow <= endGlobalSubRow; gRow++) {
        const row = Math.floor(gRow / SUB_TILE_DIVISIONS);
        const subRow = gRow % SUB_TILE_DIVISIONS;
        for (let gCol = startGlobalSubCol; gCol <= endGlobalSubCol; gCol++) {
          const col = Math.floor(gCol / SUB_TILE_DIVISIONS);
          const subCol = gCol % SUB_TILE_DIVISIONS;
          const bit = 1 << (subRow * SUB_TILE_DIVISIONS + subCol);
          const idx = this.toIndex(col, row);
          const prev = this.tiles[idx] ?? 0;
          if ((prev & bit) === 0) {
            this.tiles[idx] = prev | bit;
            newlyDug = true;
          }
        }
      }
    }

    // Update directional edge openings whenever the excavation rect spans across adjacent tiles
    const minCol = Math.max(0, Math.floor(x / (SUB_TILE_SIZE * SUB_TILE_DIVISIONS)));
    const maxCol = Math.min(
      this.cols - 1,
      Math.floor((x + width - EDGE_EPSILON) / (SUB_TILE_SIZE * SUB_TILE_DIVISIONS)),
    );
    const minRow = Math.max(SKY_ROW, Math.floor(y / (SUB_TILE_SIZE * SUB_TILE_DIVISIONS)));
    const maxRow = Math.min(
      this.rows - 1,
      Math.floor((y + height - EDGE_EPSILON) / (SUB_TILE_SIZE * SUB_TILE_DIVISIONS)),
    );

    if (maxCol > minCol && minRow === maxRow) {
      for (let c = minCol; c < maxCol; c++) {
        this.linkHorizontal(c, minRow);
      }
    }
    if (maxRow > minRow && minCol === maxCol) {
      for (let r = minRow; r < maxRow; r++) {
        this.linkVertical(minCol, r);
      }
    }

    return newlyDug;
  }

  private linkHorizontal(leftCol: number, row: number): void {
    const rightCol = leftCol + 1;
    if (this.isValidCell(leftCol, row) && this.isValidCell(rightCol, row)) {
      this.setTileDug(leftCol, row, DIG_OPEN_RIGHT);
      this.setTileDug(rightCol, row, DIG_OPEN_LEFT);
    }
  }

  private linkVertical(col: number, topRow: number): void {
    const bottomRow = topRow + 1;
    if (this.isValidCell(col, topRow) && this.isValidCell(col, bottomRow)) {
      this.setTileDug(col, topRow, DIG_OPEN_DOWN);
      this.setTileDug(col, bottomRow, DIG_OPEN_UP);
    }
  }

  private directionToFlag(direction: Direction): number {
    switch (direction) {
      case 'UP':
        return DIG_OPEN_UP;
      case 'RIGHT':
        return DIG_OPEN_RIGHT;
      case 'DOWN':
        return DIG_OPEN_DOWN;
      case 'LEFT':
        return DIG_OPEN_LEFT;
    }
  }

  private toIndex(col: number, row: number): number {
    return row * this.cols + col;
  }
}
