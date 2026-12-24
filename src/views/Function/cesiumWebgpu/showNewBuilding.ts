import * as Cesium from "cesium";

export interface TilesetTransformOptions {
  lng: number;
  lat: number;
  height?: number;
  heading?: number;
  pitch?: number;
  roll?: number;
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
}

export const createTilesetTransformMatrix = (options: TilesetTransformOptions) => {
  const {
    lng,
    lat,
    height = 0,
    heading = 0,
    pitch = 0,
    roll = 0,
    scale = 1,
    offsetX = 0,
    offsetY = 0,
    offsetZ = 0,
  } = options;
  const targetCenter = Cesium.Cartesian3.fromDegrees(lng, lat, height);
  const hpr = new Cesium.HeadingPitchRoll(
    Cesium.Math.toRadians(heading),
    Cesium.Math.toRadians(pitch),
    Cesium.Math.toRadians(roll),
  );
  const targetMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(targetCenter, hpr);
  const localTransform = Cesium.Matrix4.fromTranslationQuaternionRotationScale(
    new Cesium.Cartesian3(offsetX, offsetY, offsetZ),
    Cesium.Quaternion.IDENTITY,
    new Cesium.Cartesian3(scale, scale, scale),
  );
  return Cesium.Matrix4.multiply(targetMatrix, localTransform, new Cesium.Matrix4());
};

export const applyTilesetTransform = (
  tileset: Cesium.Cesium3DTileset,
  options: TilesetTransformOptions,
) => {
  const matrix = createTilesetTransformMatrix(options);
  tileset.modelMatrix = matrix;
  return matrix;
};



export const loadTilesetWithTransform = async (
  options: {
    url: string;
    id: string;

    // 目标地理位置
    lng: number;
    lat: number;
    height?: number;   // 真正的绝对高度

    // 旋转（角度）
    heading?: number;
    pitch?: number;
    roll?: number;

    // 缩放
    scale?: number;

    // 水平微调（单位：米）
    offsetX?: number;
    offsetY?: number;
    // 垂直微调（单位：米）。部分 3D Tiles 的本地原点不在模型底部，需要抬高后再贴到地面。
    offsetZ?: number;
  },
  viewer: Cesium.Viewer
) => {
  if (!viewer) return;

  const {
    url,
    lng,
    lat,
    height = 0,
    heading = 0,
    pitch = 0,
    roll = 0,
    scale = 1,
    offsetX = 0,
    offsetY = 0,
    offsetZ = 0,
  } = options;

  // 1. 加载 tileset
  const tileset = await Cesium.Cesium3DTileset.fromUrl(url, {
    skipLevelOfDetail: false,
    baseScreenSpaceError: 1024,
    skipScreenSpaceErrorFactor: 4,
    skipLevels: 1,
    immediatelyLoadDesiredLevelOfDetail: false,
    loadSiblings: false,
    cullWithChildrenBounds: false,
    dynamicScreenSpaceError: true,
    // preloadWhenHidden:true,
    maximumScreenSpaceError: 4,
    // 默认上限是 512MB，这里和分层模型保持一致
    maximumMemoryUsage: 256,

  });

  if (viewer.isDestroyed()) {
    return;
  }

// const tileset = viewer.scene.primitives.add(
//   await Cesium.Cesium3DTileset.fromIonAssetId(5181069),
// );

tileset.shadows = Cesium.ShadowMode.ENABLED;   // 既投射又接收
  // 2. 按同一套规范参数生成矩阵；编辑器也复用此函数，保证面板值与模型状态完全一致。
  const finalTargetMatrix = createTilesetTransformMatrix({
    lng,
    lat,
    height,
    heading,
    pitch,
    roll,
    scale,
    offsetX,
    offsetY,
    offsetZ,
  });
  // console.log(id,'模型id')
  // if (id.includes('cd-dongche') || id.includes('cd-')) {
  //   // 4. 【关键纠偏】：擦除 CesiumLab 固化在模型里的原始中心点
  //   const originCenter = tileset.boundingSphere.center;
  //   const originMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(originCenter);
  //   const invOriginMatrix = Cesium.Matrix4.inverse(originMatrix, new Cesium.Matrix4());

  //   // 5. 最终的模型矩阵 = 目标矩阵 × 原始逆矩阵
  //   tileset.modelMatrix = Cesium.Matrix4.multiply(finalTargetMatrix, invOriginMatrix, new Cesium.Matrix4());

  // } else {
    tileset.modelMatrix = finalTargetMatrix;

  // }




  // tileset.show = false; //隐藏
  // 6. 添加到场景
  viewer.scene.primitives.add(tileset);

  return tileset;
};
