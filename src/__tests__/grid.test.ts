import { describe, expect, it } from 'vitest';

import {
  COLOR_HUD_BG,
  COLOR_SKY,
  DIG_MASK_NONE,
  DIG_MASK_SUBCELLS,
  FIXED_TIMESTEP,
  GRID_COLS,
  GRID_ROWS,
  PLAYABLE_MIN_Y,
  PLAYER_SPEED_DIGGING,
  PLAYER_SPEED_NORMAL,
  TILE_SIZE,
} from '../constants';
import { Grid } from '../game/Grid';
import { initializeStage, STAGE_1 } from '../game/stages';
import {
  getPlayerSprite,
  PLAYER_DIG_RIGHT_1,
  PLAYER_DIG_RIGHT_2,
  PLAYER_WALK_RIGHT_1,
  PLAYER_WALK_RIGHT_2,
  SPRITE_PALETTE,
  STAGE_FLOWER_SPRITE,
} from '../render/sprites';

describe('Phase 1: Grid & Strata Specification', () => {
  it('initializes a 14x18 grid with open HUD/Sky rows and intact underground dirt', () => {
    const grid = new Grid();
    expect(grid.cols).toBe(14);
    expect(grid.rows).toBe(18);
    expect(GRID_COLS * TILE_SIZE).toBe(224);
    expect(GRID_ROWS * TILE_SIZE).toBe(288);

    // Rows 0..2 are open space
    for (let row = 0; row <= 2; row++) {
      for (let col = 0; col < grid.cols; col++) {
        expect(grid.isFullyDug(col, row)).toBe(true);
      }
    }

    // Rows 3..17 are completely undug dirt initially
    for (let row = 3; row < grid.rows; row++) {
      for (let col = 0; col < grid.cols; col++) {
        expect(grid.getSubCellMask(col, row)).toBe(DIG_MASK_NONE);
        expect(grid.isFullyDug(col, row)).toBe(false);
      }
    }
  });

  it('returns exact colors and score multipliers for HUD, Sky, and 4 dirt strata', () => {
    const grid = new Grid();

    expect(grid.getRegionType(0)).toBe('HUD');
    expect(grid.getLayerColor(0)).toBe(COLOR_HUD_BG);
    expect(grid.getLayerColor(2)).toBe(COLOR_SKY);

    // Layer 1: Rows 3..6 (#E8B848, 1.0x)
    expect(grid.getLayerColor(3)).toBe('#E8B848');
    expect(grid.getLayerColor(6)).toBe('#E8B848');
    expect(grid.getScoreMultiplier(5)).toBe(1.0);

    // Layer 2: Rows 7..10 (#D87828, 1.5x)
    expect(grid.getLayerColor(7)).toBe('#D87828');
    expect(grid.getLayerColor(10)).toBe('#D87828');
    expect(grid.getScoreMultiplier(8)).toBe(1.5);

    // Layer 3: Rows 11..14 (#B84018, 2.0x)
    expect(grid.getLayerColor(11)).toBe('#B84018');
    expect(grid.getLayerColor(14)).toBe('#B84018');
    expect(grid.getScoreMultiplier(12)).toBe(2.0);

    // Layer 4: Rows 15..17 (#882010, 2.5x)
    expect(grid.getLayerColor(15)).toBe('#882010');
    expect(grid.getLayerColor(17)).toBe('#882010');
    expect(grid.getScoreMultiplier(16)).toBe(2.5);
  });

  it('progressively updates 16-bit sub-cell bitflags and directional openings when digging', () => {
    const grid = new Grid();

    // Dig left half (8px = 2 sub-columns) of tile (5, 8)
    const changed = grid.digRect(5 * TILE_SIZE, 8 * TILE_SIZE, 8, TILE_SIZE);
    expect(changed).toBe(true);
    expect(grid.isPartiallyDug(5, 8)).toBe(true);
    expect(grid.isFullyDug(5, 8)).toBe(false);

    // Dig remaining right half of tile (5, 8)
    const changedRest = grid.digRect(5 * TILE_SIZE + 8, 8 * TILE_SIZE, 8, TILE_SIZE);
    expect(changedRest).toBe(true);
    expect(grid.getSubCellMask(5, 8)).toBe(DIG_MASK_SUBCELLS);
    expect(grid.isFullyDug(5, 8)).toBe(true);

    // Spanning across (5, 8) and (6, 8) links directional tunnel flags
    grid.digRect(5 * TILE_SIZE + 4, 8 * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    expect(grid.hasDirectionalOpening(5, 8, 'RIGHT')).toBe(true);
    expect(grid.hasDirectionalOpening(6, 8, 'LEFT')).toBe(true);
  });
});

describe('Phase 1: Player Movement, Digging Slowdown & Corner Snap', () => {
  it('moves at normal speed (60 px/sec = 1.0 px/frame) inside dug tunnels', () => {
    const grid = new Grid();
    const player = initializeStage(grid, STAGE_1);
    // Stage 1 pre-carves horizontal chamber cols 6..8 at row 9; player starts at col 7, row 9
    const startX = player.x;
    player.update(FIXED_TIMESTEP, { moveDirection: 'LEFT' }, grid);

    expect(player.x).toBeCloseTo(startX - PLAYER_SPEED_NORMAL * FIXED_TIMESTEP, 5);
    expect(player.isMoving).toBe(true);
    expect(player.isDigging).toBe(false);
  });

  it('slows down to digging speed (51 px/sec = 0.85 px/frame) continuously through undug dirt', () => {
    const grid = new Grid();
    const player = initializeStage(grid, STAGE_1);

    // Move player to right edge of pre-carved chamber (col 8, row 9); col 9 is undug dirt
    player.x = 8 * TILE_SIZE;
    player.y = 9 * TILE_SIZE;
    expect(grid.isFullyDug(9, 9)).toBe(false);

    // Advance 10 frames into col 9 dirt; every frame should move at 0.85 px/frame
    for (let i = 0; i < 10; i++) {
      const prevX = player.x;
      player.update(FIXED_TIMESTEP, { moveDirection: 'RIGHT' }, grid);
      expect(player.x - prevX).toBeCloseTo(PLAYER_SPEED_DIGGING * FIXED_TIMESTEP, 5);
      expect(player.isDigging).toBe(true);
    }

    // Continue digging until reaching col 9 alignment
    for (let i = 0; i < 12; i++) {
      player.update(FIXED_TIMESTEP, { moveDirection: 'RIGHT' }, grid);
    }
    expect(grid.isFullyDug(9, 9)).toBe(true);
  });

  it('auto-snaps orthogonal turn immediately when within ±4px of grid center line', () => {
    const grid = new Grid();
    const player = initializeStage(grid, STAGE_1);

    // Offset +3px from col 7 center line (within ±4px threshold)
    player.x = 7 * TILE_SIZE + 3;
    player.y = 9 * TILE_SIZE;
    player.direction = 'RIGHT';

    player.update(FIXED_TIMESTEP, { moveDirection: 'UP' }, grid);

    // Should snap X to exact col 7 (112px) and move UP along shaft
    expect(player.x).toBe(7 * TILE_SIZE);
    expect(player.direction).toBe('UP');
    expect(player.y).toBeLessThan(9 * TILE_SIZE);
  });

  it('does not snap prematurely when outside ±4px of grid center line', () => {
    const grid = new Grid();
    const player = initializeStage(grid, STAGE_1);

    // Offset +6px from col 6 (i.e. -10px from col 7, outside ±4px threshold)
    player.x = 6 * TILE_SIZE + 6;
    player.y = 9 * TILE_SIZE;
    player.direction = 'RIGHT';

    player.update(FIXED_TIMESTEP, { moveDirection: 'UP' }, grid);

    // Should slide horizontally toward col 7 rather than snapping back to col 6
    expect(player.x).toBeGreaterThan(6 * TILE_SIZE + 6);
    expect(player.y).toBe(9 * TILE_SIZE);
  });

  it('prevents player from entering top HUD rows (rows 0..1)', () => {
    const grid = new Grid();
    const player = initializeStage(grid, STAGE_1);

    player.x = 7 * TILE_SIZE;
    player.y = PLAYABLE_MIN_Y; // Row 2 surface (y = 32)

    player.update(FIXED_TIMESTEP, { moveDirection: 'UP' }, grid);
    expect(player.y).toBe(PLAYABLE_MIN_Y);
  });
});

describe('Phase 1: Procedural 16x16 Sprites Integrity', () => {
  it('defines valid 16x16 matrices and palette indices for all player directions and frames', () => {
    const baseSprites = [
      PLAYER_WALK_RIGHT_1,
      PLAYER_WALK_RIGHT_2,
      PLAYER_DIG_RIGHT_1,
      PLAYER_DIG_RIGHT_2,
      STAGE_FLOWER_SPRITE,
    ];

    for (const sprite of baseSprites) {
      expect(sprite.length).toBe(16);
      for (const row of sprite) {
        expect(row.length).toBe(16);
        for (const pixel of row) {
          expect(pixel).toBeGreaterThanOrEqual(0);
          expect(pixel).toBeLessThan(SPRITE_PALETTE.length);
        }
      }
    }

    for (const dir of ['UP', 'DOWN', 'LEFT', 'RIGHT'] as const) {
      const oriented = getPlayerSprite(dir, true, 1);
      expect(oriented.length).toBe(16);
      expect(oriented[0]?.length).toBe(16);
    }
  });
});
