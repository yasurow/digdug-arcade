import {
  ENEMY_ANIM_FRAME_DURATION,
  ENEMY_DEFLATE_INTERVAL,
  ENEMY_GHOST_MAX_INTERVAL,
  ENEMY_GHOST_MIN_INTERVAL,
  ENEMY_POP_DURATION,
  ENEMY_SPEED_ESCAPE,
  ENEMY_SPEED_GHOST,
  ENEMY_SPEED_NORMAL,
  FYGAR_FIRE_ACTIVE_DURATION,
  FYGAR_FIRE_COOLDOWN,
  FYGAR_FIRE_MAX_TILES,
  FYGAR_FIRE_PREP_DURATION,
  FYGAR_FIRE_TRIGGER_TILES,
  GRID_COLS,
  PLAYABLE_MAX_X,
  PLAYABLE_MAX_Y,
  PLAYABLE_MIN_X,
  PLAYABLE_MIN_Y,
  SCORE_BASE_FYGAR_HORIZONTAL,
  SCORE_BASE_FYGAR_VERTICAL,
  SCORE_BASE_POOKA,
  SKY_ROW,
  TILE_SIZE,
} from '../constants';
import type {
  Direction,
  EnemyBehaviorState,
  EnemySpawnSpec,
  EnemyType,
  GridCoord,
  InflationStage,
} from '../types';
import type { Grid } from './Grid';

export interface TileBlocker {
  isBlockingTile(col: number, row: number): boolean;
}

const ALL_DIRECTIONS: readonly Direction[] = ['UP', 'LEFT', 'DOWN', 'RIGHT'];

function oppositeDirection(dir: Direction): Direction {
  switch (dir) {
    case 'UP':
      return 'DOWN';
    case 'DOWN':
      return 'UP';
    case 'LEFT':
      return 'RIGHT';
    case 'RIGHT':
      return 'LEFT';
  }
}

function stepCoord(col: number, row: number, dir: Direction): GridCoord {
  switch (dir) {
    case 'UP':
      return { col, row: row - 1 };
    case 'DOWN':
      return { col, row: row + 1 };
    case 'LEFT':
      return { col: col - 1, row };
    case 'RIGHT':
      return { col: col + 1, row };
  }
}

export function calculateEnemyPopScore(
  type: EnemyType,
  row: number,
  pumpDirection: Direction,
  grid: Grid,
): number {
  const isHorizontal = pumpDirection === 'LEFT' || pumpDirection === 'RIGHT';
  const baseScore =
    type === 'POOKA'
      ? SCORE_BASE_POOKA
      : isHorizontal
        ? SCORE_BASE_FYGAR_HORIZONTAL
        : SCORE_BASE_FYGAR_VERTICAL;

  const rawMultiplier = grid.getScoreMultiplier(row);
  const multiplier = rawMultiplier > 0 ? rawMultiplier : 1.0;
  return Math.round(baseScore * multiplier);
}

/**
 * Enemy entity implementing Pooka & Fygar tunnel chasing, periodic ghost mode,
 * last-enemy surface escape, Fygar 1.5s blink + 0.8s fire breath, and 4-stage inflation.
 * Pure TypeScript class with zero DOM/Canvas/Audio dependencies.
 */
export class Enemy {
  public readonly id: number;
  public readonly type: EnemyType;
  public x: number;
  public y: number;
  public direction: Direction;
  public facingHorizontal: 'LEFT' | 'RIGHT';
  public state: EnemyBehaviorState = 'CHASE';
  public inflationStage: InflationStage = 0;
  public isEscaping = false;
  public animFrame: 0 | 1 = 0;
  public lastPumpDirection: Direction = 'RIGHT';

  private deflateTimer = 0;
  private popTimer = 0;
  private ghostCooldown: number;
  private ghostElapsed = 0;
  private ghostHasEnteredDirt = false;
  private ghostOriginCol = 0;
  private ghostOriginRow = 0;
  private fireTimer = 0;
  private fireCooldown = 1.5;
  private animTimer = 0;

  public constructor(id: number, spec: EnemySpawnSpec, initialGhostInterval?: number) {
    this.id = id;
    this.type = spec.type;
    this.x = spec.col * TILE_SIZE;
    this.y = spec.row * TILE_SIZE;
    this.direction = spec.initialDirection;
    this.facingHorizontal = spec.initialDirection === 'LEFT' ? 'LEFT' : 'RIGHT';
    this.ghostCooldown = initialGhostInterval ?? this.computeNextGhostInterval(id);
  }

  public isAlive(): boolean {
    return (
      this.state !== 'POPPED' &&
      this.state !== 'CRUSHED' &&
      this.state !== 'ESCAPED'
    );
  }

  public isActiveInWorld(): boolean {
    if (this.state === 'ESCAPED' || this.state === 'CRUSHED') {
      return false;
    }
    if (this.state === 'POPPED') {
      return this.popTimer > 0;
    }
    return true;
  }

  public isPumpable(): boolean {
    return this.isAlive();
  }

  public isCrushable(): boolean {
    return this.isAlive();
  }

  /**
   * Inflated enemies (stages 1..3) and dead enemies are harmless on contact (Section 4.2).
   */
  public isHarmlessToPlayer(): boolean {
    return !this.isAlive() || this.inflationStage > 0;
  }

  public isBlinkingForFire(): boolean {
    if (this.state !== 'FIRE_PREP') {
      return false;
    }
    return Math.floor(this.fireTimer * 10) % 2 === 0;
  }

  public getGridRow(): number {
    return Math.round(this.y / TILE_SIZE);
  }

  public setGhostCooldownForTest(seconds: number): void {
    this.ghostCooldown = seconds;
  }

  public setFireCooldownForTest(seconds: number): void {
    this.fireCooldown = seconds;
  }

  /**
   * Advances inflation by 1 stage (1 -> 2 -> 3 -> 4 = POPPED).
   * @returns true if this pump call caused the enemy to burst (stage 4).
   */
  public inflate(pumpDirection: Direction): boolean {
    if (!this.isAlive()) {
      return false;
    }

    this.lastPumpDirection = pumpDirection;
    this.deflateTimer = ENEMY_DEFLATE_INTERVAL;
    this.fireTimer = 0;

    if (this.inflationStage < 3) {
      this.inflationStage = (this.inflationStage + 1) as InflationStage;
      this.state = 'INFLATED';
      return false;
    }

    this.inflationStage = 4;
    this.state = 'POPPED';
    this.popTimer = ENEMY_POP_DURATION;
    return true;
  }

  public crush(): void {
    this.state = 'CRUSHED';
    this.inflationStage = 0;
    this.fireTimer = 0;
  }

  /**
   * Returns Fygar's active flame bounding box during FIRE_ACTIVE, clipped by walls/dirt/rocks.
   */
  public getActiveFireRect(
    grid: Grid,
    blockers: readonly TileBlocker[] = [],
  ): { x: number; y: number; width: number; height: number } | null {
    if (
      this.type !== 'FYGAR' ||
      this.state !== 'FIRE_ACTIVE' ||
      this.inflationStage > 0
    ) {
      return null;
    }

    const baseCol = Math.round(this.x / TILE_SIZE);
    const row = Math.round(this.y / TILE_SIZE);
    const step = this.facingHorizontal === 'RIGHT' ? 1 : -1;

    let openTiles = 0;
    for (let i = 1; i <= FYGAR_FIRE_MAX_TILES; i++) {
      const checkCol = baseCol + step * i;
      if (checkCol < 0 || checkCol >= GRID_COLS) {
        break;
      }
      if (!grid.isFullyDug(checkCol, row)) {
        break;
      }
      if (blockers.some((b) => b.isBlockingTile(checkCol, row))) {
        break;
      }
      openTiles++;
    }

    if (openTiles === 0) {
      return null;
    }

    const width = openTiles * TILE_SIZE;
    const x =
      this.facingHorizontal === 'RIGHT'
        ? this.x + TILE_SIZE
        : this.x - width;

    return {
      x,
      y: row * TILE_SIZE,
      width,
      height: TILE_SIZE,
    };
  }

  public update(
    dt: number,
    grid: Grid,
    playerPos: { readonly x: number; readonly y: number },
    isLastAliveEnemy: boolean,
    blockers: readonly TileBlocker[] = [],
  ): void {
    if (dt <= 0) {
      return;
    }

    if (this.state === 'POPPED') {
      this.popTimer = Math.max(0, this.popTimer - dt);
      return;
    }

    if (!this.isAlive()) {
      return;
    }

    this.isEscaping = isLastAliveEnemy;

    // Handle inflated deflation cycle (~0.8s per stage down to 0)
    if (this.inflationStage > 0) {
      this.deflateTimer -= dt;
      while (this.deflateTimer <= 0 && this.inflationStage > 0) {
        this.inflationStage = (this.inflationStage - 1) as InflationStage;
        if (this.inflationStage > 0) {
          this.deflateTimer += ENEMY_DEFLATE_INTERVAL;
        } else {
          this.deflateTimer = 0;
          this.snapToNearestDugTileIfClose(grid);
          this.state = 'CHASE';
        }
      }
      return;
    }

    // Handle Fygar fire preparation (1.5s blink) & active breath (0.8s)
    if (this.state === 'FIRE_PREP') {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.state = 'FIRE_ACTIVE';
        this.fireTimer = FYGAR_FIRE_ACTIVE_DURATION;
      }
      return;
    }

    if (this.state === 'FIRE_ACTIVE') {
      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.state = 'CHASE';
        this.fireTimer = 0;
        this.fireCooldown = FYGAR_FIRE_COOLDOWN;
      }
      return;
    }

    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    // Determine navigation target: top-left surface (col 0, row 2) if escaping, else player
    const targetX = this.isEscaping ? 0 : playerPos.x;
    const targetY = this.isEscaping ? SKY_ROW * TILE_SIZE : playerPos.y;

    // Last-enemy escape victory check at top-left surface exit (row 2, col 0)
    if (
      this.isEscaping &&
      Math.round(this.y / TILE_SIZE) === SKY_ROW &&
      this.x <= PLAYABLE_MIN_X
    ) {
      this.state = 'ESCAPED';
      return;
    }

    if (this.state === 'GHOST') {
      this.updateGhostMovement(dt, grid, targetX, targetY, blockers);
      this.advanceAnimation(dt);
      return;
    }

    // Check Fygar horizontal fire breath trigger before moving
    if (this.type === 'FYGAR' && this.shouldTriggerFireBreath(grid, playerPos, blockers)) {
      this.state = 'FIRE_PREP';
      this.fireTimer = FYGAR_FIRE_PREP_DURATION;
      return;
    }

    // Periodic ghost mode countdown (8..12s)
    const onSurfaceEscaping = this.isEscaping && Math.round(this.y / TILE_SIZE) === SKY_ROW;
    if (!onSurfaceEscaping) {
      this.ghostCooldown -= dt;
      if (this.ghostCooldown <= 0) {
        this.enterGhostMode();
        this.updateGhostMovement(dt, grid, targetX, targetY, blockers);
        this.advanceAnimation(dt);
        return;
      }
    }

    this.updateTunnelMovement(dt, grid, targetX, targetY, blockers);
    this.advanceAnimation(dt);
  }

  private enterGhostMode(): void {
    this.state = 'GHOST';
    this.ghostElapsed = 0;
    this.ghostHasEnteredDirt = false;
    this.ghostOriginCol = Math.round(this.x / TILE_SIZE);
    this.ghostOriginRow = Math.round(this.y / TILE_SIZE);
  }

  private updateGhostMovement(
    dt: number,
    grid: Grid,
    targetX: number,
    targetY: number,
    blockers: readonly TileBlocker[],
  ): void {
    this.ghostElapsed += dt;

    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 0.001) {
      const step = Math.min(dist, ENEMY_SPEED_GHOST * dt);
      this.x = Math.max(PLAYABLE_MIN_X, Math.min(PLAYABLE_MAX_X, this.x + (dx / dist) * step));
      this.y = Math.max(PLAYABLE_MIN_Y, Math.min(PLAYABLE_MAX_Y, this.y + (dy / dist) * step));
      if (Math.abs(dx) > 0.1) {
        this.facingHorizontal = dx < 0 ? 'LEFT' : 'RIGHT';
      }
    }

    const col = Math.round(this.x / TILE_SIZE);
    const row = Math.round(this.y / TILE_SIZE);
    const fullyDugHere =
      grid.isFullyDug(col, row) && !blockers.some((b) => b.isBlockingTile(col, row));

    if (!fullyDugHere) {
      this.ghostHasEnteredDirt = true;
      return;
    }

    const movedToNewTile = col !== this.ghostOriginCol || row !== this.ghostOriginRow;
    const readyToMaterialize =
      this.ghostHasEnteredDirt || (movedToNewTile && this.ghostElapsed >= 0.8);

    const alignedX = col * TILE_SIZE;
    const alignedY = row * TILE_SIZE;
    if (
      readyToMaterialize &&
      Math.hypot(this.x - alignedX, this.y - alignedY) <= 3.5
    ) {
      this.x = alignedX;
      this.y = alignedY;
      if (this.isEscaping && row === SKY_ROW && col === 0) {
        this.state = 'ESCAPED';
        return;
      }
      this.state = 'CHASE';
      this.ghostCooldown = this.computeNextGhostInterval(this.id + col + row);
      this.direction = this.chooseTunnelDirection(grid, col, row, targetX, targetY, blockers);
      if (this.direction === 'LEFT' || this.direction === 'RIGHT') {
        this.facingHorizontal = this.direction;
      }
    }
  }

  private updateTunnelMovement(
    dt: number,
    grid: Grid,
    targetX: number,
    targetY: number,
    blockers: readonly TileBlocker[],
  ): void {
    const speed = this.isEscaping ? ENEMY_SPEED_ESCAPE : ENEMY_SPEED_NORMAL;
    let remaining = speed * dt;

    let safety = 0;
    while (remaining > 1e-5 && safety < 4) {
      safety++;
      const col = Math.round(this.x / TILE_SIZE);
      const row = Math.round(this.y / TILE_SIZE);
      const alignedX = col * TILE_SIZE;
      const alignedY = row * TILE_SIZE;
      const atTileCenter =
        Math.abs(this.x - alignedX) < 0.5 && Math.abs(this.y - alignedY) < 0.5;

      if (atTileCenter) {
        this.x = alignedX;
        this.y = alignedY;
        if (this.isEscaping && row === SKY_ROW && col === 0) {
          this.state = 'ESCAPED';
          return;
        }
        this.direction = this.chooseTunnelDirection(grid, col, row, targetX, targetY, blockers);
        if (this.direction === 'LEFT' || this.direction === 'RIGHT') {
          this.facingHorizontal = this.direction;
        }
        if (!this.canTraverseDirection(grid, col, row, this.direction, blockers)) {
          break;
        }
      }

      // Distance to next grid intersection along current direction
      const nextCoord = this.getNextIntersectionTarget();
      const distToNode = Math.hypot(nextCoord.x - this.x, nextCoord.y - this.y);

      if (distToNode <= 1e-5) {
        break;
      }

      const step = Math.min(remaining, distToNode);
      switch (this.direction) {
        case 'LEFT':
          this.x -= step;
          break;
        case 'RIGHT':
          this.x += step;
          break;
        case 'UP':
          this.y -= step;
          break;
        case 'DOWN':
          this.y += step;
          break;
      }
      remaining -= step;
    }
  }

  private getNextIntersectionTarget(): { x: number; y: number } {
    const eps = 0.5;
    switch (this.direction) {
      case 'RIGHT': {
        const nextCol = Math.min(GRID_COLS - 1, Math.floor((this.x + eps) / TILE_SIZE) + 1);
        return { x: nextCol * TILE_SIZE, y: Math.round(this.y / TILE_SIZE) * TILE_SIZE };
      }
      case 'LEFT': {
        const nextCol = Math.max(0, Math.ceil((this.x - eps) / TILE_SIZE) - 1);
        return { x: nextCol * TILE_SIZE, y: Math.round(this.y / TILE_SIZE) * TILE_SIZE };
      }
      case 'DOWN': {
        const nextRow = Math.floor((this.y + eps) / TILE_SIZE) + 1;
        return {
          x: Math.round(this.x / TILE_SIZE) * TILE_SIZE,
          y: Math.min(PLAYABLE_MAX_Y, nextRow * TILE_SIZE),
        };
      }
      case 'UP': {
        const nextRow = Math.ceil((this.y - eps) / TILE_SIZE) - 1;
        return {
          x: Math.round(this.x / TILE_SIZE) * TILE_SIZE,
          y: Math.max(PLAYABLE_MIN_Y, nextRow * TILE_SIZE),
        };
      }
    }
  }

  private chooseTunnelDirection(
    grid: Grid,
    col: number,
    row: number,
    targetX: number,
    targetY: number,
    blockers: readonly TileBlocker[],
  ): Direction {
    const reverse = oppositeDirection(this.direction);
    const validDirs = ALL_DIRECTIONS.filter((dir) =>
      this.canTraverseDirection(grid, col, row, dir, blockers),
    );

    if (validDirs.length === 0) {
      return this.direction;
    }

    const nonReverse = validDirs.filter((dir) => dir !== reverse);
    const candidates = nonReverse.length > 0 ? nonReverse : validDirs;

    const targetCol = targetX / TILE_SIZE;
    const targetRow = targetY / TILE_SIZE;

    let bestDir = candidates[0] ?? this.direction;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const dir of candidates) {
      const next = stepCoord(col, row, dir);
      const manhattan = Math.abs(next.col - targetCol) + Math.abs(next.row - targetRow);
      // Slight preference to continue straight on ties
      const tieBias = dir === this.direction ? -0.05 : 0;
      const total = manhattan + tieBias;
      if (total < bestScore) {
        bestScore = total;
        bestDir = dir;
      }
    }

    return bestDir;
  }

  private canTraverseDirection(
    grid: Grid,
    col: number,
    row: number,
    dir: Direction,
    blockers: readonly TileBlocker[],
  ): boolean {
    const next = stepCoord(col, row, dir);
    if (!grid.isValidCell(next.col, next.row) || next.row < SKY_ROW) {
      return false;
    }
    if (!grid.isFullyDug(next.col, next.row)) {
      return false;
    }
    if (blockers.some((b) => b.isBlockingTile(next.col, next.row))) {
      return false;
    }
    const opposite = oppositeDirection(dir);
    return (
      grid.hasDirectionalOpening(col, row, dir) &&
      grid.hasDirectionalOpening(next.col, next.row, opposite)
    );
  }

  private shouldTriggerFireBreath(
    grid: Grid,
    playerPos: { readonly x: number; readonly y: number },
    blockers: readonly TileBlocker[],
  ): boolean {
    if (this.fireCooldown > 0) {
      return false;
    }

    const myRow = Math.round(this.y / TILE_SIZE);
    const playerRow = Math.round(playerPos.y / TILE_SIZE);
    if (myRow !== playerRow || Math.abs(this.y - playerPos.y) > 6) {
      return false;
    }

    const dx = playerPos.x - this.x;
    const absDx = Math.abs(dx);
    if (absDx < 4 || absDx > FYGAR_FIRE_TRIGGER_TILES * TILE_SIZE) {
      return false;
    }

    const dirToPlayer: 'LEFT' | 'RIGHT' = dx >= 0 ? 'RIGHT' : 'LEFT';
    // Fygar fires horizontally when facing player (or aligned at tile center to turn horizontally)
    const alignedAtCol = Math.abs(this.x - Math.round(this.x / TILE_SIZE) * TILE_SIZE) <= 2;
    if (this.facingHorizontal !== dirToPlayer && !alignedAtCol) {
      return false;
    }

    const myCol = Math.round(this.x / TILE_SIZE);
    const playerCol = Math.round(playerPos.x / TILE_SIZE);
    const minCol = Math.min(myCol, playerCol);
    const maxCol = Math.max(myCol, playerCol);

    for (let c = minCol; c <= maxCol; c++) {
      if (!grid.isFullyDug(c, myRow)) {
        return false;
      }
      if (c !== myCol && blockers.some((b) => b.isBlockingTile(c, myRow))) {
        return false;
      }
    }

    this.facingHorizontal = dirToPlayer;
    this.direction = dirToPlayer;
    return true;
  }

  private snapToNearestDugTileIfClose(grid: Grid): void {
    const col = Math.round(this.x / TILE_SIZE);
    const row = Math.round(this.y / TILE_SIZE);
    if (grid.isFullyDug(col, row)) {
      this.x = col * TILE_SIZE;
      this.y = row * TILE_SIZE;
    }
  }

  private computeNextGhostInterval(seed: number): number {
    const span = ENEMY_GHOST_MAX_INTERVAL - ENEMY_GHOST_MIN_INTERVAL;
    const offset = ((seed * 37) % 100) / 100;
    return ENEMY_GHOST_MIN_INTERVAL + offset * span;
  }

  private advanceAnimation(dt: number): void {
    this.animTimer += dt;
    while (this.animTimer >= ENEMY_ANIM_FRAME_DURATION) {
      this.animTimer -= ENEMY_ANIM_FRAME_DURATION;
      this.animFrame = this.animFrame === 0 ? 1 : 0;
    }
  }
}
