// map.init.js


import * as Cesium from 'cesium';

// Token 优先从环境变量读取，部署时可通过 .env 覆盖；
// 未配置时回退到内置值，保证现网行为不变。
const FALLBACK_TIANDITU_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiJlNDM2YWUzZC01ZjFlLTQ4ZGQtYWFlOS1jN2I0ZmQwM2FkMTAiLCJpZCI6NDEyMDcwLCJpYXQiOjE3NzUwMTIxODh9.0_jBWc4NslHGr3FAoUP5McounYkbONWXQ-zLQlWQ1Vw'
const tiandituKey = import.meta.env.VITE_TIANDITU_KEY || FALLBACK_TIANDITU_KEY
const cesium_token = import.meta.env.VITE_CESIUM_ION_TOKEN || FALLBACK_TIANDITU_KEY

// 该服务实际是 ArcGIS World_Imagery（WMTS），名字沿用历史命名，接入前请确认数据源。
// 加载影像注记  https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/WMTS
export const tiandituAnnotationProvider = new Cesium.WebMapTileServiceImageryProvider({
  url: `https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/WMTS`,
  layer: 'cia',
  style: 'default',
  format: 'tiles',
  tileMatrixSetID: 'w',
  subdomains: ['0', '1', '2', '3', '4', '5', '6', '7'],
  maximumLevel: 18
});

const baseFlag = import.meta.env.DEV
export const localImageryProvider = new Cesium.UrlTemplateImageryProvider({
  url: baseFlag ? `http://192.168.30.142:8090/shenyang/{z}/{x}/{y}.jpg` : `map1/images/{z}/{x}/{reverseY}.png`,
  maximumLevel: 18,
  minimumLevel: 0
});

export const localImageryProvider2 = new Cesium.UrlTemplateImageryProvider({
  url: baseFlag ? `http://192.168.30.142:8090/image/{z}/{x}/{y}.png` : `map2/images/{z}/{x}/{y}.png`,
  maximumLevel: 19,
  minimumLevel: 0
});

// ==================== Cesium ion 官方全球影像 / 地形 ====================
// 官方资源需要 ion token，优先读环境变量，未配置时回退到内置值。
export const CESIUM_ION_TOKEN =
  import.meta.env.VITE_CESIUM_ION_TOKEN || FALLBACK_TIANDITU_KEY;

// 是否启用官方全球影像 + 全球地形。默认关闭，保持现网「本地瓦片 + 本地 DEM」的行为。
// 打开方式：.env 里设置 VITE_USE_GLOBAL_BASEMAP=true
export const USE_GLOBAL_BASEMAP = false 

// ion 资源 id，可按需替换：
// 影像：2 = Bing Maps Aerial，3 = Aerial with labels，4 = Road
// 地形：1 = Cesium World Terrain
export const CESIUM_ION_ASSET_IDS = {
  imagery: 2,
  terrain: 1
} as const;

const ensureIonToken = () => {
  if (Cesium.Ion.defaultAccessToken !== CESIUM_ION_TOKEN) {
    Cesium.Ion.defaultAccessToken = CESIUM_ION_TOKEN;
  }
};

/**
 * 官方全球影像（Cesium ion）。
 * 返回的 provider 可以直接 addImageryProvider；加载失败时由调用方决定是否回退本地瓦片。
 */
export const createGlobalImageryProvider = async (
  assetId: number = CESIUM_ION_ASSET_IDS.imagery
) => {
  ensureIonToken();
  return Cesium.IonImageryProvider.fromAssetId(assetId);
};

/** 官方全球地形（Cesium World Terrain），带法线与水面数据。 */
export const createGlobalTerrainProvider = async (
  assetId: number = CESIUM_ION_ASSET_IDS.terrain
) => {
  ensureIonToken();
  return Cesium.CesiumTerrainProvider.fromIonAssetId(assetId, {
    requestVertexNormals: true,
    requestWaterMask: true
  });
};

// 地图配置项
export const mapOptions = () => {
  return {
    infoBox: false, // 右侧信息框
    selectionIndicator: false, //选中状态
    imageryProvider: localImageryProvider, // 设置影像地图
    // terrainProvider: Cesium.createWorldTerrain({
    //   requestVertexNormals: true,  //可以增加法线，用于提高光照效果
    //   requestWaterMask: true // 水面特效
    // }), // 地形图层
    scene3DOnly: true,
    timeline: false, //时间轴控件
    animation: false, //动画控件
    geocoder: false, //搜索控件
    homeButton: false, //主页控件
    sceneModePicker: false, //投影控件
    baseLayerPicker: false, //图层控件
    navigationHelpButton: false, //帮助控件
    fullscreenButton: false, //全屏控件
  }
}


export const localMaps = () => {
  return {
    // terrain: new Cesium.Terrain(
    //   Cesium.CesiumTerrainProvider.fromUrl(import.meta.env.DEV ? `http://192.168.30.137:3301/chengdu/` : `${globelvar.baseURL}/map/dem`)
    // ),
    scene3DOnly: true,
    selectionIndicator: false, //自带的选中框
    baseLayerPicker: false, //是否显示图层选择控件
    geocoder: false, //是否显示地名查找控件
    timeline: false, //是否显示时间线控件
    homeButton: false, //是否显示Home按钮
    sceneModePicker: false, //是否显示投影方式控件
    navigationHelpButton: true, //是否显示帮助信息控件
    infoBox: false, //是否显示点击要素后显示的信息
    animation: false, //隐藏左下角的仪表盘播放动画按钮
    fullscreenButton: false
  }

}