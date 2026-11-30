import * as Cesium from "cesium";
import { gcj02towgs84 } from "./resortGps";

type ForestPatch = {
  id: string;
  centerLng: number;
  centerLat: number;
  centerHeight: number;
  radiusMeters: number;
  count: number;
  minSpacingMeters: number;
  groundClearance?: number;
  maxSlopeClearance?: number;
  sampleRadiusScale?: number;
};

type ForestTreeSeed = {
  lng: number;
  lat: number;
  trunkHeight: number;
  trunkRadius: number;
  crownHeight: number;
  crownRadius: number;
};

type ForestRenderNode = {
  id: string;
  modelMatrix: Cesium.Matrix4;
  position: Cesium.Cartesian3;
};

const FOREST_ENTITY_PREFIX = "forest-tree-";
const TREE_GEOJSON_URL = `${globelvar.projectUrl}/tree.glb`;
const FOREST_GROUND_CLEARANCE = 0.8;
const FOREST_MAX_SLOPE_CLEARANCE = 3.0;
const FOREST_MODEL_NEAR_DISTANCE = 12000;
const FOREST_LOD_MAX_DISTANCE = 180000;
const FOREST_MODEL_SCALE_BOOST = 4.0;
const FOREST_MODEL_MIN_PIXEL_SIZE = 1;
const FOREST_MODEL_MAX_SCALE = 1;
const ENABLE_SCENE_CLAMP_SAMPLING = false;
const TERRAIN_SAMPLE_BATCH_SIZE = 256;
const TERRAIN_SAMPLE_RETRY_COUNT = 2;
const TERRAIN_FALLBACK_LEVEL = 12;
const TERRAIN_WARMUP_RETRY_COUNT = 8;
const TERRAIN_WARMUP_RETRY_DELAY_MS = 300;

const forestPatches: ForestPatch[] = [
  // {
  //   id: "v7-west",
  //   centerLng: 103.49472,
  //   centerLat: 30.194455,
  //   centerHeight: 492,
  //   radiusMeters: 1500,
  //   count: 40,
  //   minSpacingMeters: 14,
  //   groundClearance: 2.4,
  //   maxSlopeClearance: 6,
  //   sampleRadiusScale: 1.55,
  // },
  {
    id: "v7-east",
    centerLng: 103.592165,
    centerLat: 30.275705,
    centerHeight: 492,
    radiusMeters: 500,
    count: 300,
    minSpacingMeters: 12,
  },
  {
    id: "v7-jinnan",
    // 树林片区中心点经度（GCJ-02）
    centerLng: 103.822923,
    // 树林片区中心点纬度（GCJ-02）
    centerLat: 30.351454,
    // 片区基准高程（米），当地形采样失败时作为兜底高度
    centerHeight: 467,
    // 片区半径（米），用于控制树林覆盖范围
    radiusMeters: 500,
    // 目标树木数量
    count: 500,
    // 最小树间距（米），防止分布过密
    minSpacingMeters: 12,
  },
];


// --- 按相机距离分块加载的状态 ---
type PatchRenderState = {
  nodes: ForestRenderNode[];
  primitives: Cesium.Model[];
  loaded: boolean;
  center: Cesium.Cartesian3;
};

const patchRenderMap = new Map<string, PatchRenderState>();
let cameraChangeRemover: (() => void) | null = null;

// 相机距片区中心的 3D 欧氏距离阈值（米）：进入加载，超出卸载
// 注意：Cesium camera.position 是 ECEF 空间坐标，距离包含高度分量。
// 相机高度 60km + 水平偏移 60km → 3D 距离 ≈ 85km，阈值需大于此值。
const PATCH_LOAD_DISTANCE = 150000;

// 高德坐标系（GCJ-02）转 WGS84，便于与 Cesium 地理坐标体系对齐
const toWgs84 = (lng: number, lat: number) => {
  const [wgsLng, wgsLat] = gcj02towgs84(lng, lat);
  return { lng: wgsLng, lat: wgsLat };
};

// 输入高德经纬度，输出 Cesium 使用的 Cartesian3 世界坐标
const fromGaodeDegrees = (lng: number, lat: number, height = 0) => {
  const { lng: wgsLng, lat: wgsLat } = toWgs84(lng, lat);
  return Cesium.Cartesian3.fromDegrees(wgsLng, wgsLat, height);
};

const getRandomInRange = (min: number, max: number) => {
  return min + Math.random() * (max - min);
};

const getAdaptiveGroundHeight = (
  viewer: Cesium.Viewer,
  gaodeLng: number,
  gaodeLat: number,
  fallbackHeight: number,
) => {
  // 轻量兜底采样：直接读 globe 当前可得高度，失败时使用片区预设高程
  const { lng: wgsLng, lat: wgsLat } = toWgs84(gaodeLng, gaodeLat);
  const cartographic = Cesium.Cartographic.fromDegrees(wgsLng, wgsLat);
  const terrainHeight = viewer.scene.globe.getHeight(cartographic);

  if (typeof terrainHeight === "number" && Number.isFinite(terrainHeight)) {
    return terrainHeight;
  }

  return fallbackHeight;
};

const buildTreeSampleOffsets = (sampleRadiusMeters: number) => {
  // 仅保留中心点 + 四方向，去掉斜向点，每棵树采样量从 9 → 5，减少 44%
  return [
    { x: 0, y: 0 },
    { x: sampleRadiusMeters, y: 0 },
    { x: -sampleRadiusMeters, y: 0 },
    { x: 0, y: sampleRadiusMeters },
    { x: 0, y: -sampleRadiusMeters },
  ];
};

const offsetGaodeCoordinate = (
  lng: number,
  lat: number,
  offsetX: number,
  offsetY: number,
) => {
  const latDegPerMeter = 1 / 111320;
  const lngDegPerMeter = 1 / (111320 * Math.cos(Cesium.Math.toRadians(lat)));

  return {
    lng: lng + offsetX * lngDegPerMeter,
    lat: lat + offsetY * latDegPerMeter,
  };
};

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });

const buildPatchCenterTerrainPoints = (patches: ForestPatch[]) => {
  return patches.map((patch) => {
    const { lng, lat } = toWgs84(patch.centerLng, patch.centerLat);
    return Cesium.Cartographic.fromDegrees(lng, lat);
  });
};

const sampleTerrainHeightsReliable = async (
  terrainProvider: Cesium.TerrainProvider,
  points: Cesium.Cartographic[],
) => {
  const sampledHeights = new Array<number | undefined>(points.length).fill(undefined);

  for (let start = 0; start < points.length; start += TERRAIN_SAMPLE_BATCH_SIZE) {
    const batch = points.slice(start, start + TERRAIN_SAMPLE_BATCH_SIZE);
    let sampledBatch: Cesium.Cartographic[] | undefined;
    let lastError: unknown;

    for (let attempt = 0; attempt <= TERRAIN_SAMPLE_RETRY_COUNT; attempt += 1) {
      try {
        sampledBatch = await Cesium.sampleTerrainMostDetailed(
          terrainProvider,
          batch.map((point) => Cesium.Cartographic.clone(point)),
        );
        break;
      } catch (error) {
        lastError = error;
      }
    }

    if (!sampledBatch) {
      try {
        sampledBatch = await Cesium.sampleTerrain(
          terrainProvider,
          TERRAIN_FALLBACK_LEVEL,
          batch.map((point) => Cesium.Cartographic.clone(point)),
          false,
        );
      } catch (error) {
        lastError = error;
      }
    }

    if (!sampledBatch) {
      console.warn("地形分批采样失败，使用局部兜底高度", {
        start,
        size: batch.length,
        error: lastError,
      });
      continue;
    }

    sampledBatch.forEach((point, batchIndex) => {
      const pointIndex = start + batchIndex;
      if (typeof point.height === "number" && Number.isFinite(point.height)) {
        sampledHeights[pointIndex] = point.height;
      }
    });
  }

  return sampledHeights;
};

const waitForTerrainSamplingReady = async (
  viewer: Cesium.Viewer,
  patches: ForestPatch[],
) => {
  const centerPoints = buildPatchCenterTerrainPoints(patches);
  let lastReadyCount = 0;

  for (let attempt = 0; attempt <= TERRAIN_WARMUP_RETRY_COUNT; attempt += 1) {
    try {
      const sampledHeights = await sampleTerrainHeightsReliable(
        viewer.terrainProvider,
        centerPoints,
      );
      const readyCount = sampledHeights.filter((height) => Number.isFinite(height)).length;

      if (readyCount === centerPoints.length) {
        return;
      }

      lastReadyCount = readyCount;
    } catch (error) {
      console.warn("树林地形预热采样失败", error);
    }

    viewer.scene.requestRender();
    await wait(TERRAIN_WARMUP_RETRY_DELAY_MS);
  }

  console.warn("树林地形未完全就绪，继续使用降级高度", {
    ready: lastReadyCount,
    total: centerPoints.length,
  });
};

const sampleGroundHeights = async (
  viewer: Cesium.Viewer,
  patch: ForestPatch,
  seeds: ForestTreeSeed[],
  fallbackHeight: number,
) => {
  // 多层级高程采样策略：可选 clampToHeightMostDetailed -> terrain 分批采样 -> globe.getHeight
  // 目标是尽量让树根贴近真实表面，同时在坡地适度抬升，减少穿模。
  // 将每棵树展开成多个周边采样点，用于估算坡地上的局部最高/最低地表
  const sampleMeta = seeds.flatMap((seed, seedIndex) => {
    const sampleRadiusMeters =
      Math.max(seed.trunkRadius * 3, seed.crownRadius * 0.75) *
      (patch.sampleRadiusScale ?? 1);

    return buildTreeSampleOffsets(sampleRadiusMeters).map((offset) => {
      const samplePoint = offsetGaodeCoordinate(
        seed.lng,
        seed.lat,
        offset.x,
        offset.y,
      );
      const { lng: wgsLng, lat: wgsLat } = toWgs84(samplePoint.lng, samplePoint.lat);

      return {
        seedIndex,
        lng: samplePoint.lng,
        lat: samplePoint.lat,
        point: Cesium.Cartographic.fromDegrees(wgsLng, wgsLat),
      };
    });
  });

  const points = sampleMeta.map((item) => item.point);
  // heights 记录每棵树采样得到的最高地表，minHeights 记录最低地表，用于后续坡度补偿
  const heights = new Array<number>(seeds.length).fill(Number.NEGATIVE_INFINITY);
  const minHeights = new Array<number>(seeds.length).fill(Number.POSITIVE_INFINITY);

  const mergeHeight = (seedIndex: number, nextHeight: number | undefined) => {
    if (typeof nextHeight !== "number" || !Number.isFinite(nextHeight)) return;
    heights[seedIndex] = Math.max(heights[seedIndex], nextHeight);
    minHeights[seedIndex] = Math.min(minHeights[seedIndex], nextHeight);
  };

  if (ENABLE_SCENE_CLAMP_SAMPLING) {
    try {
      const scenePositions = sampleMeta.map((item) =>
        fromGaodeDegrees(item.lng, item.lat, 10000),
      );
      const clampedPositions = await viewer.scene.clampToHeightMostDetailed(scenePositions);

      clampedPositions.forEach((position, index) => {
        if (!position) return;
        const cartographic = Cesium.Cartographic.fromCartesian(position);
        if (typeof cartographic.height === "number" && Number.isFinite(cartographic.height)) {
          mergeHeight(sampleMeta[index].seedIndex, cartographic.height);
        }
      });
    } catch (error) {
      console.warn("场景表面高程采样失败，回退 terrain 采样", error);
    }
  }

  try {
    const sampledHeights = await sampleTerrainHeightsReliable(viewer.terrainProvider, points);

    sampledHeights.forEach((height, index) => {
      mergeHeight(sampleMeta[index].seedIndex, height);
    });
  } catch (error) {
    console.warn("地形高程采样失败，回退到本地高度推断", error);
  }

  // 二次兜底：如果前两级都没有拿到值，再逐棵树用 globe.getHeight 推断高度
  heights.forEach((height, index) => {
    if (Number.isFinite(height)) return;

    const adaptiveHeight = getAdaptiveGroundHeight(
      viewer,
      seeds[index].lng,
      seeds[index].lat,
      fallbackHeight,
    );
    heights[index] = adaptiveHeight;
    minHeights[index] = Math.min(minHeights[index], adaptiveHeight);
  });

  // 返回每棵树最终使用的基准高度：最高地表 + 基础离地量 + 坡度补偿
  return heights.map((height, index) => {
    const safeHeight = Number.isFinite(height) ? height : fallbackHeight;
    const localMinHeight = Number.isFinite(minHeights[index])
      ? minHeights[index]
      : safeHeight;
    // 局部高差越大，说明坡越陡，需要额外抬高树底避免被坡面遮住
    const localRelief = Math.max(safeHeight - localMinHeight, 0);
    const slopeClearance = Math.min(
      localRelief * 0.8,
      patch.maxSlopeClearance ?? FOREST_MAX_SLOPE_CLEARANCE,
    );

    return safeHeight + (patch.groundClearance ?? FOREST_GROUND_CLEARANCE) + slopeClearance;
  });
};

const buildForestTreeInstance = (
  patchId: string,
  index: number,
  seed: ForestTreeSeed,
  groundHeight: number,
): ForestRenderNode => {
  // 通过经纬度生成稳定朝向（伪随机但可复现），避免每次刷新角度抖动
  const treeId = `${FOREST_ENTITY_PREFIX}${patchId}-${index}`;
  const position = fromGaodeDegrees(seed.lng, seed.lat, groundHeight);
  const baseHeading = (seed.lng * 100000 + seed.lat * 100000) % 360;
  const heading = Cesium.Math.toRadians(baseHeading < 0 ? baseHeading + 360 : baseHeading);
  const fixedFrame = Cesium.Transforms.headingPitchRollToFixedFrame(
    position,
    new Cesium.HeadingPitchRoll(heading, 0, 0),
  );
  // 先按树冠高度算基础比例，再做统一放大，最后限制极值避免异常巨大
  const modelScale = Cesium.Math.clamp(
    (seed.crownHeight / 12) * FOREST_MODEL_SCALE_BOOST,
    2.0,
    8.0,
  );
  const scaleMatrix = Cesium.Matrix4.fromUniformScale(modelScale);
  const modelMatrix = Cesium.Matrix4.multiply(fixedFrame, scaleMatrix, new Cesium.Matrix4());

  return {
    id: `${treeId}-model`,
    modelMatrix,
    position,
  };
};

const getPatchCenterWgs84 = (patch: ForestPatch): Cesium.Cartesian3 => {
  const { lng, lat } = toWgs84(patch.centerLng, patch.centerLat);
  return Cesium.Cartesian3.fromDegrees(lng, lat, patch.centerHeight);
};

const addForestTreePrimitiveModel = async (
  viewer: Cesium.Viewer,
  node: ForestRenderNode,
): Promise<Cesium.Model> => {
  const model = await Cesium.Model.fromGltfAsync({
    url: TREE_GEOJSON_URL,
    modelMatrix: Cesium.Matrix4.IDENTITY,
    // 远距离视觉尺寸控制：值越小，远处看起来越小
    minimumPixelSize: FOREST_MODEL_MIN_PIXEL_SIZE,
    // 配合 minimumPixelSize 的放大上限，越小越不容易被托大
    maximumScale: FOREST_MODEL_MAX_SCALE,
  });

  model.id = node.id;
  model.modelMatrix = node.modelMatrix;
  viewer.scene.primitives.add(model);
  return model;
};

const loadPatch = async (viewer: Cesium.Viewer, state: PatchRenderState) => {
  if (state.loaded) return;
  state.loaded = true;
  // 分批异步加载模型，避免一次性创建过多 primitive 导致主线程卡顿
  const batchSize = 40;
  for (let i = 0; i < state.nodes.length; i += batchSize) {
    if (!state.loaded) break; // clearForestTrees 被调用，中止加载
    const batch = state.nodes.slice(i, i + batchSize);
    const models = await Promise.all(
      batch.map((node) => addForestTreePrimitiveModel(viewer, node)),
    );
    if (state.loaded) {
      state.primitives.push(...models);
    } else {
      // 加载中途被清理，释放已创建的 primitive
      for (const model of models) {
        viewer.scene.primitives.remove(model);
      }
    }
  }
};

const unloadPatch = (viewer: Cesium.Viewer, state: PatchRenderState) => {
  if (!state.loaded) return;
  state.loaded = false;
  for (const primitive of state.primitives) {
    viewer.scene.primitives.remove(primitive);
  }
  state.primitives.length = 0;
};

const updatePatchVisibility = (viewer: Cesium.Viewer) => {
  // 仅依据相机与片区中心距离做近似 LOD，减少远处模型的常驻开销
  const cameraPos = viewer.camera.position;
  for (const state of patchRenderMap.values()) {
    const dist = Cesium.Cartesian3.distance(cameraPos, state.center);
    if (dist <= PATCH_LOAD_DISTANCE && !state.loaded) {
      loadPatch(viewer, state);
    } else if (dist > PATCH_LOAD_DISTANCE && state.loaded) {
      unloadPatch(viewer, state);
    }
  }
};

const addForestPatch = async (
  viewer: Cesium.Viewer,
  patch: ForestPatch,
): Promise<ForestRenderNode[]> => {
  // 记录已生成的树位置，用于做最小间距约束
  const generated: Array<{ lng: number; lat: number }> = [];
  const treeSeeds: ForestTreeSeed[] = [];
  // 尝试次数上限，避免在高密度参数下死循环
  const maxTries = patch.count * 30;
  let created = 0;
  let tries = 0;

  while (created < patch.count && tries < maxTries) {
    tries += 1;

    // 在圆形区域内做均匀随机采样（sqrt 保证面积均匀）
    const theta = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * patch.radiusMeters;

    const offsetX = Math.cos(theta) * radius;
    const offsetY = Math.sin(theta) * radius;
    // 将米级偏移换算为经纬度偏移
    const latDegPerMeter = 1 / 111320;
    const lngDegPerMeter = 1 / (111320 * Math.cos(Cesium.Math.toRadians(patch.centerLat)));

    const lng = patch.centerLng + offsetX * lngDegPerMeter;
    const lat = patch.centerLat + offsetY * latDegPerMeter;

    // 与已生成树做距离检测，保证树木分布不过密
    let overlaps = false;
    for (const p of generated) {
      const dx = (lng - p.lng) / lngDegPerMeter;
      const dy = (lat - p.lat) / latDegPerMeter;
      if (Math.sqrt(dx * dx + dy * dy) < patch.minSpacingMeters) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    generated.push({ lng, lat });

    // 每棵树随机高度/冠幅，避免视觉重复
    const trunkHeight = getRandomInRange(6.0, 10.0);
    const trunkRadius = getRandomInRange(0.45, 0.75);
    const crownHeight = getRandomInRange(10.0, 16.0);
    const crownRadius = getRandomInRange(3.0, 5.6);

    treeSeeds.push({
      lng,
      lat,
      trunkHeight,
      trunkRadius,
      crownHeight,
      crownRadius,
    });

    created += 1;
  }

  const heights = await sampleGroundHeights(viewer, patch, treeSeeds, patch.centerHeight);
  const renderNodes: ForestRenderNode[] = [];

  for (let i = 0; i < treeSeeds.length; i++) {
    const seed = treeSeeds[i];
    const groundHeight = heights[i];
    renderNodes.push(buildForestTreeInstance(patch.id, i, seed, groundHeight));
  }

  // console.log("树林生成完成", patch.id, {
  //   centerLng: patch.centerLng,
  //   centerLat: patch.centerLat,
  //   requested: patch.count,
  //   created: renderNodes.length,
  //   tries,
  // });

  return renderNodes;
};

export const clearForestTrees = (viewer: Cesium.Viewer) => {
  // 移除相机监听器
  if (cameraChangeRemover) {
    cameraChangeRemover();
    cameraChangeRemover = null;
  }

  // 移除实体类型的树（兜底）
  const removeIds: string[] = [];
  for (const entity of viewer.entities.values) {
    if (typeof entity.id === "string" && entity.id.startsWith(FOREST_ENTITY_PREFIX)) {
      removeIds.push(entity.id);
    }
  }
  for (const id of removeIds) {
    viewer.entities.removeById(id);
  }

  // 卸载所有片区的 primitive 并清空状态
  for (const state of patchRenderMap.values()) {
    state.loaded = false;
    for (const primitive of state.primitives) {
      viewer.scene.primitives.remove(primitive);
    }
    state.primitives.length = 0;
  }
  patchRenderMap.clear();
};

export const addForestTrees = async (viewer: Cesium.Viewer) => {
  clearForestTrees(viewer);

  await waitForTerrainSamplingReady(viewer, forestPatches);

  // 初始化阶段先预计算每个片区的树实例参数，真实模型按相机距离延迟加载
  // 阶段一：逐片区计算树木位置（含地形高程采样，较耗时）
  for (const patch of forestPatches) {
    const nodes = await addForestPatch(viewer, patch);
    patchRenderMap.set(patch.id, {
      nodes,
      primitives: [],
      loaded: false,
      center: getPatchCenterWgs84(patch),
    });
  }

  // 阶段二：根据当前相机位置立即加载可见片区
  updatePatchVisibility(viewer);

  // 阶段三：注册 moveEnd 监听，相机停止移动后动态加载/卸载片区
  cameraChangeRemover = viewer.camera.moveEnd.addEventListener(() => {
    updatePatchVisibility(viewer);
  });
};
