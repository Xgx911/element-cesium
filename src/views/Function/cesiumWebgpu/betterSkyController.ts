/**
 * BetterSky 体积云 SDK 的接入封装。
 *
 * SDK 本地化在 ./bettersky/（Apache-2.0，见同目录 LICENSE / NOTICE / THIRD_PARTY_NOTICES.md）。
 * 资源放在 public/cesium/BetterSkyAssets/，SDK 内部用 Cesium 的 buildModuleUrl 解析，
 * 基准是 window.CESIUM_BASE_URL（本项目 = import.meta.env.BASE_URL + 'cesium/'，见 src/main.ts）。
 * public 会原样拷进构建产物，不需要额外的 copy 插件。
 *
 * 两个必须注意的点：
 * 1. SDK 构造函数只注册后处理阶段和每帧回调，**不会自动下载资源**，
 *    必须显式调用 loadAssets()，否则纹理一直是默认占位图，画面无任何云且不报错。
 * 2. 资源加载失败会被 SDK 内部收敛到 getAssetState()，不会 reject 到构造流程，
 *    因此这里订阅 subscribeAssets 把状态和具体 URL 暴露给控制面板。
 *
 * 另外 SDK 官方要求 Cesium >= 1.142.0，本项目因 cesium-ez-tree@0.1.1 锁定 1.141.x，
 * 这里用懒加载 + try/catch 兜底，不兼容时只给明确提示，不让地图白屏。
 */
import { SceneMode, type Viewer } from "cesium";

/**
 * 性能兜底参数。
 *
 * SDK 默认「画质优先」：云体 balanced 档（0.5 分辨率 / 48 步 / 1024 云影图）、
 * 体积光 balanced 档、HBAO 默认开启。大屏机首帧就会把 GPU 顶满，
 * 表现为白屏几秒，严重时 WebGL 上下文丢失（页面崩）。
 *
 * ⚠️ SDK 构造时用白名单校验（`ga(options, Object.keys(公开默认配置))`），
 * 传任何非公开字段都会抛「未知配置字段」并导致**整个体积云启用失败**。
 * 已经踩过两次：
 *   - `resolutionScale` / `clouds.maxIterationCount`：内部字段，不合法
 *   - `cloud.quality`：quality 只存在于 `volumetricLight`，cloud 下不合法
 *
 * 公开可调的性能项只有下面这几个：
 *   hbao.enabled            默认 true
 *   volumetricLight.quality 0.25 / 0.5 / 0.5 分辨率（low/balanced/high）
 *   cloud.hazeQuality       默认 "high"
 *   cloud.lodRange          远处云采样降级阈值，默认 [200000, 500000]
 */
export const SKY_PERF_DEFAULTS: Record<string, unknown> = {
  // HBAO 对"看云"收益很小、开销不小
  hbao: { enabled: false },
  // 体积光是第二个大头，降到 low（0.25 分辨率）
  volumetricLight: { quality: "low" },
  cloud: {
    // 默认 high 会多一遍高质量雾霾积分
    hazeQuality: "low",
    // 更早对远处云降采样：近处 120km 内保细节，之外逐步简化
    lodRange: [120000, 260000],
  },
};

/** 云层默认漂移速度 [x, y]（天气纹理 UV / 秒），SDK 默认 0.0003 太慢，肉眼像静止 */
export const CLOUD_BASE_VELOCITY: [number, number] = [0.0003, 0.0001];

export interface BetterSkyAssetError {
  id?: string;
  url?: string;
  message: string;
}

/** 环境自检结果：对应 SDK 构造时的能力校验，提前暴露比等它抛错更直观。 */
export interface BetterSkyEnvProbe {
  ok: boolean;
  missing: string[];
}

/**
 * 探测浏览器 / WebGL 是否满足 SDK 要求。
 * SDK 构造时会检查这些项，任一缺失即抛错，大屏机器常见缺浮点纹理能力。
 */
export function probeBetterSkyEnvironment(viewer: Viewer): BetterSkyEnvProbe {
  const missing: string[] = [];
  if (!viewer || (viewer as Viewer).isDestroyed?.()) {
    return { ok: false, missing: ["Cesium Viewer 未就绪或已销毁"] };
  }
  const scene = (viewer as unknown as { scene?: Record<string, any> }).scene;
  if (!scene?.globe) missing.push("场景缺少 globe");
  if (scene && scene.mode !== SceneMode.SCENE3D) missing.push("仅支持 3D 场景（SceneMode.SCENE3D）");
  if (typeof (globalThis as Record<string, any>).Float16Array !== "function") {
    missing.push("浏览器不支持 Float16Array（需 Chrome 135+ 等较新浏览器）");
  }
  if (typeof (globalThis as Record<string, any>).structuredClone !== "function") {
    missing.push("浏览器不支持 structuredClone");
  }
  const ctx = scene?.context;
  const floatCaps = [
    "floatingPointTexture",
    "halfFloatingPointTexture",
    "colorBufferFloat",
    "colorBufferHalfFloat",
    "textureFloatLinear",
    "textureHalfFloatLinear",
  ];
  // WebGPU 后端没有 webgl2 / 浮点纹理扩展这些 WebGL 概念，直接跳过。
  // 否则在 WebGPU 下必然自检失败，云天空根本进不到加载资源那一步。
  // 真正不兼容时交给 SDK 构造阶段抛错，报错信息比这里一刀切更具体。
  if (ctx?.isWebGPU !== true) {
    if (!ctx?.webgl2) missing.push("需要 WebGL 2");
    floatCaps.forEach((cap) => {
      if (ctx && !ctx[cap]) missing.push(`缺少 WebGL 浮点纹理能力：${cap}`);
    });
  }
  return { ok: missing.length === 0, missing };
}

export interface BetterSkyAssetSnapshot {
  status: "idle" | "loading" | "ready" | "error" | "disposed";
  errors: BetterSkyAssetError[];
}

type SdkAssetState = {
  status?: string;
  errors?: readonly {
    id?: string;
    url?: string;
    error?: unknown;
  }[];
};

type BetterSkyInstance = {
  update(options?: Record<string, unknown>): void;
  dispose(): void;
  loadAssets(): Promise<void>;
  retryAssets(): Promise<void>;
  getAssetState(): SdkAssetState;
  subscribeAssets(listener: (state: SdkAssetState) => void): () => void;
  readonly stage: unknown;
};

type BetterSkyOptions = Record<string, unknown>;
type StateListener = (state: BetterSkyAssetSnapshot) => void;

let instance: BetterSkyInstance | null = null;
let boundViewer: Viewer | null = null;
let unsubscribeAssets: (() => void) | null = null;
let stateListener: StateListener | null = null;

const IDLE_STATE: BetterSkyAssetSnapshot = { status: "idle", errors: [] };

export const isBetterSkyActive = (): boolean => !!instance;

/** 控制面板注册状态回调，用于显示资源加载进度与失败详情。 */
export function setBetterSkyStateListener(listener: StateListener | null): void {
  stateListener = listener;
}

export function getBetterSkyState(): BetterSkyAssetSnapshot {
  return instance ? normalizeAssetState(instance.getAssetState()) : IDLE_STATE;
}

function normalizeAssetState(state: SdkAssetState | undefined): BetterSkyAssetSnapshot {
  if (!state) return IDLE_STATE;
  const status = (state.status ?? "idle") as BetterSkyAssetSnapshot["status"];
  const errors = (state.errors ?? []).map((item) => ({
    id: item?.id,
    url: item?.url,
    message:
      item?.error instanceof Error
        ? item.error.message
        : String(item?.error ?? "未知错误"),
  }));
  return { status, errors };
}

function reportAssetState(state?: SdkAssetState): void {
  const snapshot = normalizeAssetState(state ?? instance?.getAssetState());
  stateListener?.(snapshot);
  if (snapshot.status === "error" && snapshot.errors.length) {
    console.error("[BetterSky] 资源加载失败", snapshot.errors);
  } else if (snapshot.status === "ready") {
    console.info("[BetterSky] 资源就绪，体积云已启用");
  }
}

/** 启用体积云。重复调用不会创建第二个实例（SDK 限制每页仅一个活动实例）。 */
export async function enableBetterSky(
  viewer: Viewer,
  options: BetterSkyOptions = {},
): Promise<BetterSkyInstance> {
  if (!viewer || (viewer as Viewer).isDestroyed?.()) {
    throw new Error("BetterSky: Cesium Viewer 未就绪或已销毁");
  }
  if (instance) return instance;

  // 先做环境自检，避免白加载 600KB+ 的 SDK 才报错。
  const probe = probeBetterSkyEnvironment(viewer);
  if (!probe.ok) {
    throw new Error(`当前环境不满足 BetterSky 要求：${probe.missing.join("；")}`);
  }

  let BetterSkyCtor: new (
    viewer: Viewer,
    options?: BetterSkyOptions,
  ) => BetterSkyInstance;

  try {
    // 动态导入：SDK 约 630KB，不进主 bundle，点开面板才加载。
    const mod = await import("./bettersky/index.js");
    BetterSkyCtor = (mod as unknown as { BetterSky: typeof BetterSkyCtor }).BetterSky;
  } catch (error) {
    throw new Error(
      `BetterSky 模块加载失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  try {
    // time: null 保留宿主 Viewer 时钟（云的光照跟随场景时间）；
    // applySceneSettings: false 避免 SDK 把 globe.depthTestAgainstTerrain 强制改为 true
    //（本项目特意设为 false，改成 true 会让地形遮挡 3D Tiles 与拾取）。
    instance = new BetterSkyCtor(viewer, {
      time: null,
      applySceneSettings: false,
      ...SKY_PERF_DEFAULTS,
      ...options,
    });
    boundViewer = viewer;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isWebGPU =
      (viewer.scene as unknown as { context?: { isWebGPU?: boolean } })?.context
        ?.isWebGPU === true;
    throw new Error(
      isWebGPU
        ? `BetterSky 初始化失败（该 SDK 基于 GLSL 后处理，WebGPU 后端可能不支持）：${message}`
        : `BetterSky 初始化失败（当前 Cesium 版本可能低于 SDK 要求的 1.142.0）：${message}`,
    );
  }

  // 订阅资源状态：加载失败时 SDK 不抛异常，只在这里记录 URL 与原因。
  unsubscribeAssets = instance.subscribeAssets((state) => reportAssetState(state));
  reportAssetState();

  // 关键：必须显式启动资源下载，否则永远停在 idle，画面没有任何云。
  try {
    await instance.loadAssets();
  } catch (error) {
    // 错误详情已在 getAssetState() 中，这里只补一条控制台日志，不中断实例。
    console.error("[BetterSky] loadAssets() 失败", error);
  }
  reportAssetState();

  return instance;
}

/** 资源加载失败后的重试（例如修正资源路径后无需重新勾选）。 */
export async function retryBetterSkyAssets(): Promise<void> {
  if (!instance) return;
  try {
    await instance.retryAssets();
  } catch (error) {
    console.error("[BetterSky] retryAssets() 失败", error);
  }
  reportAssetState();
}

/** 设置云的漂移速度倍数（0 = 静止，1 = SDK 默认速度）。 */
export function setCloudSpeed(multiplier: number): void {
  const m = Math.max(0, multiplier);
  updateBetterSky({
    localWeatherVelocity: [CLOUD_BASE_VELOCITY[0] * m, CLOUD_BASE_VELOCITY[1] * m],
  });
}

/** 运行时更新配置，例如 updateBetterSky({ coverage: 0.6 })。 */
export function updateBetterSky(options: BetterSkyOptions): void {
  if (!instance) return;
  try {
    instance.update(options);
  } catch (error) {
    console.error("[BetterSky] 配置更新失败", error);
  }
}

/** 关闭并销毁体积云，释放后处理阶段与 GPU 资源。 */
export function disableBetterSky(): void {
  unsubscribeAssets?.();
  unsubscribeAssets = null;
  if (!instance) {
    stateListener?.(IDLE_STATE);
    return;
  }
  try {
    instance.dispose();
  } catch (error) {
    console.error("[BetterSky] 销毁失败", error);
  } finally {
    instance = null;
    boundViewer = null;
    stateListener?.(IDLE_STATE);
  }
}

/** Viewer 被销毁前调用，避免 SDK 持有失效引用。 */
export function destroyBetterSkyWithViewer(viewer: Viewer): void {
  if (boundViewer === viewer || !boundViewer) {
    disableBetterSky();
  }
}
