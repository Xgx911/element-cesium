import * as Cesium from "cesium";

/**
 * 福州南站局部水面
 * ------------------------------------------------------------------
 * 目标效果参考「WebGPU 3A 水面」：细密法线波纹 + 高光闪烁 + 青绿色水体。
 *
 * 实现路线说明（重要）：
 * 视频里那套水下焦散 / 折射，是 fork 的增强海洋模型（globe.water.enableEnhanced）
 * 在「被识别为水域」的地球表面上渲染的。福州南站是内陆陆地站，地球表面不是水域，
 * 直接开增强水体是看不到的。
 *
 * 所以这里走「局部水面」路线：GroundPrimitive + 内置 Water 材质，
 * 用 waterNormals.jpg 做双层法线扰动，能做出波光粼粼的动态水面，
 * 但没有真正的水下焦散（那需要自写 WGSL 折射/焦散管线）。
 */

/** 福州南站（Google 定位点） */
export const FUZHOU_SOUTH_STATION = { lng: 119.37942452319645, lat: 25.95783956213995 };

export interface FuzhouWaterOptions {
  /** 水面中心，默认福州南站 */
  center?: { lng: number; lat: number };
  /** 东西向宽度（米），默认 1200 */
  widthMeters?: number;
  /** 南北向高度（米），默认 900 */
  heightMeters?: number;
  /** 波纹密度，越大越细密，默认 1200 */
  frequency?: number;
  /** 流动速度，默认 0.02 */
  animationSpeed?: number;
  /** 波纹强度（法线振幅），默认 6 */
  amplitude?: number;
  /** 高光强度，默认 0.7 */
  specularIntensity?: number;
  /** 水体颜色（CSS 颜色），默认青绿色 */
  baseWaterColor?: string;
  /** 混色（浪尖色），默认近白青 */
  blendColor?: string;
  /** 整体透明度，默认 0.85 */
  alpha?: number;
}

export interface FuzhouWaterController {
  update: (opts?: Partial<FuzhouWaterOptions>) => void;
  destroy: () => void;
}

let primitive: Cesium.GroundPrimitive | null = null;
let material: Cesium.Material | null = null;
let currentOptions: FuzhouWaterOptions = {};

const removeCurrent = () => {
  if (primitive) {
    const owner = primitiveOwner;
    if (owner && !owner.isDestroyed()) {
      owner.scene.primitives.remove(primitive);
    }
    primitive = null;
  }
  primitiveOwner = null;
  material = null;
};

let primitiveOwner: Cesium.Viewer | null = null;

const buildMaterial = (opts: FuzhouWaterOptions) => {
  const {
    // 视频里的水是饱和青绿、偏亮，靠高光和法线起伏撑起通透感
    frequency = 700,
    animationSpeed = 0.018,
    amplitude = 12,
    specularIntensity = 0.9,
    baseWaterColor = "rgba(34, 216, 232, 0.92)",
    blendColor = "rgba(72, 227, 241, 0.75)",
  } = opts;

  // waterNormals.jpg 由 CESIUM_BASE_URL 解析（见 _compat/cesiumBase.ts）
  const normalMap = Cesium.buildModuleUrl("Assets/Textures/waterNormals.jpg");

  return new Cesium.Material({
    fabric: {
      type: Cesium.Material.WaterType,
      uniforms: {
        baseWaterColor: Cesium.Color.fromCssColorString(baseWaterColor),
        blendColor: Cesium.Color.fromCssColorString(blendColor),
        normalMap,
        frequency,
        animationSpeed,
        amplitude,
        specularIntensity,
        // 远景淡出系数，保持 1.0 让近处波纹完整
        fadeFactor: 1.0,
      },
    },
    translucent: true,
  });
};

const buildPositions = (opts: FuzhouWaterOptions) => {
  const { center = FUZHOU_SOUTH_STATION, widthMeters = 1200, heightMeters = 900 } = opts;
  // 米 -> 度：纬度 1°≈111320m，经度按纬度余弦收缩
  const dLat = heightMeters / 2 / 111320;
  const dLng = widthMeters / 2 / (111320 * Math.cos(Cesium.Math.toRadians(center.lat)));
  const { lng, lat } = center;
  return [
    Cesium.Cartesian3.fromDegrees(lng - dLng, lat - dLat),
    Cesium.Cartesian3.fromDegrees(lng + dLng, lat - dLat),
    Cesium.Cartesian3.fromDegrees(lng + dLng, lat + dLat),
    Cesium.Cartesian3.fromDegrees(lng - dLng, lat + dLat),
  ];
};

/**
 * 在福州南站显示水面。
 */
export const showFuzhouWater = (
  viewer: Cesium.Viewer,
  options: FuzhouWaterOptions = {},
): FuzhouWaterController => {
  if (!viewer || viewer.isDestroyed()) {
    throw new Error("[fuzhouWater] Viewer 未就绪");
  }
  removeCurrent();
  currentOptions = { ...options };

  const build = () => {
    material = buildMaterial(currentOptions);

    const instance = new Cesium.GeometryInstance({
      geometry: new Cesium.PolygonGeometry({
        polygonHierarchy: new Cesium.PolygonHierarchy(buildPositions(currentOptions)),
        height: 0,
        vertexFormat: Cesium.EllipsoidSurfaceAppearance.VERTEX_FORMAT,
      }),
    });

    primitive = new Cesium.GroundPrimitive({
      geometryInstances: instance,
      appearance: new Cesium.EllipsoidSurfaceAppearance({
        aboveGround: true,
        material,
      }),
      // 贴地：水面跟随地形起伏，不会插进地里或飘在空中
      classificationType: Cesium.ClassificationType.TERRAIN,
    });

    viewer.scene.primitives.add(primitive);
    primitiveOwner = viewer;
  };

  try {
    build();
  } catch (error) {
    removeCurrent();
    throw new Error(
      `[fuzhouWater] 创建失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return {
    update(newOptions = {}) {
      currentOptions = { ...currentOptions, ...newOptions };
      if (!material) return;
      const u = material.uniforms;
      if (newOptions.frequency !== undefined) u.frequency = newOptions.frequency;
      if (newOptions.animationSpeed !== undefined) u.animationSpeed = newOptions.animationSpeed;
      if (newOptions.amplitude !== undefined) u.amplitude = newOptions.amplitude;
      if (newOptions.specularIntensity !== undefined) u.specularIntensity = newOptions.specularIntensity;
      if (newOptions.baseWaterColor) u.baseWaterColor = Cesium.Color.fromCssColorString(newOptions.baseWaterColor);
      if (newOptions.blendColor) u.blendColor = Cesium.Color.fromCssColorString(newOptions.blendColor);

      // 位置/尺寸变了就重建几何
      if (newOptions.center || newOptions.widthMeters || newOptions.heightMeters) {
        const owner = primitiveOwner;
        if (owner && !owner.isDestroyed()) {
          removeCurrent();
          build();
        }
      }
    },
    destroy() {
      removeCurrent();
    },
  };
};

/** 移除水面 */
export const hideFuzhouWater = () => {
  removeCurrent();
};

/** 飞到能看清水面的视角（贴水面，低仰角） */
export const flyToFuzhouWater = (viewer: Cesium.Viewer) => {
  if (!viewer || viewer.isDestroyed()) return;
  const { lng, lat } = FUZHOU_SOUTH_STATION;
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(lng, lat - 0.004, 150),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-15),
      roll: 0,
    },
    duration: 2,
  });
};

/* ==================================================================
 * 方案 B（实验性）：走 fork 原生 GlobeWater，才有视频里的「水下焦散」
 * ------------------------------------------------------------------
 * 视频的水下焦散/折射来自 GlobeWater + BathymetryTensorMap，
 * 只作用于「被判定为水域的地球表面」。福州南站在陆地，所以要：
 *   1. 在站区添加一个水域 region（矩形，弧度）
 *   2. 抬高水面基准高程（oceanVerticalDatum），相当于把该区域"淹掉"
 *   3. 打开 enableEnhanced
 *
 * 说明：以上依赖 fork 的水域判定与地形高度，未在浏览器实测过，
 * 默认不启用。先试方案 A；确认 A 的材质链路没问题再试这个。
 * ================================================================== */
export interface FuzhouGlobeWaterOptions {
  center?: { lng: number; lat: number };
  /** 东西向宽度（米），默认 1500 */
  widthMeters?: number;
  /** 南北向高度（米），默认 1200 */
  heightMeters?: number;
  /** 水面基准高程（米）。站点地面约 10~20m，抬高到 25 左右才能盖住 */
  waterHeight?: number;
}

export const showFuzhouGlobeWater = (
  viewer: Cesium.Viewer,
  options: FuzhouGlobeWaterOptions = {},
): { destroy: () => void } => {
  const {
    center = FUZHOU_SOUTH_STATION,
    widthMeters = 1500,
    heightMeters = 1200,
    waterHeight = 25,
  } = options;

  const globe = viewer.scene.globe as any;
  const water = globe.water;
  if (!water) {
    throw new Error("[fuzhouWater] 当前 Cesium 没有 globe.water（需要 WebGPU 后端的 fork）");
  }

  globe.showWaterEffect = true;
  water.enableEnhanced = true;
  water.oceanNormalMapUrl = Cesium.buildModuleUrl("Assets/Textures/waterNormals.jpg");
  if (Number.isFinite(waterHeight)) {
    water.oceanVerticalDatum = waterHeight;
  }

  const dLat = heightMeters / 2 / 111320;
  const dLng = widthMeters / 2 / (111320 * Math.cos(Cesium.Math.toRadians(center.lat)));
  const region = water.regions.add({
    id: "fuzhou-south-water",
    // regions 用弧度
    west: Cesium.Math.toRadians(center.lng - dLng),
    south: Cesium.Math.toRadians(center.lat - dLat),
    east: Cesium.Math.toRadians(center.lng + dLng),
    north: Cesium.Math.toRadians(center.lat + dLat),
    waterType: "LAKE",
  });

  console.info("[fuzhouWater] GlobeWater 实验模式已开启，region =", region);

  return {
    destroy() {
      try {
        water.regions.remove(region.id);
      } catch {
        /* 忽略重复移除 */
      }
    },
  };
};
