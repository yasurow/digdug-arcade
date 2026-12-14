import {
  TILE_SIZE,
  VEGETABLE_DURATION,
  VEGETABLE_TABLE,
  VEGETABLE_TRIGGER_ROCK_COUNT,
} from '../constants';
import type { GridCoord, VegetableSpec } from '../types';
import type { Player } from './Player';

export function getVegetableSpecForRound(round: number): VegetableSpec {
  const clampedIdx = Math.max(0, Math.min(VEGETABLE_TABLE.length - 1, round - 1));
  return VEGETABLE_TABLE[clampedIdx] ?? { kind: 'CARROT', points: 400 };
}

/**
 * Manages stage vegetable bonus target spawning (after 2 rocks dropped in a stage),
 * 10-second expiration timer, and player collection detection (Section 4.5).
 * Pure TypeScript class with zero DOM/Canvas/Audio dependencies.
 */
export class Vegetable {
  public active = false;
  public x = 0;
  public y = 0;
  public spec: VegetableSpec = getVegetableSpecForRound(1);
  public remainingTime = 0;
  public rocksDroppedCount = 0;
  public hasSpawnedThisStage = false;

  public resetForStage(round: number): void {
    this.active = false;
    this.spec = getVegetableSpecForRound(round);
    this.remainingTime = 0;
    this.rocksDroppedCount = 0;
    this.hasSpawnedThisStage = false;
  }

  /**
   * Notifies the vegetable tracker that a rock has finished dropping in the current stage.
   * Spawns the vegetable at spawnCoord once 2 rocks have dropped.
   * @returns true if this drop caused the vegetable to appear.
   */
  public notifyRockDropped(round: number, spawnCoord: GridCoord): boolean {
    this.rocksDroppedCount++;
    if (!this.hasSpawnedThisStage && this.rocksDroppedCount >= VEGETABLE_TRIGGER_ROCK_COUNT) {
      this.hasSpawnedThisStage = true;
      this.active = true;
      this.spec = getVegetableSpecForRound(round);
      this.x = spawnCoord.col * TILE_SIZE;
      this.y = spawnCoord.row * TILE_SIZE;
      this.remainingTime = VEGETABLE_DURATION;
      return true;
    }
    return false;
  }

  /**
   * Updates timer and checks player pickup collision.
   * @returns awarded points (> 0) if collected on this frame, otherwise 0.
   */
  public update(dt: number, player: Player): number {
    if (!this.active || dt <= 0) {
      return 0;
    }

    if (
      !player.isDead &&
      Math.abs(player.x - this.x) < TILE_SIZE - 4 &&
      Math.abs(player.y - this.y) < TILE_SIZE - 4
    ) {
      this.active = false;
      this.remainingTime = 0;
      return this.spec.points;
    }

    this.remainingTime -= dt;
    if (this.remainingTime <= 0) {
      this.active = false;
      this.remainingTime = 0;
    }

    return 0;
  }
}
