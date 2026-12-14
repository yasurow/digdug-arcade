import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CORNER_SNAP_THRESHOLD,
  PLAYABLE_MAX_X,
  PLAYABLE_MAX_Y,
  PLAYABLE_MIN_X,
  PLAYABLE_MIN_Y,
  PLAYER_ANIM_FRAME_DURATION,
  PLAYER_SPEED_DIGGING,
  PLAYER_SPEED_NORMAL,
  PUMP_EXTEND_SPEED,
  PUMP_MAX_LENGTH,
  SUB_TILE_SIZE,
  TILE_SIZE,
} from '../constants';
import type { Direction, GridCoord, InputState } from '../types';
import type { Enemy } from './Enemy';
import type { Grid } from './Grid';

export interface RectBlocker {
  isBlockingRect(x: number, y: number, width: number, height: number): boolean;
}

export interface PlayerUpdateContext {
  readonly enemies?: readonly Enemy[];
  readonly blockers?: readonly RectBlocker[];
  readonly onPumpShoot?: () => void;
  readonly onEnemyInflated?: (enemy: Enemy, stage: 1 | 2 | 3) => void;
  readonly onEnemyPopped?: (enemy: Enemy, pumpDirection: Direction) => void;
}

function isHorizontal(direction: Direction): boolean {
  return direction === 'LEFT' || direction === 'RIGHT';
}

/**
 * Player entity handling smooth pixel movement, ±4px corner auto-snap,
 * 85% digging speed slowdown, 3-tile (48px) pump harpoon launch, and enemy inflation link.
 * Pure TypeScript class with zero DOM/Canvas/Audio dependencies.
 */
export class Player {
  public x: number;
  public y: number;
  public direction: Direction = 'RIGHT';
  public isMoving = false;
  public isDigging = false;
  public animFrame: 0 | 1 = 0;

  public harpoonActive = false;
  public harpoonLength = 0;
  public harpoonDirection: Direction = 'RIGHT';
  public linkedEnemy: Enemy | null = null;

  public isDead = false;
  public deathCause: 'ENEMY' | 'FIRE' | 'CRUSHED' | null = null;

  private animTimer = 0;
  private activeDigSubCellKey: string | null = null;

  public constructor(startCoord: GridCoord) {
    this.x = startCoord.col * TILE_SIZE;
    this.y = startCoord.row * TILE_SIZE;
  }

  public reset(startCoord: GridCoord): void {
    this.x = startCoord.col * TILE_SIZE;
    this.y = startCoord.row * TILE_SIZE;
    this.direction = 'RIGHT';
    this.isMoving = false;
    this.isDigging = false;
    this.animFrame = 0;
    this.harpoonActive = false;
    this.harpoonLength = 0;
    this.harpoonDirection = 'RIGHT';
    this.linkedEnemy = null;
    this.isDead = false;
    this.deathCause = null;
    this.animTimer = 0;
    this.activeDigSubCellKey = null;
  }

  public kill(cause: 'ENEMY' | 'FIRE' | 'CRUSHED'): void {
    if (this.isDead) {
      return;
    }
    this.isDead = true;
    this.deathCause = cause;
    this.isMoving = false;
    this.isDigging = false;
    this.releaseHarpoon();
  }

  public releaseHarpoon(): void {
    this.harpoonActive = false;
    this.harpoonLength = 0;
    this.linkedEnemy = null;
  }

  public getGridCoord(): GridCoord {
    return {
      col: Math.round(this.x / TILE_SIZE),
      row: Math.round(this.y / TILE_SIZE),
    };
  }

  /**
   * Computes the current harpoon line segment from player front to tip.
   */
  public getHarpoonSegment(): { x1: number; y1: number; x2: number; y2: number } | null {
    if (!this.harpoonActive && this.linkedEnemy === null) {
      return null;
    }

    const centerX = this.x + TILE_SIZE / 2;
    const centerY = this.y + TILE_SIZE / 2;

    if (this.linkedEnemy !== null) {
      return {
        x1: centerX,
        y1: centerY,
        x2: this.linkedEnemy.x + TILE_SIZE / 2,
        y2: this.linkedEnemy.y + TILE_SIZE / 2,
      };
    }

    switch (this.harpoonDirection) {
      case 'RIGHT':
        return {
          x1: this.x + TILE_SIZE,
          y1: centerY,
          x2: this.x + TILE_SIZE + this.harpoonLength,
          y2: centerY,
        };
      case 'LEFT':
        return {
          x1: this.x,
          y1: centerY,
          x2: this.x - this.harpoonLength,
          y2: centerY,
        };
      case 'DOWN':
        return {
          x1: centerX,
          y1: this.y + TILE_SIZE,
          x2: centerX,
          y2: this.y + TILE_SIZE + this.harpoonLength,
        };
      case 'UP':
        return {
          x1: centerX,
          y1: this.y,
          x2: centerX,
          y2: this.y - this.harpoonLength,
        };
    }
  }

  public update(
    dt: number,
    input: InputState,
    grid: Grid,
    context: PlayerUpdateContext = {},
  ): void {
    if (this.isDead || dt <= 0) {
      this.isMoving = false;
      this.isDigging = false;
      return;
    }

    // Clear link if linked enemy deflated back to 0 or died
    if (
      this.linkedEnemy !== null &&
      (!this.linkedEnemy.isAlive() || this.linkedEnemy.inflationStage === 0)
    ) {
      this.releaseHarpoon();
    }

    const pumpPressed = input.pumpJustPressed === true;

    // 1. Linked pumping state: player is immobilized while pumping linked enemy
    if (this.linkedEnemy !== null) {
      if (pumpPressed) {
        this.isMoving = false;
        this.isDigging = false;
        const target = this.linkedEnemy;
        const popped = target.inflate(this.harpoonDirection);
        if (popped) {
          context.onEnemyPopped?.(target, this.harpoonDirection);
          this.releaseHarpoon();
        } else if (
          target.inflationStage === 1 ||
          target.inflationStage === 2 ||
          target.inflationStage === 3
        ) {
          context.onEnemyInflated?.(target, target.inflationStage);
        }
        return;
      }

      // If no movement key is pressed, remain immobilized holding the pump link
      if (input.moveDirection === null) {
        this.isMoving = false;
        this.isDigging = false;
        return;
      }

      // Pressing a movement key detaches the hose so player can reposition
      this.releaseHarpoon();
    }

    // 2. Launching a new pump harpoon
    if (pumpPressed && !this.harpoonActive) {
      this.harpoonActive = true;
      this.harpoonDirection = this.direction;
      this.harpoonLength = 0;
      this.isMoving = false;
      this.isDigging = false;
      this.activeDigSubCellKey = null;
      context.onPumpShoot?.();
      this.advanceHarpoon(dt, grid, context);
      return;
    }

    // 3. Harpoon currently extending in flight (immobilizes player)
    if (this.harpoonActive) {
      this.isMoving = false;
      this.isDigging = false;
      this.advanceHarpoon(dt, grid, context);
      return;
    }

    // 4. Normal movement & digging
    const desiredDir = input.moveDirection;
    if (desiredDir === null) {
      this.isMoving = false;
      this.isDigging = false;
      this.activeDigSubCellKey = null;
      return;
    }

    const resolvedMove = this.resolveDirectionWithCornerSnap(desiredDir);
    const moveDir = resolvedMove.moveDir;
    const maxStepCap = resolvedMove.maxStepCap;

    const leadProbe = this.getLeadingEdgeProbe(moveDir);
    const willHitDirt =
      leadProbe !== null &&
      (grid.hasDirtInRect(leadProbe.x, leadProbe.y, leadProbe.w, leadProbe.h) ||
        leadProbe.subCellKey === this.activeDigSubCellKey);

    const speed = willHitDirt ? PLAYER_SPEED_DIGGING : PLAYER_SPEED_NORMAL;
    let step = speed * dt;
    if (maxStepCap !== null && step > maxStepCap) {
      step = maxStepCap;
    }

    const prevX = this.x;
    const prevY = this.y;
    let nextX = prevX;
    let nextY = prevY;

    switch (moveDir) {
      case 'LEFT':
        nextX = Math.max(PLAYABLE_MIN_X, this.x - step);
        break;
      case 'RIGHT':
        nextX = Math.min(PLAYABLE_MAX_X, this.x + step);
        break;
      case 'UP':
        nextY = Math.max(PLAYABLE_MIN_Y, this.y - step);
        break;
      case 'DOWN':
        nextY = Math.min(PLAYABLE_MAX_Y, this.y + step);
        break;
    }

    const blockers = context.blockers ?? [];
    if (blockers.some((b) => b.isBlockingRect(nextX + 1, nextY + 1, TILE_SIZE - 2, TILE_SIZE - 2))) {
      this.isMoving = false;
      this.isDigging = false;
      this.activeDigSubCellKey = null;
      return;
    }

    this.x = nextX;
    this.y = nextY;

    const moved = this.x !== prevX || this.y !== prevY;
    this.isMoving = moved;

    if (!moved) {
      this.isDigging = false;
      this.activeDigSubCellKey = null;
      return;
    }

    const newlyDug = grid.digRect(this.x, this.y, TILE_SIZE, TILE_SIZE);
    const postProbe = this.getLeadingEdgeInnerSubCellKey(moveDir);

    if (newlyDug) {
      this.activeDigSubCellKey = postProbe;
      this.isDigging = true;
    } else if (willHitDirt && postProbe !== null && postProbe === this.activeDigSubCellKey) {
      this.isDigging = true;
    } else {
      this.isDigging = false;
      this.activeDigSubCellKey = null;
    }

    this.advanceAnimation(dt);
  }

  private advanceHarpoon(dt: number, grid: Grid, context: PlayerUpdateContext): void {
    const nextLength = Math.min(PUMP_MAX_LENGTH, this.harpoonLength + PUMP_EXTEND_SPEED * dt);
    this.harpoonLength = nextLength;

    const segment = this.getHarpoonSegment();
    if (!segment) {
      this.releaseHarpoon();
      return;
    }

    const minX = Math.min(segment.x1, segment.x2) - 2;
    const maxX = Math.max(segment.x1, segment.x2) + 2;
    const minY = Math.min(segment.y1, segment.y2) - 2;
    const maxY = Math.max(segment.y1, segment.y2) + 2;

    // Check enemy hit along harpoon wire
    const enemies = context.enemies ?? [];
    for (const enemy of enemies) {
      if (!enemy.isPumpable()) {
        continue;
      }
      if (
        enemy.x + TILE_SIZE - 2 >= minX &&
        enemy.x + 2 <= maxX &&
        enemy.y + TILE_SIZE - 2 >= minY &&
        enemy.y + 2 <= maxY
      ) {
        this.linkedEnemy = enemy;
        const popped = enemy.inflate(this.harpoonDirection);
        if (popped) {
          context.onEnemyPopped?.(enemy, this.harpoonDirection);
          this.releaseHarpoon();
        } else if (
          enemy.inflationStage === 1 ||
          enemy.inflationStage === 2 ||
          enemy.inflationStage === 3
        ) {
          context.onEnemyInflated?.(enemy, enemy.inflationStage);
        }
        return;
      }
    }

    // Stop and retract if tip hits screen boundary, blocking rock, solid dirt, or max 48px reach
    const tipX = segment.x2;
    const tipY = segment.y2;
    const outOfBounds =
      tipX < 0 ||
      tipX > CANVAS_WIDTH ||
      tipY < PLAYABLE_MIN_Y ||
      tipY > CANVAS_HEIGHT;

    const blockers = context.blockers ?? [];
    const hitRock = blockers.some((b) => b.isBlockingRect(tipX - 1, tipY - 1, 2, 2));
    const hitDirt = grid.hasDirtInRect(tipX - 1, tipY - 1, 2, 2);

    if (outOfBounds || hitRock || hitDirt || this.harpoonLength >= PUMP_MAX_LENGTH) {
      this.releaseHarpoon();
    }
  }

  private resolveDirectionWithCornerSnap(desiredDir: Direction): {
    moveDir: Direction;
    maxStepCap: number | null;
  } {
    if (isHorizontal(desiredDir)) {
      const nearestRow = Math.round(this.y / TILE_SIZE);
      const alignedY = nearestRow * TILE_SIZE;
      const diffY = Math.abs(this.y - alignedY);

      if (diffY <= CORNER_SNAP_THRESHOLD) {
        this.y = alignedY;
        this.direction = desiredDir;
        return { moveDir: desiredDir, maxStepCap: null };
      }

      const slideDir: Direction = !isHorizontal(this.direction)
        ? this.direction
        : this.y < alignedY
          ? 'DOWN'
          : 'UP';
      const targetY =
        slideDir === 'DOWN'
          ? Math.ceil(this.y / TILE_SIZE) * TILE_SIZE
          : Math.floor(this.y / TILE_SIZE) * TILE_SIZE;
      this.direction = slideDir;
      return {
        moveDir: slideDir,
        maxStepCap: Math.max(0, Math.abs(targetY - this.y)),
      };
    }

    const nearestCol = Math.round(this.x / TILE_SIZE);
    const alignedX = nearestCol * TILE_SIZE;
    const diffX = Math.abs(this.x - alignedX);

    if (diffX <= CORNER_SNAP_THRESHOLD) {
      this.x = alignedX;
      this.direction = desiredDir;
      return { moveDir: desiredDir, maxStepCap: null };
    }

    const slideDir: Direction = isHorizontal(this.direction)
      ? this.direction
      : this.x < alignedX
        ? 'RIGHT'
        : 'LEFT';
    const targetX =
      slideDir === 'RIGHT'
        ? Math.ceil(this.x / TILE_SIZE) * TILE_SIZE
        : Math.floor(this.x / TILE_SIZE) * TILE_SIZE;
    this.direction = slideDir;
    return {
      moveDir: slideDir,
      maxStepCap: Math.max(0, Math.abs(targetX - this.y * 0 - this.x)),
    };
  }

  private getLeadingEdgeProbe(moveDir: Direction): {
    x: number;
    y: number;
    w: number;
    h: number;
    subCellKey: string;
  } | null {
    switch (moveDir) {
      case 'RIGHT': {
        if (this.x >= PLAYABLE_MAX_X) {
          return null;
        }
        const probeX = this.x + TILE_SIZE;
        const subColIdx = Math.floor((probeX - 1e-6) / SUB_TILE_SIZE);
        const nextSubColIdx = Math.floor(probeX / SUB_TILE_SIZE);
        return {
          x: probeX,
          y: this.y,
          w: 1,
          h: TILE_SIZE,
          subCellKey:
            this.activeDigSubCellKey === `RIGHT:${subColIdx}`
              ? `RIGHT:${subColIdx}`
              : `RIGHT:${nextSubColIdx}`,
        };
      }
      case 'LEFT': {
        if (this.x <= PLAYABLE_MIN_X) {
          return null;
        }
        const probeX = this.x - 1;
        const innerSubColIdx = Math.floor(this.x / SUB_TILE_SIZE);
        const nextSubColIdx = Math.floor((this.x - 1e-6) / SUB_TILE_SIZE);
        return {
          x: probeX,
          y: this.y,
          w: 1,
          h: TILE_SIZE,
          subCellKey:
            this.activeDigSubCellKey === `LEFT:${innerSubColIdx}`
              ? `LEFT:${innerSubColIdx}`
              : `LEFT:${nextSubColIdx}`,
        };
      }
      case 'DOWN': {
        if (this.y >= PLAYABLE_MAX_Y) {
          return null;
        }
        const probeY = this.y + TILE_SIZE;
        const subRowIdx = Math.floor((probeY - 1e-6) / SUB_TILE_SIZE);
        const nextSubRowIdx = Math.floor(probeY / SUB_TILE_SIZE);
        return {
          x: this.x,
          y: probeY,
          w: TILE_SIZE,
          h: 1,
          subCellKey:
            this.activeDigSubCellKey === `DOWN:${subRowIdx}`
              ? `DOWN:${subRowIdx}`
              : `DOWN:${nextSubRowIdx}`,
        };
      }
      case 'UP': {
        if (this.y <= PLAYABLE_MIN_Y) {
          return null;
        }
        const probeY = this.y - 1;
        const innerSubRowIdx = Math.floor(this.y / SUB_TILE_SIZE);
        const nextSubRowIdx = Math.floor((this.y - 1e-6) / SUB_TILE_SIZE);
        return {
          x: this.x,
          y: probeY,
          w: TILE_SIZE,
          h: 1,
          subCellKey:
            this.activeDigSubCellKey === `UP:${innerSubRowIdx}`
              ? `UP:${innerSubRowIdx}`
              : `UP:${nextSubRowIdx}`,
        };
      }
    }
  }

  private getLeadingEdgeInnerSubCellKey(moveDir: Direction): string | null {
    switch (moveDir) {
      case 'RIGHT':
        return `RIGHT:${Math.floor((this.x + TILE_SIZE - 1e-6) / SUB_TILE_SIZE)}`;
      case 'LEFT':
        return `LEFT:${Math.floor(this.x / SUB_TILE_SIZE)}`;
      case 'DOWN':
        return `DOWN:${Math.floor((this.y + TILE_SIZE - 1e-6) / SUB_TILE_SIZE)}`;
      case 'UP':
        return `UP:${Math.floor(this.y / SUB_TILE_SIZE)}`;
    }
  }

  private advanceAnimation(dt: number): void {
    this.animTimer += dt;
    while (this.animTimer >= PLAYER_ANIM_FRAME_DURATION) {
      this.animTimer -= PLAYER_ANIM_FRAME_DURATION;
      this.animFrame = this.animFrame === 0 ? 1 : 0;
    }
  }
}
