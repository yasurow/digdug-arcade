import type { DirtLayerSpec } from './types';

export const TILE_SIZE = 16;
export const SUB_TILE_DIVISIONS = 4;
export const SUB_TILE_SIZE = TILE_SIZE / SUB_TILE_DIVISIONS; // 4px

export const GRID_COLS = 14;
export const GRID_ROWS = 18;

export const CANVAS_WIDTH = GRID_COLS * TILE_SIZE; // 224px
export const CANVAS_HEIGHT = GRID_ROWS * TILE_SIZE; // 288px

export const FIXED_TIMESTEP = 1 / 60;
export const MAX_FRAME_DELTA = 0.1;

// Vertical region boundaries (0-indexed rows)
export const HUD_START_ROW = 0;
export const HUD_END_ROW = 1;
export const SKY_ROW = 2;
export const DIRT_START_ROW = 3;
export const DIRT_END_ROW = 17;

// Playable area bounds (top-left of 16x16 entity)
export const PLAYABLE_MIN_X = 0;
export const PLAYABLE_MAX_X = (GRID_COLS - 1) * TILE_SIZE; // 208px
export const PLAYABLE_MIN_Y = SKY_ROW * TILE_SIZE; // 32px (Row 2 surface)
export const PLAYABLE_MAX_Y = (GRID_ROWS - 1) * TILE_SIZE; // 272px (Row 17 bottom)

// Colors
export const COLOR_HUD_BG = '#000000';
export const COLOR_TUNNEL_BG = '#000000';
export const COLOR_SKY = '#4040FF';
export const COLOR_TEXT_WHITE = '#FFFFFF';
export const COLOR_TEXT_RED = '#E40010';
export const COLOR_TEXT_YELLOW = '#F8B800';

export const DIRT_LAYERS: readonly DirtLayerSpec[] = [
  {
    region: 'DIRT_LAYER_1',
    startRow: 3,
    endRow: 6,
    color: '#E8B848',
    speckleColor: '#C49228',
    scoreMultiplier: 1.0,
  },
  {
    region: 'DIRT_LAYER_2',
    startRow: 7,
    endRow: 10,
    color: '#D87828',
    speckleColor: '#A85414',
    scoreMultiplier: 1.5,
  },
  {
    region: 'DIRT_LAYER_3',
    startRow: 11,
    endRow: 14,
    color: '#B84018',
    speckleColor: '#86280A',
    scoreMultiplier: 2.0,
  },
  {
    region: 'DIRT_LAYER_4',
    startRow: 15,
    endRow: 17,
    color: '#882010',
    speckleColor: '#5C1206',
    scoreMultiplier: 2.5,
  },
] as const;

// Player physics constants (Section 4.2)
export const PLAYER_SPEED_NORMAL = 60; // 60 px/sec (1.0 px/frame @ 60fps)
export const PLAYER_SPEED_DIGGING = 51; // 51 px/sec (0.85 px/frame @ 60fps)
export const CORNER_SNAP_THRESHOLD = 4; // ±4px grid center line auto-snap
export const PLAYER_ANIM_FRAME_DURATION = 0.1; // seconds per animation toggle

// Tile excavation bitflags
// Bits 0..15 represent the 4x4 sub-cells (4x4px each) inside a 16x16 tile (1 = dug, 0 = dirt)
export const DIG_MASK_NONE = 0x0000;
export const DIG_MASK_SUBCELLS = 0xffff;
// Bits 16..19 represent directional tunnel openings on tile edges
export const DIG_OPEN_UP = 1 << 16;
export const DIG_OPEN_RIGHT = 1 << 17;
export const DIG_OPEN_DOWN = 1 << 18;
export const DIG_OPEN_LEFT = 1 << 19;
export const DIG_OPEN_ALL_DIRS =
  DIG_OPEN_UP | DIG_OPEN_RIGHT | DIG_OPEN_DOWN | DIG_OPEN_LEFT;
export const DIG_FULL_OPEN = DIG_MASK_SUBCELLS | DIG_OPEN_ALL_DIRS;
