import {
  PLAYABLE_MAX_Y,
  ROCK_CRUSH_SCORES,
  ROCK_FALL_SPEED,
  ROCK_SHATTER_DURATION,
  ROCK_WOBBLE_DURATION,
  SUB_TILE_SIZE,
  TILE_SIZE,
} from '../constants';
import type { GridCoord, RockState } from '../types';
import type { Enemy, TileBlocker } from './Enemy';
import type { Grid } from './Grid';
import type { Player, RectBlocker } from './Player';

export interface RockLandingEvent {
  readonly x: number;
  readonly y: number;
  readonly crushedCount: number;
  readonly awardedScore: number;
}

/**
 * Computes multi-kill score when a falling rock shatters (Section 4.4):
 * 1: 1000, 2: 2500, 3: 4000, 4: 6000, 5+: 8000
 */
export function getRockCrushScore(crushedCount: number): number {
  if (crushedCount <= 0) {
    return 0;
  }
  const maxIdx = ROCK_CRUSH_SCORES.length - 1;
  const idx = Math.min(crushedCount, maxIdx);
  return ROCK_CRUSH_SCORES[idx] ?? 0;
}

/**
 * Rock entity managing support check (y+1 tile dug), 0.7s ±1px warning vibration,
 * 180 px/sec constant-velocity fall, enemy/player crushing, and dirt-impact shattering.
 * Pure TypeScript class with zero DOM/Canvas/Audio dependencies.
 */
export class Rock implements TileBlocker, RectBlocker {
  public readonly col: number;
  public readonly row: number;
  public x: number;
  public y: number;
  public state: RockState = 'IDLE';
  public wobbleOffsetX = 0;
  public crushedEnemyCount = 0;

  private timer = 0;
  private readonly carriedEnemies: Enemy[] = [];

  public constructor(coord: GridCoord) {
    this.col = coord.col;
    this.row = coord.row;
    this.x = coord.col * TILE_SIZE;
    this.y = coord.row * TILE_SIZE;
  }

  public isActive(): boolean {
    return this.state !== 'DONE';
  }

  public isBlockingTile(col: number, row: number): boolean {
    return (
      (this.state === 'IDLE' || this.state === 'WOBBLING') &&
      col === this.col &&
      row === this.row
    );
  }

  public isBlockingRect(rx: number, ry: number, rw: number, rh: number): boolean {
    if (this.state !== 'IDLE' && this.state !== 'WOBBLING') {
      return false;
    }
    return (
      rx < this.x + TILE_SIZE &&
      rx + rw > this.x &&
      ry < this.y + TILE_SIZE &&
      ry + rh > this.y
    );
  }

  /**
   * Advances rock lifecycle by dt seconds.
   * @returns RockLandingEvent at the exact instant the falling rock impacts & begins shattering.
   */
  public update(
    dt: number,
    grid: Grid,
    enemies: readonly Enemy[],
    player?: Player,
  ): RockLandingEvent | null {
    if (dt <= 0 || this.state === 'DONE') {
      return null;
    }

    if (this.state === 'IDLE') {
      const belowRow = this.row + 1;
      if (belowRow < grid.rows && grid.isFullyDug(this.col, belowRow)) {
        this.state = 'WOBBLING';
        this.timer = ROCK_WOBBLE_DURATION;
        this.wobbleOffsetX = -1;
      }
      return null;
    }

    if (this.state === 'WOBBLING') {
      this.timer -= dt;
      const elapsed = ROCK_WOBBLE_DURATION - Math.max(0, this.timer);
      this.wobbleOffsetX = Math.floor(elapsed * 30) % 2 === 0 ? -1 : 1;

      if (this.timer <= 0) {
        this.wobbleOffsetX = 0;
        this.state = 'FALLING';
        // Carve vacated rock cavity and connect downward shaft
        grid.carveTunnelSegment({
          startCol: this.col,
          startRow: this.row,
          endCol: this.col,
          endRow: Math.min(grid.rows - 1, this.row + 1),
        });
      }
      return null;
    }

    if (this.state === 'FALLING') {
      const totalFall = ROCK_FALL_SPEED * dt;
      let remaining = totalFall;

      while (remaining > 1e-6) {
        const step = Math.min(1.0, remaining);
        const candidateY = this.y + step;

        const hitBottom = candidateY >= PLAYABLE_MAX_Y;
        const hitDirt =
          !hitBottom &&
          grid.hasDirtInRect(this.x + 2, candidateY + TILE_SIZE - 0.5, TILE_SIZE - 4, 1);

        if (hitBottom || hitDirt) {
          this.y = hitBottom
            ? PLAYABLE_MAX_Y
            : Math.floor(candidateY / SUB_TILE_SIZE) * SUB_TILE_SIZE;
          this.syncCarriedEnemies();
          this.checkCrushCollisions(enemies, player);

          this.state = 'SHATTERING';
          this.timer = ROCK_SHATTER_DURATION;
          return {
            x: this.x,
            y: this.y,
            crushedCount: this.crushedEnemyCount,
            awardedScore: getRockCrushScore(this.crushedEnemyCount),
          };
        }

        this.y = candidateY;
        grid.digRect(this.x, this.y, TILE_SIZE, TILE_SIZE);
        this.syncCarriedEnemies();
        this.checkCrushCollisions(enemies, player);
        remaining -= step;
      }

      return null;
    }

    if (this.state === 'SHATTERING') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'DONE';
      }
    }

    return null;
  }

  private checkCrushCollisions(enemies: readonly Enemy[], player?: Player): void {
    for (const enemy of enemies) {
      if (!enemy.isCrushable()) {
        continue;
      }
      if (
        Math.abs(enemy.x - this.x) < TILE_SIZE - 3 &&
        Math.abs(enemy.y - this.y) < TILE_SIZE - 3
      ) {
        enemy.crush();
        this.crushedEnemyCount++;
        this.carriedEnemies.push(enemy);
        enemy.y = this.y;
      }
    }

    if (
      player !== undefined &&
      !player.isDead &&
      Math.abs(player.x - this.x) < TILE_SIZE - 4 &&
      Math.abs(player.y - this.y) < TILE_SIZE - 4
    ) {
      player.kill('CRUSHED');
    }
  }

  private syncCarriedEnemies(): void {
    for (const enemy of this.carriedEnemies) {
      enemy.y = this.y;
    }
  }
}
