<script setup lang="ts">
import { CELL_COUNT, SIZE, type Color, type Grid } from '../../../shared/board';
import type { EvacuationMode } from '../../../shared/evacuation';
import GemTile from './GemTile.vue';
import { ref } from 'vue';

export interface BoardEvacuationOverlay {
  exits?: number[];
  shelters?: number[];
  miners?: { id: string; index: number }[];
  buriedMiners?: number[];
  routeCells?: Array<number | { index: number; label?: string }>;
  blockedCells?: number[];
  mode?: EvacuationMode;
}

const props = defineProps<{
  grid: Grid;
  selected: number | null;
  hits: number[];
  busy: boolean;
  evacuation?: BoardEvacuationOverlay | null;
}>();
const emit = defineEmits<{ select: [index: number] }>();
const boardElement = ref<HTMLElement | null>(null);
const names: Record<Color, string> = { ruby: '红', amber: '黄', emerald: '绿', sapphire: '蓝', violet: '紫' };

function label(index: number) {
  const piece = props.grid.pieces[index];
  const armor = props.grid.armor[index];
  const miner = props.evacuation?.miners?.find(item => item.index === index);
  const buried = props.evacuation?.buriedMiners?.includes(index);
  const exitOrder = props.evacuation?.exits?.indexOf(index);
  return `第 ${Math.floor(index / SIZE) + 1} 行第 ${index % SIZE + 1} 列，${piece ? names[piece.color] + (piece.special ? '色特殊晶石' : '晶石') : '空格'}${armor ? '，' + armor + ' 层霜' : ''}${buried ? '，霜下有被困矿工' : ''}${miner ? '，矿工 ' + miner.id : ''}${exitOrder !== undefined && exitOrder >= 0 ? '，撤离出口' + (exitOrder + 1) : ''}`;
}

function routeLabel(index: number) {
  const cell = props.evacuation?.routeCells?.find(item => typeof item === 'object' && item.index === index) as { index: number; label?: string } | undefined;
  return cell?.label ?? '路线点';
}
function isRoute(index: number) {
  return props.evacuation?.routeCells?.some(item => typeof item === 'number' ? item === index : item.index === index) ?? false;
}
function minerAt(index: number) {
  return props.evacuation?.miners?.find(item => item.index === index);
}
function buriedAt(index: number) {
  return props.evacuation?.buriedMiners?.includes(index) && !minerAt(index);
}

function navigate(event: KeyboardEvent, index: number) {
  const target = ({
    ArrowLeft: index % SIZE ? index - 1 : index,
    ArrowRight: index % SIZE < SIZE - 1 ? index + 1 : index,
    ArrowUp: index - SIZE,
    ArrowDown: index + SIZE,
  } as Record<string, number>)[event.key];

  if (target === undefined) return;
  event.preventDefault();
  if (target >= 0 && target < CELL_COUNT) boardElement.value?.querySelector<HTMLButtonElement>(`[data-cell="${target}"]`)?.focus();
}
</script>

<template>
  <section class="board-shell" aria-label="晶石棋盘">
    <div class="columns" aria-hidden="true"><span v-for="char in 'ABCDEFGH'" :key="char">{{ char }}</span></div>
    <div class="rows" aria-hidden="true"><span v-for="row in SIZE" :key="row">{{ row }}</span></div>
    <div ref="boardElement" class="board-grid" :aria-busy="busy" data-testid="board">
      <button
        v-for="(piece, index) in grid.pieces" :key="index" type="button" class="cell"
        :data-cell="index" :data-color="piece?.color" :data-special="piece?.special" :data-armor="grid.armor[index]"
        :data-exit="evacuation?.exits?.includes(index) ? '' : undefined"
        :data-miner="minerAt(index)?.id"
        :aria-label="label(index)" :aria-pressed="selected === index" :aria-disabled="busy || !!minerAt(index)"
        :disabled="!!minerAt(index)"
        :class="{
          selected: selected === index,
          hit: hits.includes(index),
          frost: grid.armor[index] > 0,
          hard: grid.armor[index] > 1,
          exit: evacuation?.exits?.includes(index),
          shelter: evacuation?.shelters?.includes(index),
          miner: !!minerAt(index),
          buried: !!buriedAt(index),
          route: isRoute(index),
          blocked: evacuation?.blockedCells?.includes(index),
        }"
        @click="!busy && !minerAt(index) && emit('select', index)" @keydown="navigate($event, index)"
      >
        <GemTile v-if="piece && !minerAt(index)" :key="piece.id" :piece="piece" />
        <span v-if="evacuation?.shelters?.includes(index)" class="shelter-mark" aria-hidden="true">承</span>
        <span v-if="isRoute(index) && !minerAt(index) && !evacuation?.exits?.includes(index)" class="route-dot" :title="routeLabel(index)" aria-hidden="true"></span>
        <span v-if="evacuation?.exits?.includes(index)" class="exit-mark" data-testid="board-exit" aria-hidden="true">出口</span>
        <span v-if="buriedAt(index)" class="buried-mark" data-testid="board-buried-miner" aria-hidden="true">埋</span>
        <span v-if="minerAt(index)" class="miner-mark" :data-testid="'board-miner-' + minerAt(index)?.id" aria-hidden="true">⛏<small>{{ minerAt(index)?.id }}</small></span>
        <span v-if="evacuation?.blockedCells?.includes(index)" class="block-mark" data-testid="board-blocked" aria-hidden="true">!</span>
        <span v-if="grid.armor[index]" class="armor" aria-hidden="true">{{ grid.armor[index] }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.board-shell { display: grid; grid-template: 20px 1fr / 18px 1fr; padding: 11px 13px 13px 6px; background: #131b1e; border: 1px solid var(--line); border-radius: 8px; }
.columns, .rows { font: 10px var(--mono); color: var(--muted); display: grid; text-align: center; align-items: center; }
.columns { grid-area: 1 / 2; grid-template-columns: repeat(8,1fr); }
.rows { grid-area: 2 / 1; grid-template-rows: repeat(8,1fr); }
.board-grid { grid-area: 2 / 2; display: grid; grid-template: repeat(8,minmax(0,1fr)) / repeat(8,minmax(0,1fr)); gap: clamp(2px, .38vw, 5px); aspect-ratio: 1; background: #141b1e; }
.cell { display: grid; width: 100%; min-width: 0; min-height: 0; place-items: center; border: 1px solid #354248; border-radius: 5px; background: #222e34; position: relative; padding: 0; transition: background .15s, border-color .15s; }
.cell:nth-child(2n) { background: #20292e; }
.cell:hover, .cell.selected { border-color: #f0c578; background: #454034; }
.cell.frost { border-color: #5f8c9a; background: repeating-linear-gradient(135deg,#354f5b,#354f5b 8px,#2a414a 8px,#2a414a 16px); }
.cell.hard { border-color: #b7e1e9; box-shadow: inset 0 0 0 2px #7194a5; }
.cell.hit { background: #f3cf74; border-color: #fff1bb; }
.cell.hit .gem { opacity: .38; }
.armor { position: absolute; right: 2px; bottom: 2px; font: 10px var(--mono); color: #f2feff; line-height: 1; }
.cell.exit { outline: 2px dashed #8ee2b2; outline-offset: -3px; background: #213b31; }
.cell.shelter::before { content: ''; position: absolute; inset: 3px; border-bottom: 2px solid #7fb4c8; border-radius: 4px; pointer-events: none; }
.shelter-mark { position: absolute; left: 2px; top: 1px; font-size: 9px; color: #9fd9ef; z-index: 2; }
.exit-mark { position: absolute; top: 2px; left: 50%; transform: translateX(-50%); z-index: 4; padding: 1px 5px; border-radius: 999px; background: #173d2c; border: 1px solid #7ce0a8; color: #b9f5d2; font-size: 10px; line-height: 1.3; white-space: nowrap; }
.miner-mark { position: absolute; z-index: 5; display: inline-grid; place-items: center; width: 25px; height: 25px; border-radius: 50%; background: #5b4326; border: 2px solid #ffd27d; color: #ffe7b0; font-size: 14px; box-shadow: 0 2px 8px #0008; }
.miner-mark small { position: absolute; bottom: -7px; right: -8px; font: 9px var(--mono); background: #172025; border: 1px solid #caa15c; border-radius: 8px; padding: 0 3px; color: #ffd27d; }
.cell.miner { border-color: #ffd27d; box-shadow: inset 0 0 0 2px #8a642d; }
.cell.buried .buried-mark { position: absolute; z-index: 3; left: 50%; top: 50%; transform: translate(-50%,-50%); width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; background: #263943; border: 1px dashed #b7e6f4; color: #d8f5ff; font-size: 12px; }
.cell.buried.frost .buried-mark { opacity: .92; }
.route-dot { position: absolute; z-index: 3; width: 9px; height: 9px; border-radius: 50%; background: #8fd8ff; box-shadow: 0 0 0 2px #173240; }
.cell.route:not(.miner):not(.exit) { border-color: #79c9f1; background: #244150; }
.cell.blocked { border-color: #ff8b82; animation: block-pulse .8s ease-in-out infinite alternate; }
.block-mark { position: absolute; z-index: 6; right: 2px; top: 2px; width: 16px; height: 16px; display: grid; place-items: center; border-radius: 50%; background: #7c2f2b; border: 1px solid #ffaaa3; color: #ffe1de; font: bold 11px var(--mono); }
@keyframes block-pulse { from { box-shadow: inset 0 0 0 1px #a9443e; } to { box-shadow: inset 0 0 0 3px #ff8b82; } }
</style>
