import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  COLOR_HARPOON_TIP,
  COLOR_HARPOON_WIRE,
  COLOR_HUD_BG,
  COLOR_SKY,
  COLOR_TEXT_RED,
  COLOR_TEXT_WHITE,
  COLOR_TEXT_YELLOW,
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
import type { Enemy } from '../game/Enemy';
import type { GameEngine } from '../game/GameEngine';
import type { Grid } from '../game/Grid';
import type { Player } from '../game/Player';
import type { Rock } from '../game/Rock';
import type { Vegetable } from '../game/Vegetable';
import type { ScorePopup, SpriteMatrix } from '../types';
import {
  BITMAP_FONT_8X8,
  FIRE_SEGMENT_LEFT,
  FIRE_SEGMENT_RIGHT,
  FYGAR_BLINK_LEFT,
  FYGAR_BLINK_RIGHT,
  FYGAR_INFLATED,
  FYGAR_LEFT_1,
  FYGAR_LEFT_2,
  FYGAR_RIGHT_1,
  FYGAR_RIGHT_2,
  getPlayerSprite,
  GHOST_EYES_SPRITE,
  POOKA_INFLATED,
  POOKA_LEFT_1,
  POOKA_LEFT_2,
  POOKA_RIGHT_1,
  POOKA_RIGHT_2,
  ROCK_SHATTER_SPRITE,
  ROCK_SPRITE,
  SPRITE_PALETTE,
  STAGE_FLOWER_SPRITE,
  VEGETABLE_SPRITES,
} from './sprites';

export interface HudRenderState {
  readonly score: number;
  readonly highScore: number;
  readonly round: number;
  readonly muted?: boolean;
}

/**
 * Pure Canvas 2D pixel-art renderer (imageSmoothingEnabled = false).
 * Renders HUD, sky, 4 dirt strata, bitflag tunnels, player, harpoon, enemies, fire, rocks, vegetables, and popups.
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
    this.drawHarpoon(player);
    this.drawPlayer(player);
  }

  public renderEngine(engine: GameEngine, muted = false): void {
    this.ctx.imageSmoothingEnabled = false;

    this.drawBackgroundRegions();
    this.drawExcavatedTunnels(engine.grid);
    this.drawHud({
      score: engine.score,
      highScore: engine.highScore,
      round: engine.round,
      muted,
    });

    this.drawVegetable(engine.vegetable);
    this.drawHarpoon(engine.player);
    this.drawPlayer(engine.player);

    for (const enemy of engine.enemies) {
      this.drawEnemy(enemy, engine.grid, engine.rocks);
    }

    for (const rock of engine.rocks) {
      this.drawRock(rock);
    }

    this.drawScorePopups(engine.scorePopups);
  }

  private drawBackgroundRegions(): void {
    this.ctx.fillStyle = COLOR_HUD_BG;
    this.ctx.fillRect(0, 0, CANVAS_WIDTH, SKY_ROW * TILE_SIZE);

    this.ctx.fillStyle = COLOR_SKY;
    this.ctx.fillRect(0, SKY_ROW * TILE_SIZE, CANVAS_WIDTH, TILE_SIZE);

    this.drawSprite(STAGE_FLOWER_SPRITE, (GRID_COLS - 1) * TILE_SIZE, SKY_ROW * TILE_SIZE);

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
    if (player.isDead && player.deathCause === 'CRUSHED') {
      this.drawScaledSprite(sprite, Math.round(player.x), Math.round(player.y) + 8, 1, 0.5);
      return;
    }
    this.drawSprite(sprite, Math.round(player.x), Math.round(player.y));
  }

  private drawHarpoon(player: Player): void {
    const seg = player.getHarpoonSegment();
    if (!seg) {
      return;
    }

    const x1 = Math.round(seg.x1);
    const y1 = Math.round(seg.y1);
    const x2 = Math.round(seg.x2);
    const y2 = Math.round(seg.y2);

    this.ctx.fillStyle = COLOR_HARPOON_WIRE;
    if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) {
      const minX = Math.min(x1, x2);
      const len = Math.max(1, Math.abs(x2 - x1));
      for (let px = 0; px < len; px++) {
        const wave = px % 4 < 2 ? 0 : 1;
        this.ctx.fillRect(minX + px, y1 - 1 + wave, 1, 1);
      }
    } else {
      const minY = Math.min(y1, y2);
      const len = Math.max(1, Math.abs(y2 - y1));
      for (let py = 0; py < len; py++) {
        const wave = py % 4 < 2 ? 0 : 1;
        this.ctx.fillRect(x1 - 1 + wave, minY + py, 1, 1);
      }
    }

    this.ctx.fillStyle = COLOR_HARPOON_TIP;
    this.ctx.fillRect(x2 - 2, y2 - 2, 4, 4);
  }

  private drawEnemy(enemy: Enemy, grid: Grid, rocks: readonly Rock[]): void {
    if (enemy.state === 'ESCAPED') {
      return;
    }

    if (enemy.state === 'CRUSHED') {
      const base = enemy.type === 'POOKA' ? POOKA_RIGHT_1 : FYGAR_RIGHT_1;
      this.drawScaledSprite(base, Math.round(enemy.x), Math.round(enemy.y) + 9, 1.0, 0.45);
      return;
    }

    if (!enemy.isActiveInWorld()) {
      return;
    }

    if (enemy.inflationStage > 0) {
      const inflatedSprite = enemy.type === 'POOKA' ? POOKA_INFLATED : FYGAR_INFLATED;
      const scale = 1 + (enemy.inflationStage - 1) * 0.18;
      const offset = ((scale - 1) * TILE_SIZE) / 2;
      this.drawScaledSprite(
        inflatedSprite,
        Math.round(enemy.x - offset),
        Math.round(enemy.y - offset),
        scale,
        scale,
      );
      return;
    }

    if (enemy.state === 'GHOST') {
      this.drawSprite(GHOST_EYES_SPRITE, Math.round(enemy.x), Math.round(enemy.y));
      return;
    }

    const sprite = this.selectEnemyNormalSprite(enemy);
    this.drawSprite(sprite, Math.round(enemy.x), Math.round(enemy.y));

    // Render Fygar active flame tiles
    const fireRect = enemy.getActiveFireRect(grid, rocks);
    if (fireRect !== null) {
      const fireSprite =
        enemy.facingHorizontal === 'RIGHT' ? FIRE_SEGMENT_RIGHT : FIRE_SEGMENT_LEFT;
      const tileCount = Math.round(fireRect.width / TILE_SIZE);
      for (let i = 0; i < tileCount; i++) {
        this.drawSprite(
          fireSprite,
          Math.round(fireRect.x + i * TILE_SIZE),
          Math.round(fireRect.y),
        );
      }
    }
  }

  private selectEnemyNormalSprite(enemy: Enemy): SpriteMatrix {
    if (enemy.type === 'POOKA') {
      if (enemy.facingHorizontal === 'LEFT') {
        return enemy.animFrame === 0 ? POOKA_LEFT_1 : POOKA_LEFT_2;
      }
      return enemy.animFrame === 0 ? POOKA_RIGHT_1 : POOKA_RIGHT_2;
    }

    if (enemy.isBlinkingForFire()) {
      return enemy.facingHorizontal === 'LEFT' ? FYGAR_BLINK_LEFT : FYGAR_BLINK_RIGHT;
    }

    if (enemy.facingHorizontal === 'LEFT') {
      return enemy.animFrame === 0 ? FYGAR_LEFT_1 : FYGAR_LEFT_2;
    }
    return enemy.animFrame === 0 ? FYGAR_RIGHT_1 : FYGAR_RIGHT_2;
  }

  private drawRock(rock: Rock): void {
    if (!rock.isActive()) {
      return;
    }
    // Clear black tunnel background behind intact rock tile
    const drawX = Math.round(rock.x + rock.wobbleOffsetX);
    const drawY = Math.round(rock.y);
    if (rock.state === 'SHATTERING') {
      this.drawSprite(ROCK_SHATTER_SPRITE, drawX, drawY);
    } else {
      this.drawSprite(ROCK_SPRITE, drawX, drawY);
    }
  }

  private drawVegetable(vegetable: Vegetable): void {
    if (!vegetable.active) {
      return;
    }
    const sprite = VEGETABLE_SPRITES[vegetable.spec.kind];
    this.drawSprite(sprite, Math.round(vegetable.x), Math.round(vegetable.y));
  }

  private drawScorePopups(popups: readonly ScorePopup[]): void {
    for (const popup of popups) {
      const label = String(popup.score);
      const px = Math.max(0, Math.min(CANVAS_WIDTH - label.length * 8, Math.round(popup.x)));
      const py = Math.max(SKY_ROW * TILE_SIZE, Math.round(popup.y + 4));
      this.drawText(label, px, py, COLOR_TEXT_YELLOW);
    }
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

    if (hud.muted) {
      this.drawText('MUTE', 8, 36, COLOR_TEXT_YELLOW);
    }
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

  private drawScaledSprite(
    sprite: SpriteMatrix,
    x: number,
    y: number,
    scaleX: number,
    scaleY: number,
  ): void {
    const outW = Math.max(1, Math.round(TILE_SIZE * scaleX));
    const outH = Math.max(1, Math.round(TILE_SIZE * scaleY));
    for (let dy = 0; dy < outH; dy++) {
      const srcR = Math.min(sprite.length - 1, Math.floor(dy / scaleY));
      const row = sprite[srcR];
      if (!row) {
        continue;
      }
      for (let dx = 0; dx < outW; dx++) {
        const srcC = Math.min(row.length - 1, Math.floor(dx / scaleX));
        const paletteIdx = row[srcC] ?? 0;
        if (paletteIdx === 0) {
          continue;
        }
        const color = SPRITE_PALETTE[paletteIdx];
        if (!color) {
          continue;
        }
        this.ctx.fillStyle = color;
        this.ctx.fillRect(x + dx, y + dy, 1, 1);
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
