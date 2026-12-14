import { TILE_SIZE } from '../constants';
import type { StageDefinition } from '../types';
import { Enemy } from './Enemy';
import type { Grid } from './Grid';
import { Player } from './Player';
import { Rock } from './Rock';

/**
 * Round 1 initial map definition modeled after classic arcade Dig Dug:
 * vertical entrance shaft from surface to center chamber, 4 underground pockets,
 * 3 Pookas + 1 Fygar, and 3 intact rocks resting on solid dirt.
 */
export const STAGE_1: StageDefinition = {
  round: 1,
  playerStart: { col: 7, row: 9 },
  initialTunnels: [
    // Center entrance shaft from surface (row 2) down to row 9
    { startCol: 7, startRow: 2, endCol: 7, endRow: 9 },
    // Player starting horizontal chamber
    { startCol: 6, startRow: 9, endCol: 8, endRow: 9 },
    // Upper-left pocket
    { startCol: 2, startRow: 5, endCol: 4, endRow: 5 },
    // Upper-right vertical pocket
    { startCol: 10, startRow: 4, endCol: 10, endRow: 7 },
    // Lower-left vertical pocket
    { startCol: 3, startRow: 12, endCol: 3, endRow: 15 },
    // Lower-right horizontal pocket
    { startCol: 9, startRow: 14, endCol: 11, endRow: 14 },
  ],
  enemies: [
    { type: 'POOKA', col: 3, row: 5, initialDirection: 'RIGHT' },
    { type: 'POOKA', col: 10, row: 5, initialDirection: 'DOWN' },
    { type: 'POOKA', col: 3, row: 13, initialDirection: 'UP' },
    { type: 'FYGAR', col: 10, row: 14, initialDirection: 'LEFT' },
  ],
  rocks: [
    { col: 3, row: 3 },
    { col: 11, row: 7 },
    { col: 5, row: 10 },
  ],
};

export function getStageDefinition(round: number): StageDefinition {
  if (round <= 1) {
    return STAGE_1;
  }

  const extraEnemies =
    round >= 3
      ? [
          ...STAGE_1.enemies,
          { type: 'FYGAR' as const, col: 2, row: 5, initialDirection: 'RIGHT' as const },
          { type: 'POOKA' as const, col: 10, row: 7, initialDirection: 'UP' as const },
        ]
      : [
          ...STAGE_1.enemies,
          { type: 'FYGAR' as const, col: 10, row: 7, initialDirection: 'UP' as const },
        ];

  return {
    round,
    playerStart: STAGE_1.playerStart,
    initialTunnels: STAGE_1.initialTunnels,
    enemies: extraEnemies,
    rocks: STAGE_1.rocks,
  };
}

export function initializeStage(grid: Grid, stage: StageDefinition = STAGE_1): Player {
  grid.reset();
  for (const segment of stage.initialTunnels) {
    grid.carveTunnelSegment(segment);
  }
  const player = new Player(stage.playerStart);
  grid.digRect(player.x, player.y, TILE_SIZE, TILE_SIZE);
  return player;
}

export function spawnStageEntities(stage: StageDefinition): {
  enemies: Enemy[];
  rocks: Rock[];
} {
  const enemies = stage.enemies.map((spec, idx) => new Enemy(idx + 1, spec));
  const rocks = stage.rocks.map((coord) => new Rock(coord));
  return { enemies, rocks };
}
