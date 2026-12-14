import { TILE_SIZE } from '../constants';
import type { StageDefinition } from '../types';
import type { Grid } from './Grid';
import { Player } from './Player';

/**
 * Round 1 initial map definition modeled after classic arcade Dig Dug:
 * vertical entrance shaft from surface to center chamber plus 4 underground pockets.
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
};

export function initializeStage(grid: Grid, stage: StageDefinition = STAGE_1): Player {
  grid.reset();
  for (const segment of stage.initialTunnels) {
    grid.carveTunnelSegment(segment);
  }
  const player = new Player(stage.playerStart);
  grid.digRect(player.x, player.y, TILE_SIZE, TILE_SIZE);
  return player;
}
