export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type GamePhase =
  | 'TITLE'
  | 'READY'
  | 'PLAYING'
  | 'DYING'
  | 'STAGE_CLEAR'
  | 'GAME_OVER';

export interface ScoreStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface GridCoord {
  readonly col: number;
  readonly row: number;
}

export interface Position {
  x: number;
  y: number;
}

export type RegionType =
  | 'HUD'
  | 'SKY'
  | 'DIRT_LAYER_1'
  | 'DIRT_LAYER_2'
  | 'DIRT_LAYER_3'
  | 'DIRT_LAYER_4';

export interface DirtLayerSpec {
  readonly region: RegionType;
  readonly startRow: number;
  readonly endRow: number;
  readonly color: string;
  readonly speckleColor: string;
  readonly scoreMultiplier: number;
}

export interface InputState {
  readonly moveDirection: Direction | null;
  readonly pumpJustPressed?: boolean;
  readonly startJustPressed?: boolean;
}

export type SpriteMatrix = readonly (readonly number[])[];

export interface TunnelSegment {
  readonly startCol: number;
  readonly startRow: number;
  readonly endCol: number;
  readonly endRow: number;
}

export type EnemyType = 'POOKA' | 'FYGAR';

export type EnemyBehaviorState =
  | 'CHASE'
  | 'GHOST'
  | 'FIRE_PREP'
  | 'FIRE_ACTIVE'
  | 'INFLATED'
  | 'POPPED'
  | 'CRUSHED'
  | 'ESCAPED';

export type InflationStage = 0 | 1 | 2 | 3 | 4;

export interface EnemySpawnSpec {
  readonly type: EnemyType;
  readonly col: number;
  readonly row: number;
  readonly initialDirection: Direction;
}

export type RockState = 'IDLE' | 'WOBBLING' | 'FALLING' | 'SHATTERING' | 'DONE';

export type VegetableKind = 'CARROT' | 'TURNIP' | 'MUSHROOM' | 'CUCUMBER' | 'EGGPLANT';

export interface VegetableSpec {
  readonly kind: VegetableKind;
  readonly points: number;
}

export interface ScorePopup {
  x: number;
  y: number;
  readonly score: number;
  remainingTime: number;
}

export interface StageDefinition {
  readonly round: number;
  readonly playerStart: GridCoord;
  readonly initialTunnels: readonly TunnelSegment[];
  readonly enemies: readonly EnemySpawnSpec[];
  readonly rocks: readonly GridCoord[];
}

export type SoundEvent =
  | { readonly type: 'START_JINGLE' }
  | { readonly type: 'PUMP_SHOOT' }
  | { readonly type: 'PUMP_INFLATE'; readonly stage: 1 | 2 | 3 }
  | { readonly type: 'ENEMY_POP' }
  | { readonly type: 'ROCK_LAND' }
  | { readonly type: 'BONUS_CHIME' }
  | { readonly type: 'PLAYER_MISS' };

export interface AudioFrameState {
  readonly isWalking: boolean;
  readonly isEscapeTempo: boolean;
  readonly isRockWobbling: boolean;
  readonly isRockFalling: boolean;
  readonly isFireActive: boolean;
}
