export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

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
}

export type SpriteMatrix = readonly (readonly number[])[];

export interface TunnelSegment {
  readonly startCol: number;
  readonly startRow: number;
  readonly endCol: number;
  readonly endRow: number;
}

export interface StageDefinition {
  readonly round: number;
  readonly playerStart: GridCoord;
  readonly initialTunnels: readonly TunnelSegment[];
}
