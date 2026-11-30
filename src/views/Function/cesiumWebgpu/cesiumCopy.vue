<script setup lang="ts">
// map.init.js

import { onBeforeUnmount, onMounted, ref, nextTick } from "vue";
import * as Cesium from "cesium";
import {
  tiandituAnnotationProvider,
  localMaps,
  localImageryProvider,
} from "./config";
import { gcj02towgs84 } from "./resortGps";
import { lineList } from "./line";
import { addForestTrees, clearForestTrees } from "./forestTrees";
const cesium_token =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJlNDM2YWUzZC01ZjFlLTQ4ZGQtYWFlOS1jN2I0ZmQwM2FkMTAiLCJpZCI6NDEyMDcwLCJpYXQiOjE3NzUwMTIxODh9.0_jBWc4NslHGr3FAoUP5McounYkbONWXQ-zLQlWQ1Vw";
import { addPointTrees, clearPointTrees } from "./treePointList";
import { addTerrainrees } from "./terrainTree";

// 清除
const map = ref<any>(null);
let labelDoubleClickHandler: Cesium.ScreenSpaceEventHandler | null = null;
let cameraChangedListener: (() => void) | null = null;
let isClampingCamera = false;
const labelEntities = new Map<string, Cesium.Entity>();
let maxAliasedLineWidth = 1;
let lineWidthGuardInstalled = false;

const installCesiumLineWidthGuard = () => {

  if (lineWidthGuardInstalled) return;

  const cesiumAny = Cesium as any;

  const renderState = cesiumAny.RenderState;
  if (!renderState?.fromCache) return;

  const rawFromCache = renderState.fromCache.bind(renderState);
  renderState.fromCache = (state: any) => {
    if (state && typeof state === "object") {
      const nextState = { ...state };
      if (typeof nextState.lineWidth === "number" && Number.isFinite(nextState.lineWidth)) {
        // 全局兜底：强制收敛到 1，避免低端/特殊驱动上的 lineWidth 越界崩溃
        nextState.lineWidth = 1;
      }
      return rawFromCache(nextState);
    }
    return rawFromCache(state);
  };

  lineWidthGuardInstalled = true;
};

const getSafeLineWidth = (width: number) => {
  const safeMax = Number.isFinite(maxAliasedLineWidth) && maxAliasedLineWidth > 0
    ? maxAliasedLineWidth
    : 1;
  return Cesium.Math.clamp(width, 1, safeMax);
};

const RAIL_TEXTURE_URL = `${globelvar.projectUrl}/fw658.png`;
const DEFAULT_RAIL_TEXTURE_ASPECT = 8;
const SICHUAN_BORDER_GEOJSON_URL = `${globelvar.projectUrl}/sichuan-border-province.geojson`;
const SICHUAN_BORDER_LINE_PREFIX = "sichuan-border-line-";
const SICHUAN_ADCODE_PREFIX = "51";//四川省行政区划代码以 51 开头
const SICHUAN_BOUNDS = Cesium.Rectangle.fromDegrees(97.0, 26.0, 109.5, 34.5);
// 为空数组表示显示全部；填 adcode/name 后只显示命中的区域
const SICHUAN_VISIBLE_REGION_ADCODES: number[] = [];
const SICHUAN_VISIBLE_REGION_NAMES: string[] = [];

type BuildItem = {
  id: string;
  lng: number;
  lat: number;
  height: number;
  name: string;
};



const buildList = ref<BuildItem[]>([
  {
    id: "pu-chaoyang",
    lng: 103.44349,
    lat: 30.169746,
    height: 537.1,
    name: "朝阳湖",
  },
  {
    id: "pu-jiang",
    lng: 103.49472,
    lat: 30.194455,
    height: 505,
    name: "蒲江",
  },
  {
    id: "shou-an",
    lng: 103.592165,
    lat: 30.275705,
    height: 507,
    name: "寿安",
  },
  {
    id: 'jin-nan',
    lng: 103.853841,
    lat: 30.35907,
    height: 500,
    name: '新津南'
  },

  {
    id: "tian-fu",
    lng: 104.151712,
    lat: 30.391123,
    height: 500,
    name: "天府",
  },


  {
    id: "dong-che-duan",
    lng: 104.116468,
    lat: 30.694446,
    height: 500,
    name: "动车段",
  },
  {
    id: "xi-pu",
    lng: 103.972164,
    lat: 30.757328,
    height: 500,
    name: "犀浦",
  },
  // {
  //   id: "xiu-ying",
  //   lng: 110.27159,
  //   lat: 19.998216,
  //   height: 500,
  //   name: "秀英",
  // },
]);

Cesium.RequestScheduler.maximumRequestsPerServer = 6;
Cesium.RequestScheduler.maximumRequests = 30;
const toWgs84 = (lng: number, lat: number) => {
  const [wgsLng, wgsLat] = gcj02towgs84(lng, lat);
  return { lng: wgsLng, lat: wgsLat };
};
//转换高德地图经纬度   GCJ-02 ----》 WGS84 
const fromGaodeDegrees = (lng: number, lat: number, height = 0) => {
  const { lng: wgsLng, lat: wgsLat } = toWgs84(lng, lat);
  return Cesium.Cartesian3.fromDegrees(wgsLng, wgsLat, height);
};

const convertCartesianPositionsGcjToWgs = (
  positions: Cesium.Cartesian3[],
): Cesium.Cartesian3[] => {
  return positions.map((position) => {
    const cartographic = Cesium.Cartographic.fromCartesian(position);
    const gcjLng = Cesium.Math.toDegrees(cartographic.longitude);
    const gcjLat = Cesium.Math.toDegrees(cartographic.latitude);
    const height = cartographic.height || 0;
    const { lng, lat } = toWgs84(gcjLng, gcjLat);
    return Cesium.Cartesian3.fromDegrees(lng, lat, height);
  });
};

const shouldRenderSichuanRegion = (
  entity: Cesium.Entity,
  time: Cesium.JulianDate,
) => {
  const adcodeValue = entity.properties?.adcode?.getValue(time);
  const adcode = String(adcodeValue ?? "");

  // 无论加载什么范围数据，都先限定到四川省内
  if (!adcode.startsWith(SICHUAN_ADCODE_PREFIX)) {
    return false;
  }

  const useAdcodeFilter = SICHUAN_VISIBLE_REGION_ADCODES.length > 0;
  const useNameFilter = SICHUAN_VISIBLE_REGION_NAMES.length > 0;

  if (!useAdcodeFilter && !useNameFilter) {
    return true;
  }

  const nameValue = entity.properties?.name?.getValue(time);
  const adcodeNumber = Number(adcodeValue);
  const name = typeof nameValue === "string" ? nameValue : "";

  if (
    useAdcodeFilter &&
    SICHUAN_VISIBLE_REGION_ADCODES.includes(adcodeNumber)
  ) {
    return true;
  }

  if (useNameFilter && SICHUAN_VISIBLE_REGION_NAMES.includes(name)) {
    return true;
  }

  return false;
};

const clampCameraInsideSichuan = (viewer: Cesium.Viewer) => {
  if (isClampingCamera) return;

  const cartographic = viewer.camera.positionCartographic;
  if (!cartographic) return;

  const longitude = cartographic.longitude;
  const latitude = cartographic.latitude;
  const height = Math.max(cartographic.height || 1000, 100);

  const clampedLongitude = Cesium.Math.clamp(
    longitude,
    SICHUAN_BOUNDS.west,
    SICHUAN_BOUNDS.east,
  );
  const clampedLatitude = Cesium.Math.clamp(
    latitude,
    SICHUAN_BOUNDS.south,
    SICHUAN_BOUNDS.north,
  );

  const isOutOfBounds =
    Math.abs(longitude - clampedLongitude) > Cesium.Math.EPSILON10 ||
    Math.abs(latitude - clampedLatitude) > Cesium.Math.EPSILON10;

  if (!isOutOfBounds) return;

  isClampingCamera = true;
  viewer.camera.setView({
    destination: Cesium.Cartesian3.fromRadians(
      clampedLongitude,
      clampedLatitude,
      height,
    ),
    orientation: {
      heading: viewer.camera.heading,
      pitch: viewer.camera.pitch,
      roll: viewer.camera.roll,
    },
  });
  isClampingCamera = false;
};

const bindCameraLimitToSichuan = (viewer: Cesium.Viewer) => {
  const onCameraChanged = () => {
    clampCameraInsideSichuan(viewer);
  };

  viewer.camera.changed.addEventListener(onCameraChanged);
  cameraChangedListener = onCameraChanged;
};

// cesium-webgpu fork 的 d.ts 还没同步 createAsync，这里补一个精确签名的包装。
const createViewerAsync = (Cesium.Viewer as any).createAsync as (
  container: Element | string,
  options?: Record<string, unknown>,
  onProgress?: (progress: number, status: string) => void,
) => Promise<Cesium.Viewer>;

const mapInit = async () => {
  // Cesium.Ion.defaultAccessToken = cesium_token
  // installCesiumLineWidthGuard();
  // WebGPU 必须走异步初始化：同步的 new Cesium.Viewer() 只接受 WebGL。
  map.value = await createViewerAsync("cesiumContainer", {
    ...localMaps(),
    baseLayer: false,
    baseLayerPicker: false,
    creditContainer: Object.assign(document.createElement("div"), {
      style: "display:none",
    }),
    sceneMode: Cesium.SceneMode.SCENE3D,
    scene3DOnly: true,
    requestRenderMode: true,   // ✅ 只在变化时渲染
    maximumRenderTimeChange: Infinity,
    contextOptions: {
      // 'webgpu' | 'webgpu-compat' | 'auto' | 'webgl'
      renderer: "webgpu",
      preferWebGPU: true,
      // false：WebGPU 初始化失败时自动回退 WebGL；true：直接抛错
      strictRenderer: false,
    },
    // skyBox:  Cesium.SkyBox  ,
    // skyAtmosphere: false,
    // shadows: false,
    // terrainShadows: Cesium.ShadowMode.DISABLED,
  });

  // map.value.imageryLayers.addImageryProvider(localImageryProvider);
  //延迟一帧加载
  requestAnimationFrame(() => {
    map.value.imageryLayers.addImageryProvider(localImageryProvider);
  });
  // 仅显示四川范围内影像，隐藏边界外多余瓦片
  map.value.scene.globe.cartographicLimitRectangle = SICHUAN_BOUNDS;
  const viewer = map.value as Cesium.Viewer;
  // maxAliasedLineWidth = Number((viewer.scene as any).maximumAliasedLineWidth ?? 1);

  // 近似按高德层级换算的相机高度（米），用于限制缩放范围
  const GAODE_LEVEL6_CAMERA_HEIGHT = 5;
  const MAX_ZOOM_OUT_CAMERA_HEIGHT = 200000;
  viewer.scene.screenSpaceCameraController.minimumZoomDistance =
    GAODE_LEVEL6_CAMERA_HEIGHT;
  viewer.scene.screenSpaceCameraController.maximumZoomDistance =
    MAX_ZOOM_OUT_CAMERA_HEIGHT;

  // 启用深度检测
  map.value.scene.globe.depthTestAgainstTerrain = false;

  // 初始高度设置为高德 6 级附近，避免一进入就超出缩放约束

  // setTimeout(()=>{
  //     map.value.camera.flyTo({
  //   destination: Cesium.Cartesian3.fromDegrees(103.627832, 30.18754, 7000),
  //   orientation: {
  //     heading: Cesium.Math.toRadians(0.0),
  //     pitch: Cesium.Math.toRadians(-45.0),
  //     roll: 0.0,
  //   },
  //   duration: 5,
  // });
  // },10000)

  map.value.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(103.755437,  28.381879, 100000),
    orientation: {
      heading: Cesium.Math.toRadians(0.0),
      pitch: Cesium.Math.toRadians(-22.0),
      roll: 0
    }
  })


  nextTick(() => {
          addRailRoute();
    addMark();
  })

  // bindCameraLimitToSichuan(viewer);
  // showNewBuilding();

  // // addMapBuilds();

  // addMaskLayer();
  // addSichuanTerrainBorder();
  // showBuild2()
  //  await addForestTrees(viewer);



  // await addPointTrees(viewer);   // 渲染 3 棵树.
  // await addTerrainrees(viewer); 
  // clearPointTrees(viewer);       
};
onMounted(() => {
  mapInit();
});

onBeforeUnmount(() => {
  mapDestroy();
});



const addMaskLayer = async () => {
  //遮罩层
  const new_building_denver = `${globelvar.projectUrl}/new_building_denver.geojson`;
  const buildingGeoJSON = await Cesium.GeoJsonDataSource.load(
    new_building_denver,
    {
      clampToGround: true,
    },
  );
  // Add it to the scene.
  const dataSource = await map.value.dataSources.add(buildingGeoJSON);

  for (const entity of dataSource.entities.values) {
    if (entity.polygon) {
      // 地形遮罩
      entity.polygon.material = Cesium.Color.RED.withAlpha(0.4);
      entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;

      // 边框（单独加）
      // const positions = entity.polygon.hierarchy.getValue().positions

      // map.value.entities.add({
      //   polyline: {
      //     positions,
      //     width: 3,
      //     material: Cesium.Color.YELLOW
      //   }
      // })
    }
  }
};

const clearSichuanTerrainBorder = (viewer: Cesium.Viewer) => {
  const removeIds: string[] = [];
  for (const entity of viewer.entities.values) {
    if (
      typeof entity.id === "string" &&
      entity.id.startsWith(SICHUAN_BORDER_LINE_PREFIX)
    ) {
      removeIds.push(entity.id);
    }
  }
  for (const id of removeIds) {
    viewer.entities.removeById(id);
  }
};

const addSichuanTerrainBorder = async () => {
  //四川边界高亮
  if (!map.value) return;

  const viewer = map.value as Cesium.Viewer;
  clearSichuanTerrainBorder(viewer);

  try {
    const borderDataSource = await Cesium.GeoJsonDataSource.load(
      SICHUAN_BORDER_GEOJSON_URL,
      {
        clampToGround: true,
        fill: Cesium.Color.TRANSPARENT,
        stroke: Cesium.Color.TRANSPARENT,
      },
    );

    const time = Cesium.JulianDate.now();
    let lineIndex = 0;

    for (const entity of borderDataSource.entities.values) {
      if (!shouldRenderSichuanRegion(entity, time)) {
        continue;
      }

      const hierarchy = entity.polygon?.hierarchy?.getValue(time);
      if (!hierarchy?.positions || hierarchy.positions.length < 2) {
        continue;
      }

      const borderPositions = convertCartesianPositionsGcjToWgs([
        ...hierarchy.positions,
        hierarchy.positions[0],
      ]);

      viewer.entities.add({
        id: `${SICHUAN_BORDER_LINE_PREFIX}${lineIndex}-halo`,
        polyline: {
          positions: borderPositions,
          clampToGround: true,
          width: 6, // getSafeLineWidth(10)
          material: new Cesium.ColorMaterialProperty(
            Cesium.Color.fromCssColorString("#196DEC").withAlpha(0.82),
          ),
        },
      });

      // viewer.entities.add({
      //   id: `${SICHUAN_BORDER_LINE_PREFIX}${lineIndex}-core`,
      //   polyline: {
      //     positions: borderPositions,
      //     clampToGround: true,
      //     width: getSafeLineWidth(4),
      //     material: new Cesium.PolylineGlowMaterialProperty({
      //       color: Cesium.Color.fromCssColorString("#29F2FF").withAlpha(0.95),
      //       glowPower: 0.35,
      //       taperPower: 1,
      //     }),
      //   },
      // });

      lineIndex += 1;
    }
  } catch (error) {
    console.warn("四川边界高亮加载失败", error);
  }
};

const addMapBuilds = async () => {
  //正方体
  if (!map.value) return;

  const viewer = map.value as Cesium.Viewer;
  const defaultDimensions = new Cesium.Cartesian3(100.0, 100.0, 60);

  for (const build of buildList.value) {
    const entityId = `build-${build.id}`;
    viewer.entities.removeById(entityId);
    viewer.entities.add({
      id: entityId,
      name: build.name,
      position: Cesium.Cartesian3.fromDegrees(
        build.lng,
        build.lat,
        build.height,
      ),
      properties: {
        buildId: build.id,
        buildName: build.name,
      },
      box: {
        dimensions: defaultDimensions,
        material: new Cesium.ColorMaterialProperty(
          Cesium.Color.ALICEBLUE.withAlpha(0.5),
        ),
        outline: true,
        outlineColor: Cesium.Color.BLACK,
      },
    });
  }
};

const getRouteDegreesFromBuildList = () => {
  const degreesFromLineList = lineList.flatMap((point) => {
    if (typeof point?.lng !== "number" || typeof point?.lat !== "number") {
      return [] as number[];
    }
    return [point.lng, point.lat];
  });


  return degreesFromLineList;


};

const getImageAspectRatio = (imageUrl: string) => {
  return new Promise<number>((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img.naturalWidth / img.naturalHeight);
        return;
      }
      resolve(DEFAULT_RAIL_TEXTURE_ASPECT);
    };
    img.onerror = () => resolve(DEFAULT_RAIL_TEXTURE_ASPECT);
    img.src = imageUrl;
  });
};

const getClickCoordinates = (
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2,
) => {
  const canvasPosition = getCanvasPickPosition(viewer, position);
  let cartesian: Cesium.Cartesian3 | undefined;

  if (viewer.scene.pickPositionSupported) {
    cartesian = viewer.scene.pickPosition(canvasPosition);
  }

  if (!cartesian) {
    const pickRay = viewer.camera.getPickRay(canvasPosition);
    if (pickRay) {
      cartesian = viewer.scene.globe.pick(pickRay, viewer.scene);
    }
  }

  if (!cartesian) {
    cartesian = viewer.camera.pickEllipsoid(
      canvasPosition,
      viewer.scene.globe.ellipsoid,
    );
  }

  if (!cartesian) return null;

  const cartographic = Cesium.Cartographic.fromCartesian(cartesian);
  return {
    lng: Cesium.Math.toDegrees(cartographic.longitude),
    lat: Cesium.Math.toDegrees(cartographic.latitude),
    height: cartographic.height,
  };
};

const getCanvasPickPosition = (
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2,
) => {
  const canvas = viewer.scene.canvas;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    return Cesium.Cartesian2.clone(position);
  }

  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  return new Cesium.Cartesian2(position.x * scaleX, position.y * scaleY);
};

const getPickedEntity = (
  viewer: Cesium.Viewer,
  pickedObject: any,
): Cesium.Entity | undefined => {
  const candidateIds = [pickedObject?.id, pickedObject?.primitive?.id];

  for (const candidateId of candidateIds) {
    if (candidateId instanceof Cesium.Entity) return candidateId;
    if (typeof candidateId === "string") {
      const entityById = viewer.entities.getById(candidateId);
      if (entityById) return entityById;
    }
    if (candidateId && typeof candidateId === "object" && "id" in candidateId) {
      return candidateId as Cesium.Entity;
    }
  }

  return undefined;
};

const pickEntityFromScene = (
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2,
) => {
  const canvasPosition = getCanvasPickPosition(viewer, position);
  const directPicked = getPickedEntity(viewer, viewer.scene.pick(canvasPosition));
  if (directPicked) return directPicked;

  const pickedList = viewer.scene.drillPick(canvasPosition, 10);
  for (const picked of pickedList) {
    const entity = getPickedEntity(viewer, picked);
    if (entity) return entity;
  }

  return undefined;
};

const addRailTrainDemo = (
  viewer: Cesium.Viewer,
  routePositions: Cesium.Cartesian3[],
) => {
  //火车演示
  if (routePositions.length < 2) return;
  const trainModelUrl = `${globelvar.projectUrl}/huoche.glb`;
  const trainHeightOffset = 5;

  const liftedRoutePositions = routePositions.map((position) => {
    const cartographic = Cesium.Cartographic.fromCartesian(position);
    return Cesium.Cartesian3.fromRadians(
      cartographic.longitude,
      cartographic.latitude,
      Math.max(cartographic.height, 0) + trainHeightOffset,
    );
  });
  console.log(viewer.entities, "liftedRoutePositions", liftedRoutePositions);
  const removeIds: string[] = [];
  for (const entity of viewer.entities.values) {
    if (typeof entity.id === "string" && entity.id.startsWith("rail-route-train-")) {
      removeIds.push(entity.id);
    }
  }
  for (const id of removeIds) {
    viewer.entities.removeById(id);
  }

  const sampledPosition = new Cesium.SampledPositionProperty();
  const start = Cesium.JulianDate.now();
  const speed = 45; // 米/秒
  let elapsedSeconds = 0;

  sampledPosition.addSample(start, liftedRoutePositions[0]);

  for (let i = 1; i < liftedRoutePositions.length; i++) {
    const distance = Cesium.Cartesian3.distance(
      liftedRoutePositions[i - 1],
      liftedRoutePositions[i],
    );
    const segmentSeconds = Math.max(distance / speed, 0.5);
    elapsedSeconds += segmentSeconds;
    const sampleTime = Cesium.JulianDate.addSeconds(
      start,
      elapsedSeconds,
      new Cesium.JulianDate(),
    );
    sampledPosition.addSample(sampleTime, liftedRoutePositions[i]);
  }

  const stop = Cesium.JulianDate.addSeconds(
    start,
    elapsedSeconds,
    new Cesium.JulianDate(),
  );

  viewer.clock.startTime = Cesium.JulianDate.clone(start);
  viewer.clock.stopTime = Cesium.JulianDate.clone(stop);
  viewer.clock.currentTime = Cesium.JulianDate.clone(start);
  viewer.clock.clockRange = Cesium.ClockRange.LOOP_STOP;
  viewer.clock.multiplier = 1;
  viewer.clock.shouldAnimate = true;

  const availability = new Cesium.TimeIntervalCollection([
    new Cesium.TimeInterval({
      start,
      stop,
    }),
  ]);

  const velocityOrientation = new Cesium.VelocityOrientationProperty(sampledPosition);
  const headingOffset = Cesium.Quaternion.fromAxisAngle(
    Cesium.Cartesian3.UNIT_Z,
    Cesium.Math.toRadians(90),
  );
  const trainOrientation = new Cesium.CallbackProperty((time) => {
    const baseOrientation = velocityOrientation.getValue(time);
    if (!baseOrientation) return undefined;
    return Cesium.Quaternion.multiply(baseOrientation, headingOffset, new Cesium.Quaternion());
  }, false);

  viewer.entities.add({
    id: "rail-route-train-demo",
    name: "高铁小火车演示",
    availability,
    position: sampledPosition,
    orientation: trainOrientation,
    model: {
      uri: trainModelUrl,
      minimumPixelSize: 36,
      maximumScale: 1200,
      scale: 2,
      runAnimations: true,
      heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
    },
    path: {
      resolution: 1,
      leadTime: 0,
      trailTime: 180,
      width: 2,
      material: Cesium.Color.fromCssColorString("#FCE38A").withAlpha(0.7),
    },
    label: {
      text: "火车",
      font: "16px sans-serif",
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      fillColor: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 2,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      pixelOffset: new Cesium.Cartesian2(0, -18),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });
};




const sampleLineToGround = async (viewer: Cesium.Viewer, degrees: number[]) => {
  const cartographics = [];

  for (let i = 0; i < degrees.length; i += 2) {
    cartographics.push(
      Cesium.Cartographic.fromDegrees(degrees[i], degrees[i + 1])
    );
  }

  // ⭐ 核心：采样地形高度
  const updated = await Cesium.sampleTerrainMostDetailed(
    viewer.terrainProvider,
    cartographics
  );

  return updated.map((c) =>
    Cesium.Cartesian3.fromRadians(
      c.longitude,
      c.latitude,
      (c.height || 0) + 5 // 👉 稍微抬高一点，避免被盖住
    )
  );
};
const addRailRoute = async () => {
  if (!map.value) return;
  const viewer = map.value as Cesium.Viewer;

  
  const routeDegrees = getRouteDegreesFromBuildList();
  const routePositions = Cesium.Cartesian3.fromDegreesArray(routeDegrees);

  const baseWidth = 16;
  const stripeWidth = 12;
  const minSegmentLength = 30;

  // 清理旧路线实体
  const removeIds: string[] = [];
  for (const entity of viewer.entities.values) {
    if (typeof entity.id === "string" && entity.id.startsWith("rail-route-")) {
      removeIds.push(entity.id);
    }
  }
  for (const id of removeIds) {
    viewer.entities.removeById(id);
  }

  for (let i = 1; i < routePositions.length; i++) {
    const segmentPositions = [routePositions[i - 1], routePositions[i]];
    const segmentLength = Cesium.Cartesian3.distance(
      segmentPositions[0],
      segmentPositions[1],
    );
    if (segmentLength < minSegmentLength) continue;

    const segmentId = `rail-route-segment-${i}`;
    // repeat 过高会在远景被平均成灰，这里降低频率让斑马纹可见
    const repeat = Cesium.Math.clamp(segmentLength / 320, 2, 18);


    // 中心虚线增强远景可读性，避免整体看成单色带
    viewer.entities.add({
      id: `${segmentId}-centerline`,
      name: `高铁主路线中心虚线-${i}`,
      polyline: {
        positions: segmentPositions,
        width: 10, //getSafeLineWidth(4)
        clampToGround: true,
        material: new Cesium.PolylineDashMaterialProperty({
          color: Cesium.Color.fromCssColorString("#CDD0D4").withAlpha(0.98),
          gapColor: Cesium.Color.fromCssColorString("#646668").withAlpha(0.98),
          dashLength: 18,
        }),
      },
    });
  }


  // const routeDegrees = getRouteDegreesFromBuildList();
  // const routePositions = await sampleLineToGround(viewer, routeDegrees);

  // const baseWidth = 16;
  // const stripeWidth = 12;
  // const minSegmentLength = 30;


  // for (let i = 1; i < routePositions.length; i++) {
  //   const segmentPositions = [routePositions[i - 1], routePositions[i]];
  //   const segmentLength = Cesium.Cartesian3.distance(
  //     segmentPositions[0],
  //     segmentPositions[1],
  //   );
  //   if (segmentLength < minSegmentLength) continue;

  //   const segmentId = `rail-route-segment-${i}`;
  //   // repeat 过高会在远景被平均成灰，这里降低频率让斑马纹可见


  //   // 中心虚线增强远景可读性，避免整体看成单色带
  //   viewer.entities.add({
  //     id: `${segmentId}-centerline`,
  //     name: `高铁主路线中心虚线-${i}`,
  //     polyline: {
  //       positions: segmentPositions,
  //       width: 4, //getSafeLineWidth(4)
  //       // clampToGround: true,
  //       material: new Cesium.PolylineDashMaterialProperty({
  //         color: Cesium.Color.fromCssColorString("#CDD0D4").withAlpha(0.98),
  //         gapColor: Cesium.Color.fromCssColorString("#646668").withAlpha(0.98),
  //         dashLength: 18,
  //       }),
  //     },
  //   });
  // }

  // // addRailTrainDemo(viewer, routePositions);
};
const showBuild2 = async () => {

  //   const tileset = map.value.scene.primitives.add(
  //   await Cesium.Cesium3DTileset.fromIonAssetId(4783410),
  // );



  const newBuildingTilesetUrl2 = `${globelvar.projectUrl}/shouan1.glb`;

  // map.value.entities.removeAll();

  let position2 = Cesium.Cartesian3.fromDegrees(103.588999, 30.273802, 500) //fromGaodeDegrees(103.494277, 30.194664, 597.21);

  let heading2 = Cesium.Math.toRadians(40);

  let pitch = 0;

  let roll = 0;

  let hpr2 = new Cesium.HeadingPitchRoll(heading2, pitch, roll);

  let orientation2 = Cesium.Transforms.headingPitchRollQuaternion(position2, hpr2);

  var entity2 = map.value.entities.add({
    name: "V8",

    position: position2,

    orientation: orientation2,

    model: {
      uri: newBuildingTilesetUrl2,

      minimumPixelSize: 128,

      maximumScale: 20000,
    },
  });
  console.log('寿安模型', entity2)
}
const showNewBuilding = async () => {
  //引入模型
  const newBuildingTilesetUrl = `${globelvar.projectUrl}/pujiang.glb`;

  // map.value.entities.removeAll();

  let position = Cesium.Cartesian3.fromDegrees(103.495077, 30.194255, 470) //fromGaodeDegrees(103.494277, 30.194664, 597.21);
  console.log('模型位置', position)

  var heading = Cesium.Math.toRadians(40);
  var pitch = 0;
  var roll = 0;
  var hpr = new Cesium.HeadingPitchRoll(heading, pitch, roll);
  var orientation = Cesium.Transforms.headingPitchRollQuaternion(position, hpr);
  var entity = map.value.entities.add({
    name: "V7",
    position: position,
    orientation: orientation,
    model: {
      uri: newBuildingTilesetUrl,
      minimumPixelSize: 128,
      maximumScale: 20000,
    },
  });
};


// 按当前层级的一半距离进行放大，优先按实体位置飞行
const zoomToEntityByLevel = (entity: Cesium.Entity) => {
  const cartographic = Cesium.Cartographic.fromCartesian(map.value.camera.position)
  const currentHeight = cartographic.height
  const nextRange = Math.max(currentHeight * 0.1, 100)

  // 防止 trackedEntity 导致相机被锁定无法拖动
  map.value.trackedEntity = undefined

  map.value
    .flyTo(entity, {
      duration: 0.8,
      offset: new Cesium.HeadingPitchRange(
        map.value.camera.heading,
        map.value.camera.pitch,
        nextRange
      )
    })
    .finally(() => {
      // 再次兜底解除锁定，确保定位后可自由拖拽
      map.value.trackedEntity = undefined
    })
};

const addMark = async () => {
  //添加标注
  if (!map.value) return;
  const viewer = map.value as Cesium.Viewer;
  labelEntities.clear();
  for (const build of buildList.value) {
    // const billboardCollection = viewer.scene.primitives.add(
    //   new Cesium.BillboardCollection()
    // );
    // const labelCollection = viewer.scene.primitives.add(
    //   new Cesium.LabelCollection()
    // );

    // 添加点
    // billboardCollection.add({
    //   position: Cesium.Cartesian3.fromDegrees(build.lng, build.lat, build.height),
    //   image: `${globelvar.projectUrl}/alarm.png`,
    //   scale: 1,
    //   verticalOrigin: Cesium.VerticalOrigin.BOTTOM
    // });

    // 添加文字
    // labelCollection.add({
    //   position: Cesium.Cartesian3.fromDegrees(build.lng, build.lat, build.height + 50),
    //   text: name,
    //   font: "30px Helvetica",
    //   fillColor: Cesium.Color.WHITE,
    //   showBackground: true,
    //   backgroundColor: new Cesium.Color(0.5, 0.6, 1, 1.0)
    // });


    const markEntityId = `mark-${build.id}`;
    viewer.entities.removeById(markEntityId);

    const entity = viewer.entities.add({
      id: markEntityId,
      name: build.name,
      position:Cesium.Cartesian3.fromDegrees(
        build.lng,
        build.lat,
        build.height + 50,
      ),
      properties: {
        buildId: build.id,
        type: "build-mark",
      },
      label: {
        text: build.name,
        font: "500 30px Helvetica",
        scale: 1,
        style: Cesium.LabelStyle.FILL,
        fillColor: Cesium.Color.WHITE,
        pixelOffset: new Cesium.Cartesian2(0, 5),
        showBackground: true,
        backgroundColor: new Cesium.Color(0.5, 0.6, 1, 1.0),
      },
      billboard: {
        image: `${globelvar.projectUrl}/alarm.png`,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        scale: 1,
      },
    });

    labelEntities.set(markEntityId, entity);
  }

  // 移除 Cesium 默认双击行为，避免与自定义定位冲突
  viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(
    Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK,
  );

  if (labelDoubleClickHandler) {
    labelDoubleClickHandler.destroy();
  }
  labelDoubleClickHandler = new Cesium.ScreenSpaceEventHandler(
    viewer.scene.canvas,
  );

  labelDoubleClickHandler.setInputAction(
    (event: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const coordinates = getClickCoordinates(viewer, event.position);
      if (!coordinates) return;

      console.log("地图点击坐标", {
        lng: Number(coordinates.lng.toFixed(6)),
        lat: Number(coordinates.lat.toFixed(6)),
        height: Number(coordinates.height.toFixed(2)),
      });
    },
    Cesium.ScreenSpaceEventType.LEFT_CLICK,
  );

  // 双击标签时放大（Cesium 内置 flyTo）
  labelDoubleClickHandler.setInputAction(
    (event: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const pickedEntity = pickEntityFromScene(viewer, event.position);
      if (!pickedEntity || typeof pickedEntity.id !== "string") return;

      const entity = labelEntities.get(pickedEntity.id);
      if (entity) {
        zoomToEntityByLevel(entity);
      }
    },
    Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK,
  );
};

const mapDestroy = () => {
  if (map.value && cameraChangedListener) {
    map.value.camera.changed.removeEventListener(cameraChangedListener);
    cameraChangedListener = null;
  }

  if (labelDoubleClickHandler) {
    labelDoubleClickHandler.destroy();
    labelDoubleClickHandler = null;
  }

  if (map.value) {
    clearForestTrees(map.value);
    map.value.destroy();
    map.value = null;
  }
};
</script>

<template>
  <div>
    <div id="cesiumContainer"></div>
  </div>
</template>
<style>
#cesiumContainer {
  width: 100%;
  height: 100vh;
  overflow: hidden;
  /* border: 1px solid aqua; */
}
</style>
