<script setup lang="ts">
// 本项目未全局注册 element-plus，用到的组件必须显式导入
import { ElButton, ElMessage } from 'element-plus';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { Viewer } from 'cesium';
import { ForestSceneController, type ForestStats } from './forest-scene';
import type { ForestPoint } from './forest-draw';

interface RangeItem {
  id: string;
  name: string;
  points: ForestPoint[];
  areaKm2: number;
  visible: boolean;
  status: 'idle' | 'building' | 'ready' | 'error';
  progress: number;
  message: string;
  stats: ForestStats | null;
}

const props = defineProps<{
  viewer?: Viewer | null;
}>();

// 生成参数
const densityPerHa = ref(80);
const detail = ref<'auto' | '0' | '1' | '2'>('auto');
const maxTrees = ref(12000);

// 绘制状态
const drawing = ref(false);
const draftCount = ref(0);

// 范围列表
const ranges = ref<RangeItem[]>([]);
const busy = ref(false);

let controller: ForestSceneController | null = null;
let seq = 0;

const totalArea = computed(() => ranges.value.reduce((sum, r) => sum + r.areaKm2, 0));
const totalCount = computed(() => ranges.value.reduce((sum, r) => sum + (r.stats?.count ?? 0), 0));
// 有范围正在生成时禁止清空，避免生成中的异步任务在清空后把树又加回场景
const anyBuilding = computed(() => ranges.value.some((r) => r.status === 'building'));

function ensureController(): ForestSceneController | null {
  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed()) {
    ElMessage.warning('地图还没准备好，请稍后再试');
    return null;
  }
  if (!controller) {
    controller = new ForestSceneController(viewer);
    // 开发期调试入口：控制台可用 __forestController.viewer 查看镜头 / 地形
    if (import.meta.env.DEV) (window as any).__forestController = controller;
  }
  return controller;
}

/** 与底层 cesium-forest.js 相同的投影面积算法 */
function calcAreaKm2(points: ForestPoint[]): number {
  if (points.length < 3) return 0;
  const latRef = points.reduce((sum, p) => sum + p.lat, 0) / points.length;
  const mPerDegLon = 111320 * Math.cos((latRef * Math.PI) / 180);
  const mPerDegLat = 111132;
  let area = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    area +=
      (points[j].lon - points[i].lon) *
      mPerDegLon *
      (points[j].lat + points[i].lat) *
      mPerDegLat *
      0.5;
  }
  return Math.abs(area) / 1e6;
}

function toggleDraw(): void {
  if (drawing.value) {
    controller?.drawer.cancel();
    return;
  }
  const c = ensureController();
  if (!c) return;
  drawing.value = true;
  draftCount.value = 0;
  try {
    c.drawer.start({
      onPoint: (pts) => {
        draftCount.value = pts.length;
      },
      onFinish: (pts) => {
        drawing.value = false;
        draftCount.value = 0;
        addRange(pts);
      },
      onCancel: () => {
        drawing.value = false;
        draftCount.value = 0;
      },
    });
  } catch (error) {
    drawing.value = false;
    draftCount.value = 0;
    console.error('[forest] 启动绘制失败', error);
    ElMessage.error('启动绘制失败，请查看控制台');
  }
}

function addRange(points: ForestPoint[]): void {
  const c = ensureController();
  if (!c) return;
  const n = ++seq;
  const item: RangeItem = {
    id: `forest-range-${n}`,
    name: `范围 ${n}`,
    points,
    areaKm2: calcAreaKm2(points),
    visible: true,
    status: 'idle',
    progress: 0,
    message: '准备生成…',
    stats: null,
  };
  ranges.value.push(item);
  // 必须拿 push 之后的响应式代理来更新状态，否则改的是原始对象，界面不会刷新
  const range = ranges.value[ranges.value.length - 1];
  c.createOutline(range.id, range.points);
  // 圈完就按当前参数自动生成一次，不需要再点按钮
  void buildRange(range);
}

async function buildRange(item: RangeItem): Promise<void> {
  const c = ensureController();
  if (!c) return;
  item.status = 'building';
  item.progress = 0;
  item.message = '准备生成…';
  item.stats = null;
  try {
    const stats = await c.build(
      item.id,
      item.points,
      {
        densityPerHa: Number(densityPerHa.value) || 80,
        detail: detail.value === 'auto' ? 'auto' : Number(detail.value),
        maxTrees: Number(maxTrees.value) || 12000,
      },
      (p, text) => {
        item.progress = p;
        item.message = text;
      },
    );
    item.stats = stats;
    item.status = 'ready';
    item.progress = 1;
    item.message = `完成：${stats.count} 株`;
    item.visible = true;
  } catch (error) {
    console.error('[forest] 生成树林失败', error);
    item.status = 'error';
    item.message = error instanceof Error ? error.message : String(error);
    ElMessage.error(`${item.name} 生成失败：${item.message}`);
  }
}

async function buildAll(): Promise<void> {
  if (busy.value || !ranges.value.length) return;
  busy.value = true;
  try {
    for (const item of ranges.value) {
      if (item.status === 'building') continue;
      await buildRange(item);
    }
  } finally {
    busy.value = false;
  }
}

function removeRange(item: RangeItem): void {
  controller?.remove(item.id);
  const index = ranges.value.findIndex((r) => r.id === item.id);
  if (index >= 0) ranges.value.splice(index, 1);
}

function clearAll(): void {
  if (drawing.value) controller?.drawer.cancel();
  controller?.clearAll();
  ranges.value = [];
}

function toggleVisible(item: RangeItem): void {
  item.visible = !item.visible;
  controller?.setVisible(item.id, item.visible);
}

function focusRange(item: RangeItem): void {
  controller?.flyTo(item.points);
}

watch(
  () => props.viewer,
  () => {
    controller?.destroy();
    controller = null;
    drawing.value = false;
    draftCount.value = 0;
    ranges.value = [];
  },
);

onBeforeUnmount(() => {
  controller?.destroy();
  controller = null;
});
</script>

<template>
  <div class="forest-panel">
    <div class="forest-actions">
      <el-button
        type="info"
        plain
        size="small"
        :class="{ 'is-drawing': drawing }"
        @click="toggleDraw"
      >
        {{ drawing ? '取消绘制' : '＋ 增加树林范围' }}
      </el-button>
      <el-button
        type="info"
        plain
        size="small"
        :loading="busy"
        :disabled="!ranges.length || busy"
        @click="buildAll"
      >
        重新生成全部
      </el-button>
      <el-button
        type="info"
        plain
        size="small"
        :disabled="!ranges.length || busy || anyBuilding"
        @click="clearAll"
      >
        清空
      </el-button>
    </div>

    <div v-if="drawing" class="forest-tip forest-tip--active">
      点击地图添加顶点（已添加 {{ draftCount }} 个），双击或右键结束，Esc 取消。
    </div>
    <div v-else class="forest-tip">
      点击「增加树林范围」后在地图上依次点击圈出种植范围，圈完会按当前地形自动生成树。
    </div>

    <div class="forest-params">
      <div class="forest-row">
        <span class="forest-label">密度（株/公顷）</span>
        <input v-model.number="densityPerHa" class="forest-num" type="number" min="5" max="600" step="10" />
      </div>
      <div class="forest-row">
        <span class="forest-label">细节级别</span>
        <select v-model="detail" class="forest-select">
          <option value="auto">自动（按株数）</option>
          <option value="2">2 · 精细（近景叶簇）</option>
          <option value="1">1 · 中等</option>
          <option value="0">0 · 省面（远景）</option>
        </select>
        <span class="forest-label forest-label--inline">上限</span>
        <input
          v-model.number="maxTrees"
          class="forest-num forest-num--sm"
          type="number"
          min="500"
          max="30000"
          step="500"
        />
      </div>
      <div class="forest-tip">密度 / 细节修改后，点下方范围的「重新生成」或「重新生成全部」生效。</div>
    </div>

    <div v-if="ranges.length" class="forest-list">
      <div
        v-for="item in ranges"
        :key="item.id"
        class="forest-card"
        :class="{ 'is-error': item.status === 'error' }"
      >
        <div class="forest-card-head">
          <label class="forest-check">
            <input type="checkbox" :checked="item.visible" @change="toggleVisible(item)" />
            <span class="forest-name">{{ item.name }}</span>
          </label>
          <span class="forest-meta">{{ item.areaKm2.toFixed(3) }} km² · {{ item.points.length }} 点</span>
        </div>

        <div class="forest-card-body">
          <template v-if="item.status === 'building'">
            <div class="forest-progress">
              <div class="forest-progress-bar" :style="{ width: Math.round(item.progress * 100) + '%' }"></div>
            </div>
            <div class="forest-status">{{ item.message }}（{{ Math.round(item.progress * 100) }}%）</div>
          </template>
          <template v-else-if="item.status === 'ready' && item.stats">
            <div class="forest-status forest-status--ok">
              {{ item.stats.count }} 株 · 高程 {{ item.stats.groundMin ?? '-' }} ~ {{ item.stats.groundMax ?? '-' }} m
              · 细节 {{ item.stats.detail }}
            </div>
            <div class="forest-status forest-status--dim">
              {{ item.stats.density }} 株/公顷 · 间距 {{ item.stats.spacing }} m · 用时 {{ item.stats.buildMs }} ms
              <template v-if="item.stats.capped"> · 已按上限降密</template>
            </div>
          </template>
          <div v-else-if="item.status === 'error'" class="forest-status forest-status--err">
            {{ item.message }}
          </div>
          <div v-else class="forest-status forest-status--dim">{{ item.message }}</div>
        </div>

        <div class="forest-card-actions">
          <el-button type="info" plain size="small" @click="focusRange(item)">定位</el-button>
          <el-button
            type="info"
            plain
            size="small"
            :disabled="item.status === 'building'"
            @click="buildRange(item)"
          >
            重新生成
          </el-button>
          <el-button
            type="info"
            plain
            size="small"
            class="forest-btn-danger"
            :disabled="item.status === 'building'"
            @click="removeRange(item)"
          >
            删除
          </el-button>
        </div>
      </div>
    </div>
    <div v-else class="forest-empty">还没有范围，点上面的「增加树林范围」在地图上圈一个。</div>

    <div v-if="ranges.length" class="forest-total">
      共 {{ ranges.length }} 个范围 · {{ totalArea.toFixed(3) }} km² · {{ totalCount }} 株
    </div>
  </div>
</template>

<style scoped>
.forest-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #b9c9e0;
  font-size: 12px;
}

.forest-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.forest-actions :deep(.el-button) {
  margin: 0;
}

.forest-actions :deep(.el-button.is-drawing) {
  color: #ffd166;
  border-color: rgba(255, 209, 102, 0.55);
  background: rgba(255, 209, 102, 0.12);
}

.forest-tip {
  color: #7f92b5;
  font-size: 11px;
  line-height: 1.45;
}

.forest-tip--active {
  color: #ffd166;
}

.forest-params {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.04);
}

.forest-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
}

.forest-label {
  min-width: 98px;
  color: #9fb0cc;
  font-size: 12px;
}

.forest-label--inline {
  min-width: 0;
  margin-left: 4px;
}

.forest-num {
  width: 76px;
  padding: 3px 6px;
  border: 1px solid #405272;
  border-radius: 4px;
  outline: none;
  background: #15213a;
  color: #eef5ff;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.forest-num:focus {
  border-color: #5a8fed;
}

.forest-num--sm {
  width: 64px;
}

.forest-select {
  flex: 1;
  min-width: 0;
  padding: 3px 6px;
  border: 1px solid #405272;
  border-radius: 4px;
  outline: none;
  background: #15213a;
  color: #eef5ff;
  font-size: 12px;
}

.forest-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.forest-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid rgba(90, 143, 237, 0.4);
  border-radius: 6px;
  background: rgba(13, 25, 48, 0.72);
}

.forest-card.is-error {
  border-color: rgba(255, 120, 110, 0.5);
}

.forest-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.forest-check {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
}

.forest-check input[type='checkbox'] {
  cursor: pointer;
}

.forest-name {
  color: #dbe7f7;
  font-weight: 600;
}

.forest-meta {
  color: #8ab4ff;
  font-size: 11px;
  white-space: nowrap;
}

.forest-card-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.forest-progress {
  height: 4px;
  border-radius: 2px;
  overflow: hidden;
  background: rgba(120, 170, 255, 0.16);
}

.forest-progress-bar {
  height: 100%;
  border-radius: 2px;
  background: linear-gradient(90deg, #3d8bff, #7ee0a8);
  transition: width 0.2s ease;
}

.forest-status {
  color: #b9c9e0;
  font-size: 11px;
  line-height: 1.45;
  word-break: break-all;
}

.forest-status--ok {
  color: #7ee0a8;
}

.forest-status--dim {
  color: #8b9cbb;
}

.forest-status--err {
  color: #ff9c8f;
}

.forest-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.forest-card-actions :deep(.el-button) {
  margin: 0;
}

.forest-card-actions :deep(.forest-btn-danger:hover) {
  color: #ffb3a7;
  border-color: rgba(255, 120, 110, 0.6);
  background: rgba(255, 90, 90, 0.16);
}

.forest-empty {
  padding: 10px 8px;
  border: 1px dashed rgba(120, 170, 255, 0.28);
  border-radius: 4px;
  color: #7f92b5;
  font-size: 11px;
  text-align: center;
}

.forest-total {
  padding-top: 2px;
  color: #8ab4ff;
  font-size: 11px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
