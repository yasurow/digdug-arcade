import { SCORE_POPUP_DURATION, TILE_SIZE } from '../constants';
import type {
  AudioFrameState,
  Direction,
  InputState,
  ScorePopup,
  SoundEvent,
  StageDefinition,
} from '../types';
import { calculateEnemyPopScore, Enemy } from './Enemy';
import { Grid } from './Grid';
import { Player } from './Player';
import { Rock } from './Rock';
import { getStageDefinition, initializeStage, spawnStageEntities } from './stages';
import { Vegetable } from './Vegetable';

const DEATH_RECOVERY_DELAY = 1.0;

/**
 * Core game world simulation coordinating Grid, Player, Enemies, Rocks,
 * Vegetable bonus target, score calculation, floating score popups, and pure audio events.
 * Pure TypeScript class with zero DOM/Canvas/Audio dependencies.
 */
export class GameEngine {
  public readonly grid: Grid;
  public player: Player;
  public enemies: Enemy[] = [];
  public rocks: Rock[] = [];
  public readonly vegetable: Vegetable;
  public scorePopups: ScorePopup[] = [];

  public score = 0;
  public highScore = 10000;
  public round = 1;

  private currentStage: StageDefinition;
  private deathTimer = 0;
  private readonly pendingSoundEvents: SoundEvent[] = [];

  public constructor(initialRound = 1) {
    this.grid = new Grid();
    this.vegetable = new Vegetable();
    this.currentStage = getStageDefinition(initialRound);
    this.player = initializeStage(this.grid, this.currentStage);
    this.loadStage(initialRound);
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
    this.deathTimer = 0;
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

    this.updateScorePopups(dt);

    if (this.player.isDead) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) {
        this.respawnAfterDeath();
      }
      return;
    }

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
          this.triggerPlayerDeath('ENEMY');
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
          this.triggerPlayerDeath('FIRE');
        }
      }
    }

    // 3. Rock wobble, fall, multi-crush, shatter, and 2-rock vegetable trigger
    for (const rock of this.rocks) {
      const wasDead = this.player.isDead;
      const landing = rock.update(dt, this.grid, this.enemies, this.player);
      if (!wasDead && this.player.isDead) {
        this.deathTimer = DEATH_RECOVERY_DELAY;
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
      this.loadStage(this.round + 1);
      this.emitSoundEvent({ type: 'START_JINGLE' });
    }
  }

  public addScore(points: number, popupX?: number, popupY?: number): void {
    if (points <= 0) {
      return;
    }
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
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

  private triggerPlayerDeath(cause: 'ENEMY' | 'FIRE' | 'CRUSHED'): void {
    if (this.player.isDead) {
      return;
    }
    this.player.kill(cause);
    this.deathTimer = DEATH_RECOVERY_DELAY;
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
        enemy.state = 'CHASE';
        enemy.inflationStage = 0;
      }
    }
  }

  private updateScorePopups(dt: number): void {
    for (const popup of this.scorePopups) {
      popup.remainingTime -= dt;
    }
    this.scorePopups = this.scorePopups.filter((p) => p.remainingTime > 0);
  }
}
