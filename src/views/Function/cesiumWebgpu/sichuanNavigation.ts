import * as Cesium from "cesium";

declare const globelvar: any;

const SICHUAN_NAVIGATION_ENTITY_PREFIX = "sichuan-navigation-";
// 前端离线道路图数据。这个文件由四川道路数据预处理得到，页面启动后按需 fetch。
const SICHUAN_ROAD_GRAPH_URL = `${globelvar.projectUrl}/modal/sichuan-roads/roads.graph.json`;
// 起终点图标由 canvas 生成，缓存 dataURL，避免每次切换点位都重新画图。
const routePointImageCache = new Map<string, string>();
// 当前道路图只覆盖四川附近，先做范围校验，避免用户点到外省后 A* 搜索无意义地跑完整图。
const SICHUAN_NAVIGATION_BOUNDS = {
    west: 97.0,
    south: 26.0,
    east: 109.5,
    north: 34.5,
};
// 默认车速只用于估算 duration，实际车辆动画速度在 TrainDemo.ts 里单独控制。
const DEFAULT_DRIVING_SPEED_MPS = 13.89;

export type SichuanNavigationPoint = {
    lng: number;
    lat: number;
    name?: string;
};

export type SichuanNavigationOptions = {
    start: SichuanNavigationPoint;
    end: SichuanNavigationPoint;
};

export type SichuanNavigationRoute = {
    coordinates: SichuanNavigationPoint[];
    distance: number;
    duration: number;
};

type RoadGraphCoordinate = [number, number];
type RoadGraphEdge = [number, number, RoadGraphCoordinate[]];

type RoadGraph = {
    format?: string;
    gridSize: number;
    nodes: RoadGraphCoordinate[];
    edges: RoadGraphEdge[][];
    grid: Record<string, number[]>;
};

type NearestRoadNode = {
    index: number;
    distance: number;
};

export const SICHUAN_NAVIGATION_SAMPLE_ROUTE: SichuanNavigationOptions = {
    start: {
        lng: 104.0633,
        lat: 30.6594,
        name: "成都",
    },
    end: {
        lng: 103.7656,
        lat: 29.5521,
        name: "乐山",
    },
};

// 道路图较大，只加载一次；后续规划复用同一个 Promise。
let roadGraphPromise: Promise<RoadGraph> | null = null;

const isPointInSichuanBounds = (point: SichuanNavigationPoint) => {
    return (
        point.lng >= SICHUAN_NAVIGATION_BOUNDS.west &&
        point.lng <= SICHUAN_NAVIGATION_BOUNDS.east &&
        point.lat >= SICHUAN_NAVIGATION_BOUNDS.south &&
        point.lat <= SICHUAN_NAVIGATION_BOUNDS.north
    );
};

const assertPointInSichuanBounds = (
    point: SichuanNavigationPoint,
    pointName: string,
) => {
    if (!isPointInSichuanBounds(point)) {
        throw new Error(`${pointName}不在四川范围内`);
    }
};

const getDistanceMeters = (
    first: SichuanNavigationPoint,
    second: SichuanNavigationPoint,
) => {
    // Haversine 球面距离，适合在经纬度道路图上做节点权重和 A* 启发式估算。
    const radius = 6371008.8;
    const firstLng = Cesium.Math.toRadians(first.lng);
    const firstLat = Cesium.Math.toRadians(first.lat);
    const secondLng = Cesium.Math.toRadians(second.lng);
    const secondLat = Cesium.Math.toRadians(second.lat);
    const deltaLng = secondLng - firstLng;
    const deltaLat = secondLat - firstLat;
    const value =
        Math.sin(deltaLat / 2) ** 2 +
        Math.cos(firstLat) * Math.cos(secondLat) * Math.sin(deltaLng / 2) ** 2;

    return radius * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const getNodePoint = (graph: RoadGraph, nodeIndex: number) => {
    const node = graph.nodes[nodeIndex];
    return {
        lng: node[0],
        lat: node[1],
    };
};

const loadRoadGraph = async () => {
    if (!roadGraphPromise) {
        roadGraphPromise = fetch(SICHUAN_ROAD_GRAPH_URL).then(async (response) => {
            if (!response.ok) {
                throw new Error(`前端道路数据加载失败：${response.status}`);
            }

            const graph = (await response.json()) as RoadGraph;
            // roads.graph.json 是压缩格式：nodes 保存坐标，edges 保存邻接边，grid 保存空间索引。
            if (
                graph.format !== "compressed" ||
                !Array.isArray(graph.nodes) ||
                !Array.isArray(graph.edges) ||
                !graph.grid
            ) {
                throw new Error("前端道路数据格式不正确");
            }

            return graph;
        });
    }

    return roadGraphPromise;
};

const findNearestRoadNode = (
    graph: RoadGraph,
    point: SichuanNavigationPoint,
): NearestRoadNode => {
    // grid 是按经纬度分桶的空间索引。先定位点击点所在格子，再逐圈向外找最近道路节点。
    const centerX = Math.floor(point.lng / graph.gridSize);
    const centerY = Math.floor(point.lat / graph.gridSize);
    let bestIndex = -1;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (let radius = 0; radius <= 8; radius++) {
        for (let x = centerX - radius; x <= centerX + radius; x++) {
            for (let y = centerY - radius; y <= centerY + radius; y++) {
                // radius > 0 时只检查当前外圈，内圈上一轮已经检查过，避免重复算距离。
                if (
                    radius > 0 &&
                    x > centerX - radius &&
                    x < centerX + radius &&
                    y > centerY - radius &&
                    y < centerY + radius
                ) {
                    continue;
                }

                const nodeIndexes = graph.grid[`${x}:${y}`];
                if (!nodeIndexes) continue;

                nodeIndexes.forEach((nodeIndex) => {
                    const distance = getDistanceMeters(point, getNodePoint(graph, nodeIndex));
                    if (distance < bestDistance) {
                        bestDistance = distance;
                        bestIndex = nodeIndex;
                    }
                });
            }
        }

        if (bestIndex >= 0 && bestDistance < 3000) {
            // 已找到 3 公里内的道路节点就提前结束，兼顾点击在空地上的容错和性能。
            break;
        }
    }

    if (bestIndex < 0) {
        throw new Error("附近没有可用于前端导航的道路节点");
    }

    return {
        index: bestIndex,
        distance: bestDistance,
    };
};

class MinHeap {
    private items: Array<[number, number]> = [];

    get size() {
        return this.items.length;
    }

    push(item: [number, number]) {
        // item[0] 是优先级，A* 中等于已走距离 + 到终点的启发式距离。
        this.items.push(item);
        this.bubbleUp(this.items.length - 1);
    }

    pop() {
        if (!this.items.length) return null;

        const top = this.items[0];
        const end = this.items.pop();
        if (end && this.items.length) {
            this.items[0] = end;
            this.sinkDown(0);
        }

        return top;
    }

    private bubbleUp(index: number) {
        const item = this.items[index];

        while (index > 0) {
            const parentIndex = Math.floor((index - 1) / 2);
            const parent = this.items[parentIndex];
            if (item[0] >= parent[0]) break;

            this.items[parentIndex] = item;
            this.items[index] = parent;
            index = parentIndex;
        }
    }

    private sinkDown(index: number) {
        const length = this.items.length;
        const item = this.items[index];

        while (true) {
            const leftIndex = index * 2 + 1;
            const rightIndex = leftIndex + 1;
            let swapIndex = -1;

            if (leftIndex < length && this.items[leftIndex][0] < item[0]) {
                swapIndex = leftIndex;
            }
            if (
                rightIndex < length &&
                this.items[rightIndex][0] <
                    (swapIndex === -1 ? item[0] : this.items[swapIndex][0])
            ) {
                swapIndex = rightIndex;
            }
            if (swapIndex === -1) break;

            this.items[index] = this.items[swapIndex];
            this.items[swapIndex] = item;
            index = swapIndex;
        }
    }
}

const reconstructPath = (
    graph: RoadGraph,
    previousNode: Int32Array,
    startIndex: number,
    endIndex: number,
) => {
    // previousNode 只记录每个节点的上一个节点；A* 结束后从终点倒推回起点。
    const pathIndexes: number[] = [];
    let current = endIndex;

    while (current !== -1) {
        pathIndexes.push(current);
        if (current === startIndex) break;
        current = previousNode[current];
    }

    if (pathIndexes[pathIndexes.length - 1] !== startIndex) {
        throw new Error("前端道路数据没有找到可通行路径");
    }

    pathIndexes.reverse();

    const coordinates: SichuanNavigationPoint[] = [];
    for (let index = 0; index < pathIndexes.length - 1; index++) {
        const fromIndex = pathIndexes[index];
        const toIndex = pathIndexes[index + 1];
        const edge = graph.edges[fromIndex].find(([target]) => target === toIndex);
        const geometry = edge?.[2];

        if (geometry?.length) {
            // edge geometry 保存真实道路折线。拼接相邻边时跳过重复的第一个点。
            geometry.forEach(([lng, lat], geometryIndex) => {
                if (index > 0 && geometryIndex === 0) return;
                coordinates.push({ lng, lat });
            });
        } else {
            if (index === 0) {
                coordinates.push(getNodePoint(graph, fromIndex));
            }
            coordinates.push(getNodePoint(graph, toIndex));
        }
    }

    return coordinates;
};

const findRoadPath = (
    graph: RoadGraph,
    startIndex: number,
    endIndex: number,
) => {
    // A* 搜索：distances 是起点到当前节点的真实距离，堆里的优先级额外加终点直线距离。
    const nodeCount = graph.nodes.length;
    const distances = new Float64Array(nodeCount);
    const previousNode = new Int32Array(nodeCount);
    const visited = new Uint8Array(nodeCount);
    const endPoint = getNodePoint(graph, endIndex);

    distances.fill(Number.POSITIVE_INFINITY);
    previousNode.fill(-1);
    distances[startIndex] = 0;

    const heap = new MinHeap();
    heap.push([0, startIndex]);

    while (heap.size) {
        const item = heap.pop();
        if (!item) break;

        const [, currentIndex] = item;
        if (visited[currentIndex]) continue;
        if (currentIndex === endIndex) break;

        visited[currentIndex] = 1;
        for (const [targetIndex, weight] of graph.edges[currentIndex]) {
            if (visited[targetIndex]) continue;

            const distance = distances[currentIndex] + weight;
            if (distance >= distances[targetIndex]) continue;

            distances[targetIndex] = distance;
            previousNode[targetIndex] = currentIndex;
            heap.push([
                // 使用直线距离做启发式，能少展开很多节点，同时不会高估真实道路距离。
                distance + getDistanceMeters(getNodePoint(graph, targetIndex), endPoint),
                targetIndex,
            ]);
        }
    }

    if (!Number.isFinite(distances[endIndex])) {
        throw new Error("前端道路数据没有找到可通行路径");
    }

    return {
        coordinates: reconstructPath(graph, previousNode, startIndex, endIndex),
        distance: distances[endIndex],
    };
};

const removeSichuanNavigationEntities = (
    viewer: Cesium.Viewer,
    predicate: (id: string) => boolean,
) => {
    // 先收集 id 再删除，避免遍历 entity 集合时同步修改集合导致漏删。
    const removeIds: string[] = [];
    viewer.entities.values.forEach((entity) => {
        if (typeof entity.id === "string" && predicate(entity.id)) {
            removeIds.push(entity.id);
        }
    });

    removeIds.forEach((id) => {
        viewer.entities.removeById(id);
    });
};

export const clearSichuanNavigationRoute = (viewer: Cesium.Viewer) => {
    if (!viewer || viewer.isDestroyed()) {
        return;
    }

    removeSichuanNavigationEntities(viewer, (id) => (
        // 只清路线，不清起终点和消防局，用户重新生成路线时选择状态仍保留。
        id === `${SICHUAN_NAVIGATION_ENTITY_PREFIX}route-outline` ||
        id === `${SICHUAN_NAVIGATION_ENTITY_PREFIX}route-main` ||
        id === `${SICHUAN_NAVIGATION_ENTITY_PREFIX}route-label`
    ));
    viewer.scene.requestRender();
};

const createRoutePointImage = (labelText: string) => {
    const cachedImage = routePointImageCache.get(labelText);
    if (cachedImage) {
        return cachedImage;
    }

    const size = 48;
    const center = size / 2;
    const radius = 16;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;

    const context = canvas.getContext("2d");
    if (!context) {
        return "";
    }

    // 用 canvas 生成绿色圆形点位，避免 Cesium label 在贴地移动视角时出现闪烁。
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.fillStyle = "#00bd01";
    context.fill();
    context.lineWidth = 4;
    context.strokeStyle = "rgba(255, 255, 255, 0.92)";
    context.stroke();

    context.font = "bold 18px sans-serif";
    context.fillStyle = "#ffffff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(labelText, center, center + 1);

    const image = canvas.toDataURL("image/png");
    routePointImageCache.set(labelText, image);
    return image;
};

const addRoutePoint = (
    viewer: Cesium.Viewer,
    id: string,
    point: SichuanNavigationPoint,
    labelText: string,
) => {
    viewer.entities.removeById(id);

    return viewer.entities.add({
        id,
        position: Cesium.Cartesian3.fromDegrees(point.lng, point.lat),
        billboard: {
            image: createRoutePointImage(labelText),
            width: 22,
            height: 22,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
    });
};

export const requestSichuanDrivingRoute = async (
    options: SichuanNavigationOptions,
): Promise<SichuanNavigationRoute> => {
    // 前端导航入口：校验范围 -> 加载道路图 -> 吸附最近道路节点 -> A* 生成路线。
    assertPointInSichuanBounds(options.start, "起点");
    assertPointInSichuanBounds(options.end, "终点");

    const graph = await loadRoadGraph();
    const startNode = findNearestRoadNode(graph, options.start);
    const endNode = findNearestRoadNode(graph, options.end);
    const route = findRoadPath(graph, startNode.index, endNode.index);

    return {
        // 首尾保留用户真实点击点，中间使用道路图折线，车辆会从点击点驶入最近道路。
        coordinates: [
            options.start,
            ...route.coordinates,
            options.end,
        ],
        distance: route.distance + startNode.distance + endNode.distance,
        duration: route.distance / DEFAULT_DRIVING_SPEED_MPS,
    };
};

export const clearSichuanNavigation = (viewer: Cesium.Viewer) => {
    if (!viewer || viewer.isDestroyed()) {
        return;
    }

    removeSichuanNavigationEntities(viewer, (id) => (
        id.startsWith(SICHUAN_NAVIGATION_ENTITY_PREFIX)
    ));
    viewer.scene.requestRender();
};

export const setSichuanNavigationPoint = (
    viewer: Cesium.Viewer,
    type: "start" | "end",
    point: SichuanNavigationPoint,
) => {
    if (!viewer || viewer.isDestroyed()) {
        return;
    }

    // 点位变化后清掉旧路线，避免界面上显示的路线和当前起终点不一致。
    clearSichuanNavigationRoute(viewer);
    const id = `${SICHUAN_NAVIGATION_ENTITY_PREFIX}${type}`;
    addRoutePoint(viewer, id, point, type === "start" ? "起" : "终");
    viewer.scene.requestRender();
};
