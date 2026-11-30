import * as Cesium from "cesium";

/**
 * 巡检轨迹绘制
 *
 * 输入接口返回的点位数组（字段：lng / lat），在 Cesium 上生成一条轨迹：
 * - 纯色线（颜色取自设计稿 #30e8e4）
 * - 起点蓝色定位图标（起）、终点红色定位图标（终）
 * 重复调用会先清掉上一条轨迹。
 *
 * 关于遮挡：
 * 贴地线（GroundPolylinePrimitive）不是普通几何，它是用「地形阴影体 + 3D Tiles 分类」
 * 画出来的，相机拉远后分类用的深度精度不足，线就会浮到建筑模型上面（缩小时盖模型、
 * 放大后正常，就是这个原因）。这里改成「世界坐标折线 + 显式地形高度」，走常规深度
 * 测试，任何缩放级别都由模型正确遮挡。
 * 如果确实需要永远压在地表/模型之上，把 mode 传成 "overlay" 即可退回贴地线。
 */

export interface InspectorTrackPoint {
    lng: number | string;
    lat: number | string;
    name?: string;
    [key: string]: any;
}

export interface InspectorTrackOptions {
    /** 线宽，默认 10 */
    width?: number;
    /** 线颜色，默认 #30e8e4 */
    color?: Cesium.Color;
    /** 是否自动飞行到轨迹范围，默认 true */
    flyTo?: boolean;
    /** 是否绘制起终点图标，默认 true */
    showEndpoints?: boolean;
    /**
     * 线路离地高度（米），默认 2。
     * 太小容易被地形/模型底面吃掉，太大又会有“浮空”感。
     */
    heightOffset?: number;
    /**
     * surface：世界坐标折线，会被建筑模型正常遮挡（默认）
     * overlay：贴地线，永远压在地表和模型之上（旧行为）
     */
    mode?: "surface" | "overlay";
}

// 颜色取自设计稿：线条青色，起点蓝、终点红
const DEFAULT_COLOR = Cesium.Color.fromCssColorString("#30e8e4");
const DEFAULT_WIDTH = 10;
const DEFAULT_HEIGHT_OFFSET = 2;
const START_ICON_COLOR = "#4182d8";
const END_ICON_COLOR = "#ea4131";

// 地形采样层级：园区尺度 13 级足够，且只发一次批量请求，比 MostDetailed 快得多
const TERRAIN_SAMPLE_LEVEL = 13;

// 起终点定位图标：水滴形 + 内部文字
const createPinIcon = (fill: string, text: string) =>
    `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="52" viewBox="0 0 40 52">
            <path d="M20 50C20 50 4 30.8 4 19.8C4 10.7 11.2 3.2 20 3.2C28.8 3.2 36 10.7 36 19.8C36 30.8 20 50 20 50Z"
                fill="${fill}" stroke="#ffffff" stroke-width="2"/>
            <text x="20" y="20" text-anchor="middle" dominant-baseline="central"
                font-family="Microsoft YaHei, PingFang SC, sans-serif"
                font-size="15" font-weight="700" fill="#ffffff">${text}</text>
        </svg>`,
    )}`;

const START_ICON = createPinIcon(START_ICON_COLOR, "起");
const END_ICON = createPinIcon(END_ICON_COLOR, "终");

const ICON_WIDTH = 34;
const ICON_HEIGHT = 44;

// 当前轨迹创建的资源，重绘/清除时统一回收
let activeViewer: Cesium.Viewer | null = null;
let trackEntities: Cesium.Entity[] = [];
let surfacePrimitive: Cesium.Primitive | null = null;
let groundPrimitive: Cesium.GroundPolylinePrimitive | null = null;
// 异步采样地形时的竞态守卫：clear 或下一次绘制都会让上一次失效
let drawToken = 0;

const toCartographics = (points: InspectorTrackPoint[]) => {
    const result: Cesium.Cartographic[] = [];

    for (const point of points ?? []) {
        const lng = Number(point?.lng);
        const lat = Number(point?.lat);

        if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
        if (lng < -180 || lng > 180 || lat < -90 || lat > 90) continue;

        result.push(Cesium.Cartographic.fromDegrees(lng, lat));
    }

    return result;
};

/**
 * 取每个点位的地形高度。
 * 优先向地形服务采样（不依赖瓦片是否已经加载），失败后回退到已加载地形，
 * 全部拿不到时返回 null，由调用方退回贴地线。
 */
const resolveHeights = async (
    viewer: Cesium.Viewer,
    cartographics: Cesium.Cartographic[],
): Promise<number[] | null> => {
    const heights = new Array<number>(cartographics.length).fill(Number.NaN);
    const provider = viewer.terrainProvider;

    try {
        // 有 availability 说明知道数据集支持到几级，用 MostDetailed 更准；
        // 否则固定取 13 级（园区尺度足够），避免请求不存在的层级
        const sampled = provider.availability
            ? await Cesium.sampleTerrainMostDetailed(provider, cartographics)
            : await Cesium.sampleTerrain(
                  provider,
                  TERRAIN_SAMPLE_LEVEL,
                  cartographics,
              );

        sampled.forEach((carto, index) => {
            if (Number.isFinite(carto.height)) {
                heights[index] = carto.height;
            }
        });
    } catch (error) {
        console.warn("[inspectorTrack] 地形采样失败，尝试使用已加载地形高度", error);
    }

    for (let i = 0; i < heights.length; i += 1) {
        if (Number.isFinite(heights[i])) continue;

        const height = viewer.scene.globe.getHeight(cartographics[i]);
        if (Number.isFinite(height)) {
            heights[i] = height as number;
        }
    }

    const known = heights.filter((height) => Number.isFinite(height));
    if (known.length === 0) return null;

    // 个别点采样失败时用均值补齐，避免线中间突然掉到 0 米
    const fallback = known.reduce((sum, height) => sum + height, 0) / known.length;
    for (let i = 0; i < heights.length; i += 1) {
        if (!Number.isFinite(heights[i])) {
            heights[i] = fallback;
        }
    }

    return heights;
};

const toPositions = (
    cartographics: Cesium.Cartographic[],
    heights: number[] | null,
    heightOffset: number,
) =>
    cartographics.map((carto, index) =>
        Cesium.Cartesian3.fromRadians(
            carto.longitude,
            carto.latitude,
            (heights?.[index] ?? 0) + (heights ? heightOffset : 0),
        ),
    );

const flyToTrack = (
    viewer: Cesium.Viewer,
    positions: Cesium.Cartesian3[],
    useTerrainCenter: boolean,
) => {
    const sphere = Cesium.BoundingSphere.fromPoints(positions);
    if (!sphere) return;

    const radius = Math.max(sphere.radius ?? 60, 60);
    let center = sphere.center;

    // 贴地模式下点位高度是 0，相机目标点要换成地形高度，否则会看向地下
    if (useTerrainCenter) {
        const carto = Cesium.Cartographic.fromCartesian(center);
        if (carto) {
            const groundHeight = viewer.scene.globe.getHeight(carto) ?? 0;
            center = Cesium.Cartesian3.fromRadians(
                carto.longitude,
                carto.latitude,
                groundHeight,
            );
        }
    }

    viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(center, radius), {
        duration: 1.2,
        offset: new Cesium.HeadingPitchRange(
            0,
            Cesium.Math.toRadians(-55),
            radius * 3 + 200,
        ),
    });
};

/** 清除当前巡检轨迹 */
export const clearInspectorTrack = () => {
    drawToken += 1;

    const viewer = activeViewer;
    if (viewer && !viewer.isDestroyed()) {
        for (const entity of trackEntities) {
            viewer.entities.remove(entity);
        }

        if (surfacePrimitive && !surfacePrimitive.isDestroyed()) {
            viewer.scene.primitives.remove(surfacePrimitive);
        }

        if (groundPrimitive && !groundPrimitive.isDestroyed()) {
            viewer.scene.groundPrimitives.remove(groundPrimitive);
        }

        viewer.scene.requestRender();
    }

    trackEntities = [];
    surfacePrimitive = null;
    groundPrimitive = null;
};

/**
 * 绘制巡检轨迹
 * @param viewer Cesium Viewer
 * @param points 接口返回的点位（lng / lat）
 */
export const drawInspectorTrack = async (
    viewer: Cesium.Viewer | null | undefined,
    points: InspectorTrackPoint[],
    options: InspectorTrackOptions = {},
) => {
    if (!viewer || viewer.isDestroyed()) return;

    activeViewer = viewer;

    // 每次点击任务都重画，先清掉上一条（同时让上一次未完成的绘制失效）
    clearInspectorTrack();
    const token = drawToken;

    const cartographics = toCartographics(points);
    if (cartographics.length === 0) return;

    const color = options.color ?? DEFAULT_COLOR;
    const width = options.width ?? DEFAULT_WIDTH;
    const heightOffset = options.heightOffset ?? DEFAULT_HEIGHT_OFFSET;
    const useOverlay = options.mode === "overlay";

    let heights: number[] | null = null;
    if (!useOverlay) {
        heights = await resolveHeights(viewer, cartographics);
        // 采样期间又点了别的任务 / 组件已卸载，直接放弃这次绘制
        if (token !== drawToken || viewer.isDestroyed()) return;
    }

    // 地形高度一个都拿不到（地形服务异常）时退回贴地线，至少保证轨迹能看到
    const useGroundLine = !heights;
    if (useGroundLine && !useOverlay) {
        console.warn(
            "[inspectorTrack] 未取到地形高度，已退回贴地线；此时线可能浮在模型上方",
        );
    }
    const positions = toPositions(cartographics, heights, heightOffset);

    if (positions.length > 1) {
        if (useGroundLine) {
            groundPrimitive = viewer.scene.groundPrimitives.add(
                new Cesium.GroundPolylinePrimitive({
                    geometryInstances: new Cesium.GeometryInstance({
                        geometry: new Cesium.GroundPolylineGeometry({
                            positions,
                            width,
                        }),
                        attributes: {
                            color: Cesium.ColorGeometryInstanceAttribute.fromColor(color),
                        },
                    }),
                    appearance: new Cesium.PolylineColorAppearance({
                        translucent: color.alpha < 1,
                    }),
                    asynchronous: false,
                }),
            );
        } else {
            // 世界坐标折线：参与常规深度测试，缩放时也会被建筑模型正确遮挡
            surfacePrimitive = viewer.scene.primitives.add(
                new Cesium.Primitive({
                    geometryInstances: new Cesium.GeometryInstance({
                        geometry: new Cesium.PolylineGeometry({
                            positions,
                            width,
                            vertexFormat: Cesium.PolylineColorAppearance.VERTEX_FORMAT,
                        }),
                        attributes: {
                            color: Cesium.ColorGeometryInstanceAttribute.fromColor(color),
                        },
                    }),
                    appearance: new Cesium.PolylineColorAppearance({
                        translucent: color.alpha < 1,
                    }),
                    asynchronous: false,
                }),
            );
        }
    }

    if (options.showEndpoints !== false) {
        const endpointStyle = {
            image: START_ICON,
            width: ICON_WIDTH,
            height: ICON_HEIGHT,
            // 图标尖端对准坐标点
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
        };

        trackEntities.push(
            viewer.entities.add({
                position: positions[0],
                billboard: { ...endpointStyle },
            }),
        );

        if (positions.length > 1) {
            trackEntities.push(
                viewer.entities.add({
                    position: positions[positions.length - 1],
                    billboard: { ...endpointStyle, image: END_ICON },
                }),
            );
        }
    }

    if (options.flyTo !== false) {
        flyToTrack(viewer, positions, useGroundLine);
    }

    viewer.scene.requestRender();
};
