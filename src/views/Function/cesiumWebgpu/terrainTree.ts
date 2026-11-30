import * as Cesium from "cesium";
import { gcj02towgs84 } from "./resortGps";
const FOREST_ENTITY_PREFIX = "forest-tree-";
const TREE_GEOJSON_URL = `${globelvar.projectUrl}/LowPolyTrees.glb`;

let forestModelInstancesPrimitive: any = null;
const FOREST_MODEL_NEAR_DISTANCE = 12000;
const FOREST_LOD_MAX_DISTANCE = 180000;

const toWgs84 = (lng: number, lat: number) => {
    const [wgsLng, wgsLat] = gcj02towgs84(lng, lat);
    return { lng: wgsLng, lat: wgsLat };
};
//转换高德地图经纬度   GCJ-02 ----》 WGS84 
const fromGaodeDegrees = (lng: number, lat: number, height = 0) => {
    const { lng: wgsLng, lat: wgsLat } = toWgs84(lng, lat);
    return Cesium.Cartesian3.fromDegrees(wgsLng, wgsLat, height);
};



type ForestRenderNode = {
    id: string;
    modelMatrix: Cesium.Matrix4;
};

type ForestPatchTreeType = 1 | 2;

type ForestPatch = {
    id: string;
    // 1: glb 模型树，2: 材质几何树
    type: ForestPatchTreeType;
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

const FOREST_GROUND_CLEARANCE = 0.8;
const FOREST_MAX_SLOPE_CLEARANCE = 3.0;

const waitShort = (ms = 32) =>
    new Promise<void>((resolve) => setTimeout(() => resolve(), ms));

const forestPatches: ForestPatch[] = [
    // {
    //     id: "v7-west",
    //     type: 1,
    //     centerLng: 103.49472,
    //     centerLat: 30.194455,
    //     centerHeight: 545,
    //     radiusMeters: 320,
    //     count: 190,
    //     minSpacingMeters: 14,
    //     groundClearance: 2.4,
    //     maxSlopeClearance: 6,
    //     sampleRadiusScale: 1.55,
    // },
    {
        id: "v7-east",
        type: 1,
        centerLng: 103.592659,
        centerLat:  30.271269,
        centerHeight: 468.23,
        radiusMeters: 280,
        count: 150,
        minSpacingMeters: 12,
    },
    {
        id: "v7-jinnan",
        type: 1,
        // 树林片区中心点经度（GCJ-02）
        centerLng: 103.811804,
        // 树林片区中心点纬度（GCJ-02）
        centerLat: 30.358979,
        // 片区基准高程（米），当地形采样失败时作为兜底高度
        centerHeight: 467,
        // 片区半径（米），用于控制树林覆盖范围
        radiusMeters: 300,
        // 目标树木数量
        count: 500,
        // 最小树间距（米），防止分布过密
        minSpacingMeters: 12,
    },
];



export const clearForestTrees = (viewer: Cesium.Viewer) => {
    const removeIds: string[] = [];
    for (const entity of viewer.entities.values) {
        if (typeof entity.id === "string" && entity.id.startsWith(FOREST_ENTITY_PREFIX)) {
            removeIds.push(entity.id);
        }
    }
    for (const id of removeIds) {
        viewer.entities.removeById(id);
    }
    if (forestModelInstancesPrimitive) {
        viewer.scene.primitives.remove(forestModelInstancesPrimitive);
        forestModelInstancesPrimitive = null;
    }
};

const getRandomInRange = (min: number, max: number) => {
    return min + Math.random() * (max - min);
};


const buildForestTreeInstance = (
    patchId: string,
    index: number,
    seed: ForestTreeSeed,
    groundHeight: number,
): ForestRenderNode => {
    const treeId = `${FOREST_ENTITY_PREFIX}${patchId}-${index}`;
    const position = fromGaodeDegrees(seed.lng, seed.lat, groundHeight);
    const baseHeading = (seed.lng * 100000 + seed.lat * 100000) % 360;
    const heading = Cesium.Math.toRadians(baseHeading < 0 ? baseHeading + 360 : baseHeading);
    const fixedFrame = Cesium.Transforms.headingPitchRollToFixedFrame(
        position,
        new Cesium.HeadingPitchRoll(heading, 0, 0),
    );
    const modelScale = Cesium.Math.clamp(seed.crownHeight / 12, 0.8, 1.8);
    const scaleMatrix = Cesium.Matrix4.fromUniformScale(modelScale);
    const modelMatrix = Cesium.Matrix4.multiply(
        fixedFrame,
        scaleMatrix,
        new Cesium.Matrix4(),
    );

    return {
        id: `${treeId}-model`,
        modelMatrix,
    };
};



const addForestTreeGlbModel = (
    viewer: Cesium.Viewer,
    patchId: string,
    index: number,
    seed: ForestTreeSeed,
    groundHeight: number,
) => {
    const treeId = `${FOREST_ENTITY_PREFIX}${patchId}-${index}`;
    const position = fromGaodeDegrees(seed.lng, seed.lat, groundHeight);
    const baseHeading = (seed.lng * 100000 + seed.lat * 100000) % 360;
    const heading = Cesium.Math.toRadians(baseHeading < 0 ? baseHeading + 360 : baseHeading);
    const orientation = Cesium.Transforms.headingPitchRollQuaternion(
        position,
        new Cesium.HeadingPitchRoll(heading, 0, 0),
    );
    const modelScale = Cesium.Math.clamp(seed.crownHeight / 12, 0.8, 1.8);

    viewer.entities.add({
        id: `${treeId}-model`,
        position,
        orientation,
        model: {
            uri: TREE_GEOJSON_URL,
            scale: modelScale,
            minimumPixelSize: 24,
            maximumScale: 256,
        },
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
            0,
            FOREST_MODEL_NEAR_DISTANCE,
        ),
    });

    // 移除远景点占位，避免树底出现绿色点
};

const addForestTreeMaterial = (
    viewer: Cesium.Viewer,
    patchId: string,
    index: number,
    seed: ForestTreeSeed,
    groundHeight: number,
) => {
    const treeId = `${FOREST_ENTITY_PREFIX}${patchId}-${index}`;
    const trunkPosition = fromGaodeDegrees(
        seed.lng,
        seed.lat,
        groundHeight + seed.trunkHeight / 2,
    );
    const crownPosition = fromGaodeDegrees(
        seed.lng,
        seed.lat,
        groundHeight + seed.trunkHeight + seed.crownHeight / 2,
    );

    viewer.entities.add({
        id: `${treeId}-trunk`,
        position: trunkPosition,
        cylinder: {
            length: seed.trunkHeight,
            topRadius: seed.trunkRadius * 0.85,
            bottomRadius: seed.trunkRadius,
            material: new Cesium.ColorMaterialProperty(
                Cesium.Color.fromCssColorString("#6f4b2f").withAlpha(0.98),
            ),
        },
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 180000),
    });

    viewer.entities.add({
        id: `${treeId}-crown`,
        position: crownPosition,
        ellipsoid: {
            radii: new Cesium.Cartesian3(
                seed.crownRadius,
                seed.crownRadius,
                seed.crownHeight / 2,
            ),
            material: new Cesium.ColorMaterialProperty(
                Cesium.Color.fromCssColorString("#2d8a3d").withAlpha(0.95),
            ),
        },
        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 180000),
    });
};

const getAdaptiveGroundHeight = (
    viewer: Cesium.Viewer,
    gaodeLng: number,
    gaodeLat: number,
    fallbackHeight: number,
) => {
    const { lng: wgsLng, lat: wgsLat } = toWgs84(gaodeLng, gaodeLat);
    const cartographic = Cesium.Cartographic.fromDegrees(wgsLng, wgsLat);
    const terrainHeight = viewer.scene.globe.getHeight(cartographic);

    if (typeof terrainHeight === "number" && Number.isFinite(terrainHeight)) {
        return terrainHeight;
    }

    return fallbackHeight;
};

const buildTreeSampleOffsets = (sampleRadiusMeters: number) => {
    return [
        { x: 0, y: 0 },
        { x: sampleRadiusMeters, y: 0 },
        { x: -sampleRadiusMeters, y: 0 },
        { x: 0, y: sampleRadiusMeters },
        { x: 0, y: -sampleRadiusMeters },
        { x: sampleRadiusMeters * 0.75, y: sampleRadiusMeters * 0.75 },
        { x: sampleRadiusMeters * 0.75, y: -sampleRadiusMeters * 0.75 },
        { x: -sampleRadiusMeters * 0.75, y: sampleRadiusMeters * 0.75 },
        { x: -sampleRadiusMeters * 0.75, y: -sampleRadiusMeters * 0.75 },
    ];
};

const offsetGaodeCoordinate = (
    lng: number,
    lat: number,
    offsetX: number,
    offsetY: number,
) => {
    const latDegPerMeter = 1 / 111320;
    const lngDegPerMeter =
        1 / (111320 * Math.cos(Cesium.Math.toRadians(lat)));

    return {
        lng: lng + offsetX * lngDegPerMeter,
        lat: lat + offsetY * latDegPerMeter,
    };
};

const sampleGroundHeights = async (
    viewer: Cesium.Viewer,
    patch: ForestPatch,
    seeds: ForestTreeSeed[],
    fallbackHeight: number,
) => {
    // 将每棵树展开成多个周边采样点，用于估算坡地上的局部最高/最低地表
    const sampleMeta = seeds.flatMap((seed, seedIndex) => {
        const sampleRadiusMeters = Math.max(
            seed.trunkRadius * 3,
            seed.crownRadius * 0.75,
        ) * (patch.sampleRadiusScale ?? 1);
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
    // source: 0=未命中, 1=scene clamp, 2=terrain, 3=globe.getHeight, 4=centerHeight 兜底
    const heightSource = new Array<number>(seeds.length).fill(0);

    const mergeHeight = (
        seedIndex: number,
        nextHeight: number | undefined,
        source: number,
    ) => {
        if (typeof nextHeight !== "number" || !Number.isFinite(nextHeight)) return;
        heights[seedIndex] = Math.max(heights[seedIndex], nextHeight);
        minHeights[seedIndex] = Math.min(minHeights[seedIndex], nextHeight);
        if (source > heightSource[seedIndex]) {
            heightSource[seedIndex] = source;
        }
    };

    // 优先贴合场景可见表面（地形 + 3D Tiles/模型）
    try {
        const scenePositions = sampleMeta.map((item) =>
            fromGaodeDegrees(item.lng, item.lat, 10000),
        );
        const clampedPositions = await viewer.scene.clampToHeightMostDetailed(
            scenePositions,
        );

        clampedPositions.forEach((position, index) => {
            if (!position) return;
            const cartographic = Cesium.Cartographic.fromCartesian(position);
            if (typeof cartographic.height === "number" && Number.isFinite(cartographic.height)) {
                mergeHeight(sampleMeta[index].seedIndex, cartographic.height, 1);
            }
        });
    } catch (error) {
        console.warn("场景表面高程采样失败，回退 terrain 采样", error);
    }

    // 次优先：从 terrain provider 采样地形高程
    let sampledTerrain = false;
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const sampled = await Cesium.sampleTerrainMostDetailed(
                viewer.terrainProvider,
                points,
            );

            sampled.forEach((point, index) => {
                if (typeof point.height === "number" && Number.isFinite(point.height)) {
                    mergeHeight(sampleMeta[index].seedIndex, point.height, 2);
                    sampledTerrain = true;
                }
            });
            break;
        } catch (error) {
            if (attempt === 2) {
                console.warn("地形高程采样失败，回退到本地高度推断", error);
            } else {
                await waitShort();
            }
        }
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
        heightSource[index] = adaptiveHeight === fallbackHeight ? 4 : 3;
    });

    const sourceStats = { scene: 0, terrain: 0, globe: 0, fallbackCenter: 0 };
    for (const source of heightSource) {
        if (source === 1) sourceStats.scene += 1;
        else if (source === 2) sourceStats.terrain += 1;
        else if (source === 3) sourceStats.globe += 1;
        else sourceStats.fallbackCenter += 1;
    }
    if (!sampledTerrain || sourceStats.fallbackCenter > Math.floor(seeds.length * 0.3)) {
        console.warn("树林地形采样命中偏低", {
            patchId: patch.id,
            total: seeds.length,
            ...sourceStats,
            fallbackHeight,
        });
    }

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

const addForestPatch = async (
    viewer: Cesium.Viewer,
    patch: ForestPatch,
    modelInstanceEnabled: boolean,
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

    const heights = await sampleGroundHeights(
        viewer,
        patch,
        treeSeeds,
        patch.centerHeight,
    );
    const renderNodes: ForestRenderNode[] = [];
    for (let i = 0; i < treeSeeds.length; i++) {
        const seed = treeSeeds[i];
        const groundHeight = heights[i];

        if (patch.type === 2) {
            addForestTreeMaterial(viewer, patch.id, i, seed, groundHeight);
            continue;
        }

        if (modelInstanceEnabled) {
            renderNodes.push(buildForestTreeInstance(patch.id, i, seed, groundHeight));
        } else {
            addForestTreeGlbModel(viewer, patch.id, i, seed, groundHeight);
        }
    }
    return renderNodes;
};

export const addTerrainrees = async (Viewer: Cesium.Viewer) => {
    if (!Viewer) return;

    const viewer = Viewer as Cesium.Viewer;
    clearForestTrees(viewer);
    const ModelInstanceCollectionCtor = (Cesium as any).ModelInstanceCollection;
    const modelInstanceEnabled = typeof ModelInstanceCollectionCtor === "function";
    const allNodes: ForestRenderNode[] = [];

    // 先对片区中心做一次地形预热采样，降低首次大批量采样失败概率
    try {
        const centerPoints = forestPatches.map((patch) => {
            const { lng, lat } = toWgs84(patch.centerLng, patch.centerLat);
            return Cesium.Cartographic.fromDegrees(lng, lat);
        });
        await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, centerPoints);
    } catch (error) {
        console.warn("树林地形预热采样失败", error);
    }

    for (const patch of forestPatches) {
        const patchNodes = await addForestPatch(viewer, patch, modelInstanceEnabled);
        allNodes.push(...patchNodes);
    }

    if (modelInstanceEnabled && allNodes.length > 0) {
        forestModelInstancesPrimitive = viewer.scene.primitives.add(
            new ModelInstanceCollectionCtor({
                url: TREE_GEOJSON_URL,
                minimumPixelSize: 24,
                maximumScale: 256,
                instances: allNodes.map((node) => ({
                    modelMatrix: node.modelMatrix,
                    id: node.id,
                })),
            }),
        );
    } else if (!modelInstanceEnabled) {
        console.warn(
            "当前 Cesium 版本不支持 ModelInstanceCollection，已回退 entities.add(model) 渲染。",
        );
    }


    // const firstPatch = forestPatches[0];
    // if (firstPatch) {
    //   viewer.camera.flyTo({
    //     destination: fromGaodeDegrees(
    //       firstPatch.centerLng,
    //       firstPatch.centerLat,
    //       Math.max(firstPatch.centerHeight + 3000, 3000),
    //     ),
    //     orientation: {
    //       heading: viewer.camera.heading,
    //       pitch: Cesium.Math.toRadians(-45),
    //       roll: 0,
    //     },
    //     duration: 1.2,
    //   });
    // }
};