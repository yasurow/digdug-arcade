import type { DirtLayerSpec, VegetableSpec } from './types';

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
export const COLOR_HARPOON_WIRE = '#FFFFFF';
export const COLOR_HARPOON_TIP = '#E40010';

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

// Pump harpoon & inflation constants (Section 4.2)
export const PUMP_MAX_LENGTH = 3 * TILE_SIZE; // 3 tiles = 48px
export const PUMP_EXTEND_SPEED = 288; // px/sec (4.8 px/frame -> reaches 48px in 10 frames)
export const ENEMY_DEFLATE_INTERVAL = 0.8; // ~0.8s per deflation step
export const ENEMY_POP_DURATION = 0.25; // brief pop frame duration before removal

// Enemy AI & Fygar fire constants (Section 4.3)
export const ENEMY_SPEED_NORMAL = 48; // px/sec inside dug tunnels
export const ENEMY_SPEED_ESCAPE = 56; // px/sec when last enemy escaping
export const ENEMY_SPEED_GHOST = 28; // low-speed direct ghost movement through dirt
export const ENEMY_GHOST_MIN_INTERVAL = 8.0; // 8-12s periodic ghost trigger
export const ENEMY_GHOST_MAX_INTERVAL = 12.0;
export const ENEMY_ANIM_FRAME_DURATION = 0.14;
export const FYGAR_FIRE_TRIGGER_TILES = 3; // within 3 tiles (48px) horizontally
export const FYGAR_FIRE_MAX_TILES = 3; // 2-3 tiles flame reach (up to 48px)
export const FYGAR_FIRE_PREP_DURATION = 1.5; // 1.5s blinking warning
export const FYGAR_FIRE_ACTIVE_DURATION = 0.8; // 0.8s active flame
export const FYGAR_FIRE_COOLDOWN = 4.0; // cooldown between flame attacks

// Enemy defeat base scores before layer multiplier (Section 4.5)
export const SCORE_BASE_POOKA = 200;
export const SCORE_BASE_FYGAR_VERTICAL = 200;
export const SCORE_BASE_FYGAR_HORIZONTAL = 400;

// Rock physics & multi-kill score constants (Section 4.4)
export const ROCK_WOBBLE_DURATION = 0.7; // 0.7s ±1px pre-fall vibration
export const ROCK_FALL_SPEED = 180; // 180 px/sec constant fall speed
export const ROCK_SHATTER_DURATION = 0.35;
export const ROCK_CRUSH_SCORES: readonly number[] = [0, 1000, 2500, 4000, 6000, 8000] as const;

// Vegetable target constants (Section 4.5)
export const VEGETABLE_TRIGGER_ROCK_COUNT = 2; // spawns when 2 rocks dropped in stage
export const VEGETABLE_DURATION = 10.0; // 10s active window
export const VEGETABLE_TABLE: readonly VegetableSpec[] = [
  { kind: 'CARROT', points: 400 }, // Round 1
  { kind: 'TURNIP', points: 600 }, // Round 2
  { kind: 'MUSHROOM', points: 800 }, // Round 3
  { kind: 'CUCUMBER', points: 1000 }, // Round 4
  { kind: 'EGGPLANT', points: 2000 }, // Round 5+
] as const;

export const SCORE_POPUP_DURATION = 1.0; // 1.0s floating yellow score popup

// Game loop, lives, 1UP extend & high score persistence constants (Section 4.5 & Phase 4)
export const INITIAL_LIVES = 3;
export const EXTEND_SCORE_THRESHOLDS: readonly number[] = [10000, 40000] as const;
export const HIGH_SCORE_STORAGE_KEY = 'digdug_arcade_high_score';
export const READY_PHASE_DURATION = 2.0; // matches ~2.0s start jingle
export const DYING_PHASE_DURATION = 1.1;
export const STAGE_CLEAR_PHASE_DURATION = 1.6;

// Tile excavation bitflags
export const DIG_MASK_NONE = 0x0000;
export const DIG_MASK_SUBCELLS = 0xffff;
export const DIG_OPEN_UP = 1 << 16;
export const DIG_OPEN_RIGHT = 1 << 17;
export const DIG_OPEN_DOWN = 1 << 18;
export const DIG_OPEN_LEFT = 1 << 19;
export const DIG_OPEN_ALL_DIRS =
  DIG_OPEN_UP | DIG_OPEN_RIGHT | DIG_OPEN_DOWN | DIG_OPEN_LEFT;
export const DIG_FULL_OPEN = DIG_MASK_SUBCELLS | DIG_OPEN_ALL_DIRS;
