import * as Cesium from "cesium";
import GUI from "lil-gui";
// 来自 https://github.com/Zhangeson/cesium_river（MIT），原文件未改动
import RiverWater from "./river/jsonRiverWater.js";
import {
  buildTerrainAwareRiverMeshes,
  type RiverMeshSource,
  type RiverTerrainMeshOptions,
  type TerrainWidthProfile,
} from "./riverTerrainMesh";

/**
 * 河道水面（flowmap + SDF 方案）
 * ------------------------------------------------------------------
 * 原理：GeoJSON 水面多边形 → 网格；河道中心线 → 烘焙流向图（flowmap）和
 * 距岸距离场（SDF）；再用自定义 GLSL 让水沿真实河道走向流动，
 * 带泡沫、菲涅尔反射、太阳高光、可选流向箭头。
 *
 * 支持**多段**：闽江从闽清到入海口落差约 60m，一块平水面套不下，
 * 所以按链拆成若干段，每段用自己的水位（读 mj_reaches.json 清单）。
 *
 * !! 渲染后端要求 !!
 * 它用的是 Cesium.Appearance 自定义 vertexShaderSource / fragmentShaderSource，
 * 是 GLSL 300 es，**不是**普通 Material fabric。WebGPU 后端不认这套着色器。
 * 要把 viewer 的 contextOptions.renderer 切成 'webgpu-compat' 或 'webgl'。
 */

export interface RiverWaterOptions extends RiverTerrainMeshOptions {
  /** 段清单地址，默认项目内置的闽江多段清单 */
  manifestUrl?: string;
  /** 材质参数覆盖（speed / colors / alpha ...） */
  params?: Record<string, unknown>;
  /** 只渲染指定 id 的段，调试用 */
  only?: number[];
}

type RiverReach = {
  id: number;
  river: string;
  name: string;
  centerline: string;
  water: string;
  height: number;
  lengthKm: number;
  center?: [number, number];
  /** 中心线上离福州南站最近的点，定位时用它 */
  focus?: [number, number];
  shorePx?: number;
  terrainWidth?: TerrainWidthProfile;
  bbox: { west: number; east: number; south: number; north: number };
};

type RiverInstance = {
  updateParams?: (p: Record<string, unknown>) => void;
  updateUniforms?: () => void;
  flyToTest?: () => void;
  destroy?: () => void;
};

type Mounted = { reach: RiverReach; inst: RiverInstance };

let instances: Mounted[] = [];
let primary: RiverInstance | null = null;
let failures: { name: string; message: string }[] = [];
let gui: any = null;
let lastOptions: RiverWaterOptions = {};
let lastViewer: Cesium.Viewer | null = null;
let guiHost: HTMLElement | null = null;
let buildGeneration = 0;
// 已经退回过一次浮动面板就不再尝试嵌入，避免来回切
let guiFloatingFallback = false;

class RiverWaterBuildCancelled extends Error {
  constructor() {
    super("[riverWater] 河面创建任务已取消");
    this.name = "RiverWaterBuildCancelled";
  }
}

const destroyMounted = (mounted: Mounted[]) => {
  mounted.forEach(({ inst }) => {
    try {
      inst.destroy?.();
    } catch (error) {
      console.warn("[riverWater] 销毁段失败", error);
    }
  });
};

const clearMounted = () => {
  closeRiverGui();
  destroyMounted(instances);
  instances = [];
  primary = null;
};

const assertBuildActive = (viewer: Cesium.Viewer, generation: number) => {
  if (generation !== buildGeneration || viewer.isDestroyed()) throw new RiverWaterBuildCancelled();
};

/**
 * 默认材质参数：取自 cesium_river demo 的 RIVER_CONFIG.defaultParams。
 * 库自带的默认值（speed 0.163 / alpha 0.85 / showMeteor true / 间距 2）
 * 跑出来是一片糊掉的青绿 + 满屏黄色粒子，必须覆盖。
 */
const DEFAULT_PARAMS: Record<string, unknown> = {
  speed: 0.9,
  flowMultiplier: -1.2,
  foamScale: 1.2,
  foamOffset: 0.2,
  shoreWidth: 0.15,
  deepColor: "#173a30",
  shallowColor: "#147a61",
  alpha: 1.0,
  exposure: 1.68,
  specularColor: "#e0e5e1",
  specularIntensity: 0.3,
  specularShininess: 220.0,
  specularAA: 1.0,
  skyColor: "#7ab5ad",
  fresnelIntensity: 0.14,
  fresnelPower: 5.8,
  // 粒子默认关掉：它会在整条河面铺一层黄色网格，把水色盖死
  showMeteor: false,
  meteorLength: 120.0,
  meteorWidth: 5.5,
  flowSpeed: 1.8,
  tailLength: 0.95,
  meteorAlpha: 1.0,
  meteorSpacing: 8,
};

// 水面未就绪时的兜底参数（控件先能显示）
const fallbackParams: Record<string, any> = { ...DEFAULT_PARAMS };

const base = import.meta.env.BASE_URL || "/";
const DEFAULT_MANIFEST = `${base}river/mj_reaches.json`;
/** 福州南站，用来判断哪一段离得最近 */
const STATION = { lng: 119.3905, lat: 25.986 };

async function fetchGeoJson(url: string) {
  const res = await fetch(encodeURI(url));
  if (!res.ok) {
    throw new Error(`[riverWater] 读取失败 ${res.status}: ${url}`);
  }
  return res.json();
}

const coordinatesToCartesian = (coordinates: number[][], fallbackHeight: number) => {
  const flat: number[] = [];
  coordinates.forEach((coordinate) => {
    flat.push(
      coordinate[0],
      coordinate[1],
      Number.isFinite(coordinate[2]) ? coordinate[2] : fallbackHeight,
    );
  });
  return Cesium.Cartesian3.fromDegreesArrayHeights(flat);
};

const distanceToStation = (bbox: RiverReach["bbox"]) => {
  const lng = (bbox.west + bbox.east) / 2;
  const lat = (bbox.south + bbox.north) / 2;
  const mx = 111320 * Math.cos((STATION.lat * Math.PI) / 180);
  return Math.hypot((lng - STATION.lng) * mx, (lat - STATION.lat) * 110540);
};

/**
 * 创建河道水面（多段）。返回主段实例。
 */
export const showRiverWater = async (
  viewer: Cesium.Viewer,
  options: RiverWaterOptions = {},
): Promise<RiverInstance> => {
  if (!viewer || viewer.isDestroyed()) {
    throw new Error("[riverWater] Viewer 未就绪");
  }

  const generation = ++buildGeneration;
  clearMounted();
  failures = [];
  lastViewer = viewer;
  lastOptions = options;

  const manifestUrl = options.manifestUrl ?? DEFAULT_MANIFEST;
  const dir = manifestUrl.slice(0, manifestUrl.lastIndexOf("/") + 1);
  const manifest: RiverReach[] = (await fetchGeoJson(manifestUrl)) as RiverReach[];
  assertBuildActive(viewer, generation);

  const targets = options.only?.length
    ? manifest.filter((r) => options.only!.includes(r.id))
    : manifest;

  const sources: RiverMeshSource[] = [];
  const sourceReachById = new Map<number, RiverReach>();
  for (let i = 0; i < targets.length; i += 1) {
    const reach = targets[i];
    try {
      console.info(`[riverWater] (${i + 1}/${targets.length}) 读取 ${reach.name} ...`);
      const [water, centerline] = await Promise.all([
        fetchGeoJson(dir + reach.water),
        fetchGeoJson(dir + reach.centerline),
      ]);
      assertBuildActive(viewer, generation);
      sources.push({
        id: reach.id,
        river: reach.river,
        name: reach.name,
        height: reach.height,
        centerlineGeoJson: centerline,
        waterGeoJson: water,
        terrainWidth: reach.terrainWidth,
      });
      sourceReachById.set(reach.id, reach);
    } catch (error) {
      if (error instanceof RiverWaterBuildCancelled) throw error;
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ name: reach.name, message });
      console.error(`[riverWater] ${reach.name} 数据读取失败: ${message}`, error);
    }
  }

  const meshes = await buildTerrainAwareRiverMeshes(viewer, sources, {
    terrainAdaptive: options.terrainAdaptive,
    terrainWaitMs: options.terrainWaitMs,
    meshSpacingMeters: options.meshSpacingMeters,
    terrainSampleSpacingMeters: options.terrainSampleSpacingMeters,
    crossSectionSamples: options.crossSectionSamples,
    junctionTaperMeters: options.junctionTaperMeters,
    surfaceOffset: options.surfaceOffset,
  });
  assertBuildActive(viewer, generation);

  const nextInstances: Mounted[] = [];
  try {
    meshes.forEach((mesh) => {
      const reach = sourceReachById.get(mesh.source.id);
      if (!reach) return;
      if (!mesh.parts.length) {
        failures.push({ name: reach.name, message: "河面裁切后为空" });
        return;
      }

      mesh.parts.forEach((part, partIndex) => {
        if (part.positions.length < 4) return;
        const positions = coordinatesToCartesian(part.positions, reach.height);
        const holes = part.holes.map((ring) => coordinatesToCartesian(ring, reach.height));
        const inst: RiverInstance = new RiverWater(
          viewer,
          positions,
          mesh.centerlineGeoJson,
          reach.height,
          { ...DEFAULT_PARAMS, shorePx: reach.shorePx, holes, ...(options.params ?? {}) },
        );
        nextInstances.push({ reach, inst });
        console.info(
          `[riverWater] ${reach.name}${mesh.parts.length > 1 ? `-${partIndex + 1}` : ""} 完成：`
          + `半宽 ${mesh.width.min.toFixed(1)}~${mesh.width.max.toFixed(1)}m，`
          + `${mesh.terrainAdjusted ? `地形命中 ${mesh.bankHits} 处 / ${mesh.terrainSamples} 采样点` : "使用预烘焙宽度"}`,
        );
      });
    });
    assertBuildActive(viewer, generation);
  } catch (error) {
    destroyMounted(nextInstances);
    throw error;
  }

  instances = nextInstances;

  if (!instances.length) {
    throw new Error("[riverWater] 所有河段创建失败");
  }

  // 主段 = 离福州南站最近的那段（面板绑它的参数，改动广播到全部段）
  const nearest = [...instances].sort(
    (a, b) => distanceToStation(a.reach.bbox) - distanceToStation(b.reach.bbox),
  )[0];
  primary = nearest.inst;

  console.info(
    `[riverWater] 河道水面已创建：${instances.length} 段（${instances
      .map((i) => i.reach.name)
      .join("、")}），面板绑定 ${nearest.reach.name}`,
  );

  try {
    // 若之前用兜底参数开过面板，这里重建一次以绑定真实实例参数
    if (gui) closeRiverGui();
    openRiverGui();
  } catch (guiError) {
    console.warn("[riverWater] 控制面板创建失败（水面不受影响）", guiError);
    (window as any).__riverGuiError = guiError;
    closeRiverGui();
  }

  return primary;
};

/** 销毁全部水面 */
export const hideRiverWater = () => {
  buildGeneration += 1;
  clearMounted();
  lastViewer = null;
};

/**
 * 飞到指定河流（默认闽江）。
 * 直接定位到河段中点 180m 高、俯角 -15°，对应 demo 里"拉到 200m 以内才看得到细节"的用法；
 * 用 flyToTest()（外接球 ~38km）只能看走向。
 */
export const flyToRiver = (river = "闽江") => {
  if (!lastViewer || lastViewer.isDestroyed()) {
    primary?.flyToTest?.();
    return;
  }
  const target =
    instances.find((i) => i.reach.river === river) ??
    instances.slice().sort(
      (a, b) => distanceToStation(a.reach.bbox) - distanceToStation(b.reach.bbox),
    )[0];
  if (!target) return;

  const { bbox } = target.reach;
  // 对准河段中点（中心线中间点），bbox 中心常常落在河外的山上
  const anchor = target.reach.focus ?? target.reach.center;
  const lng = anchor?.[0] ?? (bbox.west + bbox.east) / 2;
  const lat = anchor?.[1] ?? (bbox.south + bbox.north) / 2;

  // 视高按河宽算，不是按河长：白龙江只有 100~400m 宽，
  // 飞到 120km 高看它只有一两个像素，等于"什么都没显示"
  const spanMeters =
    Math.hypot(
      (bbox.east - bbox.west) * 111320 * Math.cos((lat * Math.PI) / 180),
      (bbox.north - bbox.south) * 110540,
    ) || 0;
  const heightAbove =
    target.reach.river === "闽江水系"
      ? 180
      : Math.min(6000, Math.max(1500, Math.min(spanMeters * 0.03, 4500)));

  // 相机高度必须是"水面高程 + 视高"：白龙江水面在 2800m，
  // 直接飞到 1500m 会钻到山体里面，屏幕上一片地形，看不到水
  const surfaceHeight = target.reach.height ?? 0;
  lastViewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(lng, lat, surfaceHeight + heightAbove),
    orientation: {
      heading: 0,
      pitch: Cesium.Math.toRadians(target.reach.river === "闽江水系" ? -15 : -35),
      roll: 0,
    },
    duration: 2,
  });
};

/** 热更新参数（广播到所有段） */
export const updateRiverParams = (params: Record<string, unknown>) => {
  instances.forEach(({ inst }) => inst.updateParams?.(params));
};

/* ==================================================================
 * 控制面板（lil-gui，挂到右侧折叠面板里）
 * ================================================================== */
const rebakeRiver = () => {
  if (!lastViewer) return;
  void showRiverWater(lastViewer, lastOptions);
};

export const openRiverGui = () => {
  if (gui) return;

  // 水面还没创建好也要把面板显示出来：用一份兜底参数，控件可看可调，
  // 等实例就绪后再重新绑定真实参数对象
  const params = ((primary as any)?.params ?? fallbackParams) as Record<string, any>;
  const each = (fn: (inst: RiverInstance) => void) => instances.forEach(({ inst }) => fn(inst));
  const uniformChanged = () => each((i) => i.updateUniforms?.());
  const setParam = (key: string) => (value: any) => {
    params[key] = value;
    each((i) => i.updateParams?.({ [key]: value }));
  };

  const host = guiHost;
  gui = new GUI({
    title: "河道水面",
    width: 300,
    container: host ?? undefined,
    autoPlace: !host,
  });
  const el = gui.domElement as HTMLElement;

  if (host) {
    Object.assign(el.style, {
      position: "static",
      width: "100%",
      maxHeight: "none",
      overflow: "visible",
      border: "0",
      boxShadow: "none",
      background: "transparent",
    });
    el.classList.add("river-gui-embedded");

    // 容器被折叠 / 隐藏 / 未挂载时，面板等于消失。
    // 1.5 秒后自查一次，不可见就退回浮动面板，保证一定有界面
    window.setTimeout(() => {
      if (!gui || guiFloatingFallback) return;
      const dom = gui.domElement as HTMLElement;
      const visible = dom.isConnected && dom.offsetWidth > 0 && dom.offsetHeight > 0;
      if (!visible) {
        console.warn("[riverWater] 内嵌面板不可见，退回浮动面板");
        guiFloatingFallback = true;
        guiHost = null;
        closeRiverGui();
        openRiverGui();
      }
    }, 1500);
  } else {
    Object.assign(el.style, {
      position: "fixed",
      top: "10px",
      left: "10px",
      right: "auto",
      zIndex: "20",
      maxHeight: "calc(100vh - 20px)",
      overflowY: "auto",
    });
  }

  const rivers = [...new Set(instances.map((i) => i.reach.river))];

  const status = {
    status: !instances.length
      ? "⏳ 水面加载中…（参数可先查看）"
      : failures.length
        ? `⚠️ ${instances.length} 段成功 / ${failures.length} 段失败：${failures.map((f) => f.name).join("、")}`
        : `✅ ${instances.length} 段（${rivers.map((r) => `${r}${instances.filter((i) => i.reach.river === r).length}`).join(" / ")}）`,
  };
  gui.add(status, "status").name("状态").disable().listen();

  const ops = gui.addFolder("⚙️ 操作");
  rivers.forEach((river) => {
    ops.add({ fly: () => flyToRiver(river) }, "fly").name(`🚀 定位${river}`);
  });
  ops.add({ rebake: () => rebakeRiver() }, "rebake").name("🔄 重新烘焙水面");

  const speedFolder = gui.addFolder("💧 流速与形态");
  speedFolder.add(params, "speed", 0.05, 3.0, 0.01).name("基础流速").onChange(uniformChanged);
  speedFolder.add(params, "flowMultiplier", -3.0, 3.0, 0.1).name("流向调正反").onChange(uniformChanged);
  speedFolder.add(params, "shoreWidth", 0.05, 3.0, 0.05).name("漫滩边缘羽化").onChange(uniformChanged);
  speedFolder.add(params, "foamScale", 0.0, 4.0, 0.1).name("泡沫聚集强度").onChange(uniformChanged);
  speedFolder.add(params, "foamOffset", 0.0, 1.0, 0.01).name("泡沫生成阈值").onChange(uniformChanged);

  const colorFolder = gui.addFolder("🎨 水体色彩");
  // 水面已改为整片深水色，浅水区基色不再参与着色，控件一并去掉，避免误操作
  colorFolder.addColor(params, "deepColor").name("水面基色").onChange(uniformChanged);
  colorFolder.add(params, "alpha", 0.0, 1.0, 0.01).name("水体不透明度").onChange(uniformChanged);
  colorFolder.add(params, "exposure", 0.1, 4.0, 0.1).name("后期亮度增益").onChange(uniformChanged);

  const lightFolder = gui.addFolder("✨ 光学反射 (PBR)");
  lightFolder.addColor(params, "specularColor").name("镜面高光颜色").onChange(uniformChanged);
  lightFolder.add(params, "specularIntensity", 0.0, 5.0, 0.1).name("太阳高光强度").onChange(uniformChanged);
  lightFolder.add(params, "specularShininess", 10.0, 500.0, 5.0).name("高光斑点聚拢度").onChange(uniformChanged);
  lightFolder.add(params, "specularAA", 0.0, 3.0, 0.05).name("高光抗锯齿").onChange(uniformChanged);
  lightFolder.addColor(params, "skyColor").name("环境天空反射色").onChange(uniformChanged);
  lightFolder.add(params, "fresnelIntensity", 0.0, 2.0, 0.05).name("菲涅尔反射强弱").onChange(uniformChanged);
  lightFolder.add(params, "fresnelPower", 1.0, 10.0, 0.1).name("反射角边缘锐度").onChange(uniformChanged);

  const meteorFolder = gui.addFolder("🏹 动态矢量流向");
  meteorFolder.add(params, "showMeteor").name("启用流向箭头").onChange(uniformChanged);
  meteorFolder.add(params, "meteorLength", 10.0, 200.0, 5.0).name("粒子长度 (m)").onChange(setParam("meteorLength"));
  meteorFolder.add(params, "meteorWidth", 0.5, 20.0, 0.5).name("粒子宽度 (m)").onChange(setParam("meteorWidth"));
  meteorFolder.add(params, "flowSpeed", 0.1, 6.0, 0.1).name("粒子滚动速度").onChange(setParam("flowSpeed"));
  meteorFolder.add(params, "tailLength", 0.1, 0.99, 0.01).name("粒子衰减拖尾").onChange(setParam("tailLength"));
  meteorFolder.add(params, "meteorAlpha", 0.0, 1.0, 0.05).name("粒子透明度").onChange(setParam("meteorAlpha"));
  meteorFolder.add(params, "meteorSpacing", 1, 60, 1).name("网格采样步长").onChange(setParam("meteorSpacing"));

  speedFolder.open();
  colorFolder.open();
  lightFolder.open();
};

/** 由右侧面板把挂载点交进来；晚于水面创建时会重新挂一次 */
export const setRiverGuiHost = (el: HTMLElement | null) => {
  guiHost = el;
  if (el) guiFloatingFallback = false;
  if (!el) {
    closeRiverGui();
    return;
  }
  closeRiverGui();
  try {
    openRiverGui();
  } catch (error) {
    console.warn("[riverWater] 面板挂载到右侧失败", error);
    (window as any).__riverGuiError = error;
    closeRiverGui(); // 销毁半成品，下次还能重建
  }
};

export const closeRiverGui = () => {
  if (!gui) return;
  gui.destroy();
  gui = null;
};

/** 当前加载状态（含失败段），便于排查 */
export const getRiverStatus = () => ({
  total: instances.length + failures.length,
  loaded: instances.map((i) => i.reach.name),
  failures: [...failures],
});

/** 面板是否已打开 */
export const isRiverGuiOpen = () => !!gui;
