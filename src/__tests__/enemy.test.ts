import { describe, expect, it } from 'vitest';

import {
  ENEMY_DEFLATE_INTERVAL,
  FIXED_TIMESTEP,
  FYGAR_FIRE_ACTIVE_DURATION,
  FYGAR_FIRE_PREP_DURATION,
  SKY_ROW,
  TILE_SIZE,
} from '../constants';
import { calculateEnemyPopScore, Enemy } from '../game/Enemy';
import { GameEngine } from '../game/GameEngine';
import { Grid } from '../game/Grid';
import { Player } from '../game/Player';

describe('Phase 2: Pump Harpoon, 4-Stage Inflation, Deflation & Layer Scoring', () => {
  it('calculates exact defeat scores across all 4 dirt layers for Pooka and Fygar (vertical vs horizontal)', () => {
    const grid = new Grid();

    // Pooka: 200, 300, 400, 500
    expect(calculateEnemyPopScore('POOKA', 4, 'RIGHT', grid)).toBe(200);
    expect(calculateEnemyPopScore('POOKA', 8, 'UP', grid)).toBe(300);
    expect(calculateEnemyPopScore('POOKA', 12, 'LEFT', grid)).toBe(400);
    expect(calculateEnemyPopScore('POOKA', 16, 'DOWN', grid)).toBe(500);

    // Fygar vertical: 200, 300, 400, 500
    expect(calculateEnemyPopScore('FYGAR', 4, 'UP', grid)).toBe(200);
    expect(calculateEnemyPopScore('FYGAR', 8, 'DOWN', grid)).toBe(300);
    expect(calculateEnemyPopScore('FYGAR', 12, 'UP', grid)).toBe(400);
    expect(calculateEnemyPopScore('FYGAR', 16, 'DOWN', grid)).toBe(500);

    // Fygar horizontal (2x bonus): 400, 600, 800, 1000
    expect(calculateEnemyPopScore('FYGAR', 4, 'RIGHT', grid)).toBe(400);
    expect(calculateEnemyPopScore('FYGAR', 8, 'LEFT', grid)).toBe(600);
    expect(calculateEnemyPopScore('FYGAR', 12, 'RIGHT', grid)).toBe(800);
    expect(calculateEnemyPopScore('FYGAR', 16, 'LEFT', grid)).toBe(1000);
  });

  it('harpoons an enemy within 3 tiles (48px), immobilizes player, makes stages 1-3 harmless, and pops at stage 4', () => {
    const grid = new Grid();
    grid.carveTunnelSegment({ startCol: 4, startRow: 8, endCol: 8, endRow: 8 });

    const player = new Player({ col: 4, row: 8 });
    player.direction = 'RIGHT';
    const fygar = new Enemy(1, {
      type: 'FYGAR',
      col: 6,
      row: 8,
      initialDirection: 'LEFT',
    });

    let poppedScore = 0;
    const ctx = {
      enemies: [fygar],
      onEnemyPopped: (e: Enemy) => {
        poppedScore = calculateEnemyPopScore(e.type, e.getGridRow(), player.harpoonDirection, grid);
      },
    };

    // Press 1: Launch harpoon -> extends across 32px tunnel and links at stage 1
    player.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true }, grid, ctx);
    for (let i = 0; i < 10 && player.linkedEnemy === null; i++) {
      player.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: false }, grid, ctx);
    }

    expect(player.linkedEnemy).toBe(fygar);
    expect(fygar.inflationStage).toBe(1);
    expect(fygar.isHarmlessToPlayer()).toBe(true);

    // Press 2 -> Stage 2
    player.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true }, grid, ctx);
    expect(fygar.inflationStage).toBe(2);
    expect(fygar.isHarmlessToPlayer()).toBe(true);

    // Press 3 -> Stage 3
    player.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true }, grid, ctx);
    expect(fygar.inflationStage).toBe(3);

    // Press 4 -> Stage 4 (POPPED) -> Layer 2 horizontal Fygar = 600 pts
    player.update(FIXED_TIMESTEP, { moveDirection: null, pumpJustPressed: true }, grid, ctx);
    expect(fygar.inflationStage).toBe(4);
    expect(fygar.state).toBe('POPPED');
    expect(fygar.isAlive()).toBe(false);
    expect(player.linkedEnemy).toBeNull();
    expect(poppedScore).toBe(600);
  });

  it('deflates 1 stage every ~0.8 seconds when pumping stops and resumes movement at stage 0', () => {
    const grid = new Grid();
    grid.carveTunnelSegment({ startCol: 3, startRow: 5, endCol: 6, endRow: 5 });

    const pooka = new Enemy(1, {
      type: 'POOKA',
      col: 4,
      row: 5,
      initialDirection: 'RIGHT',
    });

    pooka.inflate('RIGHT');
    pooka.inflate('RIGHT');
    expect(pooka.inflationStage).toBe(2);

    pooka.update(ENEMY_DEFLATE_INTERVAL + 0.01, grid, { x: 96, y: 80 }, false);
    expect(pooka.inflationStage).toBe(1);
    expect(pooka.state).toBe('INFLATED');

    pooka.update(ENEMY_DEFLATE_INTERVAL + 0.01, grid, { x: 96, y: 80 }, false);
    expect(pooka.inflationStage).toBe(0);
    expect(pooka.state).toBe('CHASE');
    expect(pooka.isHarmlessToPlayer()).toBe(false);
  });
});

describe('Phase 2: Enemy AI (Tunnel Chase, Ghost Mode, Last-1 Escape, Fygar Fire Breath)', () => {
  it('transitions into GHOST mode, moves through solid dirt toward player, and materializes in a dug tunnel', () => {
    const grid = new Grid();
    grid.carveTunnelSegment({ startCol: 2, startRow: 5, endCol: 3, endRow: 5 });
    grid.carveTunnelSegment({ startCol: 2, startRow: 8, endCol: 4, endRow: 8 });

    const pooka = new Enemy(
      1,
      { type: 'POOKA', col: 2, row: 5, initialDirection: 'RIGHT' },
      0.05,
    );
    const target = { x: 2 * TILE_SIZE, y: 8 * TILE_SIZE };

    // Trigger ghost mode
    pooka.update(0.1, grid, target, false);
    expect(pooka.state).toBe('GHOST');

    // Advance while ghosting through undug rows 6 and 7 until reaching dug row 8
    for (let i = 0; i < 160 && pooka.state === 'GHOST'; i++) {
      pooka.update(FIXED_TIMESTEP, grid, target, false);
    }

    expect(pooka.state).toBe('CHASE');
    expect(Math.round(pooka.y / TILE_SIZE)).toBe(8);
  });

  it('switches last surviving enemy to escape mode targeting surface (row 2, col 0)', () => {
    const grid = new Grid();
    grid.carveTunnelSegment({ startCol: 0, startRow: SKY_ROW, endCol: 3, endRow: SKY_ROW });

    const lastEnemy = new Enemy(1, {
      type: 'POOKA',
      col: 2,
      row: SKY_ROW,
      initialDirection: 'LEFT',
    });

    for (let i = 0; i < 60 && lastEnemy.state !== 'ESCAPED'; i++) {
      lastEnemy.update(FIXED_TIMESTEP, grid, { x: 160, y: 200 }, true);
    }

    expect(lastEnemy.isEscaping).toBe(true);
    expect(lastEnemy.state).toBe('ESCAPED');
  });

  it('triggers Fygar 1.5s blink warning followed by 0.8s fatal horizontal fire breath within 3 tiles', () => {
    const engine = new GameEngine(1);
    engine.rocks = [];
    engine.grid.carveTunnelSegment({ startCol: 4, startRow: 10, endCol: 9, endRow: 10 });

    engine.player.reset({ col: 7, row: 10 });
    const fygar = new Enemy(1, {
      type: 'FYGAR',
      col: 5,
      row: 10,
      initialDirection: 'RIGHT',
    });
    fygar.setFireCooldownForTest(0);
    fygar.setGhostCooldownForTest(99);
    engine.enemies = [fygar];

    // Step 1 frame -> Fygar detects player 2 tiles ahead on same row and enters FIRE_PREP (1.5s)
    engine.update(FIXED_TIMESTEP, { moveDirection: null });
    expect(fygar.state).toBe('FIRE_PREP');
    expect(engine.player.isDead).toBe(false);

    // Advance past 1.5s prep -> enters FIRE_ACTIVE and kills player standing in 3-tile flame range
    let elapsed = 0;
    while (elapsed < FYGAR_FIRE_PREP_DURATION + 0.05) {
      engine.update(FIXED_TIMESTEP, { moveDirection: null });
      elapsed += FIXED_TIMESTEP;
    }

    expect(fygar.state).toBe('FIRE_ACTIVE');
    expect(fygar.getActiveFireRect(engine.grid)).not.toBeNull();
    expect(engine.player.isDead).toBe(true);
    expect(engine.player.deathCause).toBe('FIRE');

    // Flame finishes after 0.8s active duration
    fygar.update(FYGAR_FIRE_ACTIVE_DURATION + 0.05, engine.grid, engine.player, false);
    expect(fygar.state).toBe('CHASE');
  });
});
