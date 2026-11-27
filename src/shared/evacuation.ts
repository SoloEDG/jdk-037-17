import { SIZE } from './board';

export type EvacuationMode = 'conservative' | 'rescue';

export interface MinerState {
  id: string;
  index: number;
  evacuated?: boolean;
}

export interface ExitDef {
  id: string;
  index: number;
  label?: string;
}

export interface BeadTrack {
  id?: string | number;
  /** Current cell for a runtime bead; optional for static tracks. */
  index?: number;
  /** Occupied cell at each sub-step, including the starting cell at t=0. */
  path?: number[];
  positions?: number[];
  cells?: number[];
  /** Convenience for a straight vertical fall. */
  from?: number;
  to?: number;
  start?: number;
}

export interface BlockedMoment {
  time: number;
  index: number;
  kind: 'bead-wait' | 'miner-blocked' | 'exit-blocked' | 'cooldown';
  message: string;
  beadId?: string | number;
  minerId?: string;
  by?: string;
}

export interface TimedRouteStep {
  time: number;
  index: number;
  from?: number;
  action: 'start' | 'move' | 'wait' | 'exit' | 'blocked';
  message?: string;
  blockedBy?: string | number;
}

export interface EvacuationRoute {
  minerId: string;
  exitId?: string;
  exitIndex?: number;
  reachable: boolean;
  steps: TimedRouteStep[];
  path: number[];
  arrivalTime?: number;
  blockedMoments: BlockedMoment[];
}

export interface TimeWindow {
  start: number;
  end: number | null;
  state: 'open' | 'blocked';
}

export interface ExitPreview extends ExitDef {
  finalClear: boolean;
  reachable: boolean;
  earliestTime?: number;
  openWindows: TimeWindow[];
  blockedWindows: TimeWindow[];
  blockedTimes: number[];
  nextBlockedTime?: number;
  nextBlockedBead?: string | number;
  description: string;
}

export interface EvacuationReport {
  mode: EvacuationMode;
  order: 'beads-first' | 'miners-first';
  horizon: number;
  routes: EvacuationRoute[];
  exitPreviews: ExitPreview[];
  evacuated: string[];
  remaining: string[];
  blockedMoments: BlockedMoment[];
  frostWaves: number[];
  actualRoute: Record<string, number[]>;
  replay: ReplayMarker[];
  warning?: string;
  staticRoute?: number[];
}

export interface ReplayMarker {
  type: 'route' | 'blocked' | 'frost' | 'exit';
  time?: number;
  wave?: number;
  index?: number;
  minerId?: string;
  text: string;
}

export interface EvacuationInput {
  size?: number;
  width?: number;
  height?: number;
  mode?: EvacuationMode;
  miners?: Array<number | string | MinerState>;
  starts?: Array<number | string | MinerState>;
  exits?: Array<number | ExitDef>;
  shelters?: number[];
  supportedCells?: number[];
  safeCells?: number[];
  tracks?: BeadTrack[];
  beads?: BeadTrack[];
  schedule?: BeadTrack[] | { occupancy?: number[][]; tracks?: BeadTrack[] };
  occupancy?: number[][];
  occupiedAt?: number[][];
  blockedAt?: Record<number, number[] | Set<number>> | number[][];
  blockedCells?: number[];
  staticBlocked?: number[];
  horizon?: number;
  maxSteps?: number;
  exitCooldown?: number;
  currentTime?: number;
  frostWaves?: number[];
  waves?: Array<{ depth?: number; armorHits?: number[] }>;
  routes?: Record<string, number[] | TimedRouteStep[]>;
  pieces?: unknown[];
}

interface NormalizedOptions {
  width: number;
  height: number;
  mode: EvacuationMode;
  miners: MinerState[];
  exits: ExitDef[];
  shelters: Set<number>;
  tracks: BeadTrack[];
  occupancy: number[][];
  blockedAt: Record<number, Set<number>>;
  staticBlocked: Set<number>;
  horizon: number;
  maxSteps: number;
  exitCooldown: number;
  currentTime: number;
  frostWaves: number[];
  explicitRoutes?: Record<string, number[] | TimedRouteStep[]>;
}

export const cellIndex = (x: number, y: number, width = SIZE) => y * width + x;
export const xyOf = (index: number, width = SIZE) => ({ x: index % width, y: Math.floor(index / width) });

export function adjacentIndices(index: number, width = SIZE, height = SIZE): number[] {
  const { x, y } = xyOf(index, width);
  return [
    x > 0 ? cellIndex(x - 1, y, width) : -1,
    x < width - 1 ? cellIndex(x + 1, y, width) : -1,
    y > 0 ? index - width : -1,
    y < height - 1 ? index + width : -1,
  ].filter(i => i >= 0 && i < width * height);
}

function coordinateIndex(value: unknown, width: number): number | undefined {
  if (typeof value === 'number') return value;
  if (Array.isArray(value) && value.length === 2) {
    const [x, y] = value.map(Number);
    if (Number.isInteger(x) && Number.isInteger(y)) return y * width + x;
  }
  if (value && typeof value === 'object') {
    const cell = value as { index?: number; cell?: number; position?: number; x?: number; y?: number; row?: number; column?: number; col?: number };
    if (Number.isInteger(cell.index)) return cell.index;
    if (Number.isInteger(cell.cell)) return cell.cell;
    if (Number.isInteger(cell.position)) return cell.position;
    if (Number.isInteger(cell.x) && Number.isInteger(cell.y)) return cell.y! * width + cell.x!;
    const column = cell.column ?? cell.col;
    if (Number.isInteger(cell.row) && Number.isInteger(column)) return cell.row! * width + column!;
  }
  return undefined;
}

function minerOf(value: number | string | MinerState | unknown, order: number, width = SIZE): MinerState {
  if (typeof value === 'string' && Number.isNaN(Number(value))) {
    return { id: value, index: order };
  }
  const index = coordinateIndex(value, width) ?? Number(value);
  const id = value && typeof value === 'object' && !Array.isArray(value) && 'id' in value
    ? String((value as { id: unknown }).id)
    : `M${order + 1}`;
  return { id, index };
}

function exitOf(value: number | ExitDef | unknown, order: number, width = SIZE): ExitDef {
  const index = coordinateIndex(value, width) ?? Number(value);
  const object = value && typeof value === 'object' && !Array.isArray(value) ? value as Partial<ExitDef> : {};
  return { id: object.id ?? `exit-${order}`, label: object.label ?? exitLabel(order), index };
}

export function exitLabel(order: number): string {
  return order < 26 ? `${String.fromCharCode(65 + order)} 出口` : `出口 ${order + 1}`;
}

function pathCellIndex(cell: unknown, width: number): number {
  return coordinateIndex(cell, width) ?? Number(cell);
}

function straightPath(track: BeadTrack, width: number): number[] {
  const rawPath = track.path ?? track.positions ?? track.cells;
  if (rawPath) return (rawPath as unknown[]).map(cell => pathCellIndex(cell, width));
  if (track.from !== undefined && track.to !== undefined) {
    const a = xyOf(track.from, width);
    const b = xyOf(track.to, width);
    if (a.x === b.x) {
      const step = b.y >= a.y ? width : -width;
      return Array.from({ length: Math.abs(b.y - a.y) + 1 }, (_, n) => track.from! + step * n);
    }
    if (a.y === b.y) {
      const step = b.x >= a.x ? 1 : -1;
      return Array.from({ length: Math.abs(b.x - a.x) + 1 }, (_, n) => track.from! + step * n);
    }
  }
  return [];
}

function normalizeBlockedAt(input: EvacuationInput): Record<number, Set<number>> {
  const result: Record<number, Set<number>> = {};
  const add = (time: number, index: number) => {
    if (!result[time]) result[time] = new Set();
    result[time].add(index);
  };

  const source = input.blockedAt;
  if (Array.isArray(source)) {
    source.forEach((cells, time) => cells.forEach(index => add(time, index)));
  } else if (source) {
    for (const [time, cells] of Object.entries(source)) {
      const t = Number(time);
      (cells instanceof Set ? [...cells] : cells).forEach(index => add(t, index));
    }
  }

  input.occupancy?.forEach((cells, time) => cells.forEach(index => add(time, index)));
  input.occupiedAt?.forEach((cells, time) => cells.forEach(index => add(time, index)));

  const scheduleOccupancy = input.schedule && !Array.isArray(input.schedule) ? input.schedule.occupancy : undefined;
  scheduleOccupancy?.forEach((cells, time) => cells.forEach(index => add(time, index)));
  return result;
}

function normalizeInput(
  first?: EvacuationInput | EvacuationInput['miners'] | MinerState[] | number[],
  maybeExits?: EvacuationInput | EvacuationInput['exits'] | EvacuationMode,
  maybeOptions?: EvacuationInput | EvacuationMode,
): NormalizedOptions {
  let input: EvacuationInput;
  if (Array.isArray(first) || typeof first === 'number') {
    input = { miners: (Array.isArray(first) ? first : [first]) as EvacuationInput['miners'] };
  } else {
    input = { ...(first ?? {}) };
  }

  if (Array.isArray(maybeExits)) {
    input.exits = maybeExits as EvacuationInput['exits'];
  } else if (maybeExits && typeof maybeExits === 'object') {
    Object.assign(input, maybeExits);
  } else if (typeof maybeExits === 'string') {
    input.mode = maybeExits;
  }

  if (typeof maybeOptions === 'string') {
    input.mode = maybeOptions;
  } else if (maybeOptions && typeof maybeOptions === 'object') {
    Object.assign(input, maybeOptions);
  }

  if (input.schedule && !Array.isArray(input.schedule)) {
    input.tracks = [...(input.tracks ?? []), ...(input.schedule.tracks ?? [])];
    if (input.schedule.occupancy) input.occupancy = [...(input.occupancy ?? []), ...input.schedule.occupancy];
  } else if (Array.isArray(input.schedule)) {
    input.tracks = [...(input.tracks ?? []), ...input.schedule];
  }

  const width = input.width ?? input.size ?? SIZE;
  const height = input.height ?? input.size ?? SIZE;
  const miners = (input.miners ?? input.starts ?? []).map((miner, i) => minerOf(miner, i, width));
  const exits = (input.exits ?? []).map((exit, i) => exitOf(exit, i, width));
  const shelters = new Set([...(input.shelters ?? []), ...(input.supportedCells ?? []), ...(input.safeCells ?? [])]);
  const tracks = [...(input.tracks ?? []), ...(input.beads ?? [])];
  const blockedAt = normalizeBlockedAt(input);
  for (const [time, cells] of Object.entries(blockedAt)) {
    const t = Number(time);
    if (!input.occupancy) input.occupancy = [];
    if (!input.occupancy[t]) input.occupancy[t] = [];
    for (const cell of cells) if (!input.occupancy[t].includes(cell)) input.occupancy[t].push(cell);
  }

  const maxTrackTime = tracks.reduce((max, track) => {
    const path = straightPath(track, width);
    return Math.max(max, (track.start ?? 0) + Math.max(0, path.length - 1));
  }, 0);
  const maxBlockedTime = Object.keys(blockedAt).reduce((max, t) => Math.max(max, Number(t)), 0);
  const horizon = input.horizon ?? Math.max(12, maxTrackTime, maxBlockedTime) + 4;
  const frostWaves = input.frostWaves
    ?? input.waves?.map((wave, i) => (wave.armorHits?.length ? (wave.depth ?? i + 1) : -1)).filter(n => n > 0)
    ?? [];

  return {
    width, height,
    mode: input.mode ?? 'conservative',
    miners, exits, shelters, tracks,
    occupancy: input.occupancy ?? [],
    blockedAt,
    staticBlocked: new Set([...(input.blockedCells ?? []), ...(input.staticBlocked ?? [])]),
    horizon,
    maxSteps: input.maxSteps ?? horizon,
    exitCooldown: input.exitCooldown ?? 1,
    currentTime: input.currentTime ?? 0,
    frostWaves,
    explicitRoutes: input.routes,
  };
}

/** Cell occupied by a predicted bead at an integer sub-step. */
export function beadAtTime(track: BeadTrack, time: number, width = SIZE): number | undefined {
  const path = straightPath(track, width);
  if (!path.length) return undefined;
  const start = track.start ?? 0;
  if (time < start) return undefined;
  const offset = Math.min(time - start, path.length - 1);
  return path[offset];
}

export function buildOccupancy(input: EvacuationInput): Map<number, Map<number, string | number>> {
  const options = normalizeInput(input);
  const result = new Map<number, Map<number, string | number>>();
  const set = (time: number, index: number, id: string | number) => {
    if (!result.has(time)) result.set(time, new Map());
    result.get(time)!.set(index, id);
  };

  for (let t = 0; t <= options.horizon; t++) {
    options.occupancy[t]?.forEach(index => set(t, index, `cell-${index}`));
    for (const track of options.tracks) {
      const index = beadAtTime(track, t, options.width);
      if (index !== undefined) set(t, index, track.id ?? `bead-${index}`);
    }
    for (const index of options.staticBlocked) set(t, index, 'terrain');
  }
  return result;
}

function isSheltered(index: number, options: NormalizedOptions, time?: number, occupancy?: Map<number, Map<number, string | number>>): boolean {
  if (options.shelters.has(index)) return true;
  const y = Math.floor(index / options.width);
  if (y === options.height - 1) return true;
  // A settled bead/floor immediately below can also provide support.
  if (time !== undefined && occupancy?.get(time)?.has(index + options.width)) return true;
  return false;
}

export function windowsFromTimes(blockedTimes: number[], horizon: number): TimeWindow[] {
  const blocked = new Set(blockedTimes);
  const windows: TimeWindow[] = [];
  let state: 'open' | 'blocked' = blocked.has(0) ? 'blocked' : 'open';
  let start = 0;
  for (let t = 1; t <= horizon; t++) {
    const nextState = blocked.has(t) ? 'blocked' : 'open';
    if (nextState !== state) {
      windows.push({ start, end: t - 1, state });
      state = nextState;
      start = t;
    }
  }
  windows.push({ start, end: blocked.has(horizon) ? null : horizon, state });
  return windows;
}

export function describeTimeWindow(window: TimeWindow): string {
  const range = window.end === null ? `第 ${window.start} 子步起` : window.start === window.end ? `第 ${window.start} 子步` : `第 ${window.start}–${window.end} 子步`;
  return `${range}${window.state === 'open' ? '可通' : '被挡'}`;
}

export function buildExitPreviews(input: EvacuationInput): ExitPreview[] {
  const options = normalizeInput(input);
  const occupancy = buildOccupancy(input);
  return options.exits.map((exit, order) => {
    const blockedTimes: number[] = [];
    let nextBlockedBead: string | number | undefined;
    for (let t = 0; t <= options.horizon; t++) {
      const bead = occupancy.get(t)?.get(exit.index);
      if (bead !== undefined) {
        blockedTimes.push(t);
        if (t > options.currentTime && nextBlockedBead === undefined) nextBlockedBead = bead;
      }
    }
    const uniqueBlocked = [...new Set(blockedTimes)].sort((a, b) => a - b);
    const windows = windowsFromTimes(uniqueBlocked, options.horizon);
    const blockedWindows = windows.filter(w => w.state === 'blocked');
    const openWindows = windows.filter(w => w.state === 'open');
    const finalClear = !occupancy.get(options.horizon)?.has(exit.index);
    const nextBlockedTime = uniqueBlocked.find(t => t > options.currentTime);
    const preview: ExitPreview = {
      ...exit,
      label: exit.label ?? exitLabel(order),
      finalClear,
      reachable: false,
      openWindows,
      blockedWindows,
      blockedTimes: uniqueBlocked,
      nextBlockedTime,
      nextBlockedBead,
      description: '',
    };
    preview.description = formatExitPreview(preview);
    return preview;
  });
}

export function formatExitPreview(preview: ExitPreview): string {
  const initial = preview.finalClear ? '终盘畅通' : '终盘被占';
  const chronological = [...preview.openWindows, ...preview.blockedWindows].sort((a, b) => a.start - b.start);
  const windows = chronological.map(window => {
    if (window.state !== 'blocked') return describeTimeWindow(window);
    const blocker = preview.blockedTimes.includes(window.start) && preview.nextBlockedBead !== undefined && window.start === preview.nextBlockedTime
      ? `（${preview.nextBlockedBead} 即将占用）`
      : '';
    return describeTimeWindow(window) + blocker;
  }).join('，');
  return [`${preview.label}：${initial}`, windows].filter(Boolean).join('；') + '。';
}

interface BfsNode {
  index: number;
  time: number;
  steps: TimedRouteStep[];
  blockers: BlockedMoment[];
}

function reservationAllows(index: number, time: number, reserved: Map<string, number>, cooldown: number): boolean {
  const reopen = reserved.get(String(index));
  return reopen === undefined || time >= reopen;
}

function reserveExit(index: number, arrival: number, reserved: Map<string, number>, cooldown: number) {
  const key = String(index);
  reserved.set(key, Math.max(reserved.get(key) ?? 0, arrival + cooldown));
}

/**
 * Time-expanded route. Conservative checks the post-bead cell; rescue may
 * enter before beads and makes a bead wait when it claims its target cell.
 */
export function findTimedRoute(
  start: number,
  exits: number[] | ExitDef[],
  input: EvacuationInput = {},
  reserved: Map<string, number> = new Map(),
  busy: Set<string> = new Set(),
): EvacuationRoute {
  const options = normalizeInput({ ...input, exits });
  const occupancy = buildOccupancy({ ...input, exits });
  const exitIndexes = new Set(options.exits.map(e => e.index));
  const exitById = new Map(options.exits.map(e => [e.index, e]));
  const mode = options.mode;
  const maxTime = options.maxSteps;

  const queue: BfsNode[] = [{
    index: start,
    time: options.currentTime,
    steps: [{ time: options.currentTime, index: start, action: 'start' }],
    blockers: [],
  }];
  const visited = new Set<string>([`${start}:${options.currentTime}`]);
  let best: BfsNode | undefined;

  while (queue.length) {
    const node = queue.shift()!;
    if (exitIndexes.has(node.index) && node.time > options.currentTime) {
      if (reservationAllows(node.index, node.time, reserved, options.exitCooldown)) {
        best = node;
        break;
      }
    }
    if (node.time >= maxTime) continue;

    const distanceToExit = (index: number) => Math.min(...options.exits.map(exit => {
      const a = xyOf(index, options.width);
      const b = xyOf(exit.index, options.width);
      return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    }));
    const neighbours = adjacentIndices(node.index, options.width, options.height);
    const candidates = [...neighbours, node.index];
    for (const next of candidates) {
      const nextTime = node.time + 1;
      const key = `${next}:${nextTime}`;
      if (visited.has(key)) continue;
      if (busy.has(`${next}:${nextTime}`)) continue;
      if (options.staticBlocked.has(next)) continue;

      const waiting = next === node.index;
      if (waiting && !isSheltered(node.index, options, node.time, occupancy)) continue;

      if (!waiting) {
        if (mode === 'rescue') {
          // Miner acts first: it cannot enter a cell occupied at the start.
          if (occupancy.get(node.time)?.has(next)) continue;
        } else if (occupancy.get(nextTime)?.has(next)) {
          // Conservative beads fall first. A sheltered wait can still record
          // this denied move through the waiting branch below.
          continue;
        }
      }

      if (exitIndexes.has(next) && !reservationAllows(next, nextTime, reserved, options.exitCooldown)) continue;

      const steps = [...node.steps];
      const blockers = [...node.blockers];
      const predictedBead = mode === 'rescue' && !exitIndexes.has(next) ? occupancy.get(nextTime)?.get(next) : undefined;
      if (waiting) {
        const collidingBead = occupancy.get(nextTime)?.get(node.index);
        const deniedTarget = neighbours
          .filter(index => distanceToExit(index) < distanceToExit(node.index))
          .find(index => occupancy.get(nextTime)?.has(index) || options.staticBlocked.has(index));
        steps.push({
          time: nextTime, index: node.index, from: node.index, action: 'wait',
          message: deniedTarget !== undefined ? `第 ${nextTime} 子步前路被落珠挡住，在避险格等待` : '在有承托的避险格等待一拍',
          blockedBy: collidingBead,
        });
        if (deniedTarget !== undefined) {
          blockers.push({ time: nextTime, index: deniedTarget, kind: 'miner-blocked', minerId: '', message: `第 ${nextTime} 子步前路 #${deniedTarget} 被落珠占用` });
        }
        if (collidingBead !== undefined) {
          blockers.push({ time: nextTime, index: node.index, kind: 'bead-wait', beadId: collidingBead, minerId: '', message: `${collidingBead} 撞到等待中的矿工，暂等一拍` });
        }
      } else {
        const isExit = exitIndexes.has(next);
        steps.push({
          time: nextTime, index: next, from: node.index, action: isExit ? 'exit' : 'move',
          message: isExit ? `第 ${nextTime} 子步到达出口并离开` : predictedBead !== undefined ? `抢先占格，${predictedBead} 暂等` : undefined,
          blockedBy: predictedBead,
        });
        if (predictedBead !== undefined) {
          blockers.push({ time: nextTime, index: next, kind: 'bead-wait', beadId: predictedBead, minerId: '', message: `${predictedBead} 撞到矿工，暂等一拍` });
        }
      }

      visited.add(key);
      queue.push({ index: next, time: nextTime, steps, blockers });
    }
  }

  if (!best) {
    return { minerId: '', reachable: false, steps: [], path: [start], blockedMoments: [] };
  }

  const route: EvacuationRoute = {
    minerId: '',
    exitId: exitById.get(best.index)?.id,
    exitIndex: best.index,
    reachable: true,
    steps: best.steps,
    path: best.steps.map(s => s.index),
    arrivalTime: best.time,
    blockedMoments: best.blockers,
  };
  if (route.exitIndex !== undefined) reserveExit(route.exitIndex, best.time, reserved, options.exitCooldown);
  for (const step of best.steps) busy.add(`${step.index}:${step.time}`);
  return route;
}

/** Static final-board BFS. This intentionally reproduces the wrong naive answer. */
export function findFinalOnlyRoute(start: number, exits: number[] | ExitDef[], input: EvacuationInput = {}): number[] | undefined {
  const options = normalizeInput({ ...input, exits });
  const finalBlocked = new Set<number>(options.staticBlocked);
  for (const track of options.tracks) {
    const path = straightPath(track, options.width);
    if (path.length) finalBlocked.add(path[path.length - 1]);
  }
  for (const index of options.occupancy[options.horizon] ?? []) finalBlocked.add(index);
  for (const index of input.blockedCells ?? []) finalBlocked.add(index);

  const targets = new Set(options.exits.map(e => e.index));
  const queue: Array<{ index: number; path: number[] }> = [{ index: start, path: [start] }];
  const visited = new Set([start]);
  while (queue.length) {
    const node = queue.shift()!;
    if (targets.has(node.index) && node.path.length > 1) return node.path;
    for (const next of adjacentIndices(node.index, options.width, options.height)) {
      if (visited.has(next) || finalBlocked.has(next)) continue;
      visited.add(next);
      queue.push({ index: next, path: [...node.path, next] });
    }
  }
  return undefined;
}

function toReplayMarkers(report: Omit<EvacuationReport, 'replay'>): ReplayMarker[] {
  const markers: ReplayMarker[] = [];
  for (const route of report.routes) {
    markers.push({ type: 'route', minerId: route.minerId, text: `${route.minerId} 实际路线：${route.path.map(i => `#${i}`).join(' → ')}` });
    if (route.exitIndex !== undefined) markers.push({ type: 'exit', index: route.exitIndex, minerId: route.minerId, time: route.arrivalTime, text: `${route.minerId} 于第 ${route.arrivalTime} 子步从 #${route.exitIndex} 撤离` });
  }
  for (const block of report.blockedMoments) {
    markers.push({ type: 'blocked', time: block.time, index: block.index, minerId: block.minerId, text: block.message });
  }
  for (const wave of report.frostWaves) {
    markers.push({ type: 'frost', wave, text: `回看标记：第 ${wave} 波为清霜波` });
  }
  return markers;
}

/**
 * Plan all miners. The object form is the richest API; positional arguments
 * are also accepted for compact fixtures.
 */
export function planEvacuation(first?: EvacuationInput | number[] | MinerState[], maybeExits?: number[] | ExitDef[] | EvacuationInput, maybeOptions?: EvacuationInput | EvacuationMode): EvacuationReport {
  const preliminary = normalizeInput(first as EvacuationInput, maybeExits as EvacuationInput['exits'], maybeOptions);
  const merged: EvacuationInput = {
    ...(first && typeof first === 'object' && !Array.isArray(first) ? first as EvacuationInput : {}),
    ...(maybeExits && typeof maybeExits === 'object' && !Array.isArray(maybeExits) ? maybeExits as EvacuationInput : {}),
    ...(maybeOptions && typeof maybeOptions === 'object' ? maybeOptions as EvacuationInput : {}),
    miners: preliminary.miners,
    exits: preliminary.exits,
    mode: preliminary.mode,
  };
  const normalized = normalizeInput(merged);
  const reserved = new Map<string, number>();
  const busy = new Set<string>();
  const routes: EvacuationRoute[] = [];
  const actualRoute: Record<string, number[]> = {};
  const blockedMoments: BlockedMoment[] = [];

  for (const miner of normalized.miners) {
    let route: EvacuationRoute;
    const explicit = normalized.explicitRoutes?.[miner.id];
    if (explicit) {
      const path = explicit.map(step => typeof step === 'number' ? step : step.index);
      route = {
        minerId: miner.id, reachable: path.length > 0 && normalized.exits.some(e => e.index === path[path.length - 1]),
        steps: path.map((index, time) => ({ time, index, action: time === 0 ? 'start' : 'move' })),
        path, arrivalTime: path.length - 1, blockedMoments: [],
        exitIndex: normalized.exits.find(e => e.index === path[path.length - 1])?.index,
        exitId: normalized.exits.find(e => e.index === path[path.length - 1])?.id,
      };
      if (route.exitIndex !== undefined) reserveExit(route.exitIndex, route.arrivalTime!, reserved, normalized.exitCooldown);
    } else {
      route = findTimedRoute(miner.index, normalized.exits, merged, reserved, busy);
      route.minerId = miner.id;
    }
    for (const step of route.steps) busy.add(`${step.index}:${step.time}`);
    routes.push(route);
    actualRoute[miner.id] = route.path;
    blockedMoments.push(...route.blockedMoments.map(b => ({ ...b, minerId: b.minerId ?? miner.id })));
  }

  const exitPreviews = buildExitPreviews(merged).map(preview => {
    let earliestTime: number | undefined;
    for (const miner of normalized.miners) {
      const independent = findTimedRoute(miner.index, [preview.index], merged);
      if (independent.reachable && independent.arrivalTime !== undefined) {
        earliestTime = Math.min(earliestTime ?? Infinity, independent.arrivalTime);
      }
    }
    return { ...preview, reachable: earliestTime !== undefined, earliestTime };
  });

  const evacuated = routes.filter(r => r.reachable).map(r => r.minerId);
  const remaining = normalized.miners.map(m => m.id).filter(id => !evacuated.includes(id));
  let staticRoute: number[] | undefined;
  let warning: string | undefined;
  const firstMiner = normalized.miners[0];
  if (firstMiner) {
    staticRoute = findFinalOnlyRoute(firstMiner.index, normalized.exits, merged);
    if (staticRoute) {
      const naiveTime = staticRoute.length - 1;
      const blockedExit = exitPreviews.find(p => p.index === staticRoute![staticRoute!.length - 1] && p.blockedTimes.includes(naiveTime));
      if (blockedExit) {
        warning = `仅按终盘找路会误判：${blockedExit.label}终盘畅通，但第 ${naiveTime} 子步将被落珠占用；必须等待或改走其他出口。`;
      }
    }
  }

  const base = {
    mode: normalized.mode,
    order: normalized.mode === 'rescue' ? 'miners-first' as const : 'beads-first' as const,
    horizon: normalized.horizon,
    routes, exitPreviews, evacuated, remaining, blockedMoments,
    frostWaves: normalized.frostWaves,
    actualRoute, warning, staticRoute,
  };
  return { ...base, replay: toReplayMarkers(base) };
}

export const previewEvacuation = planEvacuation;
export const getEvacuationPreview = planEvacuation;
export const buildEvacuationPreview = planEvacuation;
export const createEvacuationPreview = planEvacuation;
export const createEvacuationPlan = planEvacuation;
export const buildEvacuationPlan = planEvacuation;
export const evacuate = planEvacuation;
export const evacuateMiners = planEvacuation;
export const runEvacuation = simulateEvacuation;
export const runEvacuationTurn = simulateEvacuation;
export const simulateEvacuationTurn = simulateEvacuation;
export const planEvacuationRoute = findTimedRoute;
export const findEvacuationRoute = findTimedRoute;
export const findEscapeRoute = findTimedRoute;
export const planMinerRoute = findTimedRoute;
export const findRoute = findTimedRoute;
export const findPath = findTimedRoute;
export const getRoute = findTimedRoute;
export const getPath = findTimedRoute;
export const getExitWindows = buildExitPreviews;
export const getBlockedWindows = buildExitPreviews;
export const buildTimeWindows = buildExitPreviews;
export const getTimeWindows = windowsFromTimes;
export const timeWindows = windowsFromTimes;

export function canBeadEnter(index: number, miners: Array<number | MinerState> | Set<number>, blockedCells: Iterable<number> = []): boolean {
  const minerCells = miners instanceof Set ? miners : new Set(miners.map(miner => typeof miner === 'number' ? miner : miner.index));
  return !minerCells.has(index) && !new Set(blockedCells).has(index);
}
export const CONSERVATIVE_MODE = 'conservative' as const;
export const RESCUE_MODE = 'rescue' as const;

export function createReplay(input: EvacuationInput): ReplayMarker[] {
  return planEvacuation(input).replay;
}
export const buildReplay = createReplay;

export const evacuationPlanner = {
  plan: planEvacuation,
  preview: previewEvacuation,
  simulate: simulateEvacuation,
  simulateBeadFall,
  findRoute: findTimedRoute,
  findFinalOnlyRoute,
  exitWindows: buildExitPreviews,
  createReplay,
};

export default evacuationPlanner;

export interface RuntimeBead {
  id: string;
  index: number;
  path: number[];
  pathIndex: number;
}

export interface BeadSubstepEvent {
  time: number;
  beadId: string;
  from: number;
  to?: number;
  status: 'moved' | 'waiting' | 'settled';
  reason?: 'miner' | 'bead' | 'terrain' | 'boundary';
  blockedBy?: string;
}

export interface BeadFallResult {
  beads: RuntimeBead[];
  events: BeadSubstepEvent[];
  substeps: BeadSubstepEvent[][];
  blockedMoments: BlockedMoment[];
}

/**
 * One gravity sub-step. Beads are processed bottom-up; an occupied miner cell
 * is a hard target block, so an ordinary bead can never enter it.
 */
export function fallOneSubstep(
  beads: RuntimeBead[],
  minerAt: Map<number, string>,
  staticBlocked: Set<number>,
  width = SIZE,
  height = SIZE,
  time = 1,
): { beads: RuntimeBead[]; events: BeadSubstepEvent[]; blocked: BlockedMoment[] } {
  const ordered = beads.map((bead, order) => ({ bead, order }))
    .sort((a, b) => Math.floor(b.bead.index / width) - Math.floor(a.bead.index / width) || a.order - b.order);
  const occupied = new Map<number, string>();
  for (const bead of beads) occupied.set(bead.index, bead.id);
  const events: BeadSubstepEvent[] = [];
  const blocked: BlockedMoment[] = [];

  for (const { bead } of ordered) {
    const from = bead.index;
    let target: number;
    if (bead.path.length && bead.pathIndex + 1 < bead.path.length) target = bead.path[bead.pathIndex + 1];
    else target = from + width;

    const y = Math.floor(from / width);
    if (y >= height - 1 || target < 0 || target >= width * height) {
      events.push({ time, beadId: bead.id, from, status: 'settled', reason: 'boundary' });
      continue;
    }
    if (staticBlocked.has(target)) {
      events.push({ time, beadId: bead.id, from, to: target, status: 'waiting', reason: 'terrain' });
      continue;
    }
    const minerId = minerAt.get(target);
    if (minerId) {
      events.push({ time, beadId: bead.id, from, to: target, status: 'waiting', reason: 'miner', blockedBy: minerId });
      blocked.push({ time, index: target, kind: 'bead-wait', beadId: bead.id, minerId, message: `第 ${time} 子步：${bead.id} 撞到 ${minerId}，暂等` });
      continue;
    }
    const occupant = occupied.get(target);
    if (occupant && occupant !== bead.id) {
      events.push({ time, beadId: bead.id, from, to: target, status: 'waiting', reason: 'bead', blockedBy: occupant });
      continue;
    }

    occupied.delete(from);
    occupied.set(target, bead.id);
    bead.index = target;
    if (bead.path.length && bead.pathIndex + 1 < bead.path.length) bead.pathIndex++;
    events.push({ time, beadId: bead.id, from, to: target, status: 'moved' });
  }

  return { beads, events, blocked };
}

/** Standalone multi-substep bead collision check. */
export function simulateBeadFall(input: EvacuationInput = {}): BeadFallResult {
  const options = normalizeInput(input);
  const beads: RuntimeBead[] = options.tracks.map((track, i) => {
    const path = straightPath(track, options.width);
    const index = track.index ?? path[0] ?? 0;
    return { id: String(track.id ?? `B${i + 1}`), index, path, pathIndex: 0 };
  });
  const minerAt = new Map(options.miners.map(miner => [miner.index, miner.id]));
  const events: BeadSubstepEvent[] = [];
  const substeps: BeadSubstepEvent[][] = [];
  const blockedMoments: BlockedMoment[] = [];
  const totalSteps = (input as EvacuationInput & { substeps?: number }).substeps ?? 8;

  for (let time = 1; time <= totalSteps; time++) {
    const result = fallOneSubstep(beads, minerAt, options.staticBlocked, options.width, options.height, time);
    events.push(...result.events);
    substeps.push(result.events);
    blockedMoments.push(...result.blocked);
    if (!result.events.some(event => event.status === 'moved' || event.status === 'waiting' && event.reason === 'miner')) break;
  }
  return { beads, events, substeps, blockedMoments };
}

export interface DynamicEvacuationReport extends EvacuationReport {
  beadEvents: BeadSubstepEvent[];
  beadSubsteps: BeadSubstepEvent[][];
  finalBeads: { id: string; index: number }[];
  finalMiners: MinerState[];
}

type MinerAction = number | 'wait' | 'up' | 'down' | 'left' | 'right' | { to?: number; index?: number; move?: string };

function actionTarget(action: MinerAction | undefined, index: number, width: number): number | undefined {
  if (action === undefined) return undefined;
  if (typeof action === 'number') return action;
  if (action === 'wait') return index;
  if (action === 'up') return index - width;
  if (action === 'down') return index + width;
  if (action === 'left') return index - 1;
  if (action === 'right') return index + 1;
  if (typeof action === 'object') {
    const direct = action.to ?? action.index;
    if (direct !== undefined) return direct;
    const direction = action.move;
    if (direction === 'up') return index - width;
    if (direction === 'down') return index + width;
    if (direction === 'left') return index - 1;
    if (direction === 'right') return index + 1;
  }
  return undefined;
}

/**
 * Mode-aware dynamic simulation. Rescue moves miners before beads;
 * conservative moves them after the bead phase.
 */
export function simulateEvacuation(first?: EvacuationInput | number[] | MinerState[], maybeExits?: number[] | ExitDef[] | EvacuationInput, maybeOptions?: EvacuationInput | EvacuationMode): DynamicEvacuationReport {
  const base = planEvacuation(first, maybeExits, maybeOptions);
  const options = normalizeInput(first as EvacuationInput, maybeExits as EvacuationInput['exits'], maybeOptions);
  const raw = (first && typeof first === 'object' && !Array.isArray(first) ? first : {}) as EvacuationInput & {
    actions?: Record<string, MinerAction[]>;
    minerActions?: Record<string, MinerAction[]>;
    substeps?: number;
  };
  const actions = raw.actions ?? raw.minerActions ?? {};
  const beads: RuntimeBead[] = options.tracks.map((track, i) => {
    const path = straightPath(track, options.width);
    const index = track.index ?? path[0] ?? 0;
    return { id: String(track.id ?? `B${i + 1}`), index, path, pathIndex: 0 };
  });
  const miners = options.miners.map(miner => ({ ...miner }));
  const active = new Set(miners.map(miner => miner.id));
  const paths: Record<string, number[]> = Object.fromEntries(miners.map(miner => [miner.id, [miner.index]]));
  const exitReadyAt = new Map<number, number>();
  const dynamicBlocks: BlockedMoment[] = [];
  const beadEvents: BeadSubstepEvent[] = [];
  const beadSubsteps: BeadSubstepEvent[][] = [];
  const steps = raw.substeps ?? Math.min(12, Math.max(4, base.horizon));

  const minerPhase = (time: number) => {
    for (const miner of miners) {
      if (!active.has(miner.id)) continue;
      const scripted = actions[miner.id]?.[time - 1];
      const planned = base.routes.find(route => route.minerId === miner.id)?.steps.find(step => step.time === time)?.index;
      const target = actionTarget(scripted, miner.index, options.width) ?? planned ?? miner.index;
      if (target === miner.index) {
        paths[miner.id].push(miner.index);
        continue;
      }
      if (!adjacentIndices(miner.index, options.width, options.height).includes(target)) {
        dynamicBlocks.push({ time, index: target, minerId: miner.id, kind: 'miner-blocked', message: `${miner.id} 的行动超出相邻一格，留在 #${miner.index}` });
        paths[miner.id].push(miner.index);
        continue;
      }
      if (beads.some(bead => bead.index === target)) {
        dynamicBlocks.push({ time, index: target, minerId: miner.id, kind: 'miner-blocked', message: `第 ${time} 子步：${miner.id} 不能进入珠子占用的 #${target}` });
        paths[miner.id].push(miner.index);
        continue;
      }
      const exit = options.exits.find(item => item.index === target);
      if (exit) {
        const ready = exitReadyAt.get(target) ?? options.currentTime;
        if (time < ready) {
          dynamicBlocks.push({ time, index: target, minerId: miner.id, kind: 'cooldown', message: `第 ${time} 子步：出口 #${target} 尚未到下一拍` });
          paths[miner.id].push(miner.index);
          continue;
        }
        miner.index = target;
        paths[miner.id].push(target);
        active.delete(miner.id);
        exitReadyAt.set(target, time + options.exitCooldown);
        continue;
      }
      miner.index = target;
      paths[miner.id].push(target);
    }
  };

  for (let time = 1; time <= steps; time++) {
    if (options.mode === 'rescue') minerPhase(time);
    const minerAt = new Map(miners.filter(miner => active.has(miner.id)).map(miner => [miner.index, miner.id]));
    const result = fallOneSubstep(beads, minerAt, options.staticBlocked, options.width, options.height, time);
    beadEvents.push(...result.events);
    beadSubsteps.push(result.events);
    dynamicBlocks.push(...result.blocked);
    if (options.mode === 'conservative') minerPhase(time);
    const allBeadsSettled = result.events.every(event => event.status === 'settled');
    const allMinersOut = miners.every(miner => !active.has(miner.id));
    if (allBeadsSettled && allMinersOut) break;
  }

  const finalMiners = miners.filter(miner => active.has(miner.id));
  const dynamicEvacuated = miners.filter(miner => !active.has(miner.id)).map(miner => miner.id);
  const blockedMoments = [...base.blockedMoments, ...dynamicBlocks];
  const actualRoute = { ...base.actualRoute, ...paths };
  const mergedBase = { ...base, blockedMoments, actualRoute };
  return {
    ...base,
    evacuated: dynamicEvacuated.length ? dynamicEvacuated : base.evacuated,
    remaining: finalMiners.map(miner => miner.id),
    blockedMoments,
    actualRoute,
    replay: toReplayMarkers(mergedBase),
    beadEvents,
    beadSubsteps,
    finalBeads: beads.map(({ id, index }) => ({ id, index })),
    finalMiners,
  };
}


/** Build a straight vertical bead track from board coordinates. */
export function verticalTrack(x: number, fromY: number, toY: number, size = SIZE, id?: string | number): BeadTrack {
  return { id, path: Array.from({ length: toY - fromY + 1 }, (_, n) => cellIndex(x, fromY + n, size)) };
}
