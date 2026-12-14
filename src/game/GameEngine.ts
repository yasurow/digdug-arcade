import {
  DYING_PHASE_DURATION,
  EXTEND_SCORE_THRESHOLDS,
  HIGH_SCORE_STORAGE_KEY,
  INITIAL_LIVES,
  READY_PHASE_DURATION,
  SCORE_POPUP_DURATION,
  STAGE_CLEAR_PHASE_DURATION,
  TILE_SIZE,
} from '../constants';
import type {
  AudioFrameState,
  Direction,
  GamePhase,
  InputState,
  ScorePopup,
  ScoreStorage,
  SoundEvent,
  StageDefinition,
} from '../types';
import { calculateEnemyPopScore, Enemy } from './Enemy';
import { Grid } from './Grid';
import { Player } from './Player';
import { Rock } from './Rock';
import { getStageDefinition, initializeStage, spawnStageEntities } from './stages';
import { Vegetable } from './Vegetable';

export interface GameEngineOptions {
  readonly initialPhase?: GamePhase;
  readonly storage?: ScoreStorage | null;
}

/**
 * Core game state machine & world simulation coordinating TITLE / READY / PLAYING /
 * DYING / STAGE_CLEAR / GAME_OVER transitions, lives, 10k/40k 1UP extends,
 * localStorage high-score persistence, entities, and pure audio events.
 * Pure TypeScript class with zero direct DOM/Canvas/AudioContext dependencies.
 */
export class GameEngine {
  public readonly grid: Grid;
  public player: Player;
  public enemies: Enemy[] = [];
  public rocks: Rock[] = [];
  public readonly vegetable: Vegetable;
  public scorePopups: ScorePopup[] = [];

  public phase: GamePhase;
  public phaseTimer = 0;
  public uiElapsed = 0;

  public score = 0;
  public highScore = 0;
  public lives: number = INITIAL_LIVES;
  public round = 1;

  private readonly storage: ScoreStorage | null;
  private currentStage: StageDefinition;
  private nextExtendIndex = 0;
  private readonly pendingSoundEvents: SoundEvent[] = [];

  public constructor(initialRound = 1, options: GameEngineOptions = {}) {
    this.storage = options.storage ?? null;
    this.highScore = this.readStoredHighScore();
    this.grid = new Grid();
    this.vegetable = new Vegetable();
    this.currentStage = getStageDefinition(initialRound);
    this.player = initializeStage(this.grid, this.currentStage);
    this.loadStage(initialRound);

    this.phase = options.initialPhase ?? 'PLAYING';
    if (this.phase === 'READY') {
      this.enterReadyPhase();
    }
  }

  /**
   * Starts or restarts a full game from Round 1 with 3 lives and 0 score,
   * preserving the stored high score and transitioning into READY (~2.0s + jingle).
   */
  public startNewGame(startRound = 1): void {
    this.score = 0;
    this.lives = INITIAL_LIVES;
    this.nextExtendIndex = 0;
    this.pendingSoundEvents.length = 0;
    this.loadStage(startRound);
    this.enterReadyPhase();
  }

  public loadStage(round: number): void {
    this.round = round;
    this.currentStage = getStageDefinition(round);
    this.player = initializeStage(this.grid, this.currentStage);
    const spawned = spawnStageEntities(this.currentStage);
    this.enemies = spawned.enemies;
    this.rocks = spawned.rocks;
    this.vegetable.resetForStage(round);
    this.scorePopups = [];
  }

  public emitSoundEvent(event: SoundEvent): void {
    this.pendingSoundEvents.push(event);
  }

  public consumeSoundEvents(): SoundEvent[] {
    if (this.pendingSoundEvents.length === 0) {
      return [];
    }
    const events = [...this.pendingSoundEvents];
    this.pendingSoundEvents.length = 0;
    return events;
  }

  public getAudioFrameState(): AudioFrameState {
    if (this.phase !== 'PLAYING') {
      return {
        isWalking: false,
        isEscapeTempo: false,
        isRockWobbling: false,
        isRockFalling: false,
        isFireActive: false,
      };
    }

    const isWalking = !this.player.isDead && this.player.isMoving;
    const isEscapeTempo = this.isLastEnemyEscaping();
    const isRockWobbling = this.rocks.some((r) => r.state === 'WOBBLING');
    const isRockFalling = this.rocks.some((r) => r.state === 'FALLING');
    const isFireActive = this.enemies.some(
      (e) => e.state === 'FIRE_ACTIVE' && e.getActiveFireRect(this.grid, this.rocks) !== null,
    );

    return {
      isWalking,
      isEscapeTempo,
      isRockWobbling,
      isRockFalling,
      isFireActive,
    };
  }

  public getAliveEnemies(): Enemy[] {
    return this.enemies.filter((e) => e.isAlive());
  }

  public isLastEnemyEscaping(): boolean {
    const alive = this.getAliveEnemies();
    return alive.length === 1 && (alive[0]?.isEscaping ?? false);
  }

  public update(dt: number, input: InputState): void {
    if (dt <= 0) {
      return;
    }

    this.uiElapsed += dt;
    this.updateScorePopups(dt);

    switch (this.phase) {
      case 'TITLE': {
        if (input.startJustPressed === true) {
          this.startNewGame(1);
        }
        return;
      }

      case 'READY': {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.phase = 'PLAYING';
          this.phaseTimer = 0;
        }
        return;
      }

      case 'DYING': {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.lives = Math.max(0, this.lives - 1);
          if (this.lives > 0) {
            this.respawnAfterDeath();
            this.enterReadyPhase();
          } else {
            this.persistHighScore();
            this.phase = 'GAME_OVER';
            this.phaseTimer = 0;
          }
        }
        return;
      }

      case 'STAGE_CLEAR': {
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.loadStage(this.round + 1);
          this.enterReadyPhase();
        }
        return;
      }

      case 'GAME_OVER': {
        if (input.startJustPressed === true) {
          this.startNewGame(1);
        }
        return;
      }

      case 'PLAYING': {
        this.updatePlaying(dt, input);
        return;
      }
    }
  }

  public addScore(points: number, popupX?: number, popupY?: number): void {
    if (points <= 0) {
      return;
    }

    this.score += points;

    // 1UP extend check at 10,000 and 40,000 pts (Section 4.5)
    while (
      this.nextExtendIndex < EXTEND_SCORE_THRESHOLDS.length &&
      this.score >= (EXTEND_SCORE_THRESHOLDS[this.nextExtendIndex] ?? Number.POSITIVE_INFINITY)
    ) {
      this.nextExtendIndex++;
      this.lives++;
      this.emitSoundEvent({ type: 'BONUS_CHIME' });
    }

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.persistHighScore();
    }

    if (popupX !== undefined && popupY !== undefined) {
      this.scorePopups.push({
        x: popupX,
        y: popupY,
        score: points,
        remainingTime: SCORE_POPUP_DURATION,
      });
    }
  }

  private updatePlaying(dt: number, input: InputState): void {
    // 1. Player movement, digging, and pump harpoon
    this.player.update(dt, input, this.grid, {
      enemies: this.enemies,
      blockers: this.rocks,
      onPumpShoot: () => {
        this.emitSoundEvent({ type: 'PUMP_SHOOT' });
      },
      onEnemyInflated: (_enemy: Enemy, stage: 1 | 2 | 3) => {
        this.emitSoundEvent({ type: 'PUMP_INFLATE', stage });
      },
      onEnemyPopped: (enemy: Enemy, pumpDirection: Direction) => {
        const pts = calculateEnemyPopScore(
          enemy.type,
          enemy.getGridRow(),
          pumpDirection,
          this.grid,
        );
        this.addScore(pts, enemy.x, enemy.y);
        this.emitSoundEvent({ type: 'ENEMY_POP' });
      },
    });

    // 2. Enemy AI, ghost mode, escape mode, Fygar fire breath, and player contact
    const aliveCount = this.getAliveEnemies().length;
    const isLastAlive = aliveCount === 1;

    for (const enemy of this.enemies) {
      enemy.update(dt, this.grid, this.player, isLastAlive, this.rocks);

      if (!this.player.isDead && !enemy.isHarmlessToPlayer()) {
        if (
          Math.abs(enemy.x - this.player.x) < TILE_SIZE - 5 &&
          Math.abs(enemy.y - this.player.y) < TILE_SIZE - 5
        ) {
          this.enterDyingPhase('ENEMY');
        }
      }

      if (!this.player.isDead) {
        const fireRect = enemy.getActiveFireRect(this.grid, this.rocks);
        if (
          fireRect !== null &&
          this.player.x + TILE_SIZE - 3 > fireRect.x &&
          this.player.x + 3 < fireRect.x + fireRect.width &&
          this.player.y + TILE_SIZE - 3 > fireRect.y &&
          this.player.y + 3 < fireRect.y + fireRect.height
        ) {
          this.enterDyingPhase('FIRE');
        }
      }
    }

    // 3. Rock wobble, fall, multi-crush, shatter, and 2-rock vegetable trigger
    for (const rock of this.rocks) {
      const wasDead = this.player.isDead;
      const landing = rock.update(dt, this.grid, this.enemies, this.player);
      if (!wasDead && this.player.isDead) {
        this.phase = 'DYING';
        this.phaseTimer = DYING_PHASE_DURATION;
        this.emitSoundEvent({ type: 'PLAYER_MISS' });
      }
      if (landing !== null) {
        this.emitSoundEvent({ type: 'ROCK_LAND' });
        if (landing.awardedScore > 0) {
          this.addScore(landing.awardedScore, landing.x, landing.y);
        }
        this.vegetable.notifyRockDropped(this.round, this.currentStage.playerStart);
      }
    }

    if (this.player.isDead) {
      return;
    }

    // 4. Vegetable bonus pickup & expiration
    const vegScore = this.vegetable.update(dt, this.player);
    if (vegScore > 0) {
      this.addScore(
        vegScore,
        this.currentStage.playerStart.col * TILE_SIZE,
        this.currentStage.playerStart.row * TILE_SIZE,
      );
      this.emitSoundEvent({ type: 'BONUS_CHIME' });
    }

    // 5. Stage clear check (all enemies defeated or last enemy escaped off top-left)
    if (this.enemies.length > 0 && this.enemies.every((e) => !e.isActiveInWorld())) {
      this.phase = 'STAGE_CLEAR';
      this.phaseTimer = STAGE_CLEAR_PHASE_DURATION;
    }
  }

  private enterReadyPhase(): void {
    this.phase = 'READY';
    this.phaseTimer = READY_PHASE_DURATION;
    this.emitSoundEvent({ type: 'START_JINGLE' });
  }

  private enterDyingPhase(cause: 'ENEMY' | 'FIRE' | 'CRUSHED'): void {
    if (this.player.isDead) {
      return;
    }
    this.player.kill(cause);
    this.phase = 'DYING';
    this.phaseTimer = DYING_PHASE_DURATION;
    this.emitSoundEvent({ type: 'PLAYER_MISS' });
  }

  private respawnAfterDeath(): void {
    this.player.reset(this.currentStage.playerStart);
    for (let i = 0; i < this.enemies.length; i++) {
      const enemy = this.enemies[i];
      const spec = this.currentStage.enemies[i];
      if (enemy && enemy.isAlive() && spec) {
        enemy.x = spec.col * TILE_SIZE;
        enemy.y = spec.row * TILE_SIZE;
        enemy.direction = spec.initialDirection;
        enemy.facingHorizontal = spec.initialDirection === 'LEFT' ? 'LEFT' : 'RIGHT';
        enemy.state = 'CHASE';
        enemy.inflationStage = 0;
      }
    }
  }

  private readStoredHighScore(): number {
    if (!this.storage) {
      return 0;
    }
    try {
      const raw = this.storage.getItem(HIGH_SCORE_STORAGE_KEY);
      if (raw === null) {
        return 0;
      }
      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  private persistHighScore(): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(HIGH_SCORE_STORAGE_KEY, String(this.highScore));
    } catch {
      // Ignore storage quota/access errors
    }
  }

  private updateScorePopups(dt: number): void {
    for (const popup of this.scorePopups) {
      popup.remainingTime -= dt;
    }
    this.scorePopups = this.scorePopups.filter((p) => p.remainingTime > 0);
  }
}
