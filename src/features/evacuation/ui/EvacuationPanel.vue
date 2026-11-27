<script setup lang="ts">
import { computed } from 'vue';
import { HardHat, Route, ShieldAlert, Snowflake, TimerReset, Users } from 'lucide-vue-next';
import type { Level } from '../../../shared/levels';
import {
  describeTimeWindow,
  planEvacuation,
  type EvacuationMode,
  type EvacuationReport,
} from '../../../shared/evacuation';

const props = defineProps<{
  level: Level;
  mode: EvacuationMode;
  report?: EvacuationReport | null;
  preview?: EvacuationReport | null;
  evacuated?: number;
  busy?: boolean;
}>();

const emit = defineEmits<{ 'update:mode': [mode: EvacuationMode] }>();
const config = computed(() => props.level.evacuation);

const fallbackPreview = computed<EvacuationReport | null>(() => {
  if (!config.value) return null;
  const miner = config.value.previewMiner ?? config.value.activeMiners?.[0] ?? config.value.buriedMiners?.[0];
  if (miner === undefined) return null;
  return planEvacuation({
    miners: [miner],
    exits: config.value.exits.map((index, order) => ({ index, id: `exit-${order}`, label: config.value?.exitLabels?.[order] })),
    shelters: config.value.shelters,
    tracks: config.value.previewTracks ?? [],
    mode: props.mode,
    horizon: 7,
  });
});

const previewReport = computed(() => props.preview ?? fallbackPreview.value);
const replay = computed(() => props.report ?? null);
const target = computed(() => config.value?.target ?? 0);
const done = computed(() => props.evacuated ?? 0);

function setMode(mode: EvacuationMode) {
  if (!props.busy) emit('update:mode', mode);
}

function windowText(window: { start: number; end: number | null; state: 'open' | 'blocked' }) {
  return describeTimeWindow(window);
}
</script>

<template>
  <section v-if="config" class="work-panel evac-panel" aria-labelledby="evac-title" data-testid="evacuation-panel">
    <h2 id="evac-title"><HardHat :size="16" aria-hidden="true" />清霜关 · 撤离目标</h2>

    <div class="evac-score" data-testid="evacuation-score">
      <Users :size="15" aria-hidden="true" />
      <span>已撤出 <b>{{ Math.min(done, target) }}</b> / {{ target }}</span>
      <small>未撤出者留待下一合法交换</small>
    </div>

    <div class="mode-switch" role="group" aria-label="撤离方式">
      <button
        type="button" class="mode" :class="{ active: mode === 'conservative' }"
        data-testid="mode-conservative" data-evac-mode="conservative"
        :aria-label="'保守撤离'" :aria-pressed="mode === 'conservative'" :disabled="busy"
        @click="setMode('conservative')"
      >保守撤离<small>该拍落珠后再走一格</small></button>
      <button
        type="button" class="mode rescue" :class="{ active: mode === 'rescue' }"
        data-testid="mode-rescue" data-evac-mode="rescue"
        :aria-label="'抢救'" :aria-pressed="mode === 'rescue'" :disabled="busy"
        @click="setMode('rescue')"
      >抢救撤离<small>先占一格，撞珠暂等</small></button>
    </div>

    <div v-if="previewReport" class="preview" data-testid="evac-preview">
      <h3><TimerReset :size="14" />出口时序预览</h3>
      <p v-if="previewReport.warning" class="warning" data-testid="final-only-warning">
        <ShieldAlert :size="14" />{{ previewReport.warning }}
      </p>
      <ul class="exits">
        <li v-for="exit in previewReport.exitPreviews" :key="exit.id" data-testid="exit-preview" :data-exit="exit.index">
          <div class="exit-head">
            <b>{{ exit.label }}</b>
            <span :class="exit.finalClear ? 'ok' : 'bad'">{{ exit.finalClear ? '终盘畅通' : '终盘被占' }}</span>
          </div>
          <div class="windows">
            <span v-for="(window, i) in exit.openWindows" :key="'o' + i" class="window open" data-testid="exit-open-window">{{ windowText(window) }}</span>
            <span v-for="(window, i) in exit.blockedWindows" :key="'b' + i" class="window blocked" data-testid="exit-blocked-window">
              {{ windowText(window) }}<template v-if="exit.nextBlockedBead !== undefined && window.start === exit.nextBlockedTime">（{{ exit.nextBlockedBead }}）</template>
            </span>
          </div>
        </li>
      </ul>
    </div>

    <p class="shelter-hint" data-testid="shelter-hint">“承”表示有承托、可等待的避险格；普通珠子不能落入矿工所在格。</p>

    <div v-if="replay" class="replay" data-testid="evac-replay">
      <h3><Route :size="14" />回看：实际路线</h3>
      <ul class="markers">
        <li v-for="(route, i) in replay.routes" :key="'route-' + i" data-testid="evac-route" class="route">
          <Route :size="13" />{{ route.minerId }}：{{ route.path.map(index => '#' + index).join(' → ') }}
          <em v-if="route.reachable">已到 {{ route.exitId ?? ('#' + route.exitIndex) }}，离开后下一拍才可再进</em>
          <em v-else class="bad">本拍未撤出，留待下一合法交换</em>
        </li>
      </ul>

      <h4 data-testid="blocked-times-title">受阻时刻</h4>
      <ul class="markers">
        <li v-for="(block, i) in replay.blockedMoments" :key="'block-' + i" data-testid="evac-blocked" class="blocked">
          <ShieldAlert :size="13" />{{ block.message }}
        </li>
        <li v-if="!replay.blockedMoments.length" class="muted">本拍没有受阻时刻</li>
      </ul>

      <h4 data-testid="frost-waves-title">清霜波</h4>
      <ul class="markers">
        <li
          v-for="wave in replay.frostWaves" :key="'frost-' + wave"
          data-testid="frost-wave" class="frost"
        ><Snowflake :size="13" />实际回看：第 {{ wave }} 波为清霜波</li>
        <li v-if="!replay.frostWaves.length" class="muted">本拍没有削减霜层的波次</li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.evac-panel h2 { display: flex; align-items: center; gap: 7px; }
.evac-score { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; margin: 8px 0; }
.evac-score b { color: var(--amber); font: 13px var(--mono); }
.evac-score small { flex-basis: 100%; color: var(--muted); font-size: 11px; }
.mode-switch { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 9px 0; }
.mode { border: 1px solid var(--line); background: #1b2529; color: var(--ink); border-radius: 6px; padding: 7px 8px; text-align: left; font-weight: 700; font-size: 12px; }
.mode small { display: block; margin-top: 3px; font-weight: 400; color: var(--muted); line-height: 1.35; }
.mode.active { border-color: #8ed7f4; background: #243b46; box-shadow: inset 0 0 0 1px #5ca9c7; }
.mode.rescue.active { border-color: var(--amber); background: #433827; box-shadow: inset 0 0 0 1px #9e7c43; }
.preview, .replay { border-top: 1px solid var(--line); padding-top: 8px; margin-top: 8px; }
.preview h3, .replay h3 { margin: 0 0 7px; font-size: 13px; display: flex; align-items: center; gap: 5px; }
.replay h4 { margin: 10px 0 5px; font-size: 12px; color: var(--muted); font-weight: 700; }
.shelter-hint { margin: 7px 0 0; color: var(--muted); font-size: 11px; line-height: 1.5; }
.warning { display: flex; gap: 6px; align-items: flex-start; margin: 0 0 8px; padding: 7px; border-radius: 5px; background: #4a3525; border: 1px solid #8b6238; color: #ffd99d; font-size: 12px; line-height: 1.45; }
.warning svg { flex: 0 0 auto; margin-top: 2px; }
.exits { list-style: none; padding: 0; margin: 0; display: grid; gap: 7px; }
.exit-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; }
.exit-head span { font-size: 11px; }
.ok { color: #91e3b4; } .bad { color: #f2a09b; }
.windows { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.window { display: inline-flex; border-radius: 999px; padding: 2px 7px; font-size: 11px; line-height: 1.4; }
.window.open { background: #213c31; color: #9ee7bd; border: 1px solid #3f7558; }
.window.blocked { background: #43292a; color: #ffb0aa; border: 1px solid #7d4643; }
.markers { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.markers li { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; font-size: 12px; line-height: 1.45; }
.markers em { font-style: normal; color: var(--muted); font-size: 11px; }
.markers .route { color: #c8e9f6; }
.markers .blocked { color: #ffc2bd; }
.markers .frost { color: #a9e4fb; }
.markers .muted { color: var(--muted); }
</style>
