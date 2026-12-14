import {
  CORNER_SNAP_THRESHOLD,
  PLAYABLE_MAX_X,
  PLAYABLE_MAX_Y,
  PLAYABLE_MIN_X,
  PLAYABLE_MIN_Y,
  PLAYER_ANIM_FRAME_DURATION,
  PLAYER_SPEED_DIGGING,
  PLAYER_SPEED_NORMAL,
  SUB_TILE_SIZE,
  TILE_SIZE,
} from '../constants';
import type { Direction, GridCoord, InputState } from '../types';
import type { Grid } from './Grid';

function isHorizontal(direction: Direction): boolean {
  return direction === 'LEFT' || direction === 'RIGHT';
}

/**
 * Player entity handling smooth pixel movement, ±4px corner auto-snap,
 * 85% digging speed slowdown, and walk/dig sprite animation state.
 * Pure TypeScript class with zero DOM/Canvas/Audio dependencies.
 */
export class Player {
  public x: number;
  public y: number;
  public direction: Direction = 'RIGHT';
  public isMoving = false;
  public isDigging = false;
  public animFrame: 0 | 1 = 0;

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
    this.animTimer = 0;
    this.activeDigSubCellKey = null;
  }

  public getGridCoord(): GridCoord {
    return {
      col: Math.round(this.x / TILE_SIZE),
      row: Math.round(this.y / TILE_SIZE),
    };
  }

  public update(dt: number, input: InputState, grid: Grid): void {
    const desiredDir = input.moveDirection;
    if (desiredDir === null || dt <= 0) {
      this.isMoving = false;
      this.isDigging = false;
      this.activeDigSubCellKey = null;
      return;
    }

    const resolvedMove = this.resolveDirectionWithCornerSnap(desiredDir);
    const moveDir = resolvedMove.moveDir;
    const maxStepCap = resolvedMove.maxStepCap;

    // Probe leading edge for dirt before moving to determine normal vs digging speed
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

    switch (moveDir) {
      case 'LEFT':
        this.x = Math.max(PLAYABLE_MIN_X, this.x - step);
        break;
      case 'RIGHT':
        this.x = Math.min(PLAYABLE_MAX_X, this.x + step);
        break;
      case 'UP':
        this.y = Math.max(PLAYABLE_MIN_Y, this.y - step);
        break;
      case 'DOWN':
        this.y = Math.min(PLAYABLE_MAX_Y, this.y + step);
        break;
    }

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

  /**
   * Applies the ±4px corner snap rule when switching to an orthogonal axis.
   * If outside ±4px of a grid center line, continues sliding toward the next
   * grid line along the current axis without snapping prematurely.
   */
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

      // Outside ±4px: slide along current vertical direction toward the next row intersection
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

    // desiredDir is UP or DOWN
    const nearestCol = Math.round(this.x / TILE_SIZE);
    const alignedX = nearestCol * TILE_SIZE;
    const diffX = Math.abs(this.x - alignedX);

    if (diffX <= CORNER_SNAP_THRESHOLD) {
      this.x = alignedX;
      this.direction = desiredDir;
      return { moveDir: desiredDir, maxStepCap: null };
    }

    // Outside ±4px: slide along current horizontal direction toward the next column intersection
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
      maxStepCap: Math.max(0, Math.abs(targetX - this.x)),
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
