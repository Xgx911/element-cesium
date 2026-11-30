import * as Cesium from "cesium";
// Turf 负责把道路中心线扩成面，解决 corridor 急弯处边线贴合差的问题。
import buffer from "@turf/buffer";
import { lineString } from "@turf/helpers";
import { lineList } from "./line";

declare const globelvar: any;

const DEMO_ID_PREFIX = "rail-route-train-";
const TRAIN_ENTITY_ID = `${DEMO_ID_PREFIX}entity`;
const ROAD_BASE_ENTITY_ID = `${DEMO_ID_PREFIX}road-base`;
const ROAD_SURFACE_ID = `${DEMO_ID_PREFIX}road-surface`;
const ROAD_EDGE_LINE_ID = `${DEMO_ID_PREFIX}road-edge-line`;
const ROAD_INNER_SURFACE_ID = `${DEMO_ID_PREFIX}road-inner-surface`;
const ROAD_CENTER_LINE_ID_PREFIX = `${DEMO_ID_PREFIX}road-center-dash-`;

// 轨迹插值越密，车头朝向越稳定，但开启时计算量也越大。
const ROUTE_STEP_METERS = 12;
// 车辆速度，单位米/秒。
const VEHICLE_SPEED = 45;
// 车辆不直接开到终点，而是在终点前多少米停下；道路和终点特效仍然保留到真实终点。
const VEHICLE_STOP_BEFORE_END_METERS = 15;
// 车辆整体抬高，避免模型底盘压进路面。
const MODEL_HEIGHT_OFFSET = 1.2;
const MODEL_SCALE = 2;
// 如果车头方向不对，就改这里。
const MODEL_HEADING_OFFSET_DEGREES = -90;

// 道路相关参数。
const ROAD_WIDTH_METERS = 10;
// 中心虚线按照真实路线距离切分，下面两个值分别控制实线段和空白段长度。
const ROAD_CENTER_DASH_LENGTH_METERS = 9;
const ROAD_CENTER_GAP_LENGTH_METERS = 8;
const ROAD_CENTER_LINE_WIDTH = 1.4;
// 道路由多层 buffer 面叠加：灰色路基、深色路面、白色边线、内层深色路面。
const ROAD_BASE_WIDTH_METERS = ROAD_WIDTH_METERS + 2.2;
const ROAD_EDGE_LINE_OUTER_WIDTH_METERS = ROAD_WIDTH_METERS - 0.8;
const ROAD_EDGE_LINE_INNER_WIDTH_METERS = ROAD_WIDTH_METERS - 1.55;
// 起点位置有消防局 3D Tiles，路面从起点裁掉一段，避免路面盖住模型。
const ROAD_START_OFFSET_METERS = 10;
// buffer 的 steps 控制弯道圆滑程度；值越大越圆，但多边形也越复杂。
const ROAD_BUFFER_STEPS = 18;
// 长线路分块 buffer，避免 Turf 处理超长 LineString 时生成复杂自交多边形。
const ROAD_BUFFER_CHUNK_POINTS = 360;
// 贴地 polygon 用 zIndex 控制层级，数字越大越靠上。
const ROAD_BASE_Z_INDEX = 10;
const ROAD_SURFACE_Z_INDEX = 11;
const ROAD_EDGE_LINE_Z_INDEX = 12;
const ROAD_INNER_SURFACE_Z_INDEX = 13;
const ROAD_CENTER_LINE_Z_INDEX = 14;

// 锁定视角参数。
const CAMERA_DIRECTION_SAMPLE_SECONDS = 0.12;
const CAMERA_FOLLOW_DISTANCE = 34;
const CAMERA_FOLLOW_HEIGHT = 14;
const CAMERA_LOOK_AHEAD_DISTANCE = 18;
const CAMERA_TARGET_HEIGHT = 3.5;

type RouteData = {
    // 道路面绘制用的路线，可以为了避让模型裁剪起点。
    roadPositions: Cesium.Cartesian3[];
    // 车辆动画用的完整路线，经过插值和地形采样，保证行驶贴地且朝向稳定。
    routePositions: Cesium.Cartesian3[];
};

// Turf polygon 坐标结构：第一圈是外环，后续圈是洞。
type RoadPolygonRing = number[][];
type RoadPolygon = RoadPolygonRing[];

export type EmergencyRoutePoint = {
    lng: number;
    lat: number;
};

export type RailTrainDemoOptions = {
    // 外部传入前端导航结果；不传时继续使用 lineList 做默认演示。
    routePoints?: EmergencyRoutePoint[];
};

export type RailTrainDemoController = {
    lockCamera: () => void;
    unlockCamera: () => void;
    destroy: () => void;
};

let activeDemoController: RailTrainDemoController | null = null;

const getRouteDegrees = (routePoints?: EmergencyRoutePoint[]) => {
    // 兼容旧演示：没有导航路线时仍然走本地写死的 lineList。
    const points = routePoints?.length ? routePoints : lineList;

    return points.flatMap((point) => {
        if (typeof point?.lng !== "number" || typeof point?.lat !== "number") {
            return [] as number[];
        }

        return [point.lng, point.lat];
    });
};

const getControlRoutePositions = (routePoints?: EmergencyRoutePoint[]) => {
    const routeDegrees = getRouteDegrees(routePoints);
    if (routeDegrees.length < 4) {
        return [] as Cesium.Cartesian3[];
    }

    return Cesium.Cartesian3.fromDegreesArray(routeDegrees);
};

// 沿着原始控制点补点，减少车辆转向抖动。
const interpolateRoutePositions = (
    positions: Cesium.Cartesian3[],
    stepMeters = ROUTE_STEP_METERS,
) => {
    if (positions.length < 2) {
        return positions;
    }

    const interpolated: Cesium.Cartesian3[] = [];

    for (let i = 0; i < positions.length - 1; i++) {
        const start = positions[i];
        const end = positions[i + 1];
        const distance = Cesium.Cartesian3.distance(start, end);
        const segmentCount = Math.max(1, Math.ceil(distance / stepMeters));

        for (let j = 0; j < segmentCount; j++) {
            const progress = j / segmentCount;
            interpolated.push(
                Cesium.Cartesian3.lerp(
                    start,
                    end,
                    progress,
                    new Cesium.Cartesian3(),
                ),
            );
        }
    }

    interpolated.push(Cesium.Cartesian3.clone(positions[positions.length - 1]));
    return interpolated;
};

// 对轨迹采样地形，让车辆动画贴着真实地表。
const sampleRoutePositionsOnTerrain = async (
    viewer: Cesium.Viewer,
    positions: Cesium.Cartesian3[],
) => {
    const terrainProvider = viewer.terrainProvider;
    if (
        !terrainProvider ||
        positions.length === 0 ||
        terrainProvider instanceof Cesium.EllipsoidTerrainProvider
    ) {
        return positions;
    }

    const chunkSize = 64;
    const sampledPositions: Cesium.Cartesian3[] = [];

    for (let i = 0; i < positions.length; i += chunkSize) {
        const chunk = positions.slice(i, i + chunkSize);
        const cartographics = chunk.map((position) =>
            Cesium.Cartographic.fromCartesian(position),
        );

        try {
            const sampledCartographics = await Cesium.sampleTerrainMostDetailed(
                terrainProvider,
                cartographics,
            );

            sampledCartographics.forEach((cartographic, index) => {
                const fallback = Cesium.Cartographic.fromCartesian(chunk[index]);
                sampledPositions.push(
                    Cesium.Cartesian3.fromRadians(
                        cartographic.longitude,
                        cartographic.latitude,
                        Number.isFinite(cartographic.height)
                            ? cartographic.height
                            : fallback.height || 0,
                    ),
                );
            });
        } catch (error) {
            sampledPositions.push(...chunk);
        }

        // 分帧释放主线程，避免点击开启后页面瞬间卡住。
        await new Promise((resolve) => setTimeout(resolve, 0));
    }

    return sampledPositions;
};

const liftPositions = (
    positions: Cesium.Cartesian3[],
    heightOffset: number,
) => {
    return positions.map((position) => {
        const cartographic = Cesium.Cartographic.fromCartesian(position);
        return Cesium.Cartesian3.fromRadians(
            cartographic.longitude,
            cartographic.latitude,
            (cartographic.height || 0) + heightOffset,
        );
    });
};

const trimRouteStart = (
    positions: Cesium.Cartesian3[],
    offsetMeters: number,
) => {
    // 从道路起点裁掉指定距离，只影响道路面，不影响车辆真实导航路径。
    if (positions.length < 2 || offsetMeters <= 0) {
        return positions;
    }

    let remainingOffset = offsetMeters;

    for (let index = 0; index < positions.length - 1; index++) {
        const start = positions[index];
        const end = positions[index + 1];
        const segmentDistance = Cesium.Cartesian3.distance(start, end);

        // 跳过重复点或极短线段，避免后续比例计算除以接近 0 的长度。
        if (segmentDistance <= Cesium.Math.EPSILON7) {
            continue;
        }

        if (remainingOffset > segmentDistance) {
            remainingOffset -= segmentDistance;
            continue;
        }

        const trimmedStart = Cesium.Cartesian3.lerp(
            start,
            end,
            remainingOffset / segmentDistance,
            new Cesium.Cartesian3(),
        );
        // 新起点落在当前线段内，后续原始点全部保留，保证路线形状不变。
        return [trimmedStart, ...positions.slice(index + 1)];
    }

    return positions;
};

/**
 * 从路线终点往回裁剪一段距离，得到车辆真正要行驶的路径。
 *
 * 这里不能直接删除最后一个点，因为点与点之间的距离不是固定的：
 * 1. 路线来自导航结果，原始点位可能稀疏也可能密集；
 * 2. 后面又经过地形采样，高程会参与 Cartesian3 距离计算；
 * 3. 需要让车辆准确停在“终点前 offsetMeters 米”的位置。
 *
 * 实现方式：
 * - 从最后一个点开始，沿路线倒着累计每段长度；
 * - 当累计距离覆盖 offsetMeters 时，说明停车点落在当前线段中；
 * - 用 Cesium.Cartesian3.lerp 在当前线段上插值出这个停车点；
 * - 返回“起点到停车点”的新数组，供车辆动画使用。
 *
 * 如果整条路线长度不足 offsetMeters，则返回原路线。
 * 这样可以避免只剩一个点导致 SampledPositionProperty 无法形成有效动画。
 */
const trimRouteEnd = (
    positions: Cesium.Cartesian3[],
    offsetMeters: number,
) => {
    if (positions.length < 2 || offsetMeters <= 0) {
        return positions;
    }

    let remainingOffset = offsetMeters;

    for (let index = positions.length - 1; index > 0; index--) {
        const start = positions[index - 1];
        const end = positions[index];
        const segmentDistance = Cesium.Cartesian3.distance(start, end);

        // 跳过重复点或极短线段，避免除以接近 0 的长度造成插值异常。
        if (segmentDistance <= Cesium.Math.EPSILON7) {
            continue;
        }

        if (remainingOffset > segmentDistance) {
            remainingOffset -= segmentDistance;
            continue;
        }

        // 停车点在 start -> end 这段线上，位置是从 end 往 start 回退 remainingOffset 米。
        const stopPosition = Cesium.Cartesian3.lerp(
            end,
            start,
            remainingOffset / segmentDistance,
            new Cesium.Cartesian3(),
        );
        const trimmedPositions = [...positions.slice(0, index), stopPosition];

        // 如果停车点恰好贴近第一个点，保留原路线，避免生成少于 2 个点的动画路径。
        return trimmedPositions.length >= 2 ? trimmedPositions : positions;
    }

    return positions;
};

const getRouteCoordinates = (positions: Cesium.Cartesian3[]) => {
    // Turf 只能处理经纬度数组，所以把 Cesium Cartesian3 转成 [lng, lat]。
    const coordinates: number[][] = [];
    let previousCoordinate: number[] | null = null;

    positions.forEach((position) => {
        const cartographic = Cesium.Cartographic.fromCartesian(position);
        const coordinate = [
            Number(Cesium.Math.toDegrees(cartographic.longitude).toFixed(6)),
            Number(Cesium.Math.toDegrees(cartographic.latitude).toFixed(6)),
        ];

        if (
            !previousCoordinate ||
            previousCoordinate[0] !== coordinate[0] ||
            previousCoordinate[1] !== coordinate[1]
        ) {
            // 删除连续重复坐标，减少 Turf buffer 产生无效几何的概率。
            coordinates.push(coordinate);
            previousCoordinate = coordinate;
        }
    });

    return coordinates;
};

const flattenRing = (ring: RoadPolygonRing) => {
    // Cesium.Cartesian3.fromDegreesArray 需要 [lng, lat, lng, lat...] 这种扁平数组。
    return ring.flatMap(([lng, lat]) => [lng, lat]);
};

const createRoadBufferPolygons = (
    routePositions: Cesium.Cartesian3[],
    widthMeters: number,
) => {
    // 以道路中心线为基准向两侧扩 width / 2 米，得到一层道路面。
    const coordinates = getRouteCoordinates(routePositions);
    if (coordinates.length < 2) {
        return [] as RoadPolygon[];
    }

    const buffered = buffer(
        lineString(coordinates),
        widthMeters / 2,
        {
            units: "meters",
            // steps 决定转角圆滑程度，用来避免 90 度拐弯处出现直角边。
            steps: ROAD_BUFFER_STEPS,
        },
    );
    const geometry = buffered?.geometry;
    if (!geometry) {
        return [] as RoadPolygon[];
    }

    if (geometry.type === "Polygon") {
        // 连续简单道路通常返回单个 Polygon。
        return [geometry.coordinates as RoadPolygon];
    }

    if (geometry.type === "MultiPolygon") {
        // 复杂或分块道路可能返回 MultiPolygon，统一拆成多个 Polygon 渲染。
        return geometry.coordinates as RoadPolygon[];
    }

    return [] as RoadPolygon[];
};

const createChunkedRoadBufferPolygons = (
    routePositions: Cesium.Cartesian3[],
    widthMeters: number,
) => {
    // 短路线直接 buffer；长路线分块处理，降低单次几何计算复杂度。
    if (routePositions.length <= ROAD_BUFFER_CHUNK_POINTS) {
        return createRoadBufferPolygons(routePositions, widthMeters);
    }

    const polygons: RoadPolygon[] = [];
    for (
        let index = 0;
        index < routePositions.length - 1;
        index += ROAD_BUFFER_CHUNK_POINTS - 1
    ) {
        // 分块时保留一个重叠点，避免相邻块之间出现缝隙。
        const chunk = routePositions.slice(
            index,
            Math.min(routePositions.length, index + ROAD_BUFFER_CHUNK_POINTS),
        );
        polygons.push(...createRoadBufferPolygons(chunk, widthMeters));
    }

    return polygons;
};

const addRoadPolygon = (
    viewer: Cesium.Viewer,
    id: string,
    polygon: RoadPolygon,
    material: Cesium.MaterialProperty | Cesium.Color,
    zIndex: number,
) => {
    if (!polygon.length) {
        return;
    }

    // Turf 坐标第一圈是外环，后续圈是洞；Cesium 用 hierarchy.holes 表达洞。
    const outerRing = polygon[0];
    const holeRings = polygon.slice(1);

    viewer.entities.add({
        id,
        polygon: {
            hierarchy: {
                positions: Cesium.Cartesian3.fromDegreesArray(flattenRing(outerRing)),
                holes: holeRings.map((ring) => ({
                    positions: Cesium.Cartesian3.fromDegreesArray(flattenRing(ring)),
                })),
            },
            material,
            // 关闭逐点高度，配合 TERRAIN classification 让道路面贴地显示。
            perPositionHeight: false,
            classificationType: Cesium.ClassificationType.TERRAIN,
            zIndex,
        },
    });
};

const createDashedLineSegments = (
    positions: Cesium.Cartesian3[],
    dashLengthMeters: number,
    gapLengthMeters: number,
) => {
    if (positions.length < 2) {
        return [] as Cesium.Cartesian3[][];
    }

    const segments: Cesium.Cartesian3[][] = [];
    const cycleLength = dashLengthMeters + gapLengthMeters;
    let currentSegment: Cesium.Cartesian3[] | null = null;
    let patternOffset = 0;

    for (let i = 1; i < positions.length; i++) {
        let localStart = Cesium.Cartesian3.clone(positions[i - 1]);
        const segmentEnd = positions[i];
        let remainingDistance = Cesium.Cartesian3.distance(localStart, segmentEnd);

        if (remainingDistance <= Cesium.Math.EPSILON7) {
            continue;
        }

        while (remainingDistance > Cesium.Math.EPSILON7) {
            const isDash = patternOffset < dashLengthMeters;
            const remainInPattern = isDash
                ? dashLengthMeters - patternOffset
                : cycleLength - patternOffset;
            const advanceDistance = Math.min(remainingDistance, remainInPattern);
            const nextPoint = Cesium.Cartesian3.lerp(
                localStart,
                segmentEnd,
                advanceDistance / remainingDistance,
                new Cesium.Cartesian3(),
            );

            if (isDash) {
                if (!currentSegment) {
                    currentSegment = [Cesium.Cartesian3.clone(localStart)];
                }
                currentSegment.push(nextPoint);
            } else if (currentSegment && currentSegment.length > 1) {
                segments.push(currentSegment);
                currentSegment = null;
            }

            localStart = nextPoint;
            remainingDistance -= advanceDistance;
            patternOffset += advanceDistance;

            if (patternOffset >= cycleLength - Cesium.Math.EPSILON7) {
                patternOffset = 0;
            }
        }
    }

    if (currentSegment && currentSegment.length > 1) {
        segments.push(currentSegment);
    }

    return segments;
};

const removeRailTrainEntities = (viewer: Cesium.Viewer) => {
    const removeIds: string[] = [];

    for (const entity of viewer.entities.values) {
        if (
            typeof entity.id === "string" &&
            entity.id.startsWith(DEMO_ID_PREFIX)
        ) {
            removeIds.push(entity.id);
        }
    }

    removeIds.forEach((id) => {
        viewer.entities.removeById(id);
    });
};

const resetViewerAfterDemo = (viewer: Cesium.Viewer) => {
    viewer.trackedEntity = undefined;
    viewer.scene.screenSpaceCameraController.enableInputs = true;
    viewer.clock.shouldAnimate = false;
    viewer.clock.multiplier = 1;
    viewer.clock.clockRange = Cesium.ClockRange.UNBOUNDED;
};

export const clearRailTrainDemo = (viewer: Cesium.Viewer) => {
    if (activeDemoController) {
        activeDemoController.destroy();
        activeDemoController = null;
        return;
    }

    removeRailTrainEntities(viewer);
    resetViewerAfterDemo(viewer);
};

const createRoadData = async (
    viewer: Cesium.Viewer,
    routePoints?: EmergencyRoutePoint[],
): Promise<RouteData | null> => {
    // routePoints 来自四川前端导航；为空时使用默认 lineList，便于单独调试道路动画。
    const controlPositions = getControlRoutePositions(routePoints);
    if (controlPositions.length < 2) {
        return null;
    }

    const interpolatedPositions = interpolateRoutePositions(controlPositions);
    const routePositions = await sampleRoutePositionsOnTerrain(
        viewer,
        interpolatedPositions,
    );
    return {
        // 道路面使用控制点生成，形状更干净；起点裁剪给消防局模型留出空间。
        roadPositions: trimRouteStart(controlPositions, ROAD_START_OFFSET_METERS),
        // 车辆路径使用密集采样点，转向、贴地和锁定视角都更稳定。
        routePositions,
    };
};

const addRoad = (viewer: Cesium.Viewer, routeData: RouteData) => {
    const roadPositions = routeData.roadPositions;
    // 四层道路面都来自同一条中心线，只是 buffer 宽度不同。
    const roadBasePolygons = createChunkedRoadBufferPolygons(
        roadPositions,
        ROAD_BASE_WIDTH_METERS,
    );
    const roadSurfacePolygons = createChunkedRoadBufferPolygons(
        roadPositions,
        ROAD_WIDTH_METERS,
    );
    const roadEdgeLinePolygons = createChunkedRoadBufferPolygons(
        roadPositions,
        ROAD_EDGE_LINE_OUTER_WIDTH_METERS,
    );
    const roadInnerSurfacePolygons = createChunkedRoadBufferPolygons(
        roadPositions,
        ROAD_EDGE_LINE_INNER_WIDTH_METERS,
    );

    // 灰色路基：最底层，略宽于主路面，形成外侧灰边。
    roadBasePolygons.forEach((roadBasePolygon, index) => {
        addRoadPolygon(
            viewer,
            `${ROAD_BASE_ENTITY_ID}-${index}`,
            roadBasePolygon,
            Cesium.Color.fromCssColorString("#596064").withAlpha(0.92),
            ROAD_BASE_Z_INDEX,
        );
    });
    // 深色主路面：覆盖在灰色路基上，是道路主体颜色。
    roadSurfacePolygons.forEach((roadSurfacePolygon, index) => {
        addRoadPolygon(
            viewer,
            `${ROAD_SURFACE_ID}-${index}`,
            roadSurfacePolygon,
            Cesium.Color.fromCssColorString("#2f3337").withAlpha(0.96),
            ROAD_SURFACE_Z_INDEX,
        );
    });
    // 白色边线层：先铺一整层较窄白色面。
    roadEdgeLinePolygons.forEach((roadEdgeLinePolygon, index) => {
        addRoadPolygon(
            viewer,
            `${ROAD_EDGE_LINE_ID}-${index}`,
            roadEdgeLinePolygon,
            Cesium.Color.WHITE.withAlpha(0.82),
            ROAD_EDGE_LINE_Z_INDEX,
        );
    });
    // 内层深色路面：盖住白色面的中间部分，只留下左右两侧白边。
    roadInnerSurfacePolygons.forEach((roadInnerSurfacePolygon, index) => {
        addRoadPolygon(
            viewer,
            `${ROAD_INNER_SURFACE_ID}-${index}`,
            roadInnerSurfacePolygon,
            Cesium.Color.fromCssColorString("#2f3337").withAlpha(0.98),
            ROAD_INNER_SURFACE_Z_INDEX,
        );
    });

    createDashedLineSegments(
        roadPositions,
        ROAD_CENTER_DASH_LENGTH_METERS,
        ROAD_CENTER_GAP_LENGTH_METERS,
    ).forEach((positions, index) => {
        // 中心虚线按真实距离切段后用 corridor 绘制，保证每一段宽度一致并贴地。
        viewer.entities.add({
            id: `${ROAD_CENTER_LINE_ID_PREFIX}${index}`,
            corridor: {
                positions,
                width: ROAD_CENTER_LINE_WIDTH,
                cornerType: Cesium.CornerType.ROUNDED,
                material: Cesium.Color.fromCssColorString("#d7aa25").withAlpha(0.88),
                classificationType: Cesium.ClassificationType.TERRAIN,
                zIndex: ROAD_CENTER_LINE_Z_INDEX,
            },
        });
    });
};

const createSampledPosition = (positions: Cesium.Cartesian3[]) => {
    const sampledPosition = new Cesium.SampledPositionProperty();
    const start = Cesium.JulianDate.now();
    let elapsedSeconds = 0;

    sampledPosition.addSample(start, positions[0]);

    for (let i = 1; i < positions.length; i++) {
        const distance = Cesium.Cartesian3.distance(
            positions[i - 1],
            positions[i],
        );
        const segmentSeconds = Math.max(distance / VEHICLE_SPEED, 0.2);
        elapsedSeconds += segmentSeconds;

        const sampleTime = Cesium.JulianDate.addSeconds(
            start,
            elapsedSeconds,
            new Cesium.JulianDate(),
        );
       
        sampledPosition.addSample(sampleTime, positions[i]);
    }
console.log("车辆总运行时间（秒）:", elapsedSeconds);
console.log("车辆总运行时间（分钟）:", elapsedSeconds / 60);
    sampledPosition.setInterpolationOptions({
        interpolationDegree: 1,
        interpolationAlgorithm: Cesium.LinearApproximation,
    });
    // 车辆到达最后一个采样点后保持在停车点；不要让实体因时间超过 stop 而消失。
    sampledPosition.forwardExtrapolationType = Cesium.ExtrapolationType.HOLD;
    sampledPosition.forwardExtrapolationDuration = 0;

    return {
        sampledPosition,
        start,
        stop: Cesium.JulianDate.addSeconds(
            start,
            elapsedSeconds,
            new Cesium.JulianDate(),
        ),
    };
};

// 锁定视角时，每帧把相机放到车后方并看向车头前方。
const createCameraLocker = (
    viewer: Cesium.Viewer,
    positionProperty: Cesium.PositionProperty,
) => {
    let isLocked = false;

    const previousTime = new Cesium.JulianDate();
    const nextTime = new Cesium.JulianDate();
    const scratchCurrentPosition = new Cesium.Cartesian3();
    const scratchPreviousPosition = new Cesium.Cartesian3();
    const scratchNextPosition = new Cesium.Cartesian3();
    const scratchForward = new Cesium.Cartesian3(1, 0, 0);
    const scratchLastForward = new Cesium.Cartesian3(1, 0, 0);
    const scratchUp = new Cesium.Cartesian3();
    const scratchCameraPosition = new Cesium.Cartesian3();
    const scratchTargetPosition = new Cesium.Cartesian3();
    const scratchDirection = new Cesium.Cartesian3();
    const scratchRight = new Cesium.Cartesian3();
    const scratchCameraUp = new Cesium.Cartesian3();
    const scratchHeightOffset = new Cesium.Cartesian3();
    const scratchLookAheadOffset = new Cesium.Cartesian3();
    const scratchTargetHeightOffset = new Cesium.Cartesian3();

    const updateLockedCamera = () => {
        if (!isLocked) {
            return;
        }

        const time = viewer.clock.currentTime;
        const currentPosition = positionProperty.getValue(
            time,
            scratchCurrentPosition,
        );

        if (!currentPosition) {
            return;
        }

        const prevSampleTime = Cesium.JulianDate.addSeconds(
            time,
            -CAMERA_DIRECTION_SAMPLE_SECONDS,
            previousTime,
        );
        const nextSampleTime = Cesium.JulianDate.addSeconds(
            time,
            CAMERA_DIRECTION_SAMPLE_SECONDS,
            nextTime,
        );

        const previousPosition =
            positionProperty.getValue(prevSampleTime, scratchPreviousPosition) ||
            currentPosition;
        const nextPosition =
            positionProperty.getValue(nextSampleTime, scratchNextPosition) ||
            currentPosition;

        Cesium.Cartesian3.subtract(
            nextPosition,
            previousPosition,
            scratchForward,
        );

        if (
            Cesium.Cartesian3.magnitudeSquared(scratchForward) <=
            Cesium.Math.EPSILON10
        ) {
            Cesium.Cartesian3.clone(scratchLastForward, scratchForward);
        } else {
            Cesium.Cartesian3.normalize(scratchForward, scratchForward);
            Cesium.Cartesian3.clone(scratchForward, scratchLastForward);
        }

        Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(
            currentPosition,
            scratchUp,
        );

        Cesium.Cartesian3.multiplyByScalar(
            scratchForward,
            -CAMERA_FOLLOW_DISTANCE,
            scratchCameraPosition,
        );
        Cesium.Cartesian3.add(
            currentPosition,
            scratchCameraPosition,
            scratchCameraPosition,
        );
        Cesium.Cartesian3.multiplyByScalar(
            scratchUp,
            CAMERA_FOLLOW_HEIGHT,
            scratchHeightOffset,
        );
        Cesium.Cartesian3.add(
            scratchCameraPosition,
            scratchHeightOffset,
            scratchCameraPosition,
        );

        Cesium.Cartesian3.multiplyByScalar(
            scratchForward,
            CAMERA_LOOK_AHEAD_DISTANCE,
            scratchLookAheadOffset,
        );
        Cesium.Cartesian3.add(
            currentPosition,
            scratchLookAheadOffset,
            scratchTargetPosition,
        );
        Cesium.Cartesian3.multiplyByScalar(
            scratchUp,
            CAMERA_TARGET_HEIGHT,
            scratchTargetHeightOffset,
        );
        Cesium.Cartesian3.add(
            scratchTargetPosition,
            scratchTargetHeightOffset,
            scratchTargetPosition,
        );

        Cesium.Cartesian3.subtract(
            scratchTargetPosition,
            scratchCameraPosition,
            scratchDirection,
        );

        if (
            Cesium.Cartesian3.magnitudeSquared(scratchDirection) <=
            Cesium.Math.EPSILON10
        ) {
            return;
        }

        Cesium.Cartesian3.normalize(scratchDirection, scratchDirection);
        Cesium.Cartesian3.cross(scratchDirection, scratchUp, scratchRight);

        if (
            Cesium.Cartesian3.magnitudeSquared(scratchRight) <=
            Cesium.Math.EPSILON10
        ) {
            Cesium.Cartesian3.cross(
                scratchDirection,
                Cesium.Cartesian3.UNIT_Z,
                scratchRight,
            );
        }

        Cesium.Cartesian3.normalize(scratchRight, scratchRight);
        Cesium.Cartesian3.cross(
            scratchRight,
            scratchDirection,
            scratchCameraUp,
        );
        Cesium.Cartesian3.normalize(scratchCameraUp, scratchCameraUp);

        viewer.camera.setView({
            destination: scratchCameraPosition,
            orientation: {
                direction: scratchDirection,
                up: scratchCameraUp,
            },
        });
    };

    viewer.scene.preRender.addEventListener(updateLockedCamera);

    return {
        lockCamera: () => {
            isLocked = true;
            viewer.trackedEntity = undefined;
            viewer.scene.screenSpaceCameraController.enableInputs = false;
            updateLockedCamera();
        },
        unlockCamera: () => {
            isLocked = false;
            viewer.trackedEntity = undefined;
            viewer.scene.screenSpaceCameraController.enableInputs = true;
        },
        destroy: () => {
            isLocked = false;
            viewer.scene.preRender.removeEventListener(updateLockedCamera);
            viewer.scene.screenSpaceCameraController.enableInputs = true;
            viewer.trackedEntity = undefined;
        },
    };
};

export const addRailTrainDemo = async (
    viewer: Cesium.Viewer,
    options: RailTrainDemoOptions = {},
): Promise<RailTrainDemoController | null> => {
    clearRailTrainDemo(viewer);

    const routeData = await createRoadData(viewer, options.routePoints);
    if (!routeData) {
        return null;
    }

    addRoad(viewer, routeData);

    // 道路、终点火焰、终点标记仍使用完整导航结果；
    // 这里只裁剪车辆动画路径，让车辆停在终点前 15 米处。
    const vehicleRoutePositions = trimRouteEnd(
        routeData.routePositions,
        VEHICLE_STOP_BEFORE_END_METERS,
    );
    const vehiclePositions = liftPositions(
        vehicleRoutePositions,
        MODEL_HEIGHT_OFFSET,
    );
    const { sampledPosition, start, stop } =
        createSampledPosition(vehiclePositions);

    viewer.clock.startTime = Cesium.JulianDate.clone(start);
    viewer.clock.stopTime = Cesium.JulianDate.clone(stop);
    viewer.clock.currentTime = Cesium.JulianDate.clone(start);
    // 火焰粒子也依赖 viewer.clock；如果用 CLAMPED，车到终点后全局时钟停住，火焰动画会冻结。
    // 这里让时钟继续向前走，车辆位置通过 forwardExtrapolationType 固定在停车点。
    viewer.clock.clockRange = Cesium.ClockRange.UNBOUNDED;
    viewer.clock.multiplier = 1;
    viewer.clock.shouldAnimate = true;

    // 车辆朝向跟速度方向走，再叠加一次模型本身的朝向修正。
    const velocityOrientation = new Cesium.VelocityOrientationProperty(
        sampledPosition,
    );
    const headingOffsetQuaternion = Cesium.Quaternion.fromAxisAngle(
        Cesium.Cartesian3.UNIT_Z,
        Cesium.Math.toRadians(MODEL_HEADING_OFFSET_DEGREES),
    );

    let lastTrainOrientation: Cesium.Quaternion | undefined;
    const trainOrientation = new Cesium.CallbackProperty((time) => {
        const baseOrientation = velocityOrientation.getValue(time);
        if (!baseOrientation) {
            return lastTrainOrientation
                ? Cesium.Quaternion.clone(lastTrainOrientation)
                : undefined;
        }

        lastTrainOrientation = Cesium.Quaternion.multiply(
            baseOrientation,
            headingOffsetQuaternion,
            new Cesium.Quaternion(),
        );

        return Cesium.Quaternion.clone(lastTrainOrientation);
    }, false);

    viewer.entities.add({
        id: TRAIN_ENTITY_ID,
        name: "应急救援",
        position: sampledPosition,
        orientation: trainOrientation,
        model: {
            uri: `${globelvar.projectUrl}/2che.glb`,
            minimumPixelSize: 36,
            maximumScale: 1200,
            scale: MODEL_SCALE,
            runAnimations: false,
            heightReference: Cesium.HeightReference.NONE,
        },
        label: {
            text: "应急救援",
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

    const cameraLocker = createCameraLocker(viewer, sampledPosition);

    const controller: RailTrainDemoController = {
        lockCamera: () => {
            cameraLocker.lockCamera();
        },
        unlockCamera: () => {
            cameraLocker.unlockCamera();
        },
        destroy: () => {
            cameraLocker.destroy();
            removeRailTrainEntities(viewer);
            resetViewerAfterDemo(viewer);

            if (activeDemoController === controller) {
                activeDemoController = null;
            }
        },
    };

    activeDemoController = controller;
    return controller;
};
