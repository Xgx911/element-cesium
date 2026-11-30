import * as Cesium from "cesium";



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
    id,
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
  // 2. 计算目标位置的 绝对位置 + 旋转 组合矩阵
  const targetCenter = Cesium.Cartesian3.fromDegrees(lng, lat, height);
  const hpr = new Cesium.HeadingPitchRoll(
    Cesium.Math.toRadians(heading),
    Cesium.Math.toRadians(pitch),
    Cesium.Math.toRadians(roll)
  );

  // 官方标准函数：直接生成带有 经纬度高度(位置) 和 HPR(旋转) 的世界坐标矩阵
  const targetMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(targetCenter, hpr);

  // 3. 【已修复】核心：加入缩放和 offsetX/Y 微调 (在局部坐标系下)
  const localTranslation = new Cesium.Cartesian3(offsetX, offsetY, offsetZ);
  const localScale = new Cesium.Cartesian3(scale, scale, scale);

  // 使用标准的常规函数合成 局部平移+缩放 矩阵（不带有局部旋转）
  const scaleAndOffsetMatrix = Cesium.Matrix4.fromTranslationQuaternionRotationScale(
    localTranslation,
    Cesium.Quaternion.IDENTITY, // 保持单位四元数，不旋转
    localScale
  );

  // 融合得到最终的目标世界矩阵
  const finalTargetMatrix = Cesium.Matrix4.multiply(targetMatrix, scaleAndOffsetMatrix, new Cesium.Matrix4());
  // console.log(id,'模型id')
  if (id.includes('cd-dongche') || id.includes('cd-')) {
    // 4. 【关键纠偏】：擦除 CesiumLab 固化在模型里的原始中心点
    const originCenter = tileset.boundingSphere.center;
    const originMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(originCenter);
    const invOriginMatrix = Cesium.Matrix4.inverse(originMatrix, new Cesium.Matrix4());

    // 5. 最终的模型矩阵 = 目标矩阵 × 原始逆矩阵
    tileset.modelMatrix = Cesium.Matrix4.multiply(finalTargetMatrix, invOriginMatrix, new Cesium.Matrix4());

  } else {
    tileset.modelMatrix = finalTargetMatrix;

  }




  // tileset.show = false; //隐藏
  // 6. 添加到场景
  viewer.scene.primitives.add(tileset);

  return tileset;
};
