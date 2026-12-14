import type { Direction, SpriteMatrix } from '../types';

/**
 * Color palette index table for 16x16 procedural pixel art sprites.
 * Index 0 is transparent.
 */
export const SPRITE_PALETTE: readonly (string | null)[] = [
  null, // 0: Transparent
  '#FFFFFF', // 1: White (suit, helmet, petals)
  '#2038EC', // 2: Arcade Blue (visor, boots, gloves, stripes)
  '#E40010', // 3: Arcade Red (drill/pump accent, flower center)
  '#F8B800', // 4: Arcade Yellow/Gold (highlights, flower stamen)
  '#00B800', // 5: Arcade Green (stem, leaves)
  '#F89868', // 6: Skin / Peach (face)
  '#000000', // 7: Black (eyes, visor shadow)
  '#B8B8B8', // 8: Silver / Steel (drill bit, nozzle)
  '#784818', // 9: Brown (shading)
] as const;

/**
 * Dig Dug walking right - Frame 1 (stride open)
 */
export const PLAYER_WALK_RIGHT_1: SpriteMatrix = [
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 1, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 6, 6, 7, 6, 6, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 6, 6, 6, 6, 6, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 2, 1, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0],
  [0, 0, 1, 2, 2, 1, 1, 1, 2, 2, 2, 3, 8, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 3, 3, 8, 8, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0],
  [0, 0, 1, 2, 2, 0, 0, 0, 0, 2, 2, 1, 0, 0, 0, 0],
  [0, 0, 2, 2, 2, 0, 0, 0, 0, 2, 2, 2, 2, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/**
 * Dig Dug walking right - Frame 2 (stride closed)
 */
export const PLAYER_WALK_RIGHT_2: SpriteMatrix = [
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 1, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 6, 6, 7, 6, 6, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 6, 6, 6, 6, 6, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 2, 2, 1, 1, 2, 2, 2, 3, 8, 0, 0, 0],
  [0, 0, 0, 0, 1, 2, 1, 1, 1, 2, 3, 3, 8, 8, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/**
 * Dig Dug digging right - Frame 1 (drill retracted)
 */
export const PLAYER_DIG_RIGHT_1: SpriteMatrix = [
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0],
  [0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 1, 0, 0, 0, 0, 0],
  [0, 0, 1, 1, 2, 6, 6, 7, 6, 6, 0, 0, 0, 0, 0, 0],
  [0, 0, 1, 1, 2, 6, 6, 6, 6, 6, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 0, 0, 0, 0],
  [0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 8, 8, 0, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 2, 3, 3, 8, 8, 8, 8, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 3, 3, 8, 8, 0, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 2, 0, 0, 0, 0, 2, 2, 1, 0, 0, 0, 0, 0],
  [0, 2, 2, 2, 0, 0, 0, 0, 2, 2, 2, 2, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/**
 * Dig Dug digging right - Frame 2 (drill extended)
 */
export const PLAYER_DIG_RIGHT_2: SpriteMatrix = [
  [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 2, 2, 1, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 2, 2, 2, 2, 2, 1, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 6, 6, 7, 6, 6, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 6, 6, 6, 6, 6, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 1, 2, 2, 1, 1, 2, 2, 3, 3, 0, 0, 0],
  [0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 8, 8, 8, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 3, 3, 8, 8, 8, 8],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 3, 8, 8, 8, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 2, 2, 0, 2, 2, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 2, 2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
];

/**
 * Surface round indicator flower (16x16)
 */
export const STAGE_FLOWER_SPRITE: SpriteMatrix = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 3, 3, 1, 1, 1, 1, 3, 3, 0, 0, 0, 0],
  [0, 0, 0, 0, 3, 1, 1, 4, 4, 1, 1, 3, 0, 0, 0, 0],
  [0, 0, 0, 0, 3, 1, 4, 4, 4, 4, 1, 3, 0, 0, 0, 0],
  [0, 0, 0, 0, 3, 1, 1, 4, 4, 1, 1, 3, 0, 0, 0, 0],
  [0, 0, 0, 0, 3, 3, 1, 1, 1, 1, 3, 3, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 5, 5, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 5, 5, 0, 5, 5, 0, 5, 5, 0, 0, 0, 0],
  [0, 0, 0, 0, 5, 5, 5, 5, 5, 5, 5, 5, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 5, 5, 5, 5, 5, 5, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 5, 5, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 5, 5, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 5, 5, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 0, 0, 0, 0, 0, 0],
];

export function flipSpriteHorizontal(sprite: SpriteMatrix): SpriteMatrix {
  return sprite.map((row) => [...row].reverse());
}

export function rotateSprite90CW(sprite: SpriteMatrix): SpriteMatrix {
  const size = sprite.length;
  const result: number[][] = [];
  for (let r = 0; r < size; r++) {
    const newRow: number[] = [];
    for (let c = 0; c < size; c++) {
      newRow.push(sprite[size - 1 - c]?.[r] ?? 0);
    }
    result.push(newRow);
  }
  return result;
}

export function rotateSprite90CCW(sprite: SpriteMatrix): SpriteMatrix {
  const size = sprite.length;
  const result: number[][] = [];
  for (let r = 0; r < size; r++) {
    const newRow: number[] = [];
    for (let c = 0; c < size; c++) {
      newRow.push(sprite[c]?.[size - 1 - r] ?? 0);
    }
    result.push(newRow);
  }
  return result;
}

type DirectionalSpriteCache = Record<Direction, SpriteMatrix>;

function buildDirectionalCache(rightSprite: SpriteMatrix): DirectionalSpriteCache {
  return {
    RIGHT: rightSprite,
    LEFT: flipSpriteHorizontal(rightSprite),
    DOWN: rotateSprite90CW(rightSprite),
    UP: rotateSprite90CCW(rightSprite),
  };
}

const WALK_CACHE_1 = buildDirectionalCache(PLAYER_WALK_RIGHT_1);
const WALK_CACHE_2 = buildDirectionalCache(PLAYER_WALK_RIGHT_2);
const DIG_CACHE_1 = buildDirectionalCache(PLAYER_DIG_RIGHT_1);
const DIG_CACHE_2 = buildDirectionalCache(PLAYER_DIG_RIGHT_2);

export function getPlayerSprite(
  direction: Direction,
  isDigging: boolean,
  animFrame: 0 | 1,
): SpriteMatrix {
  if (isDigging) {
    return animFrame === 0 ? DIG_CACHE_1[direction] : DIG_CACHE_2[direction];
  }
  return animFrame === 0 ? WALK_CACHE_1[direction] : WALK_CACHE_2[direction];
}

/**
 * 8x8 Arcade bitmap font glyphs (each entry is 8 rows of 8-bit MSB-left bitmasks).
 */
export const BITMAP_FONT_8X8: Readonly<Record<string, readonly number[]>> = {
  ' ': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  '-': [0x00, 0x00, 0x00, 0x7e, 0x7e, 0x00, 0x00, 0x00],
  '0': [0x3c, 0x66, 0x6e, 0x76, 0x66, 0x66, 0x3c, 0x00],
  '1': [0x18, 0x38, 0x18, 0x18, 0x18, 0x18, 0x7e, 0x00],
  '2': [0x3c, 0x66, 0x06, 0x1c, 0x30, 0x60, 0x7e, 0x00],
  '3': [0x3c, 0x66, 0x06, 0x1c, 0x06, 0x66, 0x3c, 0x00],
  '4': [0x0c, 0x1c, 0x3c, 0x6c, 0x7e, 0x0c, 0x0c, 0x00],
  '5': [0x7e, 0x60, 0x7c, 0x06, 0x06, 0x66, 0x3c, 0x00],
  '6': [0x1c, 0x30, 0x60, 0x7c, 0x66, 0x66, 0x3c, 0x00],
  '7': [0x7e, 0x66, 0x0c, 0x18, 0x18, 0x18, 0x18, 0x00],
  '8': [0x3c, 0x66, 0x66, 0x3c, 0x66, 0x66, 0x3c, 0x00],
  '9': [0x3c, 0x66, 0x66, 0x3e, 0x06, 0x0c, 0x38, 0x00],
  A: [0x18, 0x3c, 0x66, 0x66, 0x7e, 0x66, 0x66, 0x00],
  C: [0x3c, 0x66, 0x60, 0x60, 0x60, 0x66, 0x3c, 0x00],
  D: [0x78, 0x6c, 0x66, 0x66, 0x66, 0x6c, 0x78, 0x00],
  E: [0x7e, 0x60, 0x60, 0x7c, 0x60, 0x60, 0x7e, 0x00],
  G: [0x3c, 0x66, 0x60, 0x6e, 0x66, 0x66, 0x3e, 0x00],
  H: [0x66, 0x66, 0x66, 0x7e, 0x66, 0x66, 0x66, 0x00],
  I: [0x3c, 0x18, 0x18, 0x18, 0x18, 0x18, 0x3c, 0x00],
  N: [0x66, 0x76, 0x7e, 0x7e, 0x6e, 0x66, 0x66, 0x00],
  O: [0x3c, 0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x00],
  P: [0x7c, 0x66, 0x66, 0x7c, 0x60, 0x60, 0x60, 0x00],
  R: [0x7c, 0x66, 0x66, 0x7c, 0x6c, 0x66, 0x66, 0x00],
  S: [0x3c, 0x66, 0x60, 0x3c, 0x06, 0x66, 0x3c, 0x00],
  U: [0x66, 0x66, 0x66, 0x66, 0x66, 0x66, 0x3c, 0x00],
} as const;
