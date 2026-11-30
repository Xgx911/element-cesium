import * as Cesium from "cesium";

declare const globelvar: any;

const RAILWAY_ROUTES_GEOJSON_URL = `${globelvar.projectUrl}/modal/sichuanwailways/doc.geojson`;
const RAILWAY_ROUTES_WIDTH = 6.0;
const RAILWAY_ROUTES_GRANULARITY = 1000.0;
const RAILWAY_ROUTES_COLOR = "#3184b1";
const RAILWAY_ROUTES_GAP_COLOR = "#3184b1";
const RAILWAY_ROUTES_FLOW_COLOR = "#639EBD";
const RAILWAY_ROUTES_FLOW_REPEAT = 18.0;
const RAILWAY_ROUTES_FLOW_SPEED = 0.5;
const RAILWAY_ROUTE_LABEL_FONT = "500 18px sans-serif";
const RAILWAY_ROUTE_LABEL_MAX_DISTANCE = 250000.0;
const RAILWAY_ROUTE_LABEL_FONT_SIZE = 18;
const RAILWAY_ROUTE_LABEL_HORIZONTAL_GAP = 12;
const RAILWAY_ROUTE_LABEL_VERTICAL_GAP = 8;

type GeoJsonLineGeometry = {
    type: "LineString" | "MultiLineString";
    coordinates: number[][] | number[][][];
};

type GeoJsonFeature = {
    geometry?: GeoJsonLineGeometry | null;
    properties?: {
        name?: string | null;
    } | null;
};

type GeoJsonFeatureCollection = {
    features?: GeoJsonFeature[];
};

type RouteLine = number[][];


type HiddenRailwayArea = {
    minLng: number;
    maxLng: number;
    minLat: number;
    maxLat: number;
};

// 需要隐藏的矩形区域，可以配置多个
const RAILWAY_HIDDEN_AREAS: HiddenRailwayArea[] = [
    {
        minLng: 104.10428423174675,
        maxLng: 104.14004580486159,
        minLat: 30.695025043509286,
        maxLat: 30.70231758236822,
    },
];
/*

lat: 30.70231758236822
lng: 104.13710650563915


lat: 30.70093945023354
lng: 104.10428423174675



lat: 30.695025043509286
lng: 104.10490170875221


lat: 30.69605512713731
lng: 104.14004580486159

*/


type RailwaySegment = [number[], number[]];

const interpolateCoordinate = (
    start: number[],
    end: number[],
    t: number,
): number[] => [
    start[0] + (end[0] - start[0]) * t,
    start[1] + (end[1] - start[1]) * t,
];

const clipSegmentOutsideRectangle = (
    start: number[],
    end: number[],
    area: HiddenRailwayArea,
): RailwaySegment[] => {
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];

    // Liang-Barsky 矩形裁剪算法
    const p = [-dx, dx, -dy, dy];
    const q = [
        start[0] - area.minLng,
        area.maxLng - start[0],
        start[1] - area.minLat,
        area.maxLat - start[1],
    ];

    let tMin = 0;
    let tMax = 1;

    for (let i = 0; i < 4; i++) {
        if (Math.abs(p[i]) < 1e-12) {
            // 平行于矩形边界
            if (q[i] < 0) {
                // 完全在对应边界外
                return [[start, end]];
            }
            continue;
        }

        const t = q[i] / p[i];

        if (p[i] < 0) {
            tMin = Math.max(tMin, t);
        } else {
            tMax = Math.min(tMax, t);
        }

        if (tMin > tMax) {
            // 线段与矩形没有交集
            return [[start, end]];
        }
    }

    // 只有一个交点，视为没有实质性的穿越
    if (tMax - tMin < 1e-12) {
        return [[start, end]];
    }

    const result: RailwaySegment[] = [];

    // 矩形外的前半段
    if (tMin > 1e-12) {
        result.push([
            start,
            interpolateCoordinate(start, end, tMin),
        ]);
    }

    // 矩形外的后半段
    if (tMax < 1 - 1e-12) {
        result.push([
            interpolateCoordinate(start, end, tMax),
            end,
        ]);
    }

    // 没有矩形外的线段，说明整段位于矩形内
    return result;
};


const sameCoordinate = (
    a: number[],
    b: number[],
): boolean =>
    Math.abs(a[0] - b[0]) < 1e-10 &&
    Math.abs(a[1] - b[1]) < 1e-10;

const clipRailwayLineOutsideAreas = (
    coordinates: RouteLine,
): RouteLine[] => {
    let lines: RouteLine[] = [];
    let currentLine: RouteLine = [];

    const flushCurrentLine = () => {
        if (currentLine.length >= 2) {
            lines.push(currentLine);
        }
        currentLine = [];
    };

    for (let i = 0; i < coordinates.length - 1; i++) {
        const start = coordinates[i];
        const end = coordinates[i + 1];

        if (
            !isLngLatCoordinate(start) ||
            !isLngLatCoordinate(end)
        ) {
            flushCurrentLine();
            continue;
        }

        // 依次裁剪所有隐藏区域
        let segments: RailwaySegment[] = [[start, end]];

        for (const area of RAILWAY_HIDDEN_AREAS) {
            segments = segments.flatMap(([segmentStart, segmentEnd]) =>
                clipSegmentOutsideRectangle(
                    segmentStart,
                    segmentEnd,
                    area,
                ),
            );
        }

        if (segments.length === 0) {
            // 当前线段完全被隐藏，不能跨过隐藏区域连接路线
            flushCurrentLine();
            continue;
        }

        for (let j = 0; j < segments.length; j++) {
            const [segmentStart, segmentEnd] = segments[j];

            // 同一原始线段被裁成两部分时，中间必须断开
            if (j > 0) {
                flushCurrentLine();
            }

            if (
                currentLine.length > 0 &&
                sameCoordinate(
                    currentLine[currentLine.length - 1],
                    segmentStart,
                )
            ) {
                currentLine.push(segmentEnd);
            } else {
                flushCurrentLine();
                currentLine = [segmentStart, segmentEnd];
            }
        }
    }

    flushCurrentLine();

    return lines;
};

export type RailwayRoutesController = {
    destroy: () => void;
};

let railwayRoutesCollection: Cesium.PrimitiveCollection | null = null;
let railwayRoutesLabelCollection: Cesium.LabelCollection | null = null;
let removeRailwayRouteLabelUpdateListener: (() => void) | null = null;
let removeRailwayRouteFlowUpdateListener: (() => void) | null = null;
let railwayRoutesLoadToken = 0;

const isLngLatCoordinate = (coordinate: unknown): coordinate is number[] => { 
    return (
        Array.isArray(coordinate) &&
        typeof coordinate[0] === "number" &&
        typeof coordinate[1] === "number"
    );
};

const createRailwayRouteInstance = (
    coordinates: RouteLine,
    id: string,
    width: number,
) => {
    const routeCoordinates = coordinates.filter(isLngLatCoordinate);
    if (routeCoordinates.length < 2) {
        return null;
    }

    const flatCoordinates = routeCoordinates.flatMap((coordinate) => [
        coordinate[0],
        coordinate[1],
    ]);

    return new Cesium.GeometryInstance({
        id,
        geometry: new Cesium.GroundPolylineGeometry({
            positions: Cesium.Cartesian3.fromDegreesArray(flatCoordinates),
            width,
            granularity: RAILWAY_ROUTES_GRANULARITY,
        }),
    });
};

type RailwayRouteLabel = {
    name: string;
    position: Cesium.Cartesian3;
    routeLength: number;
};

const createRailwayRouteLabel = (
    name: string,
    coordinates: RouteLine,
): RailwayRouteLabel | null => {
    const routeCoordinates = coordinates.filter(isLngLatCoordinate);
    if (routeCoordinates.length < 2) {
        return null;
    }

    const positions = routeCoordinates.map((coordinate) =>
        Cesium.Cartesian3.fromDegrees(coordinate[0], coordinate[1]),
    );
    const segmentLengths: number[] = [];
    let routeLength = 0;

    for (let index = 1; index < positions.length; index++) {
        const segmentLength = Cesium.Cartesian3.distance(
            positions[index - 1],
            positions[index],
        );
        segmentLengths.push(segmentLength);
        routeLength += segmentLength;
    }

    if (routeLength === 0) {
        return null;
    }

    const midpointDistance = routeLength / 2;
    let traversedDistance = 0;

    for (let index = 0; index < segmentLengths.length; index++) {
        const segmentLength = segmentLengths[index];
        if (traversedDistance + segmentLength >= midpointDistance) {
            const ratio = (midpointDistance - traversedDistance) / segmentLength;
            const start = routeCoordinates[index];
            const end = routeCoordinates[index + 1];
            return {
                name,
                position: Cesium.Cartesian3.fromDegrees(
                    Cesium.Math.lerp(start[0], end[0], ratio),
                    Cesium.Math.lerp(start[1], end[1], ratio),
                ),
                routeLength,
            };
        }
        traversedDistance += segmentLength;
    }

    return null;
};

const collectRailwayRouteInstances = (
    geojson: GeoJsonFeatureCollection,
    width: number,
    idPrefix: string,
) => {
    const instances: Cesium.GeometryInstance[] = [];

    geojson.features?.forEach((feature, featureIndex) => {
        const geometry = feature.geometry;

        if (!geometry) {
            return;
        }

        const routeLines: RouteLine[] =
            geometry.type === "LineString"
                ? [geometry.coordinates as RouteLine]
                : geometry.type === "MultiLineString"
                    ? geometry.coordinates as RouteLine[]
                    : [];

        routeLines.forEach((coordinates, lineIndex) => {
            const clippedLines =
                clipRailwayLineOutsideAreas(coordinates);

            clippedLines.forEach((clippedCoordinates, partIndex) => {
                const instance = createRailwayRouteInstance(
                    clippedCoordinates,
                    `${idPrefix}${featureIndex}-${lineIndex}-${partIndex}`,
                    width,
                );

                if (instance) {
                    instances.push(instance);
                }
            });
        });
    });

    return instances;
};

const collectRailwayRouteLabels = (geojson: GeoJsonFeatureCollection) => {
    const labelsByName = new Map<string, RailwayRouteLabel>();

    geojson.features?.forEach((feature) => {
        const name = feature.properties?.name?.trim();
        const geometry = feature.geometry;
        if (!name || !geometry) {
            return;
        }

        const routeLines = geometry.type === "LineString"
            ? [geometry.coordinates as RouteLine]
            : geometry.coordinates as RouteLine[];

        // routeLines.forEach((coordinates) => {
        //     const label = createRailwayRouteLabel(name, coordinates);
        //     const currentLabel = labelsByName.get(name);
        //     if (label && (!currentLabel || label.routeLength > currentLabel.routeLength)) {
        //         labelsByName.set(name, label);
        //     }
        // });
        routeLines.forEach((coordinates) => {
    const clippedLines =
        clipRailwayLineOutsideAreas(coordinates);

    clippedLines.forEach((clippedCoordinates) => {
        const label = createRailwayRouteLabel(
            name,
            clippedCoordinates,
        );

        const currentLabel = labelsByName.get(name);

        if (
            label &&
            (!currentLabel ||
                label.routeLength > currentLabel.routeLength)
        ) {
            labelsByName.set(name, label);
        }
    });
});
    });

    return [...labelsByName.values()].sort(
        (left, right) => right.routeLength - left.routeLength,
    );
};

type RailwayRouteLabelPrimitive = {
    label: Cesium.Label;
    name: string;
    position: Cesium.Cartesian3;
};

type ScreenRectangle = {
    left: number;
    right: number;
    top: number;
    bottom: number;
};

const getRailwayRouteLabelWidth = (name: string) => {
    let width = 16;
    for (const character of name) {
        width += /[\u0000-\u00ff]/.test(character)
            ? RAILWAY_ROUTE_LABEL_FONT_SIZE * 0.6
            : RAILWAY_ROUTE_LABEL_FONT_SIZE;
    }
    return width;
};

const isScreenRectangleOverlapping = (
    target: ScreenRectangle,
    visibleRectangles: ScreenRectangle[],
) => visibleRectangles.some((rectangle) => !(
    target.right < rectangle.left ||
    target.left > rectangle.right ||
    target.bottom < rectangle.top ||
    target.top > rectangle.bottom
));

const createRailwayRouteLabelVisibilityUpdater = (
    viewer: Cesium.Viewer,
    labelPrimitives: RailwayRouteLabelPrimitive[],
) => {
    const visibleRectangles: ScreenRectangle[] = [];
    const canvas = viewer.scene.canvas;

    return () => {
        if (viewer.isDestroyed()) {
            return;
        }

        visibleRectangles.length = 0;

        labelPrimitives.forEach(({ label, name, position }) => {
            const distance = Cesium.Cartesian3.distance(
                viewer.camera.positionWC,
                position,
            );
            if (distance > RAILWAY_ROUTE_LABEL_MAX_DISTANCE) {
                label.show = false;
                return;
            }

            const screenPosition = label.computeScreenSpacePosition(viewer.scene);
            if (
                !screenPosition ||
                screenPosition.x < 0 ||
                screenPosition.y < 0 ||
                screenPosition.x > canvas.clientWidth ||
                screenPosition.y > canvas.clientHeight
            ) {
                label.show = false;
                return;
            }

            const halfWidth = getRailwayRouteLabelWidth(name) / 2;
            const halfHeight = (RAILWAY_ROUTE_LABEL_FONT_SIZE + 10) / 2;
            const rectangle: ScreenRectangle = {
                left: screenPosition.x - halfWidth - RAILWAY_ROUTE_LABEL_HORIZONTAL_GAP,
                right: screenPosition.x + halfWidth + RAILWAY_ROUTE_LABEL_HORIZONTAL_GAP,
                top: screenPosition.y - halfHeight - RAILWAY_ROUTE_LABEL_VERTICAL_GAP,
                bottom: screenPosition.y + halfHeight + RAILWAY_ROUTE_LABEL_VERTICAL_GAP,
            };

            const overlaps = isScreenRectangleOverlapping(rectangle, visibleRectangles);
            label.show = !overlaps;
            if (!overlaps) {
                visibleRectangles.push(rectangle);
            }
        });
    };
};

const addRailwayRouteLabels = (
    viewer: Cesium.Viewer,
    labels: RailwayRouteLabel[],
) => {
    const labelCollection = new Cesium.LabelCollection({ scene: viewer.scene });
    const labelPrimitives: RailwayRouteLabelPrimitive[] = [];

    labels.forEach((label) => {
        const labelPrimitive = labelCollection.add({
            id: `railway-route-label-${label.name}`,
            position: label.position,
            text: label.name,
            font: RAILWAY_ROUTE_LABEL_FONT,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            fillColor: Cesium.Color.WHITE,
            outlineColor: Cesium.Color.fromCssColorString("#25282B"),
            outlineWidth: 3,
            showBackground: true,
            backgroundColor: Cesium.Color.fromCssColorString("#25282B").withAlpha(0.72),
            backgroundPadding: new Cesium.Cartesian2(8, 5),
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, -8),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(
                0,
                RAILWAY_ROUTE_LABEL_MAX_DISTANCE,
            ),
            scaleByDistance: new Cesium.NearFarScalar(1000, 1, 250000, 0.65),
        });
        labelPrimitives.push({
            label: labelPrimitive,
            name: label.name,
            position: label.position,
        });
    });

    railwayRoutesLabelCollection = viewer.scene.primitives.add(labelCollection);
    const updateLabelVisibility = createRailwayRouteLabelVisibilityUpdater(
        viewer,
        labelPrimitives,
    );
    removeRailwayRouteLabelUpdateListener = viewer.scene.preRender.addEventListener(
        updateLabelVisibility,
    );
    updateLabelVisibility();
};

export const clearRailwayRoutes = (viewer: Cesium.Viewer) => {
    railwayRoutesLoadToken++;

    removeRailwayRouteLabelUpdateListener?.();
    removeRailwayRouteLabelUpdateListener = null;
    removeRailwayRouteFlowUpdateListener?.();
    removeRailwayRouteFlowUpdateListener = null;

    if (!viewer || viewer.isDestroyed()) {
        railwayRoutesCollection = null;
        railwayRoutesLabelCollection = null;
        return;
    }

    if (railwayRoutesCollection) {
        viewer.scene.groundPrimitives.remove(railwayRoutesCollection);
        railwayRoutesCollection = null;
    }

    if (railwayRoutesLabelCollection) {
        viewer.scene.primitives.remove(railwayRoutesLabelCollection);
        railwayRoutesLabelCollection = null;
    }

    viewer.scene.requestRender();
};

export const addRailwayRoutes = async (
    viewer: Cesium.Viewer,
): Promise<RailwayRoutesController | null> => {
    clearRailwayRoutes(viewer);
    const loadToken = railwayRoutesLoadToken;

    const response = await fetch(RAILWAY_ROUTES_GEOJSON_URL);
    const geojson = (await response.json()) as GeoJsonFeatureCollection;
    const instances = collectRailwayRouteInstances(
        geojson,
        RAILWAY_ROUTES_WIDTH,
        "railway-route-",
    );
    const labels = collectRailwayRouteLabels(geojson);

    if (
        loadToken !== railwayRoutesLoadToken ||
        !viewer ||
        viewer.isDestroyed() ||
        instances.length === 0
    ) {
        return null;
    }

    const flowMaterial = new Cesium.Material({
        fabric: {
            type: "RailwayRouteFlow",
            uniforms: {
                baseColor: Cesium.Color.fromCssColorString(RAILWAY_ROUTES_COLOR),
                flowColor: Cesium.Color.fromCssColorString(RAILWAY_ROUTES_FLOW_COLOR),
                offset: 0.0,
                repeat: RAILWAY_ROUTES_FLOW_REPEAT,
            },
            source: `
                czm_material czm_getMaterial(czm_materialInput materialInput) {
                    czm_material material = czm_getDefaultMaterial(materialInput);
                    float phase = fract(materialInput.st.s * repeat - offset);
                    float leadingEdge = smoothstep(0.0, 0.08, phase);
                    float trailingEdge = 1.0 - smoothstep(0.42, 0.58, phase);
                    float flow = leadingEdge * trailingEdge;

                    material.diffuse = mix(baseColor.rgb, flowColor.rgb, flow);
                    material.alpha = baseColor.a;
                    return material;
                }
            `,
        },
    });
    const primitive = new Cesium.GroundPolylinePrimitive({
        geometryInstances: instances,
        appearance: new Cesium.PolylineMaterialAppearance({
            material: flowMaterial,
        }),
        asynchronous: true,
        allowPicking: false,
        releaseGeometryInstances: true,
    });
    const collection = new Cesium.PrimitiveCollection();
    collection.add(primitive);
    railwayRoutesCollection = viewer.scene.groundPrimitives.add(collection);
    addRailwayRouteLabels(viewer, labels);
    const startedAt = performance.now();
    removeRailwayRouteFlowUpdateListener = viewer.scene.preRender.addEventListener(() => {
        flowMaterial.uniforms.offset = (
            (performance.now() - startedAt) / 1000 * RAILWAY_ROUTES_FLOW_SPEED
        ) % 1;
    });
    viewer.scene.requestRender();

    return {
        destroy: () => {
            clearRailwayRoutes(viewer);
        },
    };
};
