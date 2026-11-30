<script setup lang="ts">
import { reactive, watch, onBeforeUnmount } from "vue";
import * as Cesium from "cesium";

// 灯光配置组件：可视化调节场景平行光方向/颜色/强度，以及阴影相关参数。
// 通过 props 传入 viewer（Cesium.Viewer）与建筑 tileset 列表，实时生效。

const props = defineProps<{
  viewer: Cesium.Viewer | null;
  buildingTilesets?: Cesium.Cesium3DTileset[];
}>();

const emit = defineEmits<{
  (e: "change", config: LightConfig): void;
}>();

interface LightConfig {
  enabled: boolean;        // 灯光开关
  directionX: number;      // 光源方向 X
  directionY: number;      // 光源方向 Y
  directionZ: number;      // 光源方向 Z
  color: string;           // 光源颜色（hex）
  intensity: number;       // 光照强度
  shadows: boolean;        // 阴影总开关
  softShadows: boolean;    // 柔和阴影（消锯齿）
  shadowSize: number;      // 阴影贴图分辨率
  darkness: number;        // 阴影深度
  maximumDistance: number; // 阴影覆盖距离（米）
  castShadows: boolean;    // 建筑是否投射阴影
  followCamera: boolean;   // 阴影跟随相机（根据相机高度动态调整覆盖范围）
}

const state = reactive<LightConfig>({
  enabled: true,
  directionX: 1.2,
  directionY: -1.25,
  directionZ: 0.45,
  color: "#F9F0E0",
  intensity: 8.0,
  shadows: true,
  softShadows: true,
  shadowSize: 8192,
  darkness: 0.3,
  maximumDistance: 1000,
  castShadows: true,
  followCamera: true,
});

// 当前生效的灯光实例，供外部（如 apply 后）复用
let currentLight: Cesium.DirectionalLight | null = null;
let currentTilesets: Cesium.Cesium3DTileset[] = [];

// 阴影跟随相机的监听器
let cameraChangedRemove: (() => void) | null = null;

// 根据相机高度动态计算阴影覆盖范围：
// 相机离地越近，覆盖范围越小，单位像素越精细，马赛克越少；
// 相机拉高时扩大范围，保证全场景仍有阴影。
function computeFollowDistance(viewer: Cesium.Viewer): number {
  const camera = viewer.camera;
  const height = Math.max(0, camera.positionCartographic?.height ?? 0);
  // 经验映射：高度 0~500m 时用 80~300m 的小范围（精细）；拉到 2000m 以上逐渐放大到 1500m。
  if (height <= 300) return 120;
  if (height <= 800) return 250;
  if (height <= 1500) return 500;
  if (height <= 3000) return 900;
  return 1500;
}

// 应用跟随：重算 maximumDistance 并写入 shadowMap
function applyFollow() {
  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed() || !viewer.shadowMap) return;
  if (state.followCamera && state.shadows) {
    viewer.shadowMap.maximumDistance = computeFollowDistance(viewer);
  } else {
    viewer.shadowMap.maximumDistance = state.maximumDistance;
  }
}

// 安装/卸载相机跟随监听
function syncFollowListener() {
  // 先移除旧的监听（旧 viewer 可能已销毁，需防御性访问）
  if (cameraChangedRemove) {
    try {
      cameraChangedRemove();
    } catch (e) {
      // 旧 viewer 已销毁时忽略移除异常
    }
    cameraChangedRemove = null;
  }

  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed() || !state.followCamera) return;

  // 缓存 camera 引用，避免闭包捕获旧 viewer
  const camera = viewer.camera;
  if (!camera) return;

  let raf = 0;
  const handler = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const cur = props.viewer;
      if (!cur || cur.isDestroyed()) return;
      applyFollow();
    });
  };

  cameraChangedRemove = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    // camera 可能随 viewer 销毁而失效，做存在性检查
    if (camera && camera.changed) {
      camera.changed.removeEventListener(handler);
    }
  };

  camera.changed.addEventListener(handler);
  applyFollow(); // 立即应用一次
}

// 应用灯光：重建 DirectionalLight 并写入 scene.light
function applyLight() {
  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed()) return;

  const scene = viewer.scene;

  if (!state.enabled) {
    // 关闭灯光：移除主光源（设为 undefined 会回退到默认太阳光，这里用极低强度平行光近似“无光”）
    scene.light = new Cesium.DirectionalLight({
      direction: Cesium.Cartesian3.normalize(
        new Cesium.Cartesian3(0, -1, 0),
        new Cesium.Cartesian3(),
      ),
      color: Cesium.Color.WHITE,
      intensity: 0.0,
    });
  } else {
    const dir = Cesium.Cartesian3.normalize(
      new Cesium.Cartesian3(state.directionX, state.directionY, state.directionZ),
      new Cesium.Cartesian3(),
    );
    currentLight = new Cesium.DirectionalLight({
      direction: dir,
      color: Cesium.Color.fromCssColorString(state.color),
      intensity: state.intensity,
    });
    scene.light = currentLight;
  }

  // 阴影总闸（viewer.shadows）
  viewer.shadows = state.shadows;

  // 阴影质量参数
  if (viewer.shadowMap) {
    viewer.shadowMap.softShadows = state.softShadows;
    viewer.shadowMap.size = state.shadowSize;
    viewer.shadowMap.darkness = state.darkness;
    viewer.shadowMap.normalOffset = true;
    // 跟随相机时由 applyFollow 决定覆盖范围，否则用手动值
    viewer.shadowMap.maximumDistance = state.followCamera
      ? computeFollowDistance(viewer)
      : state.maximumDistance;
  }

  // 建筑 tileset 阴影投射开关
  const tilesets = props.buildingTilesets ?? currentTilesets;
  currentTilesets = [...tilesets];
  tilesets.forEach((t) => {
    if (t && !t.isDestroyed?.()) {
      t.shadows = state.shadows
        ? (state.castShadows ? Cesium.ShadowMode.ENABLED : Cesium.ShadowMode.RECEIVE_ONLY)
        : Cesium.ShadowMode.DISABLED;
    }
  });

  // 同步相机跟随监听
  syncFollowListener();

  emit("change", { ...state });
}

// 外部调用：重新应用（例如 viewer 或建筑列表变化后）
function refresh() {
  applyLight();
}

// 外部调用：设置建筑 tileset 列表
function setTilesets(tilesets: Cesium.Cesium3DTileset[]) {
  currentTilesets = [...tilesets];
  applyLight();
}

// 外部调用：更新 viewer 引用
function setViewer(viewer: Cesium.Viewer) {
  applyLight();
}

// 监听所有配置项变化，实时生效（用防抖避免拖动 slider 时每帧重建光源）
let debounceTimer: number | null = null;
watch(
  state,
  () => {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => applyLight(), 30);
  },
  { deep: true },
);

// viewer 就绪后（异步初始化完成）自动应用一次默认配置
watch(
  () => props.viewer,
  (v) => {
    if (v && !v.isDestroyed()) {
      applyLight();
    }
  },
  { immediate: true },
);

// 外部直接改建筑列表（父组件替换数组引用）时重新应用
watch(
  () => props.buildingTilesets,
  (tiles) => {
    if (tiles && tiles.length > 0) {
      currentTilesets = [...tiles];
      applyLight();
    }
  },
);

defineExpose({
  applyLight,
  refresh,
  setTilesets,
  setViewer,
  state,
});

onBeforeUnmount(() => {
  if (debounceTimer) window.clearTimeout(debounceTimer);
  debounceTimer = null;
  if (cameraChangedRemove) {
    try {
      cameraChangedRemove();
    } catch (e) {
      // 组件销毁时 viewer 可能已销毁，忽略移除异常
    }
    cameraChangedRemove = null;
  }
});

// 阴影分辨率档位
const shadowSizeOptions = [1024, 2048, 4096, 8192];
</script>

<template>
  <div class="light-control">
    <div class="light-control-header">
      <span class="light-control-title">灯光配置</span>
      <label class="light-control-switch">
        <input type="checkbox" v-model="state.enabled" />
        <span>{{ state.enabled ? "开" : "关" }}</span>
      </label>
    </div>

    <div class="light-control-body" :class="{ 'is-disabled': !state.enabled }">
      <!-- 光源方向 -->
      <div class="light-control-group">
        <div class="light-control-label">光源方向</div>
        <div class="light-control-row">
          <span class="light-control-axis">X</span>
          <input type="range" min="-1" max="1" step="0.05" v-model.number="state.directionX" />
          <span class="light-control-val">{{ state.directionX.toFixed(2) }}</span>
        </div>
        <div class="light-control-row">
          <span class="light-control-axis">Y</span>
          <input type="range" min="-1" max="1" step="0.05" v-model.number="state.directionY" />
          <span class="light-control-val">{{ state.directionY.toFixed(2) }}</span>
        </div>
        <div class="light-control-row">
          <span class="light-control-axis">Z</span>
          <input type="range" min="-1" max="1" step="0.05" v-model.number="state.directionZ" />
          <span class="light-control-val">{{ state.directionZ.toFixed(2) }}</span>
        </div>
      </div>

      <!-- 颜色与强度 -->
      <div class="light-control-group">
        <div class="light-control-row">
          <span class="light-control-label">颜色</span>
          <input type="color" v-model="state.color" class="light-control-color" />
        </div>
        <div class="light-control-row">
          <span class="light-control-label">强度</span>
          <input type="range" min="0" max="20" step="0.5" v-model.number="state.intensity" />
          <span class="light-control-val">{{ state.intensity.toFixed(1) }}</span>
        </div>
      </div>

      <!-- 阴影 -->
      <div class="light-control-group">
        <div class="light-control-row">
          <span class="light-control-label">阴影</span>
          <input type="checkbox" v-model="state.shadows" />
        </div>
        <div class="light-control-row">
          <span class="light-control-label">柔和阴影（消锯齿）</span>
          <input type="checkbox" v-model="state.softShadows" />
        </div>
        <div class="light-control-row">
          <span class="light-control-label">阴影跟随相机</span>
          <input type="checkbox" v-model="state.followCamera" />
        </div>
        <div class="light-control-row">
          <span class="light-control-label">建筑投射阴影</span>
          <input type="checkbox" v-model="state.castShadows" />
        </div>
        <div class="light-control-row">
          <span class="light-control-label">阴影分辨率</span>
          <select v-model.number="state.shadowSize">
            <option v-for="s in shadowSizeOptions" :key="s" :value="s">{{ s }}</option>
          </select>
        </div>
        <div class="light-control-row">
          <span class="light-control-label">阴影深度</span>
          <input type="range" min="0" max="1" step="0.05" v-model.number="state.darkness" />
          <span class="light-control-val">{{ state.darkness.toFixed(2) }}</span>
        </div>
        <div class="light-control-row">
          <span class="light-control-label">覆盖距离(m)</span>
          <input type="range" min="100" max="5000" step="50" v-model.number="state.maximumDistance" :disabled="state.followCamera" />
          <span class="light-control-val">{{ state.followCamera ? "跟随中" : state.maximumDistance }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.light-control {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 260px;
  background: rgba(16, 24, 40, 0.92);
  color: #e6ebf5;
  border-radius: 8px;
  padding: 12px;
  font-size: 12px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
  z-index: 999;
  user-select: none;
}

.light-control-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.light-control-title {
  font-weight: 600;
  font-size: 13px;
  color: #fff;
}

.light-control-switch {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.light-control-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.light-control-body.is-disabled {
  opacity: 0.45;
  pointer-events: none;
}

.light-control-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 6px;
}

.light-control-label {
  color: #9fb0cc;
  min-width: 96px;
}

.light-control-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.light-control-axis {
  width: 12px;
  text-align: center;
  color: #7f92b5;
  font-weight: 600;
}

.light-control-row input[type="range"] {
  flex: 1;
  min-width: 0;
}

.light-control-row input[type="checkbox"] {
  cursor: pointer;
}

.light-control-row select {
  background: #1e2a42;
  color: #e6ebf5;
  border: 1px solid #33405c;
  border-radius: 4px;
  padding: 2px 6px;
}

.light-control-val {
  min-width: 36px;
  text-align: right;
  color: #8ab4ff;
  font-variant-numeric: tabular-nums;
}

.light-control-color {
  width: 32px;
  height: 20px;
  border: none;
  padding: 0;
  background: transparent;
  cursor: pointer;
}
</style>
