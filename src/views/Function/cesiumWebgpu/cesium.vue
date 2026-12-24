<script setup lang="ts">
// map.init.js
import { onBeforeUnmount, onMounted, ref, nextTick, watch, shallowReactive, computed, shallowRef, inject, reactive } from "vue";
import * as Cesium from "cesium";
import {
  tiandituAnnotationProvider,
  localMaps,
  localImageryProvider,
  localImageryProvider2,
  USE_GLOBAL_BASEMAP,
  createGlobalImageryProvider,
  createGlobalTerrainProvider
} from "./config";
import { gcj02towgs84 } from "./resortGps";
import { cesiumClickManager } from "./cesiumClickManager";

import { flyDiveCinematic } from './fragmentShader2'
import { loadTilesetWithTransform } from './showNewBuilding'
import { enableCameraBoundsLock, safeFlyTo, setBoundsEnabled, clearBoundsDebug } from './bouth'
import { useBuildingLayers, loadedFloors, clearBuildingLayers } from './useBuildingLayers'
import {
  createModelTransformGizmo,
  type ModelTransformGizmo,
  type ModelTransformMode,
  type ModelTransformValues,
} from './modelTransformGizmo'
import BuildingLayerVideoPopup from './BuildingLayerVideoPopup.vue'
import { useBuildingLayerVideoPopup } from './useBuildingLayerVideoPopup'
import { useBuildingLayerVideoHover } from './useBuildingLayerVideoHover'
import {
  getCookiesValueByKey,
  clearCookie,
  setTagNavListInLocalstorage,
  requirePath
} from "@/views/Function/cesiumWebgpu/_compat/utils";
import { drawRailRoute } from './drawRailRoute'
import { trainActive } from './bullentrain'
import cesiumCollapse from './cesiumCollapse.vue'
import {
  initShadow,
  applyBuildingShadows,
  setShadowEnabled,
  enableShadowFollowCamera,
  destroyShadow,
} from './shadowController'
import { useTerrainFlatten } from './mapyaping'
import { addRailTrainDemo, clearRailTrainDemo, type RailTrainDemoController } from './TrainDemo'
import { createMapLabel, doubleClickDest, setBeforeModalLabelsVisible } from './createLabel'
import { addSichuanRouteMap, clearSichuanRouteMap, type SichuanRouteMapController } from './wailways'
import { addRailwayRoutes, clearRailwayRoutes, type RailwayRoutesController } from './railwayRoutes'
import { addEmergencyMarkers, clearEmergencyMarkers, changeEmergenStatus } from './emergencyMarkers'
import { emergencyRoute, clearActiveRescueRoutes } from './road/emergenIndex'
import SkyBoxOnGround from "./SkyBoxOnGround";
import { ElMessage, ElButton } from 'element-plus';
import { addGreenery } from './sideTree/greenery'
import {
  clearSichuanNavigation,
  requestSichuanDrivingRoute,
  setSichuanNavigationPoint,
  type SichuanNavigationPoint,
} from './sichuanNavigation'
import { permeterWays, removePerimeterWall, updateWallStatus } from './perimeter/index'
import { addGreenPerimeterWall, removeGreenPerimeterWall, updateGreenPerimeterWallStatus, flyToZhoujie } from './perimeter/greenWall'
import { throttle, debounce } from '@/views/Function/cesiumWebgpu/_compat/utils';
import { CarModel, CarDestroy } from './road/roadCar'
import { addDevicePoint, flyToDevice, removeDeviceLabel, removeEmergencyPopup } from './perimeter/deviceMap'
import { showFuzhouWater, hideFuzhouWater, flyToFuzhouWater, showFuzhouGlobeWater } from './fuzhouWater'
import { showRiverWater, hideRiverWater, flyToRiver, updateRiverParams } from './riverWater'
import { addDaozhaDevice, removedzDeviceLabel, flyTodzDevice } from './daozha/dazha'
import { clearInspectorTrack, drawInspectorTrack } from "./daozha/inspectorTrack";
import { drawDynamicWater, clearDynamicWater, type WaterPrimitiveController } from "./dynamicWater";
import {
  useRouter,
  useRoute,
  onBeforeRouteLeave,
  onBeforeRouteUpdate
} from "vue-router";
import { addPatrolMarkers, queryPatrolPoint, clearPatrolMarkers, flyToPatrolPoint } from './Patrol/index'

import { addEmergencyRoad, destroyEmergencyRoad } from './road/emergencyMan'
import { createZhoujieLabel } from './zhoujie/index'
let route = useRoute();
// 清除
const map = shallowRef<any>(null);

let cameraChangedListener: (() => void) | null = null;
let isClampingCamera = false;
// 延迟执行的定时器统一持有 handle，组件销毁时要清掉，否则会打到已经销毁的 viewer 上。
let initialRouteTimer: number | null = null;
let perimeterStatusTimer: number | null = null;

let maxAliasedLineWidth = 1;
let lineWidthGuardInstalled = false;
let handler: Cesium.ScreenSpaceEventHandler | null = null;
let removeScaleScreenWheelFix: (() => void) | null = null;
let rightViewid = inject('rgihtcomutedviD')
let buildingPrimitives: Cesium.Cesium3DTileset[] = shallowReactive([])
const buildingPrimitiveById = new Map<string, Cesium.Cesium3DTileset>();
let buildFlag = ref<boolean>(false)
let buildingLoadPromise: Promise<void> | null = null;
let cdDongcheLoadPromise: Promise<Cesium.Cesium3DTileset | undefined> | null = null;
let cdDongcheResolvedUrl = '';
// 上次整体加载失败的时间，用于冷却，避免相机事件每 300ms 反复重试同一个坏地址
let buildFailedAt = 0;
const BUILD_RETRY_COOLDOWN = 30_000;
let modelTransformGizmo: ModelTransformGizmo | null = null;
let buildingLayersLoadingPromise: Promise<void> | null = null;
const CD_DONGCHE_ID = 'cd-dongche';
const modelEditorState = reactive({
  selected: false,
  loading: false,
  status: '',
  mode: 'translate' as ModelTransformMode,
  lng: 104.1235985638215,
  lat: 30.697809392652018,
  height: 466,
  heading: -0.09,
  scale: 1.37,
});
// 福州南站动态水面控制器（河流），销毁时统一清理
let fuzhouRiverWater: WaterPrimitiveController | null = null;
// 相机距地面高度低于该值（米）时显示 beforeModalShow 为 true 的标注，缩小回去则隐藏
const BEFORE_LABEL_SHOW_CAMERA_HEIGHT = 4000;
const RAIL_TEXTURE_URL = `${globelvar.projectUrl}/fw658.png`;
const DEFAULT_RAIL_TEXTURE_ASPECT = 8;
const SICHUAN_BORDER_GEOJSON_URL = `${globelvar.projectUrl}/sichuan-border-province.geojson`;
const SICHUAN_BORDER_LINE_PREFIX = "sichuan-border-line-";
const SICHUAN_ADCODE_PREFIX = "51";//四川省行政区划代码以 51 开头
const SICHUAN_BOUNDS = Cesium.Rectangle.fromDegrees(97.0, 26.0, 109.5, 34.5);
// 为空数组表示显示全部；填 adcode/name 后只显示命中的区域
const SICHUAN_VISIBLE_REGION_ADCODES: number[] = [];
const SICHUAN_VISIBLE_REGION_NAMES: string[] = [];
import PrimitiveBuildingManager from './buildPrimitive'
import puJiangRoad from './road/puJiangRoad'
import { FireWithWaveEffect } from './FireEffect'; // 引入上面写好的文件
import { animateFloors } from './matrixFloor'
import { loadTilesetWithTranslayform } from './layeredModel'

// 右上角控制面板的显示条件。源项目里只有路由名为 cesium 时才显示，
// 本项目对应路由名是 cesiumMap / cesiumWebgpu，一并放进来，否则面板会被 v-if 挡住。
const mapFlag = computed(() =>
  ['cesium', 'cesiumMap', 'cesiumWebgpu'].includes(String(route.name ?? ''))
)
// 渲染后端：'webgpu' | 'webgpu-compat' | 'webgl'
//
// 选型依据：
//  · 本项目有 5 处自定义 GLSL（河道水面、平面水、绿墙、两处雾效后处理、体积云），
//    原生 'webgpu' 只认 fabric 里的 wgsl 块，这些全部要手写 WGSL → 工作量极大。
//  · 'webgpu-compat' 是「WebGPU 后端 + WebGL 兼容层 + naga 运行时 GLSL→WGSL 翻译」，
//    现有 GLSL 能直接跑在 WebGPU 上，是当前唯一低改造成本的路径。
//  · 真正跑 GPU 的仍是 WebGPU，只是着色器在首次编译时被翻译一次（wasm 约 415KB gzip）。
//
// 用 VITE_CESIUM_RENDERER 环境变量可临时切回 'webgl' 排查问题。
const CESIUM_RENDERER = (import.meta.env.VITE_CESIUM_RENDERER as string) || 'webgpu-compat';

// 进页面是否自动在福州南站铺水面（调试期间可改 false）
const ENABLE_FUZHOU_WATER_ON_LOAD = false; // 验证河道期间先关掉平面水，避免两层水叠在一起

// 进页面是否自动创建河道水面（示例河段已平移到站点西侧）
const ENABLE_FUZHOU_RIVER_ON_LOAD = true;

let fireEffectInstance: FireWithWaveEffect | null = null;
let riceentity: null = null
let fefaultDomainUnid = ref(getCookiesValueByKey("domainId"));

const buildingLayerVideoPopup = useBuildingLayerVideoPopup(() => map.value as Cesium.Viewer | null);
const buildingLayerVideoHover = useBuildingLayerVideoHover({
  popup: buildingLayerVideoPopup,
  getNavigationPickMode: () => Boolean(navigationPickMode.value),
});
const closeBuildingLayerVideoPopup = buildingLayerVideoHover.close;
const scheduleBuildingLayerVideoPopupClose = buildingLayerVideoHover.scheduleClose;

const buildList = ref<BuildItem[]>([
  {
    id: "cd-dongche",
    lng: 104.12360230960583,
    lat:30.697809392631676,
    marklng: 104.12430556122254,
    marklat: 30.69798422781902,
    height: 462,
    name: "段本部",
    modalShow: true,
    scale: 1.3450293040501275,
    heading: 0.21131829155649484,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/dongche2/tileset.json`
  },


  {
    id: "fuznz",
    lng: 119.37628266508023,
    lat: 25.978,
    marklng: 119.372,
    marklat: 25.980,
    height: 40,
    name: "福州南站",
    modalShow: true,
    scale: 1,
    heading: 250,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/fz/tileset.json`
  },

  {
    id: "shenyangzhan",
    lng: 123.38802120182574,
    lat: 41.79312661705053,
    marklng: 123.38802120182574,
    marklat: 41.79312661705053,
    height: -30,
    name: "沈阳站",
    modalShow: true,
    scale: 0.82,
    heading: -60,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/tianfu/tileset.json`
  },


  // {
  //   id: "cd-load",
  //   lng: 104.12368572180,
  //   lat: 30.68800912,
  //   marklng: 104.11908572180886,
  //   marklat: 30.698429125638743,
  //   height: 466,
  //   name: "道路",
  //   modalShow: true,
  //   labelShow: false,
  //   scale: 0.8603,
  //   heading: -0.09,     // 正常旋转 90 度
  //   offsetX: 0,      // 水平往东挪 2 米
  //   offsetY: 10,     // 水平往南挪 1 米
  //   url: `${globelvar.projectUrl}/modal/dongche/load1/tileset.json`
  // },
  {
    id: "cd-load-1",
    lng: 104.1213025897994,
    lat: 30.69732814447069,
    marklng: 104.11908572180886,
    marklat: 30.698429125638743,
    height: 464,
    name: "内侧道路",
    modalShow: false,
    labelShow: false,
    scale: 0.8603,
    heading: -0.09,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/side-road/tileset.json`
  },

  {
    id: "cd-load-2",
    lng: 104.1287556428571927,
    lat: 30.70025106655306185,
    marklng: 104.11908572180886,
    marklat: 30.698429125638743,
    height: 464,
    name: "内侧道路2",
    modalShow: false,
    labelShow: false,
    scale: 0.8603,
    heading: -0.1,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/side-road2/tileset.json`
  },
  {
    id: "cd-load-3",
    lng: 104.11680534095304,
    lat: 30.696515253863233,
    marklng: 104.11908572180886,
    marklat: 30.698429125638743,
    height: 464,
    name: "内侧道路3",
    modalShow: false,
    labelShow: false,
    scale: 0.8603,
    heading: -0.1,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/side-road3/tileset.json`
  },

  // {
  //   id: "cd-load-baimo",
  //   lng: 104.12229125897994,
  //   lat: 30.6945700,
  //   marklng: '',
  //   marklat: '',
  //   height: 487,
  //   name: "白膜",
  //   modalShow: true,
  //   labelShow: false,
  //   scale: 0.86,
  //   heading: -0.09,     // 正常旋转 90 度
  //   offsetX: 0,      // 水平往东挪 2 米
  //   offsetY: 10,     // 水平往南挪 1 米
  //   url: `${globelvar.projectUrl}/modal/dongche/baimo/tileset.json`
  // },
  {
    id: "cd-tree-1",
    lng: 104.1242006796663,
    lat: 30.696963244337153,
    marklng: 104.11908572180886,
    marklat: 30.698429125638743,
    height: 468,
    name: "树1",
    modalShow: false,
    labelShow: false,
    scale: 0.9,
    heading: -0.1,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/tree1/tileset.json`
  },
  {
    id: "cd-tree-2",
    lng: 104.12570938141189,
    lat: 30.69723578321589,
    marklng: 104.11908572180886,
    marklat: 30.698429125638743,
    height: 468,
    name: "树2",
    modalShow: false,
    labelShow: false,
    scale: 0.9,
    heading: -0.1,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/tree2/tileset.json`
  },
  {
    id: "cd-tree-3",
    lng: 104.1243795626279,
    lat: 30.697213837910028,
    marklng: 104.11908572180886,
    marklat: 30.698429125638743,
    height: 468,
    name: "树3",
    modalShow: false,
    labelShow: false,
    scale: 0.86,
    heading: -0.1,     // 正常旋转 90 度
    offsetX: 0,      // 水平往东挪 2 米
    offsetY: 10,     // 水平往南挪 1 米
    url: `${globelvar.projectUrl}/modal/dongche/tree3/tileset.json`
  },
  {
    id: "tian-fu",
    lng: 104.1953242784,
    lat: 30.41790810035,
    marklng: 104.1953242784255,
    marklat: 30.417908100353,
    height: 500,
    name: "天府所",
    modalShow: false,
    scale: 1,
  },


  {
    id: "SingleDormitory5",
    marklng: 104.126833359151,
    marklat: 30.700088655370788,
    height: 450,
    name: "单身宿舍五",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '55efa37641d843e4968d77babaff0d2d'
  },
  {
    id: "SingleDormitory3",
    marklng: 104.12677672848945,
    marklat: 30.69987707064839,
    height: 450,
    name: "单身宿舍三",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '2182f4ab2e6c4159bdc7775e1f2416f3'
  },
  {
    id: "SingleDormitory4",
    marklng: 104.12731895386483,
    marklat: 30.70011824918839,
    height: 450,
    name: "单身宿舍四",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '6a5505e180194d5eba3fb067a7e9414b'
  },
  {
    id: "SingleDormitory2",
    marklng: 104.12732318732618,
    marklat: 30.69986695685998,
    height: 450,
    name: "单身宿舍二",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: 'edf27426bf304b0880e35a172a147208'
  },
  {
    id: "workshop",
    marklng: 104.13528095000008,
    marklat: 30.698898161415375,
    height: 450,
    name: "设备车间",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: 'eee6712442e64d96a9a7492f853fbf4c'
  },
  {
    id: "dining2",
    lat: 30.698845946517896,
    marklng: 104.13591157046622,
    marklat: 30.698845946517896,
    height: 450,
    name: "二食堂",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '486fc1b1eae2431f85d47aca5a07fb93'
  },
  {
    id: "BogieLibrary",
    lat: 30.700434894340415,
    marklng: 104.13585984965285,
    marklat: 30.700434894340415,
    height: 450,
    name: "转向架库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '4fa9e9ca46564eedaf33fe87b7325326'
  },
  {
    id: "repairLibrary3",
    marklng: 104.13535753172373,
    marklat: 30.700994573330863,
    height: 450,
    name: "三级修库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '85ed4c1fd0a646e28f4f5a16a86676e3'
  },
  {
    id: "adjustment",
    marklng: 104.1352559768486,
    marklat: 30.701434906445503,
    height: 450,
    name: "静调库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '2881d4269f684d8a919f2d24627dfe03'
  },
  {
    id: "LibraryMaterials",
    marklng: 104.13845348260905,
    marklat: 30.7004758603953,
    height: 450,
    name: "材料库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: 'ba731a3a555b4f35a2881aed48263907'
  },
  {
    id: "ComponentLibrary",
    marklng: 104.13705542147531,
    marklat: 30.702079550289074,
    height: 450,
    name: "部件库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '2813dbd1ea404b87946a87c7eb9071f7'
  },
  {
    id: "MiscellaneousArticlesStore",
    marklng: 104.13935331944288,
    marklat: 30.698873992548126,
    height: 450,
    name: "杂品库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '60fca3e27ec711eeb19c000c29e7c475'
  },
  {
    id: "OfficeBuilding",
    marklng: 104.12442827843157,
    marklat: 30.697858991908014,
    height: 450,
    name: "机关楼",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '637151dd98ae4358b8a78b9be47408f7'
  },
  {
    id: "SingleDormitory1",
    marklng: 104.12317489941472,
    marklat: 30.697359325332762,
    height: 450,
    name: "单身宿舍一",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '6b48b225fa98452da67ccd6ae555ddcf'
  },
  {
    id: "dining",
    marklng: 104.12340461196857,
    marklat: 30.697724067893184,
    height: 450,
    name: "一食堂",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '2498038215894a89a4716187d1c4cae1'
  },
  {
    id: "IntegratedWorkshop",
    marklng: 104.12293952109556,
    marklat: 30.6977158036573,
    height: 450,
    name: "综合车间",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    //  domainUnid:'2498038215894a89a4716187d1c4cae1'
  },
  {
    id: "ChengGUILUlibrary",
    marklng: 104.11469159919905,
    marklat: 30.69682774154531,
    height: 450,
    name: "成贵LU库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: 'b415d0f03fbb470e91addcdca6933357'
  },
  {
    id: "ChengMianlibrary",
    marklng: 104.11339986809524,
    marklat: 30.699000995294234,
    height: 450,
    name: "成绵乐临修库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '7aa4a2289d8041fa9b85fb0a8f3cfed7'
  },
  {
    id: "ComplexBuilding",
    marklng: 104.12741874378369,
    marklat: 30.70035440837535,
    height: 450,
    name: "综合楼",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '57a7a45feb5a4ba9a1c9cc37e2b565c5'


  },
  {
    id: "repairLibrary",
    marklng: 104.11395891712745,
    marklat: 30.69685520056939,
    height: 450,
    name: "成贵临修库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: 'ece22c905bd440acb4fec51e16cfc687'
  },
  {
    id: "eightLineLibrary",
    marklng: 104.11095153132622,
    marklat: 30.69760957722916,
    height: 450,
    name: "成贵八线库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '7655bc914afe47b696d5366809ba564e'
  },
  {
    id: "maintenanceLibrary",
    marklng: 104.1110165086895,
    marklat: 30.698380114006156,
    height: 450,
    name: "成绵乐检修库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '7aa4a2289d8041fa9b85fb0a8f3cfed7'
  },
  {
    id: "ChengMianleLUlibrary",
    marklng: 104.11402440708835,
    marklat: 30.698870966321003,
    height: 450,
    name: "成绵乐镟轮库",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: '7699c7c271b64b97813c68e03757e27c'
  },
  {
    id: "trainingBuilding",
    marklng: 104.10692884988534,
    marklat: 30.699557258373407,
    height: 450,
    name: "实训楼",
    modalShow: false,
    labelShow: true,
    beforeModalShow: true,
    scale: 1,
    domainUnid: 'e2b3f902086a44f9b0f8f1d237792145'
  },

]);

type MapModelItem = {
  id: string;
  name: string;
  uri: string;
  lng: number;
  lat: number;
  height: number;
  scale: number;
  heading: number;
  pitch: number;
  roll: number;
  minimumPixelSize: number;
  maximumScale: number;
  footprint: [number, number][];
};

let modelList = shallowReactive<MapModelItem[]>([
  {
    name: '浦江县消防大队',
    id: '004',
    uri: `${globelvar.projectUrl}/school_building.glb`,
    lng: 103.526681,
    lat: 30.203706,
    height: 456,
    scale: 30.6,
    heading: 147,
    pitch: 0,
    roll: 0,
    minimumPixelSize: 0,
    maximumScale: 20000,
    footprint: [
      [103.52632761971196, 30.204024826103335],
      [103.5267696861318, 30.20342278746097],
      [103.52694356410164, 30.20353321497273],
      [103.52649456960326, 30.20411204308249]
    ]
  }
])
let modelPrimitives: Cesium.Model[] = shallowReactive([])
let modelLoadToken = 0;
// let pujiangTreeManager: TreeTilesetManager | null = null
// 应急救援默认始终使用固定路线，起终点点选逻辑仅作为保留能力。
const isEmergencyManualMode = ref(false);
let currentMark = ref<any>([])  //当前坐标
let currentPoint = ref<any>() //当前点击位置
let trainCont = shallowRef<any>(null) //高铁实例
let railTrainDemoCont = shallowRef<RailTrainDemoController | null>(null) // 应急救援实例
let sichuanRouteCont = shallowRef<SichuanRouteMapController | null>(null) // 四川路线图实例
let sichuanRouteActionToken = 0;
let sichuanNavigationActionToken = 0;
let railwayRoutesCont = ref<RailwayRoutesController | null>(null) // 铁路路线实例
let railwayRoutesActionToken = 0;
let cloudSkyBox: SkyBoxOnGround | null = null;
let defaultSkyBox: Cesium.SkyBox | undefined;
let defaultSkyAtmosphereShow: boolean | undefined;
const isCloudSkyBoxVisible = ref(false);
// 瓦片和地形管理
let imageryProviderRef: Cesium.ImageryProvider | null = null;
let imageryLayerRef: Cesium.ImageryLayer | null = null;
let localImageryLayerRef: Cesium.ImageryLayer | null = null;
let localImageryLayerRef2: Cesium.ImageryLayer | null = null;
let activeImageryLayerRef: Cesium.ImageryLayer | null = null;
let removeImagerySwitchListener: (() => void) | null = null;
let imagerySwitchToken = 0;
let defaultTerrainProvider: Cesium.TerrainProvider | null = null;
// 应急救援道路导航的点选模式：为空时地图点击走原来的建筑拾取逻辑。
type NavigationPickMode = "start" | "end";
// 记录用户在地图上选择的起终点，后续用于前端 A* 路径规划和面板展示。
const navigationStartPoint = ref<SichuanNavigationPoint | null>(null);
const navigationEndPoint = ref<SichuanNavigationPoint | null>(null);
const navigationPickMode = ref<NavigationPickMode | null>(null);
// 路线总长度由前端道路图计算得到，单位是米。
const navigationRouteDistance = ref<number | null>(null);
// 面板里直接显示经纬度文本。
const formatNavigationPoint = (point: SichuanNavigationPoint | null) => {
  if (!point) return "未选择";
  return `${point.lng.toFixed(6)}, ${point.lat.toFixed(6)}`;
};
// 路线距离小于 1 公里显示米，大于等于 1 公里显示公里，便于现场快速判断救援距离。
const formatNavigationDistance = (distance: number | null) => {
  if (typeof distance !== "number") return "未生成";
  if (distance >= 1000) return `${(distance / 1000).toFixed(2)} km`;
  return `${Math.round(distance)} m`;
};

const navigationStartText = computed(() => formatNavigationPoint(navigationStartPoint.value));
const navigationEndText = computed(() => formatNavigationPoint(navigationEndPoint.value));
const navigationRouteDistanceText = computed(() => formatNavigationDistance(navigationRouteDistance.value));
const emergencyNavigationModeText = computed(() => (
  isEmergencyManualMode.value ? "手动点选" : "固定路线"
));
// 点选提示只在选择起点/终点过程中展示，选完点马上隐藏。
const navigationPickTip = computed(() => {
  if (navigationPickMode.value === "start") return "请在地图上点击起点";
  if (navigationPickMode.value === "end") return "请在地图上点击终点";
  return "";
});
const cloudSkyBoxAddButtonText = computed(() => (
  isCloudSkyBoxVisible.value ? "已添加" : "添加"
));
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
const getMapPickCartographic = (
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2,
): Cesium.Cartographic | null => {
  let cartesian: Cesium.Cartesian3 | undefined;

  // 优先用 globe.pick 拾取真实地形位置，避免有地形时点位落到椭球面造成高度/位置偏差。
  const pickRay = viewer.camera.getPickRay(position);
  if (pickRay) {
    cartesian = viewer.scene.globe.pick(pickRay, viewer.scene);
  }

  if (!cartesian) {
    // 没有命中地形时退回椭球拾取，保证普通无地形场景仍然能选点。
    cartesian = viewer.camera.pickEllipsoid(
      position,
      viewer.scene.globe.ellipsoid,
    );
  }

  if (!cartesian) return null;

  return Cesium.Cartographic.fromCartesian(cartesian);
};
const getNavigationPickPoint = (
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2,
): SichuanNavigationPoint | null => {
  const cartographic = getMapPickCartographic(viewer, position);
  if (!cartographic) return null;

  return {
    lng: Number(Cesium.Math.toDegrees(cartographic.longitude).toFixed(6)),
    lat: Number(Cesium.Math.toDegrees(cartographic.latitude).toFixed(6)),
  };
};
const selectSichuanNavigationPoint = (mode: NavigationPickMode) => {
  if (!map.value) return;
  // 设置后，下一次地图单击会被导航点选逻辑接管。
  navigationPickMode.value = mode;
  ElMessage.info(mode === "start" ? "请在地图上点击起点" : "请在地图上点击终点");
};
const applySichuanNavigationPoint = (
  mode: NavigationPickMode,
  point: SichuanNavigationPoint,
) => {
  if (!map.value) return;

  // name 只用于业务标识和后续扩展，地图上实际显示的“起/终”由点位 billboard 绘制。
  const pointWithName = {
    ...point,
    name: mode === "start" ? "起" : "终",
  };

  if (mode === "start") {
    navigationStartPoint.value = pointWithName;
  } else {
    navigationEndPoint.value = pointWithName;
  }
  // 起点或终点变化后，旧路线长度已经失效，需要回到未生成状态。
  navigationRouteDistance.value = null;

  setSichuanNavigationPoint(map.value, mode, pointWithName);
  ElMessage.success(mode === "start" ? "起点已选择" : "终点已选择");
};
const createCloudSkyBox = () => new SkyBoxOnGround({
  sources: {
    positiveX: `${globelvar.projectUrl}/img/skybox/sky_px.jpg`,
    negativeX: `${globelvar.projectUrl}/img/skybox/sky_nx.jpg`,
    positiveY: `${globelvar.projectUrl}/img/skybox/sky_pz.jpg`,
    negativeY: `${globelvar.projectUrl}/img/skybox/sky_nz.jpg`,
    positiveZ: `${globelvar.projectUrl}/img/skybox/sky_py.jpg`,
    negativeZ: `${globelvar.projectUrl}/img/skybox/sky_ny.jpg`,
  },
});
const addCloudSkyBox = () => {
  if (!map.value) return;
  if (isCloudSkyBoxVisible.value) {
    ElMessage.info("云天空已添加");
    return;
  }

  const viewer = map.value as Cesium.Viewer;
  defaultSkyBox = viewer.scene.skyBox;
  defaultSkyAtmosphereShow = viewer.scene.skyAtmosphere?.show;
  cloudSkyBox = createCloudSkyBox();
  viewer.scene.skyBox = cloudSkyBox as unknown as Cesium.SkyBox;
  if (viewer.scene.skyAtmosphere) {
    viewer.scene.skyAtmosphere.show = false;
  }
  isCloudSkyBoxVisible.value = true;
  viewer.scene.requestRender();
  ElMessage.success("云天空已添加");
};
const clearCloudSkyBox = () => {
  const viewer = map.value as Cesium.Viewer | null;
  if (viewer && !viewer.isDestroyed()) {
    if (isCloudSkyBoxVisible.value) {
      viewer.scene.skyBox = defaultSkyBox;
      if (viewer.scene.skyAtmosphere && typeof defaultSkyAtmosphereShow === "boolean") {
        viewer.scene.skyAtmosphere.show = defaultSkyAtmosphereShow;
      }
    }
    viewer.scene.requestRender();
  }

  if (cloudSkyBox) {
    cloudSkyBox.destroy();
  }
  cloudSkyBox = null;
  defaultSkyBox = undefined;
  defaultSkyAtmosphereShow = undefined;
  isCloudSkyBoxVisible.value = false;
};
const stop = () => {
  if (!map.value) return;
  console.log("stop map");
  // 停止动画和渲染
  map.value.clock.shouldAnimate = false;
  map.value.scene.requestRenderMode = true;
  map.value.scene.globe.show = false;
  map.value.scene.globe.maximumScreenSpaceError = 999999;

  // 隐藏所有几何体
  buildingPrimitives.forEach(element => {
    element.show = false
  });

  CarDestroy()
  // 只隐藏 imageryLayer，不销毁：销毁会连瓦片缓存一起清空，
  // 切回来时 start() 得整片重新请求/解码，正是切回 cesium 卡顿甚至崩掉的根源。
  if (activeImageryLayerRef) {
    activeImageryLayerRef.show = false;
  }

  // 适度降低并发请求数即可，不要降到 1——降到 1 会让请求排队堆积成一大批，
  // 切回来恢复并发时瞬间涌入，造成请求风暴。
  Cesium.RequestScheduler.maximumRequests = 6;
  Cesium.RequestScheduler.maximumRequestsPerServer = 4;

  // 不再把 tileCacheSize 降到 10：那样会把已经加载好的地形瓦片缓存清空，
  // 同样会导致 start() 时需要重新下载/重建，故意保留缓存换取恢复速度。
}
const start = () => {
  if (!map.value) return;

  // 恢复动画和渲染
  map.value.clock.shouldAnimate = true;
  map.value.scene.requestRenderMode = false;
  // 恢复成常规精度即可，不要跳到 2 这种极高精度——那会瞬间触发海量高精度瓦片请求/网格重建。
  map.value.scene.globe.maximumScreenSpaceError = 8;
  map.value.scene.globe.show = true;

  // imageryLayer 一直存在，只是被隐藏了，直接显示即可，不需要重新创建。
  if (activeImageryLayerRef) {
    activeImageryLayerRef.show = true;
  } else {
    imageryLayerRef = map.value.imageryLayers.addImageryProvider(imageryProviderRef);
    activeImageryLayerRef = imageryLayerRef;
  }

  // 恢复几何体显示
  buildingPrimitives.forEach(element => {
    element.show = true
  });

  // 恢复请求调度器
  Cesium.RequestScheduler.maximumRequests = 30;
  Cesium.RequestScheduler.maximumRequestsPerServer = 6;

  // 恢复缓存大小
  if (map.value.scene.globe) {
    // 地形瓦片缓存条数：默认 100。原来给 1000，单块地形解码后几百 KB~数 MB，
  // 1000 块就是几百 MB 常驻内存；300 足够覆盖一个城市的视野往返
  map.value.scene.globe.tileCacheSize = 300;
  }

  map.value.scene.requestRender();
}
let removeCamerListener: (() => void) | null = null;
let removeCameraPitchGuard: (() => void) | null = null;
let removeBeforeLabelListener: (() => void) | null = null;
const installScaleScreenWheelFix = (viewer: Cesium.Viewer) => {
  const canvas = viewer.canvas;
  const forwardedEvents = new WeakSet<WheelEvent>();

  const handleWheel = (event: WheelEvent) => {
    if (forwardedEvents.has(event)) {
      forwardedEvents.delete(event);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const scaleX = canvas.clientWidth / rect.width;
    const scaleY = canvas.clientHeight / rect.height;
    if (Math.abs(scaleX - 1) < 0.001 && Math.abs(scaleY - 1) < 0.001) return;

    event.preventDefault();
    event.stopImmediatePropagation();

    const fixedEvent = new WheelEvent("wheel", {
      bubbles: true,
      cancelable: true,
      clientX: rect.left + (event.clientX - rect.left) * scaleX,
      clientY: rect.top + (event.clientY - rect.top) * scaleY,
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      deltaZ: event.deltaZ,
      deltaMode: event.deltaMode,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      metaKey: event.metaKey,
    });
    forwardedEvents.add(fixedEvent);
    canvas.dispatchEvent(fixedEvent);
  };

  canvas.addEventListener("wheel", handleWheel, { capture: true, passive: false });
  return () => canvas.removeEventListener("wheel", handleWheel, true);
};
// cesium-webgpu fork 的 d.ts 还没同步 createAsync，这里补一个精确签名的包装。
const createViewerAsync = (Cesium.Viewer as any).createAsync as (
  container: Element | string,
  options?: Record<string, unknown>,
  onProgress?: (progress: number, status: string) => void,
) => Promise<Cesium.Viewer>;

const mapInit = async () => {
  // Cesium.Ion.defaultAccessToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJkYzRjOTZkMS04NzUyLTQyNDUtYWRmMS03MzgxNDhlODljNDQiLCJpZCI6NDEyMDcwLCJpYXQiOjE3NzUwMTE3NTZ9.kyR4_upm8gURh9RcUN-X_WAUvZfOpEmM-HwnoB3P2BQ";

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
    // 场景里有粒子、列车等持续动画，依赖连续渲染；
    // 若改成 requestRenderMode:true，所有动画模块都必须显式 requestRender，改动面太大，暂不开启。
    requestRenderMode: false,
    maximumRenderTimeChange: Infinity,
    // WebGPU 只接受 1 或 4 的 sampleCount，这里必须是 4（原来是 5，切 WebGPU 会校验失败）
    msaaSamples: 4,
    navigationHelpButton: false,
    showRenderLoopErrors: false,   
    contextOptions: {
      // 'webgpu' | 'webgpu-compat' | 'auto' | 'webgl'
      renderer: CESIUM_RENDERER,
      preferWebGPU: true,
      // false：WebGPU 初始化失败时自动回退 WebGL；true：直接抛错
      strictRenderer: false,
    },
    // useBrowserRecommendedResolution: true, //关键设置 1：支持高分屏（DPR > 1）的分辨率适配，防止由于屏幕缩放导致的分辨率偏差
    // skyBox:  Cesium.SkyBox  ,
    // skyAtmosphere: false,
    shadows: true,  //灯光阴影
    terrainShadows: Cesium.ShadowMode.RECEIVE_ONLY,  // 地形接收阴影（可选）
  });
  // 使用硬件 MSAA，关闭可能让高对比透明边缘发毛的 FXAA。
  map.value.scene.postProcessStages.fxaa.enabled = false;

  // 确认实际生效的后端（strictRenderer: false 时会静默回退，别被表象骗了）
  const ctx = map.value.scene?.context as any;
  const backend = ctx?.constructor?.name ?? "unknown";
  if (backend === "WebGPUContext") {
    console.info(`[Cesium] WebGPU 渲染已启用（请求模式：${CESIUM_RENDERER}）`);
    // compat 模式下自定义 GLSL 由 naga 在首次编译时翻译，这里把状态打出来便于排查
    const translator = ctx?.shaderTranslator ?? ctx?.getShaderTranslator?.();
    if (translator) {
      console.info("[Cesium] GLSL→WGSL 翻译器：", translator.describe?.() ?? translator.constructor?.name);
    }
  } else {
    console.warn(`[Cesium] 未启用 WebGPU，当前后端：${backend}（请求模式：${CESIUM_RENDERER}）`);
  }

  // 水面调试入口：控制台可 __fuzhouWater.show() / .flyTo() / .hide()
  (window as any).__fuzhouWater = {
    show: (opts?: Record<string, unknown>) => showFuzhouWater(map.value, opts as any),
    hide: () => hideFuzhouWater(),
    flyTo: () => flyToFuzhouWater(map.value),
    showGlobe: (opts?: Record<string, unknown>) => showFuzhouGlobeWater(map.value, opts as any),
    showRiver: (opts?: Record<string, unknown>) => showRiverWater(map.value, opts as any),
    hideRiver: () => hideRiverWater(),
    flyToRiver: () => flyToRiver(),
    updateRiver: (p: Record<string, unknown>) => updateRiverParams(p),
  };

  // 验证河道水面：加载 GeoJSON → 烘焙 flowmap/SDF → 建网格
  if (ENABLE_FUZHOU_RIVER_ON_LOAD) {
    showRiverWater(map.value)
      .then(() => {
        console.info('[riverWater] 示例河段已创建，镜头飞向河段');
        flyToRiver();
      })
      .catch((error) => {
        if ((error as Error)?.name === 'RiverWaterBuildCancelled') return;
        console.error('[riverWater] 创建失败', error);
        (window as any).__riverError = error;
      });
  }

  // 进页面就在福州南站铺水面；不想默认显示就改成 false
  if (ENABLE_FUZHOU_WATER_ON_LOAD) {
    try {
      showFuzhouWater(map.value);
    } catch (error) {
      console.warn("[fuzhouWater] 水面创建失败（可继续排查，不影响地图）", error);
    }
  }
  //关闭报错信息
  map.value.cesiumWidget.showRenderLoopErrors = false;
  map.value.scene.rethrowRenderErrors = false;
  // 显示帧率
  map.value.scene.debugShowFramesPerSecond = true;

  map.value.scene.skyBox.show = false;//关闭天空盒,否则会显示天空颜色
  map.value.scene.backgroundColor = Cesium.Color.TRANSPARENT;
  map.value.scene.globe.baseColor = Cesium.Color.TRANSPARENT;
  map.value.scene.highDynamicRange = false;

  // light 灯光 + 阴影统一初始化（关闭太阳光、设固定平行光、配置阴影质量参数）。
  initShadow(map.value, {
    size: 4096,           // 阴影贴图分辨率
    softShadows: true,    // 柔和阴影（消锯齿）
    darkness: 0.75,        // 阴影深度
    maximumDistance: 1000,// 阴影覆盖距离（米）
    normalOffset: true,   // 法线偏移
    direction: { x: 1, y: -1, z: 0.05 }, // 光源方向（平行光照射方向）
    color: "#F7F7F7",     // 光源颜色
    intensity: 8,       // 光照强度
  });
  // 阴影跟随相机：根据相机高度动态缩小/扩大覆盖范围，近景更精细、远景全覆盖。
  enableShadowFollowCamera(map.value);



  //延迟一帧加载
  requestAnimationFrame(async () => {
    // 组件可能在下一帧之前就卸载了，这里先确认 viewer 还在。
    if (!map.value || (map.value as Cesium.Viewer).isDestroyed()) return;
    const baseFlag = import.meta.env.DEV

    try {
      if (USE_GLOBAL_BASEMAP) {
        try {
          // 官方全球影像 + 全球地形（Cesium ion）。
          const [globalImagery, globalTerrain] = await Promise.all([
            createGlobalImageryProvider(),
            createGlobalTerrainProvider()
          ]);

          if (!map.value || (map.value as Cesium.Viewer).isDestroyed()) return;

          imageryProviderRef = globalImagery;
          imageryLayerRef = map.value.imageryLayers.addImageryProvider(globalImagery);
          activeImageryLayerRef = imageryLayerRef;
          defaultTerrainProvider = map.value.terrainProvider;
          map.value.terrainProvider = globalTerrain;

          // 全球模式不创建本地切换层，也不做园区压平：
          // 压平会把 globe.maximumScreenSpaceError 拉到 1，全球范围下瓦片请求会失控。
          return;
        } catch (error) {
          // ion 不可达（内网无外网 / token 无该资源权限）时回落到本地瓦片，避免地球空白。
          console.error("[cesium] Cesium ion 全球底图加载失败，回退本地瓦片与地形", error);
        }
      }

      if (baseFlag) {
        imageryProviderRef = localImageryProvider;
        imageryLayerRef = map.value.imageryLayers.addImageryProvider(imageryProviderRef);
        localImageryLayerRef = imageryLayerRef;
        defaultTerrainProvider = map.value.terrainProvider;
        map.value.terrainProvider = await Cesium.CesiumTerrainProvider.fromUrl(
          `http://192.168.30.142:3308/dem/`
        );

      } else {
        const provider = new Cesium.UrlTemplateImageryProvider({
          url:
            `map1/images/{z}/{x}/{reverseY}.png`,
          minimumLevel: 0,
          maximumLevel: 18
        });
        imageryProviderRef = provider;
        imageryLayerRef = map.value.imageryLayers.addImageryProvider(provider);
        defaultTerrainProvider = map.value.terrainProvider;
        map.value.terrainProvider = await Cesium.CesiumTerrainProvider.fromUrl(
          `/map1/dem`
        );
      }
    } catch (error) {
      // 地形/底图服务不可用时只记录日志，后续本地底图仍要继续创建，避免整屏空白。
      console.error("[cesium] 底图或地形初始化失败", error);
    }

    if (!map.value || (map.value as Cesium.Viewer).isDestroyed()) return;

    // 两个可切换的本地底图只创建一次，隐藏层会保留已下载的瓦片缓存。
    const localLayer = localImageryLayerRef ?? map.value.imageryLayers.addImageryProvider(localImageryProvider);
    const localLayer2 = localImageryLayerRef2 ?? map.value.imageryLayers.addImageryProvider(localImageryProvider2);
    localImageryLayerRef = localLayer;
    localImageryLayerRef2 = localLayer2;
    localLayer.show = baseFlag;
    localLayer2.show = false;
    activeImageryLayerRef = baseFlag ? localLayer : imageryLayerRef;

    // const lineList1 = [
    //   {
    //     lat: 30.70832864525937, lng: 104.09760591497216
    //   },
    //   {
    //     lat: 30.681787140046538, lng: 104.09770317580578
    //   },
    //   {
    //     lat: 30.681832070722432, lng: 104.14760063465629
    //   },
    //   { lat: 30.70843249226268, lng: 104.14753234137227 }
    // ];

    // try {
    //   await useTerrainFlatten(map.value, map.value.terrainProvider, lineList1, 465);
    // } catch (error) {
    //   // 压平失败只影响局部地形，不能让它中断后续初始化。
    //   console.error("[cesium] 地形压平失败", error);
    // }

    // const lineList2 = [
    //   {
    //     lat:26.03406058316424, lng: 119.33720190102349
    //   },
    //   {
    //     lat: 25.979983390041284, lng: 119.31763993313955
    //   },
    //   {
    //     lat:
    //       25.948239388643117, lng: 119.43160827944129
    //   },
    //   {
    //     lat: 26.008413261500632, lng: 119.42363582908052
    //   },
    // ];

    // await useTerrainFlatten(map.value, map.value.terrainProvider, lineList2, 15);
    // 等本地 terrainProvider 完成切换后再采样绿化高度，避免采到默认椭球面。
    // await addGreenery(map.value);  // 草地
  });
  // 仅显示四川范围内影像，隐藏边界外多余瓦片。
  // 全球底图模式下必须放开，否则地球只剩四川一块。
  // if (!USE_GLOBAL_BASEMAP) {
  //   map.value.scene.globe.cartographicLimitRectangle = SICHUAN_BOUNDS;
  // }
  const viewer = map.value as Cesium.Viewer;
  // removeScaleScreenWheelFix?.();
  // removeScaleScreenWheelFix = installScaleScreenWheelFix(viewer);
  // maxAliasedLineWidth = Number((viewer.scene as any).maximumAliasedLineWidth ?? 1);

  // 近似按高德层级换算的相机高度（米），用于限制缩放范围。
  // 全球模式需要拉到能看全地球的高度，否则最远只能到 190km。
  // const GAODE_LEVEL6_CAMERA_HEIGHT = 5;
  // const MAX_ZOOM_OUT_CAMERA_HEIGHT = USE_GLOBAL_BASEMAP ? 20_000_000 : 190000;
  // viewer.scene.screenSpaceCameraController.minimumZoomDistance =
  //   GAODE_LEVEL6_CAMERA_HEIGHT;
  // viewer.scene.screenSpaceCameraController.maximumZoomDistance =
  //   MAX_ZOOM_OUT_CAMERA_HEIGHT;

  // const controller1 = map.value?.scene.screenSpaceCameraController;

  // controller1.enableInputs = true;
  // controller1.enableRotate = true;
  // controller1.enableTilt = true;
  // controller1.enableZoom = true;
  // controller1.enableLook = true;

  // // 禁止仰视：Cesium 的 maximumTiltAngle 表示“相对正俯视(nadir)允许偏离的最大角度”，
  // // PI/2 = 允许从正俯视一直自由拖到水平视角(平视)，但不能再往上抬头看天。
  // // 注意：不存在 minimumTiltAngle 这个属性，之前误设为 0 会把视角锁死在正俯视。
  // controller1.maximumTiltAngle = Cesium.Math.PI_OVER_TWO;

  // // maximumTiltAngle 只约束 rotate3D/tilt3D 路径；相机贴近地面时 Cesium 会切到不受此约束的
  // // look3D 自由视角（长按左键/右键都可能触发），导致仍可以抬头把天空拽下来，这里再兜底限制一次。
  // removeCameraPitchGuard?.();
  // removeCameraPitchGuard = viewer.scene.preRender.addEventListener(() => {
  //   const cam = viewer.camera;
  //   // 留一点容差：刚好等于 0 时不必每帧重复 setView，减少和相机控制器抢帧。
  //   if (cam.pitch > 1e-4) {
  //     cam.setView({ orientation: { heading: cam.heading, pitch: 0, roll: cam.roll } });
  //   }
  // });



  viewer.scene.globe.tileCacheSize = 300;
  // viewer.scene.globe.maximumScreenSpaceError = 5
  // 启用深度检测
  map.value.scene.globe.depthTestAgainstTerrain = true;
  // viewer.scene.globe.show = false;

  cesiumClickManager.init(map.value);
  if (mapFlag.value) {
    //特定页面才开启
    buildingLayerVideoHover.init(viewer);
  }



  //更改鼠标按键
  const controller = viewer.scene.screenSpaceCameraController;
  controller.rotateEventTypes = [];
  controller.tiltEventTypes = [];
  controller.zoomEventTypes = [];
  controller.translateEventTypes = [];

  controller.tiltEventTypes = [Cesium.CameraEventType.LEFT_DRAG];
  controller.rotateEventTypes = [Cesium.CameraEventType.RIGHT_DRAG];
  controller.translateEventTypes = [Cesium.CameraEventType.RIGHT_DRAG];
  controller.zoomEventTypes = [
    Cesium.CameraEventType.WHEEL,       // 鼠标滚轮缩放
    Cesium.CameraEventType.MIDDLE_DRAG  // 鼠标中键拖拽缩放
  ];
  // 允许相机贴近地形/模型表面看细节：默认 minimumZoomDistance = 1 米，
  // 这里调小到 0.5 米，保留碰撞检测（enableCollisionDetection 默认 true），
  // 相机能贴到地面但不会穿入地下。
  controller.minimumZoomDistance = 0.5;
  // 右键拖拽时浏览器默认会弹出右键菜单，弹出瞬间会抢走焦点、打断拖拽，这里直接禁用
  viewer.canvas.oncontextmenu = (event: MouseEvent) => {
    event.preventDefault();
    return false;
  };
  // 拖拽经过页面文字时浏览器可能触发选中效果导致丢焦点，禁用画布上的文本选中
  (viewer.canvas.style as any).userSelect = "none";




  // cesiumClickManager.onPick((picked) => {
  //   // 正在选择导航点时，不触发原有建筑点击。
  //   if (navigationPickMode.value) return;


  // });
  cesiumClickManager.onPick((picked, event, viewer, position) => {
    // 导航点选模式下，只取地图坐标，不关心 picked 的建筑/实体结果。
    // if (!navigationPickMode.value) return;

    if (navigationPickMode.value) {

      const point = getNavigationPickPoint(viewer, position);
      if (!point) {
        ElMessage.warning("没有获取到地图点位");
        return;
      }

      const mode = navigationPickMode.value;
      // 先退出点选模式，再写点位，防止后续 Message 或渲染触发重复处理。
      navigationPickMode.value = null;
      applySichuanNavigationPoint(mode, point);


    } else {
      const cameraHeight = viewer.camera.positionCartographic.height;



      //单次点击
      if (!picked || !picked.id) return; //|| cameraHeight < 1500

      const build = buildList.value.find(i => i.id == picked.id); //&& i.modalShow
      if (build) {

        if (cameraHeight < 1500) {
          // console.log('点击动车段',build)
          emit('cesiumMapLabel', build)
        } else {
          zoomToEntityByLevel(build);
        }



      }

    }

  });
  cesiumClickManager.onDoublePick(
    (picked, event, viewer, position) => {

      //双击
      if (viewer.isDestroyed()) return;
      const cameraHeight = viewer.camera.positionCartographic.height;
      const pickedPrimitive = picked?.primitive;
      // 命中 3D Tiles 时 primitive 可能是 tileset，也可能是要素（要素上挂着 tileset）。
      const tileset = pickedPrimitive instanceof Cesium.Cesium3DTileset
        ? pickedPrimitive
        : (pickedPrimitive as { tileset?: Cesium.Cesium3DTileset } | undefined)?.tileset;

      if (tileset instanceof Cesium.Cesium3DTileset && cameraHeight < 1800) {
        // _basePath 是 Cesium 私有字段，升级后可能消失，取不到就跳过。
        const basePath = (tileset as unknown as { _basePath?: string })._basePath;
        if (typeof basePath === "string" && basePath) {
          clickModelInfo(basePath);
        }
      }

    }
  );


  map.value.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(104.1155437, 28.781879, 100000),
    orientation: {
      heading: Cesium.Math.toRadians(0.0),
      pitch: Cesium.Math.toRadians(-25.0),
      roll: 0
    }
  })
  // 飞到项目后再开启限制
  // setBoundsEnabled(true);

  nextTick(async () => {
    try {
      // drawRailRoute(map.value as Cesium.Viewer, lineList1);
      addMark();
      //  enableCameraBoundsLock(map.value)


      // 相机放大到指定高度以下时显示 beforeModalShow 为 true 的标注，缩小回去则隐藏
      // removeBeforeLabelListener?.();

      // removeBeforeLabelListener = map.value.scene.postRender.addEventListener(() => {
      //   const cameraHeight = map.value.camera.positionCartographic.height;
      //   // 显示与隐藏之间留一点回差，避免在阈值附近来回缩放时标签闪烁
      //   if (!beforeLabelsVisible && cameraHeight < BEFORE_LABEL_SHOW_CAMERA_HEIGHT) {
      //     beforeLabelsVisible = true;
      //     setBeforeModalLabelsVisible(true);
      //   } else if (beforeLabelsVisible && cameraHeight > BEFORE_LABEL_SHOW_CAMERA_HEIGHT + 200) {
      //     beforeLabelsVisible = false;
      //     setBeforeModalLabelsVisible(false);
      //   }
      // });

      // createZhoujieLabel(map.value)

      // queryzhoujiePoint() //周界
      // querydevicesPoint()   //设备点位

      // addDaozhaDevice(map.value) // 道闸点位
      // enableCameraBoundsLock(map.value)
      // showBuilding();
      // showMapModels();
      // const buildingManager = new PrimitiveBuildingManager(viewer);
      // buildingManager.addBuildings(primitiesList);

      // 定位到福州南站时，绘制该区域的动态河流水面

      // showFuzhouRiverWater();

    } catch { }

    if (initialRouteTimer !== null) {
      clearTimeout(initialRouteTimer);
    }
    initialRouteTimer = window.setTimeout(() => {
      initialRouteTimer = null;
      // 定时器触发时地图可能已卸载，这里再确认一次。
      if (!map.value || (map.value as Cesium.Viewer).isDestroyed()) return;
      // addRailwayRoute()
      // CarModel(map.value)

    }, 3000);
  })

  // 四川路线图和铁路路线由面板按钮手动添加，避免初始化时重复加载。
  // map.value.scene.postRender.addEventListener(updateTilesetByCamera);
  //  await addForestTrees(viewer);
  // await loadTreesNormal(viewer);   // 渲染树.  
  const throttledCheck = throttle(checkCameraHeight, 300);
  removeCamerListener = viewer.camera.changed.addEventListener(throttledCheck);
  // 表示相机位置或视角变化超过 1% 时才愿意触发事件
  // viewer.camera.percentageChanged = 0.01;


};


const queryzhoujiePoint = () => {
  addGreenPerimeterWall(map.value) //周界
}
const querydevicesPoint = () => {
  addDevicePoint(map.value)   //设备点位
}

const addGpslinePoint = (pointlist: any) => {
  // 内部要先采样地形高度再画线，是异步的；这里兜住异常，避免未处理的 Promise
  drawInspectorTrack(map.value, pointlist).catch((error) => {
    console.error("[cesium] 巡检轨迹绘制失败", error);
  });
}
const removeInspectorTrack = () => {
  clearInspectorTrack(map.value);
}
const clearDevicePointPopup = () => {
  //清空设备气泡
  removeEmergencyPopup(map.value)
}


const zhoujieFlyToBoundary = (type: number, data: any) => {
  // console.log('cesium飞行', data)
  if (type == 1) { //周界
    flyToZhoujie(map.value, data.zone || data.unid || '1')
  } else if (type == 2) { //巡检
    flyToPatrolPoint(map.value, data)
  } else if (type == 3) { //设备
    flyToDevice(map.value, data.unid)
  } else if (type == 4) { //道闸
    flyTodzDevice(map.value, data)

  }

}

const flyToBoundary = (
  lng: number,
  lat: number,
  groundHeight = 456
) => {
  const viewer = map.value;
  if (!viewer) return;

  // 周界上真正需要对准的目标点
  const target = Cesium.Cartesian3.fromDegrees(
    lng,
    lat,
    groundHeight
  );

  // 相机观察参数
  const heading = Cesium.Math.toRadians(0);
  const pitch = Cesium.Math.toRadians(-50);
  const range = 800;

  // 计算相机相对于目标点的局部 ENU 偏移
  const horizontal = range * Math.cos(Math.abs(pitch));
  const vertical = range * Math.sin(Math.abs(pitch));

  const localOffset = new Cesium.Cartesian3(
    -horizontal * Math.sin(heading),
    -horizontal * Math.cos(heading),
    vertical
  );

  // 将局部坐标转换为地球固定坐标
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(target);

  const destination = Cesium.Matrix4.multiplyByPoint(
    enu,
    localOffset,
    new Cesium.Cartesian3()
  );

  viewer.camera.flyTo({
    duration: 1.5,
    destination,
    orientation: {
      heading,
      pitch,
      roll: 0
    },
    easingFunction: Cesium.EasingFunction.QUADRATIC_IN_OUT
  });
}
onMounted(() => {
  mapInit();
})

const emit = defineEmits(["changeMap", "cesiumMapLabel"]);
// const updateTilesetByCamera = () => {
//   const height =
//     map.value.camera.positionCartographic.height;
//   // if (height > 60000) {
//   //   buildingPrimitives.forEach(t => {
//   //     t.show = false;
//   //   });
//   //   return;
//   // }

//   if (height > 30000) {

//     buildingPrimitives.forEach(t => {
//       t.show = false;
//     });

//     return;
//   }
//   enableTilesetsSmooth()
// };

onBeforeUnmount(() => {
  mapDestroy();
  cesiumClickManager.destroy();
  try {
    if (removeCamerListener) {
      removeCamerListener(); // 执行 Cesium 返回的销毁函数
      removeCamerListener = null;
    }
  } catch (error) {

  }

});

let camerFlag = ref<boolean>(true)
// 记录前一帧的相机 pitch，用于检测向上仰视并拦截
let previousPitch = 0;

// ========== 相机视角限制函数 ==========
// 限制相机只能平视或向下看，不能向上仰视看到天空
const clampCameraPitch = () => {
  if (!map.value?.camera) return;

  const camera = map.value.camera;

  // Cesium pitch 范围：-π (90°俯视) 到 π (90°仰视)
  // 0 = 平视
  // 正值 = 仰视（禁止）
  // 负值 = 俯视（允许，但可限制范围）

  const MAX_PITCH = 0; // 最高不能超过平视（0）
  const MIN_PITCH = Cesium.Math.toRadians(-90); // 最多向下看90°

  // 严格限制：pitch 必须在 [MIN_PITCH, MAX_PITCH] 范围内
  if (camera.pitch > MAX_PITCH) {
    // 禁止仰视，强制设为平视
    camera.pitch = MAX_PITCH;
  } else if (camera.pitch < MIN_PITCH) {
    // 限制过度俯视，设为最大俯视角
    camera.pitch = MIN_PITCH;
  }

  // 更新前一帧的 pitch 值
  previousPitch = camera.pitch;
};
let beforeLabelsVisible = false;
const checkCameraHeight = () => {

  try {
    const camera = map.value?.camera;
    if (!camera) return;

    const cartographic = camera.positionCartographic;
    if (!cartographic) return;
    const cameraHeight = cartographic.height;

    // 限制相机视角：最多平视，不能仰望
    // clampCameraPitch();  
    if (!beforeLabelsVisible && cameraHeight < BEFORE_LABEL_SHOW_CAMERA_HEIGHT) {
      beforeLabelsVisible = true;
      setBeforeModalLabelsVisible(true);
    } else if (beforeLabelsVisible && cameraHeight > BEFORE_LABEL_SHOW_CAMERA_HEIGHT + 200) {
      beforeLabelsVisible = false;
      setBeforeModalLabelsVisible(false);
    }

    if (cameraHeight < 8000 && camerFlag.value) {
      showBuilding()

    }
    if (buildingPrimitives.length > 0 && cameraHeight < 2000 && buildFlag.value) {
      updateScreenSpaceError(8)
    }
    if (buildingPrimitives.length > 0 && cameraHeight > 10000 && buildFlag.value) {
      updateScreenSpaceError(128);
      //
    }
  } catch (error) {

  }
};
let currentScreenSpaceError = -1;

const updateScreenSpaceError = (value: number) => {
  if (currentScreenSpaceError === value) return;

  currentScreenSpaceError = value;
  showBuildSpace(value);
};
const showBuildSpace = debounce((spaceNum: number) => {
  buildingPrimitives.forEach(t => {
    if (t) {
      t.maximumScreenSpaceError = spaceNum || 128
    }
  });

}, 300)


const removeRailTrainDemo = () => {

  if (fireEffectInstance) {
    fireEffectInstance.destroy();
    fireEffectInstance = null;
  }

  //删除上面应急救援
  if (!map.value) return;
  railTrainDemoCont.value = null;
  clearRailTrainDemo(map.value);
};
const startRailTrainDemo = async (routePoints?: SichuanNavigationPoint[]) => {
  if (!map.value) return;
  // routePoints 传给 TrainDemo 后，会复用应急救援车辆动画和道路绘制样式。
  railTrainDemoCont.value = await addRailTrainDemo(map.value, { routePoints });
}
const getGroundHeight = async (
  viewer: Cesium.Viewer,
  point: SichuanNavigationPoint,
) => {
  // 先取当前 globe 高度作为兜底，地形采样失败时仍能让火焰靠近地面。
  const fallbackHeight = viewer.scene.globe.getHeight(
    Cesium.Cartographic.fromDegrees(point.lng, point.lat),
  );

  try {
    if (viewer.terrainProvider) {
      // 有真实地形时用最高精度采样，避免火焰在山地场景悬空或埋地。
      const [sampledPoint] = await Cesium.sampleTerrainMostDetailed(
        viewer.terrainProvider,
        [Cesium.Cartographic.fromDegrees(point.lng, point.lat)],
      );

      if (Number.isFinite(sampledPoint?.height)) {
        return sampledPoint.height;
      }
    }
  } catch (error) {
    // 地形采样失败时使用当前 globe 高度，避免火焰落到椭球 0 米。
  }

  return Number.isFinite(fallbackHeight) ? fallbackHeight : 0;
};
const addEmergencyFireEffect = async (point: SichuanNavigationPoint) => {
  if (!map.value) return;

  if (riceentity) {
    map.value.entities.remove(riceentity);
    riceentity = null;
  }

  riceentity = map.value.entities.add({
    position: Cesium.Cartesian3.fromDegrees(
      point.lng,
      point.lat,
      466 // 高度，可根据实际地形调整
    ),
    point: {
      pixelSize: 15,
      color: Cesium.Color.RED,
      outlineColor: Cesium.Color.RED,
      outlineWidth: 0,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });

  // // 终点火焰只保留一个，重新生成路线时先销毁旧实例。
  if (fireEffectInstance) {
    fireEffectInstance.destroy();
    fireEffectInstance = null;
  }

  const groundHeight = await getGroundHeight(map.value, point);

  fireEffectInstance = new FireWithWaveEffect(map.value, {
    lng: point.lng,
    lat: point.lat,
    height: groundHeight + 1.5,
    waveRadius: 100,
    fireImage: `${globelvar.projectUrl}/fire.png`,
  });
}
const showEmergencyMarkers = () => {
  if (!map.value) return;
  addEmergencyMarkers(map.value);
}
const hideEmergencyMarkers = () => {
  if (!map.value) return;
  clearEmergencyMarkers(map.value);

}
const lockRailTrainDemoCamera = () => {
  railTrainDemoCont.value?.lockCamera();
}
const unlockRailTrainDemoCamera = () => {
  railTrainDemoCont.value?.unlockCamera();
}
const addSichuanRoute = async () => {
  if (!map.value) return;
  const actionToken = ++sichuanRouteActionToken;
  const controller = await addSichuanRouteMap(map.value);
  if (actionToken === sichuanRouteActionToken) {
    sichuanRouteCont.value = controller;
  }
}
const removeSichuanRoute = () => {
  if (!map.value) return;
  sichuanRouteActionToken++;
  sichuanRouteCont.value = null;
  clearSichuanRouteMap(map.value);
}
const startEmergencyNavigation = async () => {
  if (!map.value) return;
  ElMessage.warning("正在生成中！");
  // addEmergencyRoad(map.value) //道路写数据
  // changeEmergenStatus(map.value, true, globelvar.projectName) //关闭之前打开的弹窗

  emergencyRoute(map.value)

}
const removeSichuanNavigation = () => {
  if (!map.value) return;
  clearActiveRescueRoutes()
}
const addRailwayRoute = async () => {
  if (!map.value) return;
  const actionToken = ++railwayRoutesActionToken;
  const controller = await addRailwayRoutes(map.value);
  if (actionToken === railwayRoutesActionToken) {
    railwayRoutesCont.value = controller;
  }
}
const removeRailwayRoute = () => {
  if (!map.value) return;
  railwayRoutesActionToken++;
  railwayRoutesCont.value = null;
  clearRailwayRoutes(map.value);
}

const loadBuildingTilesetItem = async (data: any, viewer: Cesium.Viewer) => {
  const candidateUrls = [String(data.url)];
  if (data.id === CD_DONGCHE_ID && /\/dongche\/tileset\.json(?:$|\?)/.test(String(data.url))) {
    // 当前资源目录和 192.168.30.142 服务都只有 dongche2；保留用户给的 dongche 为首选，缺失时兼容回退。
    candidateUrls.push(String(data.url).replace('/dongche/tileset.json', '/dongche2/tileset.json'));
  }

  let lastError: unknown;
  for (const url of candidateUrls) {
    try {
      const tileset = await loadTilesetWithTransform({
        url,
        id: data.id,
        lng: data.lng,
        lat: data.lat,
        height: data.height ?? 480,
        heading: data.heading ?? -35,
        scale: data.scale ?? 1,
        offsetX: data.offsetX,
        offsetY: data.offsetY,
        offsetZ: data.offsetZ,
      }, viewer);
      if (tileset && data.id === CD_DONGCHE_ID) cdDongcheResolvedUrl = url;
      return tileset;
    } catch (error) {
      lastError = error;
      console.warn(`[cesium] 模型地址加载失败，尝试下一个地址：${url}`, error);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`模型加载失败：${data.id}`);
}

const showBuilding = async () => {
  camerFlag.value = true
  if (!map.value) return;
  // 选择“段本部”时如果相机事件已经触发加载，必须等待同一个 Promise，不能直接返回空结果。
  if (buildingLoadPromise) {
    await buildingLoadPromise;
    return;
  }
  if (buildFlag.value) return;
  // 刚失败过就先冷却，避免相机事件把同一个坏地址刷爆。
  if (buildFailedAt && Date.now() - buildFailedAt < BUILD_RETRY_COOLDOWN) return;
  buildingLoadPromise = (async () => {
    buildFlag.value = true

    modelTransformGizmo?.destroy();
    modelTransformGizmo = null;
    modelEditorState.selected = false;

    // 只清数组不销毁，旧 tileset 仍挂在场景里占显存（每次都叠加几百 MB）。
    // 必须先移出图元集合再 destroy，否则会残留 GPU 资源。
    buildingPrimitives.forEach((tileset) => {
      try {
        map.value?.scene.primitives.remove(tileset);
        tileset.destroy?.();
      } catch (error) {
        console.warn("[cesium] 建筑模型释放失败", error);
      }
    });
    buildingPrimitives.length = 0;
    buildingPrimitiveById.clear();

    try {
      for (const data of buildList.value) {
        try {
          if (!data?.modalShow || !data.url) continue;
          const tileset = await loadBuildingTilesetItem(data, map.value);

          if (tileset) {
            buildingPrimitives.push(tileset);
            buildingPrimitiveById.set(data.id, tileset);
          }
        } catch (error) {
          // 单栋建筑失败不影响其余建筑，原来一抛异常整层都不再加载。
          console.error(`[cesium] 建筑模型加载失败：${data?.id}`, error);
        }
      }
    } finally {
      // 一栋都没加载成功时允许下次重新触发；部分成功则保留已加载结果，避免重复叠加。
      if (buildingPrimitives.length === 0) {
        buildFlag.value = false;
        buildFailedAt = Date.now();
      } else {
        buildFailedAt = 0;
      }
      // 建筑加载完成后，给建筑 tileset 应用阴影（投射 + 接收）。
      if (map.value) applyBuildingShadows(map.value, buildingPrimitives, true);
    }
  })();

  try {
    await buildingLoadPromise;
  } finally {
    buildingLoadPromise = null;
  }

};

const clearMapModels = () => {
  if (!map.value) return;

  modelLoadToken++;
  modelPrimitives.forEach((primitive) => {
    map.value.scene.primitives.remove(primitive);
  });
  modelPrimitives.length = 0;
};

// ==================== 福州南站动态水面（河流） ====================
/**
 * 在福州南站区域绘制一段动态河流水面。
 * 坐标是围绕福州南站（约 119.376, 25.978）的一段默认河道多边形，
 * 请按实际河流走向调整 positions 里的经纬度点。
 */
const showFuzhouRiverWater = () => {
  if (!map.value || map.value.isDestroyed()) return;
  // 已创建则不重复
  if (fuzhouRiverWater) return;

  const viewer = map.value as Cesium.Viewer;
  // 默认河道走向（示意，可替换为真实河流坐标）
  const riverPositions = [
    {
      lng: 119.34554618258343, lat:
        25.98135220334738
    },
    {
      lng:
        119.34533197274267, lat:

        25.974302306005242
    },
    { lng: 119.35572973999923, lat: 25.97295336480759 },
    {
      lng:
        119.36684151497845, lat: 25.96850641012145
    },
    {
      lng:
        119.37619236961125, lat: 25.96495860303196
    },

    {
      lng:

        119.3742448385955, lat: 25.973642852478594
    },
    {
      lng:
        119.36462495643109, lat: 25.976927852242962
    },
    {
      lng:

        119.35544076406678, lat: 25.97951506371692
    },

  ];

  fuzhouRiverWater = drawDynamicWater(viewer, {
    positions: riverPositions,
    deepColor: "rgba(22, 122, 198, 0.72)",
    shallowColor: "rgba(140, 210, 255, 0.9)",
    flowSpeed: 1.0,
    waveFrequency: 4.0,
    waveAmplitude: 0.15,
    alpha: 0.75,
  });
};

// 清除福州南站水面
const clearFuzhouRiverWater = () => {
  if (fuzhouRiverWater) {
    fuzhouRiverWater.destroy();
    fuzhouRiverWater = null;
  }
};

// const showMapModels = async () => {
//   if (!map.value) return;

//   const viewer = map.value as Cesium.Viewer;
//   clearMapModels();
//   const currentToken = modelLoadToken;

//   await Promise.all(modelList.map(async (data) => {
//     const position = Cesium.Cartesian3.fromDegrees(
//       data.lng,
//       data.lat,
//       data.height
//     );
//     const modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(
//       position,
//       new Cesium.HeadingPitchRoll(
//         Cesium.Math.toRadians(data.heading),
//         Cesium.Math.toRadians(data.pitch),
//         Cesium.Math.toRadians(data.roll)
//       )
//     );

//     try {
//       const model = await Cesium.Model.fromGltfAsync({
//         url: data.uri,
//         id: {
//           id: data.id,
//           name: data.name,
//         },
//         modelMatrix,
//         scale: data.scale,
//         minimumPixelSize: data.minimumPixelSize,
//         maximumScale: data.maximumScale,
//         imageBasedLighting: new Cesium.ImageBasedLighting({
//           imageBasedLightingFactor: new Cesium.Cartesian2(0.6, 0.6),
//         }),
//       });

//       if (
//         currentToken !== modelLoadToken ||
//         map.value !== viewer ||
//         viewer.isDestroyed()
//       ) {
//         model.destroy();
//         return;
//       }

//       viewer.scene.primitives.add(model);
//       modelPrimitives.push(model);
//     } catch (error) {
//       console.error("Failed to load map model", data, error);
//     }
//   }));

//   if (map.value === viewer && !viewer.isDestroyed()) {
//     viewer.scene.requestRender();
//   }
// };


const startModelLazyLoad = (data: any) => {
  const viewer = map.value;
  if (!viewer) return;

  const removeListener = viewer.scene.postRender.addEventListener(() => {
    if (!isFlying || modelLoaded) return;

    const cameraHeight = viewer.camera.positionCartographic.height;

    // 👇 条件1：高度低于某个值（进入“接近地面”阶段）
    if (cameraHeight < 1500) {
      modelLoaded = true;
      viewer.scene.preloadFlightDestinations = true;
      removeListener(); // ❗停止监听，避免重复触发
    }
  });
};

//点击模型跳转
const clickModelInfo = (id: string) => {
  // if ((id.includes('shouan') && fefaultDomainUnid.value == '91740191811d42e7b48618356a25a910') ||
  //   (id.includes('shouan') && fefaultDomainUnid.value == '6e19e7ae6c254034bf491aa078015513') ||
  //   (id.includes('pujiang') && fefaultDomainUnid.value == '40467c0c3b2048a993965aa22b01b9bd') ||
  //   (id.includes('pujiang') && fefaultDomainUnid.value == '2489746dee8f4ad3b30681d44cb62ebb')
  // ) {
  if (id.includes('pujiang')) {
    emit('changeMap', '蒲江站')
  } else if (id.includes('shouan')) {
    emit('changeMap', '寿安站')
  }

  // }
}

const buildShowSpace = () => {
  buildingPrimitives.forEach(t => {
    t.maximumScreenSpaceError = 8
  });
}


let isFlying = false;
let modelLoaded = false;


// 按当前层级的一半距离进行放大，优先按实体位置飞行
const zoomToEntityByLevel = (obj: any) => {

  // if ((obj.id == 'shou-an' && fefaultDomainUnid.value == '91740191811d42e7b48618356a25a910') ||
  //   (obj.id == 'shou-an' && fefaultDomainUnid.value == '6e19e7ae6c254034bf491aa078015513') ||
  //   (obj.id == 'pu-jiang' && fefaultDomainUnid.value == '40467c0c3b2048a993965aa22b01b9bd') ||
  //   (obj.id == 'pu-jiang' && fefaultDomainUnid.value == '2489746dee8f4ad3b30681d44cb62ebb')
  // ) {

  camerFlag.value = false
  // startModelLazyLoad(obj)
  isFlying = true;
  // modelLoaded = false;
  // if (obj.id == 'shou-an') {

  //   // const destination = Cesium.Cartesian3.fromDegrees(
  //   //   obj.lng,
  //   //   obj.lat,
  //   //   obj.height
  //   // );
  //   // flyToModelWithClouds(map.value, destination).then(() => {
  //   //   showBuilding()
  //   // })
  //   //   .catch((error) => {
  //   //     showBuilding()
  //   //   })

  //   let height = map.value.camera.positionCartographic.height
  //   const start =
  //     Cesium.Cartesian3.fromDegrees(
  //       obj.lng,
  //       obj.lat,
  //       height
  //     );

  //   const end =
  //     Cesium.Cartesian3.fromDegrees(
  //       obj.lng,
  //       obj.lat - 0.003,
  //       obj.height + 80
  //     );

  //   // 建筑真实位置
  //   const lookAt =
  //     Cesium.Cartesian3.fromDegrees(
  //       obj.lng,
  //       obj.lat + 0.002,
  //       obj.height
  //     );

  //   flyDiveCinematic({
  //     viewer: map.value,
  //     start,
  //     end,
  //     lookAt,
  //     duration: 3,
  //   }).then(() => {
  //     showBuilding()

  //   })
  //     .catch((error) => {
  //       showBuilding()
  //     })
  // }

  if (obj.id == 'cd-dongche') {

    let height = map.value.camera.positionCartographic.height
    const start =
      Cesium.Cartesian3.fromDegrees(
        obj.lng + 0.01,
        obj.lat,
        height
      );

    const end =
      Cesium.Cartesian3.fromDegrees(
        obj.lng + 0.01,
        obj.lat - 0.003,
        obj.height + 280
      );

    // 建筑真实位置
    const lookAt =
      Cesium.Cartesian3.fromDegrees(
        obj.lng + 0.01,
        obj.lat + 0.005,
        obj.height
      );
    flyDiveCinematic({
      viewer: map.value,
      start,
      end,
      lookAt,
      duration: 3,
      // startPitch:
      //   Cesium.Math.toRadians(-88),
      // endPitch:
      //   Cesium.Math.toRadians(-12)
    }).then(() => {
      showBuilding()

    })
      .catch((error) => {
        showBuilding()
      })


  }



  currentMark.value = obj
};


const addMark = async () => {
  createMapLabel(
    map.value,
    buildList.value,
    (build) => {
      if (build?.domainUnid) {
        console.log('接收到标签点击事件：', build);
        emit('changeMap', { id: build?.domainUnid })
      }

    }
  );
};
const backHomeView = async () => {
  safeFlyTo(map.value, {
    destination: Cesium.Cartesian3.fromDegrees(
      104.1155437,
      28.781879,
      100000
    ),
    orientation: {
      heading: Cesium.Math.toRadians(0.0),
      pitch: Cesium.Math.toRadians(-25.0),
      roll: 0.0,
    },
    duration: 3,
  });


  CarDestroy()
}
// const closeMapLayout = () => {
//   changeMapImage(false)
// }

const mapDestroy = () => {
  // 先取消仍在等待地形/采样的河面任务，并移除已创建 Primitive。
  hideRiverWater();
  delete (window as any).__fuzhouWater;
  buildingLayerVideoHover.destroy();
  closeBuildingLayerVideoPopup();
  clearActiveRescueRoutes()
  // 清掉延迟任务，避免组件销毁后回调继续访问已销毁的 viewer。
  if (initialRouteTimer !== null) {
    clearTimeout(initialRouteTimer);
    initialRouteTimer = null;
  }
  if (perimeterStatusTimer !== null) {
    clearTimeout(perimeterStatusTimer);
    perimeterStatusTimer = null;
  }
  // removeScaleScreenWheelFix?.();
  // removeScaleScreenWheelFix = null;
  imagerySwitchToken++;
  removeImagerySwitchListener?.();
  removeImagerySwitchListener = null;
  removeBeforeLabelListener?.();
  removeBeforeLabelListener = null;
  modelTransformGizmo?.destroy();
  modelTransformGizmo = null;
  modelEditorState.selected = false;
  // 分层模型的模块级引用要一起释放，否则下次挂载会被“已加载”判断挡住。
  clearBuildingLayers();
  buildingPrimitives.length = 0;
  buildingPrimitiveById.clear();
  buildFlag.value = false;
  buildFailedAt = 0;
  // pujiangTreeManager?.destroy()
  // pujiangTreeManager = null
  if (map.value && cameraChangedListener) {
    map.value.camera.changed.removeEventListener(cameraChangedListener);
    cameraChangedListener = null;
  }
  removeCameraPitchGuard?.();
  removeCameraPitchGuard = null;
  clearCloudSkyBox();
  // 清理福州南站动态水面
  clearFuzhouRiverWater();
  clearDynamicWater(map.value);
  removedzDeviceLabel(map.value)
  removeDeviceLabel(map.value)
  if (fireEffectInstance) {
    fireEffectInstance.destroy();
    fireEffectInstance = null;
  }

  if (riceentity) {
    map.value.entities.remove(riceentity);
    riceentity = null;
  }
  railTrainDemoCont.value?.destroy();
  railTrainDemoCont.value = null;
  if (map.value) {
    clearMapModels();
    clearBoundsDebug(map.value);
    clearSichuanRouteMap(map.value);
    sichuanRouteCont.value = null;
    clearSichuanNavigation(map.value);
    clearRailwayRoutes(map.value);
    railwayRoutesCont.value = null;
    // clearForestTrees(map.value);
    destroyShadow(map.value);
    map.value.destroy();
    map.value = null;
  }
  try {
    doubleClickDest()
  } catch (error) {

  }
};

const trainLine = async () => {
  if (!map.value) return;
  trainCont.value = await trainActive(map.value)

}
const trainColseCamera = () => {
  // 未先执行“动车效果”时实例为空，直接调用会抛空指针。
  trainCont.value?.closeCamera()
}
const trainFollowCamera = () => {
  trainCont.value?.lookCamera()
}
// const loadedFloors: any = [];
const initlayerBuild = async () => {
  if (!map.value) return;
  if (buildingLayersLoadingPromise) {
    await buildingLayersLoadingPromise;
    return;
  }
  if (loadedFloors.length > 0) return;

  buildingLayersLoadingPromise = useBuildingLayers(map.value);
  try {
    await buildingLayersLoadingPromise;
  } finally {
    buildingLayersLoadingPromise = null;
  }
}

const getCdDongcheConfig = () => buildList.value.find((item) => item.id === CD_DONGCHE_ID);

const waitForBuildingPrimitive = (
  id: string,
  timeoutMs = 20_000,
): Promise<Cesium.Cesium3DTileset | undefined> => new Promise((resolve) => {
  const startedAt = performance.now();
  const check = () => {
    const tileset = buildingPrimitiveById.get(id);
    if (tileset && !tileset.isDestroyed()) {
      resolve(tileset);
      return;
    }
    if (!buildingLoadPromise || performance.now() - startedAt >= timeoutMs) {
      resolve(undefined);
      return;
    }
    window.setTimeout(check, 80);
  };
  check();
});

const ensureCdDongcheTileset = async () => {
  const existing = buildingPrimitiveById.get(CD_DONGCHE_ID);
  if (existing && !existing.isDestroyed()) return existing;
  if (buildingLoadPromise) {
    // cd-dongche 是列表第一项；一旦它完成就立即返回，不等待其他城市模型。
    const loadedByGroup = await waitForBuildingPrimitive(CD_DONGCHE_ID);
    if (loadedByGroup && !loadedByGroup.isDestroyed()) return loadedByGroup;
  }
  if (cdDongcheLoadPromise) return cdDongcheLoadPromise;

  const viewer = map.value as Cesium.Viewer | null;
  const config = getCdDongcheConfig();
  if (!viewer || viewer.isDestroyed() || !config?.url) return undefined;

  // “选择段本部”只等待这一份 tileset，不再被福州南站、沈阳站的顺序加载拖住。
  cdDongcheLoadPromise = (async () => {
    const tileset = await loadBuildingTilesetItem(config, viewer);
    if (!tileset) return undefined;
    buildingPrimitives.push(tileset);
    buildingPrimitiveById.set(CD_DONGCHE_ID, tileset);
    buildFlag.value = true;
    buildFailedAt = 0;
    applyBuildingShadows(viewer, [tileset], true);
    return tileset;
  })();

  try {
    return await cdDongcheLoadPromise;
  } finally {
    cdDongcheLoadPromise = null;
  }
}

const stopCdDongcheEditor = () => {
  modelTransformGizmo?.destroy();
  modelTransformGizmo = null;
  modelEditorState.selected = false;
}

const selectCdDongcheModel = async () => {
  const viewer = map.value as Cesium.Viewer | null;
  if (!viewer || viewer.isDestroyed()) {
    ElMessage.warning('地图尚未准备好，请稍后再试');
    return;
  }

  if (modelEditorState.loading) return;
  modelEditorState.loading = true;
  modelEditorState.status = '正在加载 cd-dongche 模型…';
  ElMessage.info('正在加载并定位段本部模型…');
  try {
    const tileset = await ensureCdDongcheTileset();
    const config = getCdDongcheConfig();
    if (!tileset || tileset.isDestroyed() || !config) {
      throw new Error('没有加载到 cd-dongche，请检查 tileset 地址');
    }

    stopCdDongcheEditor();
    Object.assign(modelEditorState, {
      selected: true,
      mode: 'translate' as ModelTransformMode,
      lng: config.lng,
      lat: config.lat,
      height: config.height ?? 0,
      heading: config.heading ?? 0,
      scale: config.scale ?? 1,
    });

    const initial: ModelTransformValues = {
      lng: config.lng,
      lat: config.lat,
      height: config.height ?? 0,
      heading: config.heading ?? 0,
      scale: config.scale ?? 1,
      pitch: config.pitch ?? 0,
      roll: config.roll ?? 0,
      offsetX: config.offsetX ?? 0,
      offsetY: config.offsetY ?? 0,
      offsetZ: config.offsetZ ?? 0,
    };
    modelTransformGizmo = createModelTransformGizmo(viewer, tileset, {
      mode: 'translate',
      initial,
      onChange: (values) => {
        Object.assign(config, {
          lng: values.lng,
          lat: values.lat,
          height: values.height,
          heading: values.heading,
          scale: values.scale,
        });
        Object.assign(modelEditorState, {
          lng: values.lng,
          lat: values.lat,
          height: values.height,
          heading: values.heading,
          scale: values.scale,
        });
      },
    });
    if (!modelTransformGizmo) {
      throw new Error('段本部模型控制器创建失败');
    }

    const usedFallback = /\/dongche2\/tileset\.json(?:$|\?)/.test(cdDongcheResolvedUrl);
    modelEditorState.status = usedFallback
      ? '已选中段本部，正在定位（dongche 路径缺失，已使用 dongche2 资源）…'
      : '已选中段本部，正在定位…';

    let flightTimeout: number | null = null;
    const radius = tileset.boundingSphere?.radius ?? 100;
    try {
      await Promise.race([
        viewer.flyTo(tileset, {
          duration: 1.2,
          offset: new Cesium.HeadingPitchRange(
            0,
            Cesium.Math.toRadians(-35),
            Cesium.Math.clamp(radius * 2.5, 250, 8_000),
          ),
        }),
        new Promise<boolean>((resolve) => {
          flightTimeout = window.setTimeout(() => resolve(false), 3_000);
        }),
      ]);
    } catch (error) {
      console.warn('[模型编辑] 定位段本部模型失败，控制器仍保持可用', error);
    } finally {
      if (flightTimeout !== null) window.clearTimeout(flightTimeout);
    }

    // 飞行会改变屏幕像素比例，结束后重算一次控制轴长度。
    modelTransformGizmo?.setMode(modelEditorState.mode);
    modelEditorState.status = usedFallback
      ? '已选中段本部（dongche 路径缺失，已使用 dongche2 资源）'
      : '已选中段本部，可移动、旋转和缩放';
    ElMessage.success('已选中段本部：可移动、旋转和缩放');
  } catch (error) {
    console.error('[模型编辑] 段本部选择失败', error);
    stopCdDongcheEditor();
    modelEditorState.status = error instanceof Error
      ? `选择失败：${error.message}`
      : '段本部模型选择失败';
    ElMessage.error(modelEditorState.status);
  } finally {
    // 任一步骤异常都必须解除按钮 loading，否则后续点击会被静默拦截。
    modelEditorState.loading = false;
  }
}

type ModelEditorAction = 'select' | 'translate' | 'rotate' | 'scale' | 'finish';

const handleModelEditorAction = async (action: ModelEditorAction) => {
  if (action === 'select') {
    await selectCdDongcheModel();
    return;
  }
  if (action === 'finish') {
    stopCdDongcheEditor();
    modelEditorState.status = '已结束段本部模型编辑';
    return;
  }
  modelEditorState.mode = action;
  modelTransformGizmo?.setMode(action);
}

const handleModelEditorPatch = (patch: Partial<ModelTransformValues>) => {
  const normalized: Partial<ModelTransformValues> = {};
  (['lng', 'lat', 'height', 'heading', 'scale'] as const).forEach((key) => {
    const value = patch[key];
    if (typeof value === 'number' && Number.isFinite(value)) normalized[key] = value;
  });
  if (typeof normalized.scale === 'number') {
    normalized.scale = Cesium.Math.clamp(normalized.scale, 0.01, 100);
  }
  Object.assign(modelEditorState, normalized);
  const config = getCdDongcheConfig();
  if (config) Object.assign(config, normalized);
  modelTransformGizmo?.update(normalized);
}


watch(() => rightViewid?.value, (news, olds) => {
  // console.log('监听右侧', news)
  // if (news == '0916fdc0ba5f44aab9298d6b203563dd') {
  //   changeMapImage(true)
  // } else {
  //   changeMapImage(false)
  // }
}, {
  deep: true,
  immediate: true
})

const closeMapLayout = (falg = false) => {
  changeMapImage(falg)
}



const changeMapImage = (type?: boolean) => {
  if (!map.value || !localImageryLayerRef || !localImageryLayerRef2) return;

  const nextLayer = type ? localImageryLayerRef2 : localImageryLayerRef;
  const previousLayer = activeImageryLayerRef;
  if (nextLayer === previousLayer) return;

  const viewer = map.value as Cesium.Viewer;
  const switchToken = ++imagerySwitchToken;
  removeImagerySwitchListener?.();

  // 新旧图层短暂重叠：新瓦片到达前仍由旧图层兜底，避免露出黑色地球。
  viewer.imageryLayers.raiseToTop(nextLayer);
  nextLayer.show = true;
  activeImageryLayerRef = nextLayer;

  removeImagerySwitchListener = viewer.scene.postRender.addEventListener(() => {
    if (switchToken !== imagerySwitchToken || viewer.isDestroyed()) return;
    if (!viewer.scene.globe.tilesLoaded) return;

    if (previousLayer) previousLayer.show = false;
    if (imageryLayerRef && imageryLayerRef !== nextLayer && imageryLayerRef !== previousLayer) {
      imageryLayerRef.show = false;
    }
    removeImagerySwitchListener?.();
    removeImagerySwitchListener = null;
    viewer.scene.requestRender();
  });

  if (imageryLayerRef && imageryLayerRef !== nextLayer && imageryLayerRef !== previousLayer) {
    imageryLayerRef.show = false;
  }
  viewer.scene.requestRender();
}

const addemergencyLine = () => {
  // 添加应急救援路线的逻辑
  showEmergencyMarkers();
}

const removeEmergencyLine = () => {
  destroyEmergencyRoad();
  // hideEmergencyMarkers()
  changeEmergenStatus(map.value, false, globelvar.projectName)
}

const addPatrolLine = async (data: any) => {
  if (!map.value) return;
  const list = await queryPatrolPoint(data)
  addPatrolMarkers(map.value, list)
}
const clearPatrolLine = () => {
  if (!map.value) return;
  clearPatrolMarkers(map.value)
}

defineExpose({
  backHomeView,
  stop,
  start,
  selectEmergencyRescueStartPoint: () => {
    if (isEmergencyManualMode.value) selectSichuanNavigationPoint("start");
  },
  selectEmergencyRescueEndPoint: () => {
    if (isEmergencyManualMode.value) selectSichuanNavigationPoint("end");
  },
  startEmergencyRescue: startEmergencyNavigation,
  lockEmergencyRescueCamera: lockRailTrainDemoCamera,
  unlockEmergencyRescueCamera: unlockRailTrainDemoCamera,
  clearEmergencyRescue: removeSichuanNavigation,
  showEmergencyMarkers,
  hideEmergencyMarkers,
  closeMapLayout,
  addPatrolLine,
  clearPatrolLine,
  zhoujieFlyToBoundary,
  queryzhoujiePoint, //周界
  querydevicesPoint,   //设备点位
  addGpslinePoint,   //gps巡检路线
  removeInspectorTrack,
  clearDevicePointPopup,
});

const changeCusiumActive = async (val: number | string, mapType?: boolean) => {
  // 面板里既有数字 1 也有字符串 "2"，统一转成字符串再匹配，避免数字/字符串混用导致分支不命中。
  switch (String(val)) {
    case "1":
      //返回首页视角
      backHomeView()
      break;
    case '2':
      //火车效果
      trainLine()
      break
    case '1-3':
      //分层
      animateFloors(loadedFloors, true, 20, 1500);
      break
    case '1-4':
      //合并
      animateFloors(loadedFloors, false, 20, 1500);
      break

    case '1-5':
      //记载模型
      initlayerBuild()
      break
    case '1-6':
      //切换图片
      changeMapImage(mapType)
      break
    //退出视角
    case '2-1':
      trainColseCamera()
      break
    case '2-2':
      // 跟随视角
      trainFollowCamera()
      break
    case '2-3':
      // 销毁：未先执行“动车效果”时实例为空，直接调用会抛空指针。
      trainCont.value?.destroy()
      trainCont.value = null
      break
    case '3-1':
      // 开启应急救援道路导航 
      await startEmergencyNavigation()

      break
    case '3-2':
      // 锁定视角
      lockRailTrainDemoCamera()
      break
    case '3-3':
      // 取消锁定
      // flyToDevice(map.value,"1ac4d43186bc11eea564000c29e7c475") //设备飞行 定位到该点位
      // removedzDeviceLabel(map.value)  清除道闸点位
      // removeDeviceLabel(map.value)  清除设备点位
      // unlockRailTrainDemoCamera()
      // flyTodzDevice(map.value, '124')



      updateGreenPerimeterWallStatus(map.value, [{
        zonename: "成都动车段防区10",
        isAlarm: true,
        zone: '10'
      },
      {
        zonename: "成都动车段防区15",
        isAlarm: true,
        zone: '15'
      }])


      break
    case '3-4':
      // 应急救援销毁
      removeSichuanNavigation()
      break

    case '3-5':
      // 应急救援
      addemergencyLine()
      break
    case '3-6':
      removeEmergencyLine()
      break;
    case '3-7': //巡检
      addPatrolLine()
      break;

    case '3-8': //巡检
      clearPatrolLine()
      break;


    case '4-1':
      // 添加四川路线图
      await addSichuanRoute()
      break
    case '4-4':
      // 销毁四川路线图
      removeSichuanRoute()
      break
    case '5-1':
      // 添加铁路路线
      await addRailwayRoute()
      break
    case '5-4':
      // 销毁铁路路线
      removeRailwayRoute()
      break
    case '6-1':
      // 添加云天空
      addCloudSkyBox()
      break
    case '6-2':
      // 销毁云天空
      clearCloudSkyBox()
      break
    case '1-2':

      break;
    case '7-1':
      // 周界开启
      permeterWays(map.value)
      if (perimeterStatusTimer !== null) {
        clearTimeout(perimeterStatusTimer);
      }
      perimeterStatusTimer = window.setTimeout(() => {
        perimeterStatusTimer = null;
        if (!map.value || (map.value as Cesium.Viewer).isDestroyed()) return;
        updateWallStatus('wall_02', true)
      }, 8000)
      break
    case '7-2':
      // 周界销毁
      removePerimeterWall(map.value)
      break
    case '7-3':
      // 开启绿色周界
      addGreenPerimeterWall(map.value)
      break
    case '7-4':
      // 销毁绿色周界
      removeGreenPerimeterWall(map.value)
      break
  }

}

</script>

<template>
  <div class="cesium-timeline-main">
    <div id="cesiumContainer"></div>
    <!-- <BuildingLayerVideoPopup
      :state="buildingLayerVideoPopup.state"
      @close="closeBuildingLayerVideoPopup"
      @popup-enter="buildingLayerVideoPopup.keepOpen"
      @popup-leave="scheduleBuildingLayerVideoPopupClose"
    /> -->
    <div class='backMap'>
      <!-- v-if="mapFlag" -->
      <cesiumCollapse v-if="mapFlag" :viewer="map" :model-editor-state="modelEditorState"
        @cesiumFun="changeCusiumActive" @model-editor-action="handleModelEditorAction"
        @model-editor-patch="handleModelEditorPatch">
        <template #emergency-navigation>
          <!-- 应急救援道路导航面板，放在“应急救援”折叠项内，复用右侧按钮风格。 -->
          <div class="sichuan-navigation-panel">
            <div class="sichuan-navigation-status">
              <div class="sichuan-navigation-status-row">
                <span>起点</span>
                <strong>{{ navigationStartText }}</strong>
              </div>
              <div class="sichuan-navigation-status-row">
                <span>终点</span>
                <strong>{{ navigationEndText }}</strong>
              </div>
              <div class="sichuan-navigation-status-row">
                <span>路线</span>
                <strong>{{ navigationRouteDistanceText }} 60km/h 5min</strong>
              </div>
              <div class="sichuan-navigation-status-row">
                <span>模式</span>
                <strong>{{ emergencyNavigationModeText }}</strong>
              </div>
            </div>
            <div v-if="navigationPickTip" class="sichuan-navigation-tip">
              {{ navigationPickTip }}
            </div>
            <div class="sichuan-navigation-actions">
              <el-button type="info" plain :disabled="!isEmergencyManualMode"
                :class="{ 'is-active': navigationPickMode === 'start' }" @click="selectSichuanNavigationPoint('start')">
                选择起点
              </el-button>
              <el-button type="info" plain :disabled="!isEmergencyManualMode"
                :class="{ 'is-active': navigationPickMode === 'end' }" @click="selectSichuanNavigationPoint('end')">
                选择终点
              </el-button>
            </div>
          </div>
        </template>
        <template #cloud-sky>
          <div class="cloud-sky-actions">
            <el-button type="info" plain :class="{ 'is-active': isCloudSkyBoxVisible }" @click="changeCusiumActive('6-1')">
              {{ cloudSkyBoxAddButtonText }}
            </el-button>
          </div>
        </template>
      </cesiumCollapse>
    </div>

  </div>
</template>
<style>
#cesiumContainer {
  width: 100%;
  height: 100%;
  position: absolute;
  top: 0;
  left: 0;
  overflow: hidden;
  background: #d9e8f5;
  /* border: 1px solid aqua; */
}

.cesium-timeline-main {
  /* 铺满内容区：原来写死 100vw×100vh，放进后台布局后会多出
     「侧边栏宽度 + 顶栏/标签栏高度」，于是整页出现横竖滚动条。
     改为绝对定位填满最近的定位父级，由下面的 :has() 规则给该父级定高。 */
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
}

/* 地图页去掉页面级滚动条：内容区改为定位容器并清掉内边距。
   高度按「视口 - 顶栏 - 标签栏 - 页脚」算，和 AppView 的 min-h 保持一致，
   这样加上页脚刚好等于 100vh，不会多出一条滚动条。 */
section:has(> .cesium-timeline-main) {
  position: relative;
  overflow: hidden;
  padding: 0 !important;
  min-height: calc(
    100vh - var(--top-tool-height) - var(--tags-view-height) - var(--app-footer-height)
  ) !important;
}

:deep(.cesium-viewer-bottom) {
  display: none !important;
}

.backMap {
  position: absolute;
  right: 100px;
  top: 10px;
  border-radius: 6px;
  font-size: 14px;
  color: aliceblue;
  width: 360px;
  /* 面板内容比可视区域高，改成自身滚动，不再裁剪 */
  max-height: calc(100% - 20px);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: rgba(120, 170, 255, 0.4) transparent;
  /* 面板原本的深色底来自 view-ui-plus 的 Collapse 主题，换成 element-plus 后
     el-collapse 是白底，浅色文字落在白底上等于看不清，这里补回深色卡片外壳。 */
  background: rgba(8, 22, 40, 0.82);
  border: 1px solid rgba(90, 160, 255, 0.25);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(6px);
  padding: 2px 10px;
  box-sizing: border-box;
}

/* 面板滚动条：细、半透明，和深色底融合 */
.backMap::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

.backMap::-webkit-scrollbar-track {
  background: transparent;
}

.backMap::-webkit-scrollbar-thumb {
  background: rgba(120, 170, 255, 0.35);
  border-radius: 3px;
}

.backMap::-webkit-scrollbar-thumb:hover {
  background: rgba(120, 170, 255, 0.6);
}

/* element-plus 折叠面板深色化：只在右侧面板内生效，不影响全局 */
.backMap .el-collapse,
.backMap .el-collapse-item__header,
.backMap .el-collapse-item__wrap,
.backMap .el-collapse-item__content {
  background: transparent;
  border-color: rgba(90, 160, 255, 0.18);
  color: #dbe7f7;
}

.backMap .el-collapse {
  border-top: none;
  border-bottom: none;
}

.backMap .el-collapse-item__header {
  height: 36px;
  line-height: 36px;
  padding-left: 2px;
  font-size: 13px;
  font-weight: 500;
  color: #dbe7f7;
}

.backMap .el-collapse-item__arrow {
  color: #8ab4ff;
}

.backMap .el-collapse-item__content {
  padding: 2px 2px 12px;
  font-size: 12px;
  color: #b9c9e0;
}

/* 面板里的按钮统一成半透明深色描边风格（原来靠 view-ui-plus 的 ghost 属性） */
.backMap .el-button--info.is-plain {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(120, 170, 255, 0.35);
  color: #dbe7f7;
}

.backMap .el-button--info.is-plain:hover {
  background: rgba(80, 140, 255, 0.25);
  border-color: #5a9dff;
  color: #fff;
}

.sichuan-navigation-panel {
  /* 面板嵌在右侧 Collapse 内容里，只做内部排版，不再额外做弹窗背景。 */
  width: 100%;
  box-sizing: border-box;
  padding: 2px 0 0;
  color: aliceblue;
}

.sichuan-navigation-status {
  display: grid;
  gap: 6px;
  margin-bottom: 8px;
}

.sichuan-navigation-status-row {
  /* 左侧固定标题，右侧经纬度文本自适应并省略，避免长坐标撑开右侧面板。 */
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  align-items: center;
  min-height: 26px;
  box-sizing: border-box;
  gap: 8px;
  padding: 0 0 0 1px;
}

.sichuan-navigation-status-row span {
  color: #000000;
  font-size: 12px;
}

.sichuan-navigation-status-row strong {
  min-width: 0;
  overflow: hidden;
  color: #000000;
  font-size: 12px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sichuan-navigation-tip {
  box-sizing: border-box;
  margin-bottom: 8px;
  border: 1px solid rgba(45, 140, 240, 0.35);
  border-radius: 4px;
  padding: 5px 8px;
  background: rgba(45, 140, 240, 0.1);
  color: #000000;
  font-size: 12px;
  line-height: 1.4;
}

.sichuan-navigation-actions {
  /* 按钮使用 view-ui-plus 原生 Button，这里只控制换行和间距。 */
  display: flex;
  flex-wrap: wrap;
  gap: 0;
}

.sichuan-navigation-actions .el-button {
  margin-right: 1rem;
  margin-bottom: 0.5rem;
}

.sichuan-navigation-actions .el-button.is-active {
  color: #ffffff;
  background-color: rgba(45, 140, 240, 0.24);
}

.cloud-sky-actions {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  margin-right: 1rem;
  margin-bottom: 0.5rem;
  vertical-align: top;
}

.cloud-sky-actions .el-button.is-active {
  color: #ffffff;
  background-color: rgba(45, 140, 240, 0.24);
}

@media (max-width: 720px) {
  .backMap {
    right: 12px;
    top: 12px;
    width: calc(100vw - 24px);
    max-width: 330px;
  }
}
</style>
