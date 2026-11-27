import type { Color, Special } from './board';
import type { EvacuationMode } from './evacuation';

export type Objective =
  | { color: Color; count: number }
  | { armor: number }
  | { evacuation: number }
  | { evacuate: number }
  | { miners: number }
  | { rescue: number };

export interface EvacuationLevelConfig {
  /** Indices of miners hidden under frost at level start. */
  buriedMiners?: number[];
  /** Miners already dug out and able to move on the first legal exchange. */
  activeMiners?: number[];
  exits: number[];
  exitLabels?: string[];
  shelters?: number[];
  target: number;
  defaultMode?: EvacuationMode;
  /** Scripted timing case used by the level preview/replay. */
  previewTracks?: import('./evacuation').BeadTrack[];
  previewMiner?: number;
}

export interface Level {
  id: number;
  name: string;
  moves: number;
  seed: number;
  objectives: Objective[];
  armor: [number, number][];
  starters?: [number, Special][];
  evacuation?: EvacuationLevelConfig;
}

export interface Tally {
  score: number;
  colors: Record<Color, number>;
  armor: number;
  evacuated: number;
  /** Read-only aliases used by alternate feature specs. */
  rescued?: number;
  miners?: number;
  bestChain: number;
}

export interface Result {
  stage: number;
  won: boolean;
  score: number;
  remaining: number;
  chain: number;
}
