<script setup lang="ts">
// 本项目未全局注册 element-plus，用到的组件必须显式导入，否则会被当成未知标签渲染
import { ElCollapse, ElCollapseItem, ElButton, ElMessage } from 'element-plus'
import { ref, watch, reactive, computed, onMounted, onBeforeUnmount } from "vue";
import RiverGuiMount from "./RiverGuiMount.vue";
import ForestControl from "./forest/ForestControl.vue";
import { startRescueDemo, stopRescueDemo, isRescueDemoActive } from "./rescueDemo";
import * as Cesium from "cesium";
import { setShadowEnabled, setDirectionalLight, enableShadowFollowCamera, disableShadowFollowCamera } from './shadowController'
import {
  enableBetterSky,
  disableBetterSky,
  updateBetterSky,
  isBetterSkyActive,
  setBetterSkyStateListener,
  getBetterSkyState,
  retryBetterSkyAssets,
  type BetterSkyAssetSnapshot,
} from './betterSkyController'

type ModelEditorMode = 'translate' | 'rotate' | 'scale';
type ModelEditorAction = 'select' | ModelEditorMode | 'finish';
interface ModelEditorState {
  selected: boolean;
  loading: boolean;
  status: string;
  mode: ModelEditorMode;
  lng: number;
  lat: number;
  height: number;
  heading: number;
  scale: number;
}

const props = defineProps<{
  viewer?: Cesium.Viewer | null;
  modelEditorState?: ModelEditorState;
}>();

const emit = defineEmits<{
  cesiumFun: [type: number | string, mapType: boolean];
  modelEditorAction: [action: ModelEditorAction];
  modelEditorPatch: [patch: Partial<Pick<ModelEditorState, 'lng' | 'lat' | 'height' | 'heading' | 'scale'>>];
}>()
let mapType = ref<boolean>(true)
const backHome = (type: number | string) => {

    emit('cesiumFun', type, mapType.value)
    mapType.value = !mapType.value
}

const runModelEditorAction = (action: ModelEditorAction) => {
  emit('modelEditorAction', action);
}

const updateModelEditorValue = (
  key: 'lng' | 'lat' | 'height' | 'heading' | 'scale',
  event: Event,
) => {
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value)) emit('modelEditorPatch', { [key]: value });
}

// ==================== 应急救演练（车 → 火点 → 喷水） ====================
const rescueRunning = ref(false);
const rescueStatus = ref("");

const startRescue = async () => {
    const viewer = props.viewer;
    if (!viewer || viewer.isDestroyed()) {
        ElMessage.warning("地图还没准备好，稍后再试");
        return;
    }
    if (isRescueDemoActive()) {
        ElMessage.info("救援演练已在进行中");
        return;
    }
    rescueRunning.value = true;
    try {
        await startRescueDemo(viewer, {
            onStatus: (text) => {
                rescueStatus.value = text;
            },
        });
    } catch (error) {
        console.error("[救援演示] 启动失败", error);
        rescueStatus.value = "启动失败，详见控制台";
        ElMessage.error("救援演练启动失败");
    } finally {
        rescueRunning.value = false;
    }
};

const stopRescue = () => {
    stopRescueDemo();
    rescueStatus.value = "已关闭";
};

// ==================== 阴影 / 渲染设置 ====================
// 阴影配置（对应 shadowController 里的参数）
const shadowState = reactive({
  enabled: true,          // 阴影总开关
  softShadows: true,      // 柔和阴影（消锯齿）
  size: 4096,             // 阴影贴图分辨率
  darkness: 0.75,          // 阴影深度
  followCamera: true,     // 阴影跟随相机
});

// 超采样（SSAA）：抑制细密纹理的摩尔纹。1.0 为关闭，越大越清晰但越耗性能。
const superSampling = ref(1.0);
const superSamplingOptions = [1.0, 1.25, 1.5, 2.0];

// 平行光（主光源）。默认值与 cesium.vue 里 initShadow 的入参保持一致。
const lightState = reactive({
  intensity: 8,
  color: "#F7F7F7",
  dirX: 1,
  dirY: -1,
  dirZ: 0.05,
});

// 应用平行光配置（强度 / 颜色 / 方向），实时生效，不影响阴影贴图参数。
function applyDirectionalLight() {
  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed()) return;
  setDirectionalLight(viewer, {
    intensity: lightState.intensity,
    color: lightState.color,
    direction: { x: lightState.dirX, y: lightState.dirY, z: lightState.dirZ },
  });
}

// 应用阴影配置
function applyShadowConfig() {
  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed()) return;

  // 阴影总开关
  setShadowEnabled(viewer, shadowState.enabled);

  if (viewer.shadowMap) {
    viewer.shadowMap.softShadows = shadowState.softShadows;
    viewer.shadowMap.size = shadowState.size;
    viewer.shadowMap.darkness = shadowState.darkness;
  }

  // 阴影跟随相机
  if (shadowState.followCamera && shadowState.enabled) {
    enableShadowFollowCamera(viewer);
  } else {
    disableShadowFollowCamera(viewer);
  }
}

// 应用超采样（SSAA）
function applySuperSampling() {
  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed()) return;
  // resolutionScale 控制渲染分辨率与显示分辨率的比值，>1 即超采样。
  viewer.cesiumWidget.resolutionScale = superSampling.value;
  // 强制按物理像素渲染，配合超采样获得最佳抗锯齿效果。
  viewer.cesiumWidget.useBrowserRecommendedResolution = false;
}

// 统一应用渲染设置
function applyRenderSettings() {
  applyShadowConfig();
  applyDirectionalLight();
  applySuperSampling();
}

// viewer 就绪后自动应用一次当前默认配置
watch(
  () => props.viewer,
  (v) => {
    if (v && !v.isDestroyed()) {
      applyRenderSettings();
    }
  },
  { immediate: true },
);

// 监听阴影配置变化，实时生效
watch(shadowState, () => applyShadowConfig(), { deep: true });

// 监听平行光配置变化，实时生效
watch(lightState, () => applyDirectionalLight(), { deep: true });

// 监听超采样倍率变化，实时生效
watch(superSampling, () => applySuperSampling());

// ==================== 体积云 (BetterSky) ====================
// SDK 本地化在 ./bettersky/，资源在 public/cesium/BetterSkyAssets/。
// 官方要求 Cesium >= 1.142.0，本项目为 1.141.x，由 controller 做错误兜底。
const betterSkyEnabled = ref(false);
const betterSkyLoading = ref(false);
const betterSkyError = ref("");
const betterSkyCoverage = ref(0.34);
let betterSkyToken = 0;

// 资源状态：SDK 加载失败不会抛异常，只记录在这里，必须显式展示才能定位 404 等问题。
const betterSkyState = ref<BetterSkyAssetSnapshot>({ status: "idle", errors: [] });
const betterSkyStatusText = computed(() => ({
  idle: "未开始",
  loading: "加载中",
  ready: "就绪",
  error: "加载失败",
  disposed: "已销毁",
}[betterSkyState.value.status] ?? "未知"));

setBetterSkyStateListener((state) => { betterSkyState.value = state; });
betterSkyState.value = getBetterSkyState();

async function retryBetterSky() {
  betterSkyLoading.value = true;
  await retryBetterSkyAssets();
  betterSkyLoading.value = false;
}

// 云量预设：coverage 控制整体云量，densityScales 控制三层云的介质密度。
const betterSkyPresets: {
  label: string;
  coverage: number;
  extra?: Record<string, unknown>;
}[] = [
  { label: "薄云", coverage: 0.18, extra: { cloud: { densityScales: [0.06, 0.04, 0.001, 0] } } },
  { label: "标准", coverage: 0.34 },
  { label: "厚云", coverage: 0.65, extra: { cloud: { densityScales: [0.16, 0.12, 0.002, 0] } } },
  { label: "阴天", coverage: 0.9 },
];

function applyBetterSkyPreset(preset: (typeof betterSkyPresets)[number]) {
  betterSkyCoverage.value = preset.coverage;
  updateBetterSky({ coverage: preset.coverage, ...(preset.extra || {}) });
}

// 开关：懒加载 SDK、创建/销毁单例。token 防止快速连续切换造成竞态。
watch(betterSkyEnabled, async (on) => {
  const token = ++betterSkyToken;
  if (!on) {
    disableBetterSky();
    betterSkyError.value = "";
    return;
  }

  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed()) {
    betterSkyError.value = "Cesium Viewer 未就绪，请稍后重试";
    betterSkyEnabled.value = false;
    return;
  }

  betterSkyLoading.value = true;
  betterSkyError.value = "";
  try {
    await enableBetterSky(viewer, { coverage: betterSkyCoverage.value });
    // 启用后立即套用面板选择的光照时间（跟随实时时该调用无副作用）
    applyLightTime();
  } catch (error) {
    if (token !== betterSkyToken) return;
    betterSkyError.value = error instanceof Error ? error.message : String(error);
    betterSkyEnabled.value = false;
  } finally {
    if (token === betterSkyToken) betterSkyLoading.value = false;
  }
});

// 云量滑块实时生效
watch(betterSkyCoverage, (value) => {
  if (isBetterSkyActive()) updateBetterSky({ coverage: value });
});

// ==================== 光照时间（BetterSky 太阳位置） ====================
// BetterSky 的天空颜色与云的受光由「时间 + 纬度」共同决定：
// 同一时刻，沈阳（41.8°N）可能已接近日落而呈橙灰色，福州（26°N）仍是蓝天白云。
// 这里允许锁定「当地太阳时」，让各站点天空色调保持一致。
// 参考日期固定为春分，太阳高度角只随当地时间变化，不受真实季节 / 日期影响。
interface LightTimePreset {
  label: string;
  /** null = 跟随 Viewer 时钟；number = 当地太阳时（小时，可带小数） */
  hour: number | null;
  /** 夜间需要额外的辉光/曝光补偿，否则画面发闷发灰 */
  night?: boolean;
}
const LIGHT_TIME_PRESETS: LightTimePreset[] = [
  { label: "跟随实时", hour: null },
  { label: "清晨 07:30", hour: 7.5 },
  { label: "上午 10:00", hour: 10 },
  { label: "正午 12:00", hour: 12 },
  { label: "下午 14:00", hour: 14 },
  { label: "傍晚 16:00", hour: 16 },
  // 春分当地 18:00 前后日落，18:30 已过日落会偏血红；17:00 是暖光但不发红的"普通夕阳"
  { label: "夕阳 17:00", hour: 17 },
  // 日落后一小时：只剩一点天光，比 21:00 全黑略好；再晚就纯黑了
  { label: "入夜 19:00", hour: 19, night: true },
];
// 默认锁在当地傍晚 16:00：太阳约 15~20° 高，云有侧光、仰视俯视都看得清。
const lightTimeHour = ref<number | null>(16);

// SDK 默认值：切回非夜间档位时要恢复，否则夜间参数会残留
const DEFAULT_EXPOSURE = 2.8;
const DEFAULT_NIGHT_GLOW = 0.5;
// 入夜档：适度抬高天空辉光与曝光。实测把曝光拉到 8、辉光拉到 3 也救不亮天空，
// 反而让地面出现紫绿偏色，所以只做轻微补偿，天空偏暗是这个 SDK 的固有表现。
const NIGHT_EXPOSURE = 3.2;
const NIGHT_GLOW = 1.4;

/** 由「当地太阳时 + 经度」换算 UTC ISO 时间（参考日期固定春分 2026-03-20）。 */
function buildSolarTimeIso(localHour: number, longitudeDeg: number): string {
  const EQUINOX_UTC = Date.UTC(2026, 2, 20, 0, 0, 0);
  const utcHour = localHour - longitudeDeg / 15;
  return new Date(EQUINOX_UTC + utcHour * 3600 * 1000)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
}

/**
 * 把当前选择的光照时间应用到体积云。
 * 注意两件事：
 * 1. 「跟随实时」不能只传 time: null —— SDK 会把 null 当成"保持原值"，太阳位置不会重算，
 *    表现就是点了没反应；必须下发一个真实时刻。
 * 2. 不能用 viewer.clock.currentTime 换算 —— 它可能是 SDK 内部那份 Cesium 的 JulianDate 实例，
 *    没有 toDate()/toIso8601()，换算会静默失败。直接用浏览器时间，等价且稳定。
 */
function applyLightTime() {
  const viewer = props.viewer;
  if (!viewer || viewer.isDestroyed() || !isBetterSkyActive()) return;

  const preset = LIGHT_TIME_PRESETS.find((p) => p.hour === lightTimeHour.value);

  let iso: string;
  if (lightTimeHour.value === null) {
    iso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  } else {
    const lon = Cesium.Math.toDegrees(viewer.camera.positionCartographic.longitude);
    iso = buildSolarTimeIso(lightTimeHour.value, lon);
  }

  updateBetterSky({
    time: iso,
    nightGlowIntensity: preset?.night ? NIGHT_GLOW : DEFAULT_NIGHT_GLOW,
    toneMappingExposure: preset?.night ? NIGHT_EXPOSURE : DEFAULT_EXPOSURE,
  });
}

watch(lightTimeHour, () => applyLightTime());

// 模型选择是本页的主要操作，首次进入就展示，避免用户还要先寻找折叠项。
const activeGroups = ref<string[]>(["forest", "river", "1"]);

onBeforeUnmount(() => {
  disableBetterSky();
  setBetterSkyStateListener(null);
});
</script>

<template>
    <el-collapse v-model="activeGroups">
        <!-- 树林生成放最上面：打开面板就能看到，方便直接圈范围 -->
        <el-collapse-item name="forest">
            <template #title>🌲 树林生成</template>
            <ForestControl :viewer="props.viewer" />
        </el-collapse-item>
        <!-- 河道水面：lil-gui 挂到这里，和右侧其它分组统一在一个面板里 -->
        <el-collapse-item name="river">
            <template #title>🌊 河道水面</template>
            <RiverGuiMount />
        </el-collapse-item>
        <el-collapse-item name="1">
                <template #title>视图返回</template>
                <el-button type="info" plain @click='backHome(1)' class='m-r'>返回</el-button>
                <el-button type="info" plain @click='backHome("1-2")' class='m-r'>地面压平</el-button>
                <el-button type="info" plain @click='backHome("1-5")' class='m-r'>加载模型</el-button> 
                <el-button type="primary" plain :loading="props.modelEditorState?.loading"
                    :class="['m-r', { 'is-active': props.modelEditorState?.selected }]"
                    @click="runModelEditorAction('select')">
                    {{ props.modelEditorState?.selected ? '重新定位段本部' : '选择段本部模型' }}
                </el-button>
                <div v-if="props.modelEditorState?.status" class="model-editor-status">
                    {{ props.modelEditorState.status }}
                </div>
                <el-button type="info" plain @click='backHome("1-3")' class='m-r'>分层</el-button>
                <el-button type="info" plain @click='backHome("1-4")' class='m-r'>合并</el-button>
                <el-button type="info" plain @click='backHome("1-6", mapType)' class='m-r'>切换图片</el-button>
                <div v-if="props.modelEditorState?.selected" class="model-editor-panel">
                    <div class="render-group-title">段本部模型（cd-dongche）</div>
                    <div class="model-editor-actions">
                        <el-button type="info" plain size="small"
                            :class="{ 'is-active': props.modelEditorState.mode === 'translate' }"
                            @click="runModelEditorAction('translate')">移动 XYZ</el-button>
                        <el-button type="info" plain size="small"
                            :class="{ 'is-active': props.modelEditorState.mode === 'rotate' }"
                            @click="runModelEditorAction('rotate')">旋转 H</el-button>
                        <el-button type="info" plain size="small"
                            :class="{ 'is-active': props.modelEditorState.mode === 'scale' }"
                            @click="runModelEditorAction('scale')">缩放 S</el-button>
                        <el-button type="danger" plain size="small"
                            @click="runModelEditorAction('finish')">结束编辑</el-button>
                    </div>
                    <div class="model-editor-row">
                        <span>经度 lng</span>
                        <input class="model-editor-num" type="number" step="0.0000001"
                            :value="props.modelEditorState.lng"
                            @change="updateModelEditorValue('lng', $event)" />
                    </div>
                    <div class="model-editor-row">
                        <span>纬度 lat</span>
                        <input class="model-editor-num" type="number" step="0.0000001"
                            :value="props.modelEditorState.lat"
                            @change="updateModelEditorValue('lat', $event)" />
                    </div>
                    <div class="model-editor-row">
                        <span>高度 height</span>
                        <input class="model-editor-num" type="number" step="0.1"
                            :value="props.modelEditorState.height"
                            @change="updateModelEditorValue('height', $event)" />
                    </div>
                    <div class="model-editor-row">
                        <span>旋转 heading</span>
                        <input class="model-editor-num" type="number" step="0.1"
                            :value="props.modelEditorState.heading"
                            @change="updateModelEditorValue('heading', $event)" />
                    </div>
                    <div class="model-editor-row">
                        <span>缩放 scale</span>
                        <input class="model-editor-num" type="number" min="0.01" max="100" step="0.01"
                            :value="props.modelEditorState.scale"
                            @change="updateModelEditorValue('scale', $event)" />
                    </div>
                    <div class="render-tip">
                        移动：红 X=东、绿 Y=北、蓝 Z=高程；旋转：拖黄色圆环；缩放：拖紫色 S 手柄。
                    </div>
                </div>
                        </el-collapse-item>
        <el-collapse-item name="7">
                <template #title>周界</template>
                <el-button type="info" plain @click='backHome("7-1")' class='m-r'>周界开启</el-button>
                <el-button type="info" plain @click='backHome("7-2")' class='m-r'>周界关闭</el-button>
                <el-button type="info" plain @click='backHome("7-3")' class='m-r'>开启</el-button>
                <el-button type="info" plain @click='backHome("7-4")' class='m-r'>销毁</el-button>
                        </el-collapse-item>
        <el-collapse-item name="2">
                <template #title>移动铁路</template>
                <el-button type="info" plain @click='backHome("2")' class='m-r'>动车效果</el-button>
                <el-button type="info" plain @click='backHome("2-1")' class='m-r'>退出视角</el-button>
                <el-button type="info" plain @click='backHome("2-2")' class='m-r'>跟随视角</el-button>
                <el-button type="info" plain @click='backHome("2-3")' class='m-r'>销毁</el-button>
                        </el-collapse-item>
        <el-collapse-item name="3">
                <template #title>应急救援</template>
                <!-- 右侧面板里预留应急救援导航状态和"选择起点/终点"按钮。 -->
                <slot name="emergency-navigation"></slot>
                <!-- 新增：车辆沿最近道路驶向火点并喷水灭火 -->
                <el-button type="danger" plain :loading="rescueRunning" @click="startRescue" class='m-r'>开启救援</el-button>
                <el-button type="info" plain @click="stopRescue" class='m-r'>关闭救援</el-button>
                <div v-if="rescueStatus" class="render-tip">救援状态：{{ rescueStatus }}</div>
                <el-button type="info" plain @click='backHome("3-1")' class='m-r'>开启</el-button>
                <el-button type="info" plain @click='backHome("3-2")' class='m-r'>锁定视角</el-button>
                <el-button type="info" plain @click='backHome("3-3")' class='m-r'>取消锁定</el-button>
                <el-button type="info" plain @click='backHome("3-4")' class='m-r'>销毁</el-button>
                <!-- <el-button type="info" plain @click='backHome("4-1")' class='m-r'>粒子</el-button>
                <el-button type="info" plain @click='backHome("4-2")' class='m-r'>销毁2</el-button> -->
                <el-button type="info" plain @click='backHome("3-5")' class='m-r'>开启2</el-button>
                <el-button type="info" plain @click='backHome("3-6")' class='m-r'>销毁2</el-button>


                <el-button type="info" plain @click='backHome("3-7")' class='m-r'>开启巡检</el-button>
                <el-button type="info" plain @click='backHome("3-8")' class='m-r'>销毁巡检</el-button>
                        </el-collapse-item>
        <el-collapse-item name="4">
                <template #title>四川路线图</template>
                <el-button type="info" plain @click='backHome("4-1")' class='m-r'>添加四川路线</el-button>
                <el-button type="info" plain @click='backHome("4-4")' class='m-r'>销毁</el-button>
                        </el-collapse-item>
        <el-collapse-item name="5">
                <template #title>铁路</template>
                <el-button type="info" plain @click='backHome("5-1")' class='m-r'>打开铁路</el-button>
                <el-button type="info" plain @click='backHome("5-4")' class='m-r'>关闭铁路</el-button>
                        </el-collapse-item>
        <el-collapse-item name="6">
                <template #title>云天空</template>
                <div class="cloud-action-panel">
                    <slot name="cloud-sky"></slot>
                    <el-button type="info" plain @click='backHome("6-2")' class='m-r'>销毁天空盒</el-button>
                </div>

                <!-- BetterSky 体积云 -->
                <div class="render-group bettersky-group">
                    <div class="render-group-title">体积云 (BetterSky)</div>
                    <div class="render-row">
                        <label class="render-check">
                            <input type="checkbox" v-model="betterSkyEnabled" :disabled="betterSkyLoading" />
                            <span>启用体积云</span>
                        </label>
                        <span v-if="betterSkyLoading" class="render-tip">加载中…</span>
                    </div>
                    <div class="render-row">
                        <span class="render-label">云量</span>
                        <input type="range" min="0" max="1" step="0.02" v-model.number="betterSkyCoverage"
                            :disabled="!betterSkyEnabled" />
                        <span class="render-val">{{ betterSkyCoverage.toFixed(2) }}</span>
                    </div>
                    <div class="render-row">
                        <span class="render-label">预设</span>
                        <el-button v-for="preset in betterSkyPresets" :key="preset.label" type="info" plain size="small"
                            :disabled="!betterSkyEnabled" @click="applyBetterSkyPreset(preset)">
                            {{ preset.label }}
                        </el-button>
                    </div>
                    <div class="render-row">
                        <span class="render-label">光照时间</span>
                        <select v-model="lightTimeHour" class="render-select" :disabled="!betterSkyEnabled">
                            <option v-for="p in LIGHT_TIME_PRESETS" :key="p.label" :value="p.hour">{{ p.label }}</option>
                        </select>
                    </div>
                    <div v-if="betterSkyError" class="render-tip bettersky-error">{{ betterSkyError }}</div>
                    <div class="render-row">
                        <span class="render-label">资源状态</span>
                        <span :class="['bettersky-state', 'bettersky-state--' + betterSkyState.status]">
                            {{ betterSkyStatusText }}
                        </span>
                        <el-button type="info" plain size="small" :disabled="betterSkyLoading || !betterSkyEnabled"
                            @click="retryBetterSky">重试加载</el-button>
                    </div>
                    <div v-if="betterSkyState.errors.length" class="bettersky-errors">
                        <div v-for="(err, i) in betterSkyState.errors" :key="i" class="bettersky-error-item">
                            <div v-if="err.url" class="bettersky-error-url">{{ err.url }}</div>
                            <div>{{ err.id ? '[' + err.id + '] ' : '' }}{{ err.message }}</div>
                        </div>
                    </div>
                    <div class="render-tip">
                        资源：/screen/cesium/BetterSkyAssets（base=/screen）。体积云与上方天空盒建议二选一，同时开启可能叠色。
                    </div>
                    <div class="render-tip">
                        光照时间按「当前相机经度」换算成当地太阳时；切换到其他站点后若天色不一致，重新选择一次即可。
                    </div>
                    <div class="render-tip">
                        「入夜」档天空接近全黑、云只保留轮廓，这是该 SDK 的固有限制；要明显夜景请改用天空盒。
                    </div>
                </div>
                        </el-collapse-item>
        <el-collapse-item name="8">
                <template #title>阴影 / 渲染</template>
                <div class="render-setting-panel">
                    <!-- 阴影配置 -->
                    <div class="render-group">
                        <div class="render-group-title">阴影</div>
                        <div class="render-row">
                            <label class="render-check">
                                <input type="checkbox" v-model="shadowState.enabled" />
                                <span>阴影开关</span>
                            </label>
                        </div>
                        <div class="render-row">
                            <label class="render-check">
                                <input type="checkbox" v-model="shadowState.softShadows" :disabled="!shadowState.enabled" />
                                <span>柔和阴影（消锯齿）</span>
                            </label>
                        </div>
                        <div class="render-row">
                            <label class="render-check">
                                <input type="checkbox" v-model="shadowState.followCamera" :disabled="!shadowState.enabled" />
                                <span>阴影跟随相机</span>
                            </label>
                        </div>
                        <div class="render-row">
                            <span class="render-label">阴影分辨率</span>
                            <select v-model.number="shadowState.size" class="render-select" :disabled="!shadowState.enabled">
                                <option :value="1024">1024</option>
                                <option :value="2048">2048</option>
                                <option :value="4096">4096</option>
                                <option :value="8192">8192</option>
                            </select>
                        </div>
                        <div class="render-row">
                            <span class="render-label">阴影深度</span>
                            <input type="range" min="0" max="1" step="0.05" v-model.number="shadowState.darkness" :disabled="!shadowState.enabled" />
                            <span class="render-val">{{ shadowState.darkness.toFixed(2) }}</span>
                        </div>
                    </div>

                    <!-- 平行光（主光源） -->
                    <div class="render-group">
                        <div class="render-group-title">平行光（主光源）</div>
                        <div class="render-row">
                            <span class="render-label">光照强度</span>
                            <input type="range" min="0" max="20" step="0.5" v-model.number="lightState.intensity" />
                            <span class="render-val">{{ lightState.intensity.toFixed(1) }}</span>
                        </div>
                        <div class="render-row">
                            <span class="render-label">光照颜色</span>
                            <input type="color" v-model="lightState.color" class="render-color" />
                            <span class="render-val">{{ lightState.color }}</span>
                        </div>
                        <div class="render-row">
                            <span class="render-label">方向 X/Y/Z</span>
                            <input type="number" step="0.05" v-model.number="lightState.dirX" class="render-num" />
                            <input type="number" step="0.05" v-model.number="lightState.dirY" class="render-num" />
                            <input type="number" step="0.05" v-model.number="lightState.dirZ" class="render-num" />
                        </div>
                        <div class="render-tip">
                            默认 强度 8 / 颜色 #F7F7F7 / 方向 (1, -1, 0.05)，与 initShadow 一致。
                        </div>
                    </div>

                    <!-- 超采样（抗锯齿 / 摩尔纹） -->
                    <div class="render-group">
                        <div class="render-group-title">超采样（抗摩尔纹）</div>
                        <div class="render-row">
                            <span class="render-label">超采样倍率</span>
                            <select v-model.number="superSampling" class="render-select">
                                <option v-for="s in superSamplingOptions" :key="s" :value="s">{{ s }}x</option>
                            </select>
                        </div>
                        <div class="render-tip">
                            1.0x 关闭；倍率越高越清晰、摩尔纹越少，但 GPU 开销越大。建议 1.25~1.5x。
                        </div>
                    </div>
                </div>
                        </el-collapse-item>
    </el-collapse>
</template>
<style scoped>
.m-r {
    margin-right: 1rem;
    margin-bottom: 0.5rem;
}

.model-editor-panel {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    margin: 0.35rem 0 0.75rem;
    padding: 0.65rem;
    border: 1px solid rgba(90, 143, 237, 0.45);
    border-radius: 6px;
    background: rgba(13, 25, 48, 0.72);
}

.model-editor-status {
    margin: -0.1rem 0 0.55rem;
    color: #8ab4ff;
    font-size: 12px;
    line-height: 1.45;
    word-break: break-all;
}

.model-editor-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
}

.model-editor-actions .el-button {
    margin: 0;
}

.model-editor-row {
    display: grid;
    grid-template-columns: 92px minmax(0, 1fr);
    align-items: center;
    gap: 0.5rem;
    color: #aebed5;
    font-size: 12px;
}

.model-editor-num {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding: 4px 6px;
    border: 1px solid #405272;
    border-radius: 4px;
    outline: none;
    color: #eef5ff;
    background: #15213a;
    font-variant-numeric: tabular-nums;
}

.model-editor-num:focus {
    border-color: #5a8fed;
}

.cloud-action-panel {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: flex-start;
    margin-bottom: 0.5rem;
}

/* ============ BetterSky 体积云 ============ */
.bettersky-group {
    margin-top: 0.25rem;
}

.bettersky-group .el-button {
    margin: 0;
}

.bettersky-error {
    color: #ff9c8f;
    word-break: break-all;
}

.bettersky-state {
    min-width: 56px;
    font-weight: 600;
}

.bettersky-state--ready {
    color: #7ee0a8;
}

.bettersky-state--loading {
    color: #f5cf72;
}

.bettersky-state--error,
.bettersky-state--disposed {
    color: #ff9c8f;
}

.bettersky-errors {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    max-height: 150px;
    overflow: auto;
    padding: 0.4rem;
    border-radius: 4px;
    background: rgba(255, 90, 90, 0.08);
    font-size: 11px;
    color: #ffb3a7;
}

.bettersky-error-item {
    word-break: break-all;
    line-height: 1.4;
}

.bettersky-error-url {
    color: #8ab4ff;
    margin-bottom: 0.15rem;
}

/* ============ 阴影 / 渲染设置面板 ============ */
.render-setting-panel {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 0.25rem 0;
}

.render-group {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.5rem;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.04);
}

.render-group-title {
    font-size: 12px;
    font-weight: 600;
    color: #cfe0f5;
    letter-spacing: 1px;
}

.render-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 12px;
    color: #b9c9e0;
}

.render-check {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    cursor: pointer;
    user-select: none;
}

.render-check input[type="checkbox"] {
    cursor: pointer;
}

.render-check input[type="checkbox"]:disabled + span {
    opacity: 0.4;
}

.render-label {
    min-width: 70px;
    color: #9fb0cc;
}

.render-select {
    background: #1e2a42;
    color: #e6ebf5;
    border: 1px solid #33405c;
    border-radius: 4px;
    padding: 2px 6px;
    font-size: 12px;
}

/* 平行光：颜色选择器与方向数字输入 */
.render-color {
    width: 34px;
    height: 20px;
    padding: 0;
    border: 1px solid #33405c;
    border-radius: 4px;
    background: #1e2a42;
    cursor: pointer;
}

.render-num {
    width: 52px;
    background: #1e2a42;
    color: #e6ebf5;
    border: 1px solid #33405c;
    border-radius: 4px;
    padding: 2px 4px;
    font-size: 12px;
}

.render-row input[type="range"] {
    flex: 1;
    min-width: 0;
}

.render-val {
    min-width: 32px;
    text-align: right;
    color: #8ab4ff;
    font-variant-numeric: tabular-nums;
}

.render-tip {
    font-size: 11px;
    color: #7f92b5;
    line-height: 1.4;
}
</style>
