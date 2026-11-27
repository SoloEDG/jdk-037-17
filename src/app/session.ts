import { computed, shallowRef, ref } from 'vue';
import { makeSource, openBoard, packAroundMiners } from '../features/board';
import { levels, initialTally, tallyWave, finishTurn } from '../features/objectives';
import { addResult, isUnlocked, readRecords, writeRecords } from '../features/progress';
import { playTurn, useSelection } from '../features/swap';
import {
  deriveFallTracks,
  offsetTracks,
  planEvacuation,
  trackDuration,
  type EvacuationInput,
  type EvacuationMode,
  type EvacuationReport,
} from '../features/evacuation';
import type { MinerState } from '../shared/evacuation';
import type { Result } from '../shared/levels';
import type { Turn } from '../shared/turn';

function wait(ms: number) {
  return new Promise<void>(resolve => setTimeout(resolve, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms));
}

function initialStage() {
  try {
    const query = new URLSearchParams(window.location.search).get('stage');
    const fromQuery = query ? Number(query) : NaN;
    if (Number.isInteger(fromQuery) && levels[fromQuery - 1]) return fromQuery;
    if (decodeURIComponent(window.location.hash).includes('清霜')) {
      return levels.find(level => level.name.includes('清霜'))?.id ?? 1;
    }
  } catch {
    // Non-browser environments fall back to stage 1.
  }
  return 1;
}

export function useSession() {
  const records = shallowRef(readRecords());
  const stage = ref(initialStage());
  const level = computed(() => levels[stage.value - 1]);
  let source = makeSource(level.value.seed);
  const grid = shallowRef(openBoard(level.value, source));
  const moves = ref(level.value.moves);
  const tally = shallowRef(initialTally());
  const result = shallowRef<Result | null>(null);
  const showResult = ref(false);
  const busy = ref(false);
  const hits = shallowRef<number[]>([]);
  const note = ref('就绪');
  const depth = ref(0);
  const combo = ref<string | null>(null);
  const selection = useSelection();
  const evacMode = ref<EvacuationMode>('conservative');
  const miners = shallowRef<MinerState[]>([]);
  const evacuatedIds = shallowRef<string[]>([]);
  const evacReport = shallowRef<EvacuationReport | null>(null);
  const lastEvacInput = shallowRef<EvacuationInput | null>(null);
  const evacPreview = computed<EvacuationReport | null>(() => lastEvacInput.value
    ? planEvacuation({ ...lastEvacInput.value, mode: evacMode.value })
    : null);

  const evacuationConfig = computed(() => level.value.evacuation ?? null);
  const evacOverlay = computed(() => {
    const config = evacuationConfig.value;
    if (!config) return null;
    const report = evacReport.value;
    return {
      exits: config.exits,
      shelters: config.shelters,
      miners: miners.value,
      buriedMiners: config.buriedMiners,
      routeCells: report?.routes.flatMap(route => route.path.map(index => ({ index, label: route.minerId }))) ?? [],
      blockedCells: [...new Set(report?.blockedMoments.map(item => item.index) ?? [])],
      mode: evacMode.value,
    };
  });

  function minerId(index: number) {
    return `M${index}`;
  }

  function resetEvacuation() {
    const config = level.value.evacuation;
    evacMode.value = config?.defaultMode ?? 'conservative';
    evacReport.value = null;
    lastEvacInput.value = null;
    evacuatedIds.value = [];
    if (!config) {
      miners.value = [];
      return;
    }
    miners.value = (config.activeMiners ?? []).map(index => ({ id: minerId(index), index }));
    const board = grid.value;
    for (const miner of miners.value) board.pieces[miner.index] = null;
    board.miners = miners.value;
    grid.value = { ...board };
  }

  function setEvacMode(mode: EvacuationMode) {
    evacMode.value = mode;
  }

  function processEvacuation(turn: Extract<Turn, { legal: true }>) {
    const config = level.value.evacuation;
    if (!config) {
      miners.value = [];
      evacReport.value = null;
      return;
    }

    const current = miners.value.slice();
    for (const index of config.buriedMiners ?? []) {
      const id = minerId(index);
      const freed = turn.final.armor[index] <= 0;
      const known = current.some(miner => miner.id === id) || evacuatedIds.value.includes(id);
      if (freed && !known) current.push({ id, index });
    }

    const tracks = [] as ReturnType<typeof deriveFallTracks>;
    let beforeWave = turn.swap;
    let timeOffset = 0;
    const frostWaves: number[] = [];
    for (const wave of turn.waves) {
      if (wave.armorHits.length) frostWaves.push(wave.depth);
      const localTracks = deriveFallTracks(beforeWave, wave.cleared, wave.board);
      tracks.push(...offsetTracks(localTracks, timeOffset));
      timeOffset += trackDuration(localTracks) + 1;
      beforeWave = wave.board;
    }

    const evacInput: EvacuationInput = {
      miners: current,
      exits: config.exits.map((index, order) => ({ index, id: `exit-${order}`, label: config.exitLabels?.[order] })),
      shelters: config.shelters,
      tracks,
      mode: evacMode.value,
      frostWaves,
      horizon: Math.max(18, timeOffset + 8),
    };
    lastEvacInput.value = evacInput;
    const report = planEvacuation(evacInput);
    evacReport.value = report;

    if (report.evacuated.length) {
      const evacuated = tally.value.evacuated + report.evacuated.length;
      tally.value = { ...tally.value, evacuated, rescued: evacuated, miners: evacuated };
      evacuatedIds.value = [...evacuatedIds.value, ...report.evacuated];
    }

    const gone = new Set(report.evacuated);
    const nextMiners = current
      .filter(miner => !gone.has(miner.id))
      .map(miner => {
        const route = report.routes.find(item => item.minerId === miner.id);
        if (!route?.reachable && route && route.path.length > 1) {
          return { ...miner, index: route.path[route.path.length - 1] };
        }
        return miner;
      });
    miners.value = nextMiners;

    let board: typeof turn.final = { ...turn.final, miners: nextMiners };
    // Packing treats the new miner cells as blockers. Surplus top/refill beads
    // remain unplaced for the next legal exchange rather than overwriting a miner.
    board = packAroundMiners(board, nextMiners);
    board.miners = nextMiners;
    grid.value = board;

    if (report.evacuated.length) note.value = `已撤出 ${report.evacuated.length} 名矿工`;
    else if (report.blockedMoments.length) note.value = '矿工遇阻，留在场上等待下一合法交换';
  }

  function start(id = stage.value) {
    // A deep-linked current stage can be restarted even before its progress
    // record exists; choosing another stage still respects unlock records.
    if (busy.value || !levels[id - 1] || (id !== stage.value && !isUnlocked(id, records.value))) return;
    stage.value = id;
    source = makeSource(level.value.seed);
    grid.value = openBoard(level.value, source);
    moves.value = level.value.moves;
    tally.value = initialTally();
    result.value = null;
    showResult.value = false;
    note.value = '就绪';
    depth.value = 0;
    combo.value = null;
    selection.clear();
    resetEvacuation();
  }

  async function select(index: number) {
    if (busy.value || result.value) return;
    const pair = selection.select(index);
    if (!pair) return;
    busy.value = true;
    const previous = grid.value;
    const turn = playTurn(previous, ...pair, source);
    grid.value = turn.swap;
    combo.value = null;
    depth.value = 0;
    await wait(85);
    if (!turn.legal) {
      grid.value = previous;
      note.value = '交换未形成消除';
      busy.value = false;
      return;
    }
    moves.value--;
    combo.value = turn.combo;
    for (const wave of turn.waves) {
      hits.value = [...wave.cleared, ...wave.created.map(item => item.index)];
      depth.value = wave.depth;
      note.value = `消除 ${wave.cleared.length} 枚`;
      await wait(146);
      tally.value = tallyWave(tally.value, wave);
      grid.value = wave.board;
      hits.value = [];
      await wait(110);
    }
    grid.value = turn.final;
    if (turn.reshuffled) note.value = '棋盘已重排';
    processEvacuation(turn);
    const settled = finishTurn(level.value, tally.value, moves.value);
    if (settled) {
      result.value = settled;
      showResult.value = true;
      if (settled.won) {
        records.value = addResult(records.value, settled);
        if (!writeRecords(records.value)) note.value = '本场成绩无法写入浏览器存储';
      }
    }
    busy.value = false;
  }

  if (stage.value !== 1) start(stage.value);

  return { levels, level, stage, records, grid, moves, tally, result, showResult, busy, hits, note, depth, combo,
    selected: selection.selected, start, select,
    evacMode, setEvacMode, miners, evacReport, evacPreview, evacOverlay, evacuationConfig };
}
