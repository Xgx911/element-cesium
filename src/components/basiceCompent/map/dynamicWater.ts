import * as Cesium from "cesium";

/**
 * 动态水面（河流）绘制器 —— 结合地形版
 * ------------------------------------------------------------------
 * 核心：使用 GroundPrimitive + classificationType: TERRAIN，让水面
 * 自动贴合地形起伏（河流是流在山谷里的，必须贴地），无需手动采样高度。
 *
 * 材质：自定义 Fabric（flowing water），用 czm_frameNumber 驱动多层
 * 正弦波叠加，产生流动波光效果，不依赖外部纹理。
 *
 * 为什么之前不显示：
 * 1. 用了 Entity + polygon 的固定 height，河流区域地形起伏，固定高度
 *    要么沉到地下要么飘在空中，且被深度测试压住。
 * 2. GroundPrimitive 的 TERRAIN 分类才是贴地水面的正解。
 */

export interface WaterRegionOptions {
  /** 水面多边形边界点（经纬度），>=3 个点 */
  positions: { lng: number; lat: number }[];
  /** 深水区颜色（rgba） */
  deepColor?: string;
  /** 浅水/高光颜色（rgba） */
  shallowColor?: string;
  /** 流动速度（越大越快，默认 1.0） */
  flowSpeed?: number;
  /** 波纹频率（越大波纹越密集，默认 4.0） */
  waveFrequency?: number;
  /** 波纹幅度（默认 0.15） */
  waveAmplitude?: number;
  /** 透明度（0~1，默认 0.75） */
  alpha?: number;
}

export interface WaterPrimitiveController {
  /** 更新水面配置（positions 不可改，其余可改） */
  update: (opts?: Partial<Omit<WaterRegionOptions, "positions">>) => void;
  /** 销毁并移除水面 */
  destroy: () => void;
}

// 按 viewer 隔离记录已创建的水面 primitive 与材质
const waterPrimitives = new WeakMap<Cesium.Viewer, Set<Cesium.GroundPrimitive>>();
const waterMaterials = new WeakMap<Cesium.Viewer, Cesium.Material>();

const MATERIAL_TYPE = "DynamicRiverWater";

/**
 * 注册自定义流动水面材质（每个 viewer 一份共享材质）。
 */
const ensureWaterMaterial = (
  viewer: Cesium.Viewer,
  opts: {
    deepColor: string;
    shallowColor: string;
    flowSpeed: number;
    waveFrequency: number;
    waveAmplitude: number;
    alpha: number;
  },
): Cesium.Material => {
  const cached = waterMaterials.get(viewer);
  if (cached && !cached.isDestroyed?.()) {
    return cached;
  }

  const material = new Cesium.Material({
    fabric: {
      type: MATERIAL_TYPE,
      uniforms: {
        deepColor: Cesium.Color.fromCssColorString(opts.deepColor),
        shallowColor: Cesium.Color.fromCssColorString(opts.shallowColor),
        flowSpeed: opts.flowSpeed,
        waveFrequency: opts.waveFrequency,
        waveAmplitude: opts.waveAmplitude,
        alpha: opts.alpha,
      },
      source: `
        uniform vec4 deepColor;
        uniform vec4 shallowColor;
        uniform float flowSpeed;
        uniform float waveFrequency;
        uniform float waveAmplitude;
        uniform float alpha;

        czm_material czm_getMaterial(czm_materialInput materialInput)
        {
            czm_material material = czm_getDefaultMaterial(materialInput);

            // 时间推进（帧号驱动），让波纹持续流动
            float time = czm_frameNumber * 0.01 * flowSpeed;

            // materialInput.st 是贴地后的世界坐标，用它做流动方向
            vec2 uv = materialInput.st;
            // 沿一个方向缓慢漂移，模拟水流
            uv.x += time * 0.15;
            uv.y += time * 0.08;

            // 多层正弦波叠加，产生自然波纹
            float wave1 = sin(uv.x * waveFrequency + time * 2.0);
            float wave2 = sin(uv.y * waveFrequency * 1.3 - time * 1.4);
            float wave3 = sin((uv.x + uv.y) * waveFrequency * 0.6 + time * 1.1);
            float waves = wave1 + wave2 + wave3;

            // 归一化到 0~1，作为深浅色混合因子
            float mixFactor = 0.5 + waves * waveAmplitude * 0.5;

            vec3 color = mix(deepColor.rgb, shallowColor.rgb, clamp(mixFactor, 0.0, 1.0));
            // 波峰提亮，营造波光
            color += vec3(0.05) * smoothstep(0.6, 1.0, mixFactor);

            material.diffuse = color;
            material.alpha = alpha;
            material.specular = 0.6;
            material.shininess = 24.0;

            return material;
        }
      `,
    },
  });

  waterMaterials.set(viewer, material);
  return material;
};

/**
 * 在指定区域绘制动态水面（贴合地形）。
 */
export const drawDynamicWater = (
  viewer: Cesium.Viewer,
  options: WaterRegionOptions,
): WaterPrimitiveController => {
  const {
    positions,
    deepColor = "rgba(20, 90, 160, 0.75)",
    shallowColor = "rgba(140, 210, 255, 0.85)",
    flowSpeed = 1.0,
    waveFrequency = 4.0,
    waveAmplitude = 0.15,
    alpha = 0.75,
  } = options;

  if (!positions || positions.length < 3) {
    throw new Error("[dynamicWater] positions 至少需要 3 个点");
  }

  let primitive: Cesium.GroundPrimitive | null = null;
  let destroyed = false;
  let currentOptions: WaterRegionOptions = { ...options };

  const build = () => {
    if (destroyed || !viewer || viewer.isDestroyed()) return;

    const hierarchy = positions.map((p) =>
      Cesium.Cartesian3.fromDegrees(p.lng, p.lat),
    );

    const material = ensureWaterMaterial(viewer, {
      deepColor,
      shallowColor,
      flowSpeed,
      waveFrequency,
      waveAmplitude,
      alpha,
    });

    const instance = new Cesium.GeometryInstance({
      geometry: new Cesium.PolygonGeometry({
        polygonHierarchy: new Cesium.PolygonHierarchy(hierarchy),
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
      // 关键：TERRAIN 分类，让水面自动贴合地形起伏
      classificationType: Cesium.ClassificationType.TERRAIN,
    });

    viewer.scene.primitives.add(primitive);

    const set = waterPrimitives.get(viewer) ?? new Set<Cesium.GroundPrimitive>();
    set.add(primitive);
    waterPrimitives.set(viewer, set);
  };

  build();

  return {
    update(newOptions = {}) {
      currentOptions = { ...currentOptions, ...newOptions };
      if (primitive && !destroyed && viewer && !viewer.isDestroyed()) {
        viewer.scene.primitives.remove(primitive);
        waterPrimitives.get(viewer)?.delete(primitive);
        // 更新材质参数
        const m = waterMaterials.get(viewer);
        if (m) {
          if (newOptions.deepColor) m.uniforms.deepColor = Cesium.Color.fromCssColorString(newOptions.deepColor);
          if (newOptions.shallowColor) m.uniforms.shallowColor = Cesium.Color.fromCssColorString(newOptions.shallowColor);
          if (newOptions.flowSpeed !== undefined) m.uniforms.flowSpeed = newOptions.flowSpeed;
          if (newOptions.waveFrequency !== undefined) m.uniforms.waveFrequency = newOptions.waveFrequency;
          if (newOptions.waveAmplitude !== undefined) m.uniforms.waveAmplitude = newOptions.waveAmplitude;
          if (newOptions.alpha !== undefined) m.uniforms.alpha = newOptions.alpha;
        }
      }
      destroyed = false;
      build();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (primitive && viewer && !viewer.isDestroyed()) {
        viewer.scene.primitives.remove(primitive);
        waterPrimitives.get(viewer)?.delete(primitive);
      }
      primitive = null;
    },
  };
};

/**
 * 清除某个 viewer 下所有动态水面（组件销毁时调用）。
 */
export const clearDynamicWater = (viewer: Cesium.Viewer) => {
  const set = waterPrimitives.get(viewer);
  if (set) {
    for (const p of set) {
      if (viewer && !viewer.isDestroyed()) {
        viewer.scene.primitives.remove(p);
      }
    }
    set.clear();
  }
  const material = waterMaterials.get(viewer);
  if (material && !material.isDestroyed?.()) {
    material.destroy();
  }
  waterMaterials.delete(viewer);
};
