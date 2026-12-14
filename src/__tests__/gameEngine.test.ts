import { describe, expect, it } from 'vitest';

import {
  DYING_PHASE_DURATION,
  FIXED_TIMESTEP,
  HIGH_SCORE_STORAGE_KEY,
  INITIAL_LIVES,
  READY_PHASE_DURATION,
  SCORE_POPUP_DURATION,
  STAGE_CLEAR_PHASE_DURATION,
  TILE_SIZE,
} from '../constants';
import { GameEngine } from '../game/GameEngine';
import type { ScoreStorage } from '../types';

class MemoryScoreStorage implements ScoreStorage {
  private readonly store = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

describe('Phase 4: State Machine Loop (TITLE -> READY -> PLAYING -> STAGE_CLEAR / DYING -> GAME_OVER) (AC-06)', () => {
  it('transitions TITLE -> READY (with START_JINGLE) -> PLAYING -> STAGE_CLEAR -> Round 2 READY -> PLAYING', () => {
    const storage = new MemoryScoreStorage();
    const engine = new GameEngine(1, { initialPhase: 'TITLE', storage });

    expect(engine.phase).toBe('TITLE');
    expect(engine.lives).toBe(INITIAL_LIVES);

    // Idle on TITLE without Enter -> stays on TITLE
    engine.update(0.5, { moveDirection: 'RIGHT' });
    expect(engine.phase).toBe('TITLE');

    // Press Enter -> transitions to READY (~2.0s) and emits START_JINGLE
    engine.update(FIXED_TIMESTEP, { moveDirection: null, startJustPressed: true });
    expect(engine.phase).toBe('READY');
    expect(engine.consumeSoundEvents().map((e) => e.type)).toContain('START_JINGLE');

    // During READY, player movement is frozen
    const startX = engine.player.x;
    engine.update(0.5, { moveDirection: 'LEFT' });
    expect(engine.phase).toBe('READY');
    expect(engine.player.x).toBe(startX);

    // Finish READY countdown -> transitions to PLAYING
    engine.update(READY_PHASE_DURATION, { moveDirection: null });
    expect(engine.phase).toBe('PLAYING');

    // Defeat/clear all enemies -> transitions to STAGE_CLEAR
    for (const enemy of engine.enemies) {
      enemy.crush();
    }
    engine.update(FIXED_TIMESTEP, { moveDirection: null });
    expect(engine.phase).toBe('STAGE_CLEAR');

    // Finish STAGE_CLEAR -> loads Round 2 and enters READY with START_JINGLE
    engine.update(STAGE_CLEAR_PHASE_DURATION + 0.05, { moveDirection: null });
    expect(engine.round).toBe(2);
    expect(engine.phase).toBe('READY');
    expect(engine.consumeSoundEvents().map((e) => e.type)).toContain('START_JINGLE');

    engine.update(READY_PHASE_DURATION + 0.05, { moveDirection: null });
    expect(engine.phase).toBe('PLAYING');
  });

  it('cycles through lives on death (PLAYING -> DYING -> READY) and enters GAME_OVER at 0 lives with Enter restart', () => {
    const storage = new MemoryScoreStorage();
    const engine = new GameEngine(1, { initialPhase: 'PLAYING', storage });
    engine.addScore(1500);

    // Exhaust all 3 lives via enemy collision
    for (let life = INITIAL_LIVES; life >= 1; life--) {
      expect(engine.lives).toBe(life);
      expect(engine.phase).toBe('PLAYING');

      // Place first enemy directly on player to cause collision death
      const enemy = engine.enemies[0];
      expect(enemy).toBeDefined();
      if (enemy) {
        enemy.x = engine.player.x;
        enemy.y = engine.player.y;
        enemy.state = 'CHASE';
        enemy.inflationStage = 0;
      }

      engine.update(FIXED_TIMESTEP, { moveDirection: null });
      expect(engine.phase).toBe('DYING');
      expect(engine.consumeSoundEvents().map((e) => e.type)).toContain('PLAYER_MISS');

      engine.update(DYING_PHASE_DURATION + 0.05, { moveDirection: null });

      if (life > 1) {
        expect(engine.lives).toBe(life - 1);
        expect(engine.phase).toBe('READY');
        engine.update(READY_PHASE_DURATION + 0.05, { moveDirection: null });
        expect(engine.phase).toBe('PLAYING');
      } else {
        expect(engine.lives).toBe(0);
        expect(engine.phase).toBe('GAME_OVER');
      }
    }

    // Press Enter on GAME_OVER -> restarts at Round 1 in READY with 3 lives, 0 score, and preserved highScore
    engine.update(FIXED_TIMESTEP, { moveDirection: null, startJustPressed: true });
    expect(engine.phase).toBe('READY');
    expect(engine.round).toBe(1);
    expect(engine.lives).toBe(INITIAL_LIVES);
    expect(engine.score).toBe(0);
    expect(engine.highScore).toBe(1500);
  });
});

describe('Phase 4: 1UP Extends (10,000 & 40,000 pts), High Score Persistence & Score Popups', () => {
  it('awards 1UP and emits BONUS_CHIME at 10,000 pts and 40,000 pts without duplicates', () => {
    const engine = new GameEngine(1, { initialPhase: 'PLAYING' });
    expect(engine.lives).toBe(3);

    engine.addScore(9800);
    expect(engine.lives).toBe(3);

    // Cross 10,000 -> +1 life (4)
    engine.addScore(400);
    expect(engine.score).toBe(10200);
    expect(engine.lives).toBe(4);
    expect(engine.consumeSoundEvents().map((e) => e.type)).toContain('BONUS_CHIME');

    // Additional score below 40,000 -> no extra 1UP
    engine.addScore(15000);
    expect(engine.lives).toBe(4);

    // Cross 40,000 -> +1 life (5)
    engine.addScore(15000);
    expect(engine.score).toBe(40200);
    expect(engine.lives).toBe(5);
    expect(engine.consumeSoundEvents().map((e) => e.type)).toContain('BONUS_CHIME');

    // Beyond 40,000 -> no further extends
    engine.addScore(30000);
    expect(engine.lives).toBe(5);
  });

  it('persists high score to localStorage interface and restores it across sessions', () => {
    const storage = new MemoryScoreStorage();

    const session1 = new GameEngine(1, { initialPhase: 'PLAYING', storage });
    expect(session1.highScore).toBe(0);

    session1.addScore(6400, 5 * TILE_SIZE, 8 * TILE_SIZE);
    expect(session1.highScore).toBe(6400);
    expect(storage.getItem(HIGH_SCORE_STORAGE_KEY)).toBe('6400');

    // Score popup lasts 1.0s and then expires
    expect(session1.scorePopups.length).toBe(1);
    session1.update(SCORE_POPUP_DURATION + 0.05, { moveDirection: null });
    expect(session1.scorePopups.length).toBe(0);

    // New session restores high score from storage
    const session2 = new GameEngine(1, { initialPhase: 'TITLE', storage });
    expect(session2.highScore).toBe(6400);

    // Lower score does not overwrite stored high score
    session2.startNewGame(1);
    session2.addScore(1200);
    expect(session2.highScore).toBe(6400);
    expect(storage.getItem(HIGH_SCORE_STORAGE_KEY)).toBe('6400');
  });
});
