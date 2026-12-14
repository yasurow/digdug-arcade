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
  LIFE_ICON_8X8,
  PLAYER_DIG_RIGHT_2,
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
  readonly lives?: number;
  readonly muted?: boolean;
}

/**
 * Pure Canvas 2D pixel-art renderer (imageSmoothingEnabled = false).
 * Renders TITLE, READY, PLAYING, DYING, STAGE_CLEAR, and GAME_OVER screens,
 * HUD (score, high score, lives, round, mute), 4 strata, bitflag tunnels, entities, and popups.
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
    this.drawPlayer(player, 0);
  }

  public renderEngine(engine: GameEngine, muted = false): void {
    this.ctx.imageSmoothingEnabled = false;

    const hud: HudRenderState = {
      score: engine.score,
      highScore: engine.highScore,
      round: engine.round,
      lives: engine.lives,
      muted,
    };

    if (engine.phase === 'TITLE') {
      this.drawTitleScreen(engine, hud);
      return;
    }

    this.drawBackgroundRegions();
    this.drawExcavatedTunnels(engine.grid);
    this.drawHud(hud);

    this.drawVegetable(engine.vegetable);
    this.drawHarpoon(engine.player);
    this.drawPlayer(engine.player, engine.uiElapsed);

    for (const enemy of engine.enemies) {
      this.drawEnemy(enemy, engine.grid, engine.rocks);
    }

    for (const rock of engine.rocks) {
      this.drawRock(rock);
    }

    this.drawScorePopups(engine.scorePopups);
    this.drawPhaseOverlay(engine);
  }

  private drawTitleScreen(engine: GameEngine, hud: HudRenderState): void {
    this.ctx.fillStyle = COLOR_HUD_BG;
    this.ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Decorative 4-strata side borders at bottom
    for (let i = 0; i < DIRT_LAYERS.length; i++) {
      const layer = DIRT_LAYERS[i];
      if (!layer) {
        continue;
      }
      this.ctx.fillStyle = layer.color;
      this.ctx.fillRect(0, CANVAS_HEIGHT - (4 - i) * 6, CANVAS_WIDTH, 6);
    }

    this.drawHud({ ...hud, lives: 0 });

    // Retro 2x pixel title logo with red shadow
    this.drawScaledText('DIG DUG', 58, 46, 2, COLOR_TEXT_RED);
    this.drawScaledText('DIG DUG', 56, 44, 2, COLOR_TEXT_WHITE);
    this.drawCenteredText('1982 ARCADE EDITION', 66, COLOR_TEXT_YELLOW);

    // Character & score cast table
    this.drawSprite(PLAYER_DIG_RIGHT_2, 28, 86);
    this.drawText('DIG DUG', 56, 90, COLOR_TEXT_WHITE);

    this.drawSprite(POOKA_RIGHT_1, 28, 108);
    this.drawText('POOKA   200-500', 56, 112, COLOR_TEXT_RED);

    this.drawSprite(FYGAR_RIGHT_1, 28, 130);
    this.drawText('FYGAR  400-1000', 56, 134, '#00D800');

    this.drawSprite(ROCK_SPRITE, 28, 152);
    this.drawText('ROCK  1000-8000', 56, 156, COLOR_TEXT_YELLOW);

    this.drawSprite(VEGETABLE_SPRITES.CARROT, 28, 174);
    this.drawText('VEGGIE 400-2000', 56, 178, '#F89868');

    // Blinking start prompt
    const blinkOn = Math.floor(engine.uiElapsed * 2.5) % 2 === 0;
    if (blinkOn) {
      this.drawCenteredText('PRESS ENTER', 206, COLOR_TEXT_YELLOW);
    }

    this.drawCenteredText('MOVE: ARROWS / WASD', 228, COLOR_TEXT_WHITE);
    this.drawCenteredText('PUMP: SPACE / Z', 240, COLOR_TEXT_WHITE);
    this.drawCenteredText('1UP : 10000 / 40000', 252, '#4090FF');
  }

  private drawPhaseOverlay(engine: GameEngine): void {
    if (engine.phase === 'READY') {
      this.drawBannerBox(40, 112, 144, 46);
      this.drawCenteredText('PLAYER 1', 120, COLOR_TEXT_WHITE);
      this.drawCenteredText('READY!', 132, COLOR_TEXT_YELLOW);
      this.drawCenteredText(`ROUND ${engine.round}`, 144, COLOR_TEXT_RED);
      return;
    }

    if (engine.phase === 'STAGE_CLEAR') {
      this.drawBannerBox(36, 116, 152, 36);
      this.drawCenteredText(`ROUND ${engine.round}`, 124, COLOR_TEXT_WHITE);
      this.drawCenteredText('STAGE CLEAR!', 138, COLOR_TEXT_YELLOW);
      return;
    }

    if (engine.phase === 'GAME_OVER') {
      this.drawBannerBox(32, 108, 160, 52);
      this.drawCenteredText('GAME OVER', 118, COLOR_TEXT_RED);
      const blinkOn = Math.floor(engine.uiElapsed * 2.5) % 2 === 0;
      if (blinkOn) {
        this.drawCenteredText('PRESS ENTER', 138, COLOR_TEXT_YELLOW);
      }
    }
  }

  private drawBannerBox(x: number, y: number, w: number, h: number): void {
    this.ctx.fillStyle = '#000000';
    this.ctx.fillRect(x, y, w, h);
    this.ctx.strokeStyle = COLOR_TEXT_WHITE;
    this.ctx.lineWidth = 1;
    this.ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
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

  private drawPlayer(player: Player, uiElapsed: number): void {
    const sprite = getPlayerSprite(player.direction, player.isDigging, player.animFrame);
    if (player.isDead) {
      if (player.deathCause === 'CRUSHED') {
        this.drawScaledSprite(sprite, Math.round(player.x), Math.round(player.y) + 8, 1, 0.5);
        return;
      }
      // Flashing death blink for enemy/fire hit
      if (Math.floor(uiElapsed * 14) % 2 === 0) {
        this.drawSprite(sprite, Math.round(player.x), Math.round(player.y));
      }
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

    // Row 1 (y = 16..31): Remaining player reserve life icons + MUTE indicator
    const extraLives = Math.max(0, Math.min(7, (hud.lives ?? 0) - 1));
    for (let i = 0; i < extraLives; i++) {
      this.drawSprite(LIFE_ICON_8X8, 8 + i * 10, 20);
    }

    if (hud.muted) {
      this.drawText('MUTE', 184, 20, COLOR_TEXT_YELLOW);
    }
  }

  private drawCenteredText(text: string, y: number, color: string): void {
    const x = Math.max(0, Math.floor((CANVAS_WIDTH - text.length * 8) / 2));
    this.drawText(text, x, y, color);
  }

  private drawScaledText(
    text: string,
    x: number,
    y: number,
    scale: number,
    color: string,
  ): void {
    this.ctx.fillStyle = color;
    const upper = text.toUpperCase();
    for (let i = 0; i < upper.length; i++) {
      const ch = upper[i] ?? ' ';
      const glyph = BITMAP_FONT_8X8[ch] ?? BITMAP_FONT_8X8[' '];
      if (!glyph) {
        continue;
      }
      const gx = x + i * 8 * scale;
      for (let row = 0; row < 8; row++) {
        const mask = glyph[row] ?? 0;
        if (mask === 0) {
          continue;
        }
        for (let col = 0; col < 8; col++) {
          if ((mask & (0x80 >> col)) !== 0) {
            this.ctx.fillRect(gx + col * scale, y + row * scale, scale, scale);
          }
        }
      }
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
    const sRows = sprite.length;
    const sCols = sprite[0]?.length ?? TILE_SIZE;
    const outW = Math.max(1, Math.round(sCols * scaleX));
    const outH = Math.max(1, Math.round(sRows * scaleY));
    for (let dy = 0; dy < outH; dy++) {
      const srcR = Math.min(sRows - 1, Math.floor(dy / scaleY));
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
