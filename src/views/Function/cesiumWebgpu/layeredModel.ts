import * as Cesium from "cesium";

export interface TilesetOptions {
    url: string;
    id: string;
    floorIndex: number; // 【新增】楼层索引，用于计算展开高度
    lng: number;
    lat: number;
    height?: number;
    heading?: number;
    pitch?: number;
    roll?: number;
    scale?: number;
    offsetX?: number;
    offsetY?: number;
}

// 扩展 Cesium3DTileset 类型，注入自定义属性
export interface AnimatedTileset extends Cesium.Cesium3DTileset {
    baseModelMatrix: Cesium.Matrix4;
    floorIndex: number;
    customUpNormal?: Cesium.Cartesian3;
    customBillboardCollection?: Cesium.BillboardCollection;
    customBuildingLayerMarkerCollections?: Array<{ modelMatrix: Cesium.Matrix4 }>;
}

export const loadTilesetWithTranslayform = async (
    options: TilesetOptions,
    viewer: Cesium.Viewer
): Promise<AnimatedTileset | undefined> => {
    if (!viewer) return;

    const {
        url, id, floorIndex, lng, lat,
        height = 0, heading = 0, pitch = 0, roll = 0,
        scale = 1, offsetX = 0, offsetY = 0,
    } = options;

    // 1. 加载 tileset (优化参数)
    const tileset = await Cesium.Cesium3DTileset.fromUrl(url, {
        skipLevelOfDetail: true, // 【修复】必须为 true，否则后续 skip 参数无效
        baseScreenSpaceError: 1024,
        skipScreenSpaceErrorFactor: 16,
        skipLevels: 1,
        immediatelyLoadDesiredLevelOfDetail: false,
        loadSiblings: false,
        cullWithChildrenBounds: false,
        dynamicScreenSpaceError: true,
        maximumScreenSpaceError: 16, // 【优化】移动端或大屏可适当放宽到 16-32 提升流畅度
        // 单个数模的内存上限（MB）。原来给 1024，等于允许一个车站吃掉 1GB；
        // 项目里同时挂着 4~5 个车站，加起来轻松 800MB+。
        // 256 足够保留可视范围的高精度块，视野外的会被自动淘汰
        maximumMemoryUsage: 256,
        preloadWhenHidden: false,
        imageBasedLighting: new Cesium.ImageBasedLighting({
            imageBasedLightingFactor: new Cesium.Cartesian2(0.6, 0.6),
        }),
    }) as AnimatedTileset;

    // 2. 计算基础世界矩阵
    const targetCenter = Cesium.Cartesian3.fromDegrees(lng, lat, height);
    const trueNormal = new Cesium.Cartesian3();
    Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(targetCenter, trueNormal);
    // 将这个绝对正确的垂直向量缓存到实例中，楼层展开动画按它做上下移动。
    tileset.customUpNormal = trueNormal;

    const hpr = new Cesium.HeadingPitchRoll(
        Cesium.Math.toRadians(heading),
        Cesium.Math.toRadians(pitch),
        Cesium.Math.toRadians(roll)
    );
    const targetMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(targetCenter, hpr);

    // 3. 局部缩放与平移
    const localTranslation = new Cesium.Cartesian3(offsetX, offsetY, 0.0);
    const localScale = new Cesium.Cartesian3(scale, scale, scale);
    const scaleAndOffsetMatrix = Cesium.Matrix4.fromTranslationQuaternionRotationScale(
        localTranslation,
        Cesium.Quaternion.IDENTITY,
        localScale
    );

    let finalTargetMatrix = Cesium.Matrix4.multiply(targetMatrix, scaleAndOffsetMatrix, new Cesium.Matrix4());

    // 4. CesiumLab 坐标纠偏
    if (id.includes('shou-an')) {
        const originCenter = tileset.boundingSphere.center;
        const originMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(originCenter);
        const invOriginMatrix = Cesium.Matrix4.inverse(originMatrix, new Cesium.Matrix4());
        finalTargetMatrix = Cesium.Matrix4.multiply(finalTargetMatrix, invOriginMatrix, new Cesium.Matrix4());
    }

    // 5. 赋值并【缓存基准矩阵】
    tileset.modelMatrix = finalTargetMatrix;
    tileset.baseModelMatrix = finalTargetMatrix.clone(); // 核心：保存初始状态
    tileset.floorIndex = floorIndex; // 保存楼层层级

    // 6. 阴影：建筑既投射又接收阴影（需配合 viewer.shadows = true 才会生效）。
    //    若地面另有接收体，建筑也可只用 CAST_ONLY 以省去自身接收的采样。
    tileset.shadows = Cesium.ShadowMode.ENABLED;

    viewer.scene.primitives.add(tileset);
    return tileset;
};
