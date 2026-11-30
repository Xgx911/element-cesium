import * as Cesium from "cesium";

/**
 * Cesium 阴影控制器（不依赖任何 Vue 组件）。
 *
 * 用法：
 *   1. initShadow(viewer) —— viewer 初始化后调用一次，配置灯光 + 阴影参数。
 *   2. applyBuildingShadows(viewer, tilesets) —— 建筑 tileset 加载完成后调用，开启建筑阴影。
 *   3. setShadowEnabled(viewer, enabled) —— 运行时开关阴影。
 *   4. enableShadowFollowCamera(viewer) / disableShadowFollowCamera(viewer) —— 阴影跟随相机。
 *   5. destroyShadow(viewer) —— viewer 销毁前调用，清理监听。
 */

export interface ShadowOptions {
  // 阴影贴图分辨率
  size?: number;
  // 柔和阴影（PCF 滤波，消锯齿）
  softShadows?: boolean;
  // 阴影深度 0~1
  darkness?: number;
  // 阴影覆盖距离（米），未开启跟随时生效
  maximumDistance?: number;
  // 法线偏移
  normalOffset?: boolean;
  // 建筑是否投射阴影
  castShadows?: boolean;
  // 光源方向（平行光照射方向）
  direction?: { x: number; y: number; z: number };
  // 光源颜色（CSS 颜色字符串）
  color?: string;
  // 光照强度
  intensity?: number;
}

const DEFAULT_OPTIONS = {
  size: 4096,
  softShadows: true,
  darkness: 0.3,
  maximumDistance: 1000,
  normalOffset: true,
  castShadows: true,
  direction: { x: 1, y: -1, z: 0.05 },
  color: "#F8F5EF",
  intensity: 8.0,
} as const;

// 记录每个 viewer 的相机监听清理函数，避免重复挂载/内存泄漏
const followCleanupMap = new WeakMap<Cesium.Viewer, () => void>();

/**
 * 根据相机高度动态计算阴影覆盖范围（阴影跟随相机的核心）。
 * 相机离地越近，覆盖范围越小，单位像素越精细，马赛克越少。
 */
export function computeFollowDistance(viewer: Cesium.Viewer): number {
  const camera = viewer.camera;
  const height = Math.max(0, camera.positionCartographic?.height ?? 0);
  if (height <= 300) return 120;
  if (height <= 800) return 250;
  if (height <= 1500) return 500;
  if (height <= 3000) return 900;
  return 1500;
}

/**
 * 初始化灯光与阴影（viewer 创建后调用）。
 * 关闭太阳光，设置固定平行光，并配置阴影质量参数。
 */
export function initShadow(viewer: Cesium.Viewer, options: ShadowOptions = {}) {
  if (!viewer || viewer.isDestroyed()) return;

  const opts = { ...DEFAULT_OPTIONS, ...options };
  const scene = viewer.scene;

  // 开启地球表面光照 + 地面接收阴影
  scene.globe.enableLighting = true;
  scene.globe.shadows = Cesium.ShadowMode.RECEIVE_ONLY;

  // 关闭太阳光，替换为固定平行光
  if (scene.sun) {
    scene.sun.show = false;
  }
  const dir = opts.direction ?? { x: 1, y: -1, z: 0.05 };
  scene.light = new Cesium.DirectionalLight({
    direction: Cesium.Cartesian3.normalize(
      new Cesium.Cartesian3(dir.x, dir.y, dir.z),
      new Cesium.Cartesian3(),
    ),
    color: Cesium.Color.fromCssColorString(opts.color ?? "#F8F5EF"),
    intensity: opts.intensity ?? 8.0,
  });

  // 阴影总闸
  viewer.shadows = true;

  // 阴影质量参数
  if (viewer.shadowMap) {
    viewer.shadowMap.softShadows = opts.softShadows;
    viewer.shadowMap.size = opts.size;
    viewer.shadowMap.darkness = opts.darkness;
    viewer.shadowMap.maximumDistance = opts.maximumDistance;
    viewer.shadowMap.normalOffset = opts.normalOffset;
  }
}

/**
 * 给建筑 tileset 列表开启/关闭阴影。
 * 在建筑加载完成后调用一次；后续新增建筑可再次调用。
 */
export function applyBuildingShadows(
  viewer: Cesium.Viewer,
  tilesets: Cesium.Cesium3DTileset[],
  castShadows: boolean = true,
) {
  if (!viewer || viewer.isDestroyed()) return;
  const enabled = viewer.shadows;
  tilesets.forEach((t) => {
    if (!t || (t.isDestroyed && t.isDestroyed())) return;
    if (!enabled) {
      t.shadows = Cesium.ShadowMode.DISABLED;
    } else {
      t.shadows = castShadows
        ? Cesium.ShadowMode.ENABLED
        : Cesium.ShadowMode.RECEIVE_ONLY;
    }
  });
}

/**
 * 运行时调整平行光（强度 / 颜色 / 方向），不改动阴影参数。
 * 供控制面板实时调节使用；DirectionalLight 的这三个属性在 Cesium 里均可写。
 */
export function setDirectionalLight(
  viewer: Cesium.Viewer,
  options: Pick<ShadowOptions, "intensity" | "color" | "direction"> = {},
) {
  if (!viewer || viewer.isDestroyed()) return;
  const light = viewer.scene?.light as
    | (Cesium.DirectionalLight & { intensity: number })
    | undefined;
  if (!light) return;

  if (typeof options.intensity === "number") {
    light.intensity = options.intensity;
  }
  if (options.color) {
    light.color = Cesium.Color.fromCssColorString(options.color);
  }
  if (options.direction) {
    const { x, y, z } = options.direction;
    // 零向量会让 normalize 得到 NaN，直接忽略
    if (x !== 0 || y !== 0 || z !== 0) {
      light.direction = Cesium.Cartesian3.normalize(
        new Cesium.Cartesian3(x, y, z),
        new Cesium.Cartesian3(),
      );
    }
  }
}

/**
 * 运行时开关阴影总闸。
 */
export function setShadowEnabled(viewer: Cesium.Viewer, enabled: boolean) {
  if (!viewer || viewer.isDestroyed()) return;
  viewer.shadows = enabled;
}

/**
 * 开启阴影跟随相机：根据相机高度动态调整阴影覆盖范围。
 */
export function enableShadowFollowCamera(viewer: Cesium.Viewer) {
  if (!viewer || viewer.isDestroyed()) return;

  // 已挂载则先清理，避免重复
  disableShadowFollowCamera(viewer);

  const camera = viewer.camera;
  if (!camera) return;

  let raf = 0;
  const handler = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!viewer || viewer.isDestroyed() || !viewer.shadowMap) return;
      viewer.shadowMap.maximumDistance = computeFollowDistance(viewer);
    });
  };

  camera.changed.addEventListener(handler);

  // 立即应用一次
  if (viewer.shadowMap) {
    viewer.shadowMap.maximumDistance = computeFollowDistance(viewer);
  }

  followCleanupMap.set(viewer, () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (camera && camera.changed) {
      camera.changed.removeEventListener(handler);
    }
  });
}

/**
 * 关闭阴影跟随相机，恢复手动设置的覆盖距离。
 */
export function disableShadowFollowCamera(viewer: Cesium.Viewer) {
  const cleanup = followCleanupMap.get(viewer);
  if (cleanup) {
    try {
      cleanup();
    } catch (e) {
      // 忽略 viewer 销毁时的移除异常
    }
    followCleanupMap.delete(viewer);
  }
}

/**
 * viewer 销毁前调用，清理所有阴影相关监听。
 */
export function destroyShadow(viewer: Cesium.Viewer) {
  disableShadowFollowCamera(viewer);
}
