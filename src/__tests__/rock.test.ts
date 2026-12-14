import { describe, expect, it } from 'vitest';

import {
  FIXED_TIMESTEP,
  ROCK_WOBBLE_DURATION,
  TILE_SIZE,
  VEGETABLE_DURATION,
} from '../constants';
import { Enemy } from '../game/Enemy';
import { GameEngine } from '../game/GameEngine';
import { Grid } from '../game/Grid';
import { getRockCrushScore, Rock } from '../game/Rock';
import { getVegetableSpecForRound } from '../game/Vegetable';

describe('Phase 2: Rock Wobble, Fall Physics & Multi-Kill Scoring', () => {
  it('returns exact multi-kill rock scores per design table (1000 / 2500 / 4000 / 6000 / 8000)', () => {
    expect(getRockCrushScore(0)).toBe(0);
    expect(getRockCrushScore(1)).toBe(1000);
    expect(getRockCrushScore(2)).toBe(2500);
    expect(getRockCrushScore(3)).toBe(4000);
    expect(getRockCrushScore(4)).toBe(6000);
    expect(getRockCrushScore(5)).toBe(8000);
    expect(getRockCrushScore(6)).toBe(8000);
  });

  it('wobbles ±1px for 0.7s when y+1 tile is dug, then falls at 180px/s, crushes enemies, and shatters on dirt', () => {
    const grid = new Grid();
    const rock = new Rock({ col: 4, row: 4 });

    const enemy1 = new Enemy(1, { type: 'POOKA', col: 4, row: 6, initialDirection: 'UP' });
    const enemy2 = new Enemy(2, { type: 'FYGAR', col: 4, row: 7, initialDirection: 'UP' });
    const enemies = [enemy1, enemy2];

    // While (4, 5) is undug, rock remains IDLE
    rock.update(FIXED_TIMESTEP, grid, enemies);
    expect(rock.state).toBe('IDLE');

    // Carve vertical shaft (4, 5)..(4, 7), leaving (4, 8) as intact dirt floor
    grid.carveTunnelSegment({ startCol: 4, startRow: 5, endCol: 4, endRow: 7 });

    rock.update(FIXED_TIMESTEP, grid, enemies);
    expect(rock.state).toBe('WOBBLING');
    expect(Math.abs(rock.wobbleOffsetX)).toBe(1);

    // Advance 0.5s (< 0.7s): still wobbling, hasn't dropped yet
    rock.update(0.5, grid, enemies);
    expect(rock.state).toBe('WOBBLING');
    expect(rock.y).toBe(4 * TILE_SIZE);

    // Finish remaining wobble duration -> enters FALLING
    rock.update(ROCK_WOBBLE_DURATION - 0.5 + 0.02, grid, enemies);
    expect(rock.state).toBe('FALLING');

    // Simulate fall until shattering on top of undug row 8 (y = 7 * 16 = 112)
    let landingScore = 0;
    for (let i = 0; i < 60 && rock.state === 'FALLING'; i++) {
      const event = rock.update(FIXED_TIMESTEP, grid, enemies);
      if (event !== null) {
        landingScore = event.awardedScore;
      }
    }

    expect(rock.state).toBe('SHATTERING');
    expect(rock.y).toBe(7 * TILE_SIZE);
    expect(enemy1.state).toBe('CRUSHED');
    expect(enemy2.state).toBe('CRUSHED');
    expect(rock.crushedEnemyCount).toBe(2);
    expect(landingScore).toBe(2500);

    // Advance past shatter duration -> DONE
    rock.update(0.5, grid, enemies);
    expect(rock.state).toBe('DONE');
  });
});

describe('Phase 2: Vegetable Target Spawn (2 Rocks Dropped), Round Table & Pickup', () => {
  it('maps rounds 1..5+ to exact vegetable kinds and scores (400 / 600 / 800 / 1000 / 2000)', () => {
    expect(getVegetableSpecForRound(1)).toEqual({ kind: 'CARROT', points: 400 });
    expect(getVegetableSpecForRound(2)).toEqual({ kind: 'TURNIP', points: 600 });
    expect(getVegetableSpecForRound(3)).toEqual({ kind: 'MUSHROOM', points: 800 });
    expect(getVegetableSpecForRound(4)).toEqual({ kind: 'CUCUMBER', points: 1000 });
    expect(getVegetableSpecForRound(5)).toEqual({ kind: 'EGGPLANT', points: 2000 });
    expect(getVegetableSpecForRound(8)).toEqual({ kind: 'EGGPLANT', points: 2000 });
  });

  it('spawns vegetable at player start after 2 rocks drop, awards points on pickup, and expires after 10s', () => {
    const engine = new GameEngine(2); // Round 2 -> Turnip (600 pts)
    engine.enemies = []; // isolate rock & vegetable test
    engine.player.reset({ col: 6, row: 9 }); // step 1 tile aside from spawn (7, 9)

    const rockA = new Rock({ col: 2, row: 4 });
    const rockB = new Rock({ col: 11, row: 4 });
    engine.rocks = [rockA, rockB];

    // Drop 1st rock only -> vegetable should NOT spawn yet
    engine.grid.carveTunnelSegment({ startCol: 2, startRow: 5, endCol: 2, endRow: 5 });
    for (let i = 0; i < 90 && rockA.state !== 'SHATTERING' && rockA.state !== 'DONE'; i++) {
      engine.update(FIXED_TIMESTEP, { moveDirection: null });
    }
    expect(engine.vegetable.rocksDroppedCount).toBe(1);
    expect(engine.vegetable.active).toBe(false);

    // Drop 2nd rock -> vegetable spawns at (col 7, row 9)
    engine.grid.carveTunnelSegment({ startCol: 11, startRow: 5, endCol: 11, endRow: 5 });
    for (let i = 0; i < 90 && rockB.state !== 'SHATTERING' && rockB.state !== 'DONE'; i++) {
      engine.update(FIXED_TIMESTEP, { moveDirection: null });
    }
    expect(engine.vegetable.rocksDroppedCount).toBe(2);
    expect(engine.vegetable.active).toBe(true);
    expect(engine.vegetable.x).toBe(7 * TILE_SIZE);
    expect(engine.vegetable.y).toBe(9 * TILE_SIZE);

    // Move player right onto (7, 9) to collect Turnip (+600 pts)
    const beforeScore = engine.score;
    for (let i = 0; i < 20 && engine.vegetable.active; i++) {
      engine.update(FIXED_TIMESTEP, { moveDirection: 'RIGHT' });
    }
    expect(engine.vegetable.active).toBe(false);
    expect(engine.score - beforeScore).toBe(600);

    // Verify 10s expiration when uncollected
    engine.vegetable.resetForStage(1);
    engine.player.reset({ col: 0, row: 2 });
    engine.vegetable.notifyRockDropped(1, { col: 7, row: 9 });
    engine.vegetable.notifyRockDropped(1, { col: 7, row: 9 });
    expect(engine.vegetable.active).toBe(true);
    engine.vegetable.update(VEGETABLE_DURATION + 0.1, engine.player);
    expect(engine.vegetable.active).toBe(false);
  });
});
