import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLOR_HUD_BG,
  COLOR_SKY,
  COLOR_TEXT_RED,
  COLOR_TEXT_WHITE,
  COLOR_TUNNEL_BG,
  DIRT_LAYERS,
  DIRT_START_ROW,
  GRID_COLS,
  GRID_ROWS,
  SKY_ROW,
  SUB_TILE_DIVISIONS,
  SUB_TILE_SIZE,
  TILE_SIZE,
} from '../constants';
import type { Grid } from '../game/Grid';
import type { Player } from '../game/Player';
import type { SpriteMatrix } from '../types';
import {
  BITMAP_FONT_8X8,
  getPlayerSprite,
  SPRITE_PALETTE,
  STAGE_FLOWER_SPRITE,
} from './sprites';

export interface HudRenderState {
  readonly score: number;
  readonly highScore: number;
  readonly round: number;
}

/**
 * Pure Canvas 2D pixel-art renderer (imageSmoothingEnabled = false).
 * Renders the top HUD, sky/surface, 4 dirt strata, bitflag-excavated tunnels, and sprites.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;

  public constructor(canvas: HTMLCanvasElement) {
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to acquire 2D rendering context');
    }
    context.imageSmoothingEnabled = false;
    this.ctx = context;
  }

  public render(grid: Grid, player: Player, hud: HudRenderState): void {
    this.ctx.imageSmoothingEnabled = false;

    this.drawBackgroundRegions();
    this.drawExcavatedTunnels(grid);
    this.drawHud(hud);
    this.drawPlayer(player);
  }

  private drawBackgroundRegions(): void {
    // Rows 0..1: HUD black background
    this.ctx.fillStyle = COLOR_HUD_BG;
    this.ctx.fillRect(0, 0, CANVAS_WIDTH, SKY_ROW * TILE_SIZE);

    // Row 2: Surface / Blue Sky
    this.ctx.fillStyle = COLOR_SKY;
    this.ctx.fillRect(0, SKY_ROW * TILE_SIZE, CANVAS_WIDTH, TILE_SIZE);

    // Surface round flower at top-right column (col 13, row 2)
    this.drawSprite(STAGE_FLOWER_SPRITE, (GRID_COLS - 1) * TILE_SIZE, SKY_ROW * TILE_SIZE);

    // Rows 3..17: 4 Underground Dirt Layers + deterministic arcade speckles
    for (const layer of DIRT_LAYERS) {
      const y = layer.startRow * TILE_SIZE;
      const height = (layer.endRow - layer.startRow + 1) * TILE_SIZE;
      this.ctx.fillStyle = layer.color;
      this.ctx.fillRect(0, y, CANVAS_WIDTH, height);

      this.ctx.fillStyle = layer.speckleColor;
      for (let row = layer.startRow; row <= layer.endRow; row++) {
        for (let col = 0; col < GRID_COLS; col++) {
          const baseX = col * TILE_SIZE;
          const baseY = row * TILE_SIZE;
          const hash = (col * 37 + row * 17) & 3;
          this.ctx.fillRect(baseX + 3 + hash, baseY + 4, 2, 1);
          this.ctx.fillRect(baseX + 10 - hash, baseY + 11, 2, 1);
        }
      }
    }
  }

  private drawExcavatedTunnels(grid: Grid): void {
    for (let row = DIRT_START_ROW; row < GRID_ROWS; row++) {
      const dirtColor = grid.getLayerColor(row);
      for (let col = 0; col < GRID_COLS; col++) {
        const mask = grid.getSubCellMask(col, row);
        if (mask === 0) {
          continue;
        }

        const tileX = col * TILE_SIZE;
        const tileY = row * TILE_SIZE;

        for (let subRow = 0; subRow < SUB_TILE_DIVISIONS; subRow++) {
          for (let subCol = 0; subCol < SUB_TILE_DIVISIONS; subCol++) {
            const bit = 1 << (subRow * SUB_TILE_DIVISIONS + subCol);
            if ((mask & bit) === 0) {
              continue;
            }

            const sx = tileX + subCol * SUB_TILE_SIZE;
            const sy = tileY + subRow * SUB_TILE_SIZE;

            this.ctx.fillStyle = COLOR_TUNNEL_BG;
            this.ctx.fillRect(sx, sy, SUB_TILE_SIZE, SUB_TILE_SIZE);

            // Subtle 1px corner chamfer when bordered by two orthogonal undug dirt sub-cells
            const upUndug = !this.isGlobalSubCellDug(
              grid,
              col * SUB_TILE_DIVISIONS + subCol,
              row * SUB_TILE_DIVISIONS + subRow - 1,
            );
            const downUndug = !this.isGlobalSubCellDug(
              grid,
              col * SUB_TILE_DIVISIONS + subCol,
              row * SUB_TILE_DIVISIONS + subRow + 1,
            );
            const leftUndug = !this.isGlobalSubCellDug(
              grid,
              col * SUB_TILE_DIVISIONS + subCol - 1,
              row * SUB_TILE_DIVISIONS + subRow,
            );
            const rightUndug = !this.isGlobalSubCellDug(
              grid,
              col * SUB_TILE_DIVISIONS + subCol + 1,
              row * SUB_TILE_DIVISIONS + subRow,
            );

            this.ctx.fillStyle = dirtColor;
            if (upUndug && leftUndug) {
              this.ctx.fillRect(sx, sy, 1, 1);
            }
            if (upUndug && rightUndug) {
              this.ctx.fillRect(sx + SUB_TILE_SIZE - 1, sy, 1, 1);
            }
            if (downUndug && leftUndug) {
              this.ctx.fillRect(sx, sy + SUB_TILE_SIZE - 1, 1, 1);
            }
            if (downUndug && rightUndug) {
              this.ctx.fillRect(sx + SUB_TILE_SIZE - 1, sy + SUB_TILE_SIZE - 1, 1, 1);
            }
          }
        }
      }
    }
  }

  private isGlobalSubCellDug(grid: Grid, globalSubCol: number, globalSubRow: number): boolean {
    const maxSubCols = GRID_COLS * SUB_TILE_DIVISIONS;
    const maxSubRows = GRID_ROWS * SUB_TILE_DIVISIONS;
    if (globalSubRow < DIRT_START_ROW * SUB_TILE_DIVISIONS) {
      return true;
    }
    if (globalSubCol < 0 || globalSubCol >= maxSubCols || globalSubRow >= maxSubRows) {
      return false;
    }
    const col = Math.floor(globalSubCol / SUB_TILE_DIVISIONS);
    const subCol = globalSubCol % SUB_TILE_DIVISIONS;
    const row = Math.floor(globalSubRow / SUB_TILE_DIVISIONS);
    const subRow = globalSubRow % SUB_TILE_DIVISIONS;
    return grid.isSubCellDug(col, row, subCol, subRow);
  }

  private drawPlayer(player: Player): void {
    const sprite = getPlayerSprite(player.direction, player.isDigging, player.animFrame);
    this.drawSprite(sprite, Math.round(player.x), Math.round(player.y));
  }

  private drawHud(hud: HudRenderState): void {
    this.drawText('1UP', 16, 0, COLOR_TEXT_RED);
    this.drawText('HIGH SCORE', 72, 0, COLOR_TEXT_RED);
    this.drawText('ROUND', 176, 0, COLOR_TEXT_RED);

    const scoreText = String(hud.score).padStart(6, ' ');
    const highText = String(hud.highScore).padStart(6, ' ');
    const roundText = String(hud.round).padStart(2, ' ');

    this.drawText(scoreText, 8, 8, COLOR_TEXT_WHITE);
    this.drawText(highText, 88, 8, COLOR_TEXT_WHITE);
    this.drawText(roundText, 192, 8, COLOR_TEXT_WHITE);
  }

  public drawSprite(sprite: SpriteMatrix, x: number, y: number): void {
    for (let r = 0; r < sprite.length; r++) {
      const row = sprite[r];
      if (!row) {
        continue;
      }
      for (let c = 0; c < row.length; c++) {
        const paletteIdx = row[c] ?? 0;
        if (paletteIdx === 0) {
          continue;
        }
        const color = SPRITE_PALETTE[paletteIdx];
        if (!color) {
          continue;
        }
        this.ctx.fillStyle = color;
        this.ctx.fillRect(x + c, y + r, 1, 1);
      }
    }
  }

  public drawText(text: string, x: number, y: number, color: string): void {
    this.ctx.fillStyle = color;
    const upper = text.toUpperCase();
    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i] ?? ' ';
      const glyph = BITMAP_FONT_8X8[ch] ?? BITMAP_FONT_8X8[' '];
      if (!glyph) {
        continue;
      }
      const gx = x + i * 8;
      for (let row = 0; row < 8; row++) {
        const mask = glyph[row] ?? 0;
        if (mask === 0) {
          continue;
        }
        for (let col = 0; col < 8; col++) {
          if ((mask & (0x80 >> col)) !== 0) {
            this.ctx.fillRect(gx + col, y + row, 1, 1);
          }
        }
      }
    }
  }
}
