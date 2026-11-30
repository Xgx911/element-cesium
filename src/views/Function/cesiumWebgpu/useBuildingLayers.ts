import * as Cesium from 'cesium';
import { loadTilesetWithTranslayform } from './layeredModel'

export const BUILDING_LAYER_VIDEO_BILLBOARD_PICK_TYPE = 'building-layer-video-billboard';

export type BuildingLayerPoint = {
    lat: number;
    lng: number;
    markerLat: number;
    markerLng: number;
    height: number;
    id: string;
    name?: string;
    // 标牌悬浮后弹窗播放的视频地址；单个点位要换视频时改这里。
    videoUrl?: string;
};

export type BuildingLayerBillboardPickInfo = {
    type: typeof BUILDING_LAYER_VIDEO_BILLBOARD_PICK_TYPE;
    point: BuildingLayerPoint;
    getWorldPosition: () => Cesium.Cartesian3;
    getScreenAnchor: (viewer: Cesium.Viewer) => Cesium.Cartesian2 | undefined;
};

const MARKER_BLUE_HEX = '#5a8fed';
const MARKER_BLUE_COLOR = Cesium.Color.fromCssColorString(MARKER_BLUE_HEX);
const BILLBOARD_ICON_SIZE = 64;
const BILLBOARD_ICON_SCALE = 1 / 2;
const LEGACY_BILLBOARD_ICON_SIZE = 48;
const LEGACY_BILLBOARD_ICON_SCALE = 1;
const BILLBOARD_HEIGHT_OFFSET = 50;
const BOTTOM_DOT_PIXEL_SIZE = 10;
const MARKER_LINE_WIDTH = 2;
const BILLBOARD_SCALE_BY_DISTANCE = new Cesium.NearFarScalar(3000, 1, 80000, 0.1);

const buildingConfigs = [
    {
        id: "shou-an-F1", url: `${globelvar.projectUrl}/modal/fenceng/floor1/tileset.json`, floorIndex: 0,
        lng:
            104.19209234843002, lat: 30.413700623670525, height: 465, scale: 1
    },
    {
        id: "shou-an-F2", url: `${globelvar.projectUrl}/modal/fenceng/floor2/tileset.json`, floorIndex: 1,
        lng:
            104.19209234843002, lat: 30.413700623670525, height: 474, scale: 1
    },
    {
        id: "shou-an-F3", url: `${globelvar.projectUrl}/modal/fenceng/floor3/tileset.json`, floorIndex: 2,
        lng:
            104.19209234843002, lat: 30.413700623670525, height: 478, scale: 1
    },
];

const pointList: BuildingLayerPoint[] = [{
    lat: 30.41368766554098,
    lng: 104.19223785245698,
    // 带线摄像头标牌直接使用独立经纬度：相对旧图标点位向北约 20 米、向西约 20 米。
    markerLat: 30.41365789275706,
    markerLng: 104.19205520916552,
    height: 475,
    id: '001',
    // 这里设置标牌对应的视频；后续接接口时把每个点位的 videoUrl 填成接口返回地址即可。
    videoUrl: `${import.meta.env.BASE_URL}/sample_1280x720.mp4`,
}]

const loadedFloors: any = [];

const createCameraBillboardSvgUrl = () => {
    // 摄像头标牌直接用内联 SVG，避免再依赖外部图片资源。
    const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${BILLBOARD_ICON_SIZE}" height="${BILLBOARD_ICON_SIZE}" viewBox="0 0 64 64">
  <circle cx="32" cy="32" r="28" fill="#000000" stroke="${MARKER_BLUE_HEX}" stroke-width="3" stroke-dasharray="5 4"/>
  <path d="M18 25.5c0-2.2 1.8-4 4-4h18c2.2 0 4 1.8 4 4v13c0 2.2-1.8 4-4 4H22c-2.2 0-4-1.8-4-4v-13Z" fill="${MARKER_BLUE_HEX}"/>
  <path d="M44 29.5 53 24v16l-9-5.5v-5Z" fill="${MARKER_BLUE_HEX}"/>
  <circle cx="31" cy="32" r="5.5" fill="#000000"/>
  <circle cx="31" cy="32" r="2.5" fill="${MARKER_BLUE_HEX}"/>
</svg>`;
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

const getNearFarScalarValue = (nearFarScalar: Cesium.NearFarScalar, distanceSquared: number) => {
    const nearDistanceSquared = nearFarScalar.near * nearFarScalar.near;
    const farDistanceSquared = nearFarScalar.far * nearFarScalar.far;
    if (farDistanceSquared === nearDistanceSquared) return nearFarScalar.farValue;

    // Cesium billboard 的 scaleByDistance 在 shader 里不是按距离线性插值，
    // 而是按距离平方插值并做 pow(t, 0.2)。这里保持同一套公式，避免远距离缩放时连线偏离标牌顶部。
    const amount = Math.pow(
        Math.min(Math.max((distanceSquared - nearDistanceSquared) / (farDistanceSquared - nearDistanceSquared), 0), 1),
        0.2
    );
    return nearFarScalar.nearValue + (nearFarScalar.farValue - nearFarScalar.nearValue) * amount;
};

// 将 SVG 先加载成图片对象，避免 Cesium billboard 首次渲染时图片尺寸不稳定。
const loadSvgImage = (url: string, width = 64, height = 64): Promise<HTMLImageElement | string> => {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = url;
        img.width = width;
        img.height = height;

        img.onload = () => {
            resolve(img);
        };

        img.onerror = () => {
            console.error(`SVG load failed: ${url}`);
            resolve(url);
        };
    });
}

const createBillboardPickInfo = (
    point: BuildingLayerPoint,
    billboardCollection: Cesium.BillboardCollection,
    localPosition: Cesium.Cartesian3,
    iconSize: number,
    getBillboard: () => Cesium.Billboard | null
): BuildingLayerBillboardPickInfo => {
    const getWorldPosition = () => Cesium.Matrix4.multiplyByPoint(
        billboardCollection.modelMatrix,
        localPosition,
        new Cesium.Cartesian3()
    );

    return {
        type: BUILDING_LAYER_VIDEO_BILLBOARD_PICK_TYPE,
        point,
        getWorldPosition,
        // 给 DOM 弹窗连线使用的屏幕锚点：billboard verticalOrigin 是 BOTTOM，
        // computeScreenSpacePosition 拿到的是底部锚点，所以减去图标显示高度后改成连接顶部。
        getScreenAnchor: (viewer: Cesium.Viewer) => {
            const billboard = getBillboard();
            if (!billboard) return undefined;

            const screenPosition = billboard.computeScreenSpacePosition(
                viewer.scene,
                new Cesium.Cartesian2()
            ) as Cesium.Cartesian2 | undefined;
            if (!screenPosition) return undefined;

            // billboard 有 scaleByDistance，拖动/缩放地图时图标屏幕高度会变化，顶部锚点要同步缩放。
            const distanceSquared = Cesium.Cartesian3.distanceSquared(viewer.camera.positionWC, getWorldPosition());
            const scale = billboard.scale * getNearFarScalarValue(BILLBOARD_SCALE_BY_DISTANCE, distanceSquared);

            return new Cesium.Cartesian2(
                screenPosition.x,
                screenPosition.y - iconSize * scale
            );
        },
    };
};

export const useBuildingLayers = async (map: Cesium.Viewer) => {
    // 重复点击“加载模型”会往场景里叠加多份 tileset，这里按已加载状态挡住。
    if (loadedFloors.length > 0) return;
    // 标牌由三类 primitive 组成：底部圆点、50m 蓝色虚线、顶部摄像头 billboard。
    const markerLineCollection = map.scene.primitives.add(
        new Cesium.PolylineCollection()
    );
    const markerPointCollection = map.scene.primitives.add(
        new Cesium.PointPrimitiveCollection()
    );
    // 使用 Primitive 级别的 BillboardCollection，悬浮时通过 billboard.id 携带自定义业务信息。
    const billboardCollection = map.scene.primitives.add(
        new Cesium.BillboardCollection()
    );
    const cameraBillboardImage = await loadSvgImage(createCameraBillboardSvgUrl(), BILLBOARD_ICON_SIZE, BILLBOARD_ICON_SIZE);
    const legacyBillboardImage = await loadSvgImage(`/img/C-yg.svg`, LEGACY_BILLBOARD_ICON_SIZE, LEGACY_BILLBOARD_ICON_SIZE);
    const markerLineMaterial = Cesium.Material.fromType(Cesium.Material.PolylineDashType, {
        color: MARKER_BLUE_COLOR,
        gapColor: Cesium.Color.TRANSPARENT,
        dashLength: 16,
        dashPattern: 255,
    });

    for (const config of buildingConfigs) {
        const tileset = await loadTilesetWithTranslayform(
            { ...config },
            map
        );
        if (tileset) {
            loadedFloors.push(tileset);
            if (config.floorIndex == 1) {
                // 标牌组合挂在分层模型的局部坐标系下，跟随楼层动画一起动。
                Cesium.Matrix4.clone(tileset.baseModelMatrix, markerLineCollection.modelMatrix);
                Cesium.Matrix4.clone(tileset.baseModelMatrix, markerPointCollection.modelMatrix);
                Cesium.Matrix4.clone(tileset.baseModelMatrix, billboardCollection.modelMatrix);
                tileset.customBillboardCollection = billboardCollection;
                tileset.customBuildingLayerMarkerCollections = [
                    markerLineCollection,
                    markerPointCollection,
                    billboardCollection,
                ];

                // 点位原始坐标是世界坐标，billboardCollection 使用模型局部矩阵，所以这里转成局部坐标。
                const inverseBaseMatrix = Cesium.Matrix4.inverse(
                    tileset.baseModelMatrix,
                    new Cesium.Matrix4()
                );

                for (const e of pointList) {
                    const legacyWorldPosition = Cesium.Cartesian3.fromDegrees(e.lng, e.lat, e.height);
                    const bottomWorldPosition = Cesium.Cartesian3.fromDegrees(e.markerLng, e.markerLat, e.height);
                    const topWorldPosition = Cesium.Cartesian3.fromDegrees(e.markerLng, e.markerLat, e.height + BILLBOARD_HEIGHT_OFFSET);
                    const legacyLocalPosition = Cesium.Matrix4.multiplyByPoint(
                        inverseBaseMatrix,
                        legacyWorldPosition,
                        new Cesium.Cartesian3()
                    );
                    const bottomLocalPosition = Cesium.Matrix4.multiplyByPoint(
                        inverseBaseMatrix,
                        bottomWorldPosition,
                        new Cesium.Cartesian3()
                    );
                    const topLocalPosition = Cesium.Matrix4.multiplyByPoint(
                        inverseBaseMatrix,
                        topWorldPosition,
                        new Cesium.Cartesian3()
                    );
                    let billboard: Cesium.Billboard | null = null;
                    let legacyBillboard: Cesium.Billboard | null = null;

                    markerPointCollection.add({
                        position: bottomLocalPosition,
                        pixelSize: BOTTOM_DOT_PIXEL_SIZE,
                        color: MARKER_BLUE_COLOR,
                        outlineColor: MARKER_BLUE_COLOR,
                        outlineWidth: 0,
                        scaleByDistance: BILLBOARD_SCALE_BY_DISTANCE,
                        disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    });

                    markerLineCollection.add({
                        positions: [bottomLocalPosition, topLocalPosition],
                        width: MARKER_LINE_WIDTH,
                        material: markerLineMaterial,
                    });

                    const pickInfo = createBillboardPickInfo(
                        e,
                        billboardCollection,
                        topLocalPosition,
                        BILLBOARD_ICON_SIZE,
                        () => billboard
                    );

                    billboard = billboardCollection.add({
                        scaleByDistance: BILLBOARD_SCALE_BY_DISTANCE,
                        id: pickInfo,
                        position: topLocalPosition,
                        image: cameraBillboardImage,
                        width: BILLBOARD_ICON_SIZE,
                        height: BILLBOARD_ICON_SIZE,
                        scale: BILLBOARD_ICON_SCALE,
                        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                        disableDepthTestDistance: Number.POSITIVE_INFINITY,
                        eyeOffset: new Cesium.Cartesian3(0.0, 0.0, -3.0),
                    });

                    const legacyPickInfo = createBillboardPickInfo(
                        e,
                        billboardCollection,
                        legacyLocalPosition,
                        LEGACY_BILLBOARD_ICON_SIZE,
                        () => legacyBillboard
                    );

                    // 还原以前没有底部圆点和虚线的旧标牌。
                    legacyBillboard = billboardCollection.add({
                        scaleByDistance: BILLBOARD_SCALE_BY_DISTANCE,
                        id: legacyPickInfo,
                        position: legacyLocalPosition,
                        image: legacyBillboardImage,
                        width: LEGACY_BILLBOARD_ICON_SIZE,
                        height: LEGACY_BILLBOARD_ICON_SIZE,
                        scale: LEGACY_BILLBOARD_ICON_SCALE,
                        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                        disableDepthTestDistance: Number.POSITIVE_INFINITY,
                        eyeOffset: new Cesium.Cartesian3(0.0, 0.0, -3.0),
                    });
                }
            }
        }
    }
}

// 释放模块级的楼层引用，避免组件重新挂载后被“已加载”判断挡住。
export const clearBuildingLayers = () => {
    // 原来只清数组：tileset 还挂在 scene.primitives 上，显存不会释放，
    // 每次进出页面都会叠加一份（单份上限 256MB）。
    for (const tileset of loadedFloors) {
        try {
            // 标牌集合是单独 add 进 primitives 的，不跟着 tileset 一起销毁
            for (const collection of tileset.customBuildingLayerMarkerCollections ?? []) {
                try {
                    collection.destroy?.();
                } catch {
                    /* 已被销毁则忽略 */
                }
            }
            tileset.destroy?.();
        } catch (error) {
            console.warn('[分层模型] 释放失败', error);
        }
    }
    loadedFloors.length = 0;
}

export { loadedFloors }
