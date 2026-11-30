import * as Cesium from "cesium";
import { EzTreePrimitive, configureEzTree } from "cesium-ez-tree";
import "cesium/Build/Cesium/Widgets/widgets.css";

const appBaseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);

configureEzTree({
  assetBaseUrl: new URL("screen/cesium-ez-tree/assets/", appBaseUrl).href,
  workerBaseUrl: new URL("screen/cesium-ez-tree/workers/", appBaseUrl).href,
});

// 此处坐标必须是 WGS84 坐标；EzTree 的实例坐标是以该点为原点的 ENU 局部米坐标。
const GREENERY_CENTER = { longitude: 104.13035110587958, latitude: 30.699811361768568 };
// 相对正东的顺时针旋转角度；例如 90 表示让 width 方向朝正南。
const GREENERY_HEADING_DEGREES = 90;
const TERRAIN_SAMPLE_BATCH_SIZE = 512;
let greeneryPrimitive: EzTreePrimitive | undefined;

const sampleInstanceTerrainHeights = async (
  viewer: Cesium.Viewer,
  modelMatrix: Cesium.Matrix4,
  instances: Awaited<ReturnType<typeof EzTreePrimitive.createVegetationInstancesAsync>>,
) => {
  const cartographics = instances.map((instance) => {
    const localPosition = Cesium.Cartesian3.clone(
      instance.translation ?? instance.position ?? Cesium.Cartesian3.ZERO,
    );
    // 先清除生成器给 rock 写入的微小 Z 偏移；采样点必须在局部水平面上。
    localPosition.z = 0;
    const worldPosition = Cesium.Matrix4.multiplyByPoint(
      modelMatrix,
      localPosition,
      new Cesium.Cartesian3(),
    );
    return Cesium.Cartographic.fromCartesian(worldPosition);
  });

  for (let start = 0; start < cartographics.length; start += TERRAIN_SAMPLE_BATCH_SIZE) {
    const batch = cartographics.slice(start, start + TERRAIN_SAMPLE_BATCH_SIZE);
    let sampled: Cesium.Cartographic[] | undefined;

    try {
      sampled = await Cesium.sampleTerrainMostDetailed(
        viewer.terrainProvider,
        batch.map((point) => Cesium.Cartographic.clone(point)),
      );
    } catch (error) {
      // 本地地形服务暂未返回可用瓦片时，保留该实例的原始高度，避免整个植被加载失败。
      console.warn("绿化地形高程采样失败，使用未贴地实例", error);
      continue;
    }

    sampled.forEach((point, batchIndex) => {
      if (typeof point.height !== "number" || !Number.isFinite(point.height)) return;

      const instance = instances[start + batchIndex];
      const translation = instance.translation ?? instance.position;
      if (!translation) return;
      // modelMatrix 的原点建在椭球面，因此本地 Z 就是 DEM 的椭球高。
      translation.z = point.height;
    });
  }
};

/** 在当前 viewer 的地形上创建绿化。调用前应先完成 terrainProvider 的切换。 */
export const addGreenery = async (viewer: Cesium.Viewer) => {
  console.log("Adding greenery...");
  if (greeneryPrimitive && !greeneryPrimitive.isDestroyed()) {
    return greeneryPrimitive;
  }

  const modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(
    Cesium.Cartesian3.fromDegrees(GREENERY_CENTER.longitude, GREENERY_CENTER.latitude),
    new Cesium.HeadingPitchRoll(
      Cesium.Math.toRadians(GREENERY_HEADING_DEGREES),
      0,
      0,
    ),
  );
  // cesium-ez-tree 当前版本使用 width/depth（米）生成局部区域，不支持 polygon 参数。
  // const instances = await EzTreePrimitive.createVegetationInstancesAsync({
  //   width: 500,
  //   depth: 400,
  //   seed: 12, //随机种子。相同参数与种子会生成相同的树、草、花、石头位置；改它可换一套随机布局
  //   treeDensity: 5, //树木密度
  //   grassDensity: 300, //草丛密度
  //   flowerDensity: 5, //花朵密度
  //   rockDensity: 0,  //石头密度
  // });

  const instances = await EzTreePrimitive.createVegetationInstancesAsync({
    width: 140,
    depth: 300,
    treeDensity: 3,
    treeAsset: "/screen/tree5.glb",
    treeScale: 3,
    grassDensity: 1000, //草丛密度
    grassScale: 0.5, //草丛缩放
    flowerDensity: 3, //花朵密度
    flowerScale: 1, //花朵缩放
    rockDensity: 1,  //石头密度
    rockScale: 0.5, //石头缩放
  });

  await sampleInstanceTerrainHeights(viewer, modelMatrix, instances);
  greeneryPrimitive = viewer.scene.primitives.add(
    new EzTreePrimitive({
      modelMatrix,
      instances,
      roundedLeafNormals: true,
    }),
  );
  viewer.scene.requestRender();
  return greeneryPrimitive;
};
