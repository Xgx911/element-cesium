import * as Cesium from "cesium";

declare const globelvar: any;

const SICHUAN_ROUTE_DATA_SOURCE_NAME = "sichuan-route-map";
const SICHUAN_ROUTE_PRIMITIVE_ID_PREFIX = "sichuan-route-road-";
const SICHUAN_ROUTE_ENTITY_ID_PREFIX = "sichuan-route-entity-";
const SICHUAN_ROUTE_VEHICLE_ID = `${SICHUAN_ROUTE_ENTITY_ID_PREFIX}vehicle`;
const SICHUAN_ROUTE_GEOJSON_URL = `${globelvar.projectUrl}/modal/sichuanwailways/doc.geojson`;
const SICHUAN_ROUTE_CHUNK_SIZE = 260;
const SICHUAN_ROUTE_MAX_HEIGHT_FALLBACK = 190000;
const SICHUAN_ROUTE_NEAR_HEIGHT_RATIO = 0.16;
const SICHUAN_ROUTE_MIDDLE_HEIGHT_RATIO = 0.68;
const SICHUAN_ROUTE_FAR_WIDTH = 1.4;
const SICHUAN_ROUTE_MIDDLE_WIDTH = 2;
const SICHUAN_ROUTE_NEAR_EDGE_WIDTH = 30;
const SICHUAN_ROUTE_NEAR_SURFACE_WIDTH = 24;
const SICHUAN_ROUTE_NEAR_CENTER_WIDTH = 4;
const SICHUAN_ROUTE_VEHICLE_STEP_METERS = 260;
const SICHUAN_ROUTE_VEHICLE_SPEED = 420;
const SICHUAN_ROUTE_VEHICLE_HEIGHT_OFFSET = 1.6;
const SICHUAN_ROUTE_VEHICLE_MODEL_SCALE = 2.2;
const SICHUAN_ROUTE_MODEL_HEADING_OFFSET_DEGREES = -90;
const SICHUAN_ROUTE_TERRAIN_SAMPLE_CHUNK_SIZE = 64;
const SICHUAN_ROUTE_CAMERA_DIRECTION_SAMPLE_SECONDS = 0.2;
const SICHUAN_ROUTE_CAMERA_FOLLOW_DISTANCE = 220;
const SICHUAN_ROUTE_CAMERA_FOLLOW_HEIGHT = 90;
const SICHUAN_ROUTE_CAMERA_LOOK_AHEAD_DISTANCE = 170;
const SICHUAN_ROUTE_CAMERA_TARGET_HEIGHT = 14;

export type SichuanRouteMapController = {
    destroy: () => void;
};

type CameraLocker = {
    lockCamera: () => void;
    unlockCamera: () => void;
    destroy: () => void;
};

type ViewerClockState = {
    startTime: Cesium.JulianDate;
    stopTime: Cesium.JulianDate;
    currentTime: Cesium.JulianDate;
    clockRange: Cesium.ClockRange;
    multiplier: number;
    shouldAnimate: boolean;
};

let sichuanRouteDataSource: Cesium.GeoJsonDataSource | null = null;
let sichuanRouteRootCollection: Cesium.PrimitiveCollection | null = null;
let sichuanRouteFarCollection: Cesium.PrimitiveCollection | null = null;
let sichuanRouteMiddleCollection: Cesium.PrimitiveCollection | null = null;
let sichuanRouteNearCollection: Cesium.PrimitiveCollection | null = null;
let sichuanRouteCameraListener: (() => void) | null = null;
let sichuanRouteLoadToken = 0;
let sichuanRouteVehicleEntity: Cesium.Entity | null = null;
let sichuanRouteCameraLocker: CameraLocker | null = null;
let sichuanRoutePreviousClockState: ViewerClockState | null = null;
let activeSichuanRouteController: SichuanRouteMapController | null = null;

type GeoJsonLineGeometry = {
    type: "LineString" | "MultiLineString";
    coordinates: number[][] | number[][][];
};

type GeoJsonFeature = {
    geometry?: GeoJsonLineGeometry | null;
};

type GeoJsonFeatureCollection = {
    features?: GeoJsonFeature[];
};

type RouteLine = number[][];

const waitNextFrame = () =>
    new Promise((resolve) => {
        setTimeout(resolve, 0);
    });

const isLngLatCoordinate = (coordinate: unknown): coordinate is number[] => {
    return (
        Array.isArray(coordinate) &&
        typeof coordinate[0] === "number" &&
        typeof coordinate[1] === "number"
    );
};

const normalizeRouteLine = (coordinates: number[][]) => {
    return coordinates.filter(isLngLatCoordinate);
};

const collectRouteLines = (geojson: GeoJsonFeatureCollection) => {
    const routeLines: RouteLine[] = [];

    geojson.features?.forEach((feature) => {
        const geometry = feature.geometry;
        if (!geometry) return;

        if (geometry.type === "LineString") {
            const line = normalizeRouteLine(geometry.coordinates as number[][]);
            if (line.length >= 2) {
                routeLines.push(line);
            }
            return;
        }

        if (geometry.type === "MultiLineString") {
            (geometry.coordinates as number[][][]).forEach((coordinates) => {
                const line = normalizeRouteLine(coordinates);
                if (line.length >= 2) {
                    routeLines.push(line);
                }
            });
        }
    });

    return routeLines;
};

const toDegreesArray = (coordinates: RouteLine) => {
    return coordinates.flatMap((coordinate) => [coordinate[0], coordinate[1]]);
};

const createRoutePrimitive = (
    routeLines: RouteLine[],
    width: number,
    material: Cesium.Material,
    idPrefix: string,
) => {
    const instances = routeLines
        .map((coordinates, index) => {
            const degreesArray = toDegreesArray(coordinates);
            if (degreesArray.length < 4) {
                return null;
            }

            return new Cesium.GeometryInstance({
                geometry: new Cesium.GroundPolylineGeometry({
                    positions: Cesium.Cartesian3.fromDegreesArray(degreesArray),
                    width,
                }),
                id: `${idPrefix}${index}`,
            });
        })
        .filter((instance): instance is Cesium.GeometryInstance => Boolean(instance));

    if (instances.length === 0) {
        return null;
    }

    return new Cesium.GroundPolylinePrimitive({
        geometryInstances: instances,
        appearance: new Cesium.PolylineMaterialAppearance({
            material,
        }),
        asynchronous: true,
        allowPicking: false,
        releaseGeometryInstances: true,
    });
};

const getRouteLineLengthMeters = (coordinates: RouteLine) => {
    let length = 0;
    let previousPosition: Cesium.Cartesian3 | null = null;

    coordinates.forEach((coordinate) => {
        const position = Cesium.Cartesian3.fromDegrees(coordinate[0], coordinate[1]);
        if (previousPosition) {
            length += Cesium.Cartesian3.distance(previousPosition, position);
        }
        previousPosition = position;
    });

    return length;
};

const getVehicleRouteLine = (routeLines: RouteLine[]) => {
    let selectedLine: RouteLine | null = null;
    let selectedLength = 0;

    routeLines.forEach((line) => {
        if (line.length < 2) {
            return;
        }

        const length = getRouteLineLengthMeters(line);
        if (length > selectedLength) {
            selectedLine = line;
            selectedLength = length;
        }
    });

    return selectedLine;
};

const routeLineToCartesianPositions = (coordinates: RouteLine) => {
    return Cesium.Cartesian3.fromDegreesArray(toDegreesArray(coordinates));
};

const interpolateRoutePositions = (
    positions: Cesium.Cartesian3[],
    stepMeters = SICHUAN_ROUTE_VEHICLE_STEP_METERS,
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

    const sampledPositions: Cesium.Cartesian3[] = [];

    for (let i = 0; i < positions.length; i += SICHUAN_ROUTE_TERRAIN_SAMPLE_CHUNK_SIZE) {
        const chunk = positions.slice(i, i + SICHUAN_ROUTE_TERRAIN_SAMPLE_CHUNK_SIZE);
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
            sampledPositions.push(...chunk.map((position) => Cesium.Cartesian3.clone(position)));
        }

        await waitNextFrame();
    }

    return sampledPositions;
};

const liftPositions = (positions: Cesium.Cartesian3[], heightOffset: number) => {
    return positions.map((position) => {
        const cartographic = Cesium.Cartographic.fromCartesian(position);
        return Cesium.Cartesian3.fromRadians(
            cartographic.longitude,
            cartographic.latitude,
            (cartographic.height || 0) + heightOffset,
        );
    });
};

const createSampledPosition = (positions: Cesium.Cartesian3[]) => {
    const sampledPosition = new Cesium.SampledPositionProperty();
    const start = Cesium.JulianDate.now();
    let elapsedSeconds = 0;

    sampledPosition.addSample(start, positions[0]);

    for (let i = 1; i < positions.length; i++) {
        const distance = Cesium.Cartesian3.distance(positions[i - 1], positions[i]);
        const segmentSeconds = Math.max(distance / SICHUAN_ROUTE_VEHICLE_SPEED, 0.2);
        elapsedSeconds += segmentSeconds;

        sampledPosition.addSample(
            Cesium.JulianDate.addSeconds(
                start,
                elapsedSeconds,
                new Cesium.JulianDate(),
            ),
            positions[i],
        );
    }

    sampledPosition.setInterpolationOptions({
        interpolationDegree: 1,
        interpolationAlgorithm: Cesium.LinearApproximation,
    });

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

const saveViewerClockState = (viewer: Cesium.Viewer): ViewerClockState => {
    return {
        startTime: Cesium.JulianDate.clone(viewer.clock.startTime),
        stopTime: Cesium.JulianDate.clone(viewer.clock.stopTime),
        currentTime: Cesium.JulianDate.clone(viewer.clock.currentTime),
        clockRange: viewer.clock.clockRange,
        multiplier: viewer.clock.multiplier,
        shouldAnimate: viewer.clock.shouldAnimate,
    };
};

const restoreViewerClockState = (viewer: Cesium.Viewer) => {
    if (!sichuanRoutePreviousClockState) {
        viewer.clock.shouldAnimate = false;
        viewer.clock.multiplier = 1;
        viewer.clock.clockRange = Cesium.ClockRange.UNBOUNDED;
        return;
    }

    viewer.clock.startTime = Cesium.JulianDate.clone(
        sichuanRoutePreviousClockState.startTime,
    );
    viewer.clock.stopTime = Cesium.JulianDate.clone(
        sichuanRoutePreviousClockState.stopTime,
    );
    viewer.clock.currentTime = Cesium.JulianDate.clone(
        sichuanRoutePreviousClockState.currentTime,
    );
    viewer.clock.clockRange = sichuanRoutePreviousClockState.clockRange;
    viewer.clock.multiplier = sichuanRoutePreviousClockState.multiplier;
    viewer.clock.shouldAnimate = sichuanRoutePreviousClockState.shouldAnimate;
    sichuanRoutePreviousClockState = null;
};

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
        if (!isLocked || viewer.isDestroyed()) {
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

        const previousSampleTime = Cesium.JulianDate.addSeconds(
            time,
            -SICHUAN_ROUTE_CAMERA_DIRECTION_SAMPLE_SECONDS,
            previousTime,
        );
        const nextSampleTime = Cesium.JulianDate.addSeconds(
            time,
            SICHUAN_ROUTE_CAMERA_DIRECTION_SAMPLE_SECONDS,
            nextTime,
        );
        const previousPosition =
            positionProperty.getValue(previousSampleTime, scratchPreviousPosition) ||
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

        Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(currentPosition, scratchUp);

        Cesium.Cartesian3.multiplyByScalar(
            scratchForward,
            -SICHUAN_ROUTE_CAMERA_FOLLOW_DISTANCE,
            scratchCameraPosition,
        );
        Cesium.Cartesian3.add(
            currentPosition,
            scratchCameraPosition,
            scratchCameraPosition,
        );
        Cesium.Cartesian3.multiplyByScalar(
            scratchUp,
            SICHUAN_ROUTE_CAMERA_FOLLOW_HEIGHT,
            scratchHeightOffset,
        );
        Cesium.Cartesian3.add(
            scratchCameraPosition,
            scratchHeightOffset,
            scratchCameraPosition,
        );

        Cesium.Cartesian3.multiplyByScalar(
            scratchForward,
            SICHUAN_ROUTE_CAMERA_LOOK_AHEAD_DISTANCE,
            scratchLookAheadOffset,
        );
        Cesium.Cartesian3.add(
            currentPosition,
            scratchLookAheadOffset,
            scratchTargetPosition,
        );
        Cesium.Cartesian3.multiplyByScalar(
            scratchUp,
            SICHUAN_ROUTE_CAMERA_TARGET_HEIGHT,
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

const removeSichuanRouteEntities = (viewer: Cesium.Viewer) => {
    const removeIds: string[] = [];

    viewer.entities.values.forEach((entity) => {
        if (
            typeof entity.id === "string" &&
            entity.id.startsWith(SICHUAN_ROUTE_ENTITY_ID_PREFIX)
        ) {
            removeIds.push(entity.id);
        }
    });

    removeIds.forEach((id) => {
        viewer.entities.removeById(id);
    });
};

const clearSichuanRouteVehicle = (viewer: Cesium.Viewer) => {
    const hasSichuanRouteVehicleState =
        Boolean(sichuanRouteCameraLocker) ||
        Boolean(sichuanRouteVehicleEntity) ||
        Boolean(sichuanRoutePreviousClockState) ||
        Boolean(viewer.entities.getById(SICHUAN_ROUTE_VEHICLE_ID));

    if (!hasSichuanRouteVehicleState) {
        return;
    }

    sichuanRouteCameraLocker?.destroy();
    sichuanRouteCameraLocker = null;
    viewer.trackedEntity = undefined;
    viewer.scene.screenSpaceCameraController.enableInputs = true;
    removeSichuanRouteEntities(viewer);
    sichuanRouteVehicleEntity = null;
    restoreViewerClockState(viewer);
};

const addSichuanRouteVehicle = async (
    viewer: Cesium.Viewer,
    routeLines: RouteLine[],
    loadToken: number,
) => {
    const vehicleRouteLine = getVehicleRouteLine(routeLines);
    if (!vehicleRouteLine) {
        return null;
    }

    const controlPositions = routeLineToCartesianPositions(vehicleRouteLine);
    const interpolatedPositions = interpolateRoutePositions(controlPositions);
    const terrainPositions = await sampleRoutePositionsOnTerrain(
        viewer,
        interpolatedPositions,
    );

    if (
        loadToken !== sichuanRouteLoadToken ||
        !sichuanRouteRootCollection ||
        terrainPositions.length < 2
    ) {
        return null;
    }

    const vehiclePositions = liftPositions(
        terrainPositions,
        SICHUAN_ROUTE_VEHICLE_HEIGHT_OFFSET,
    );
    const { sampledPosition, start, stop } = createSampledPosition(vehiclePositions);

    sichuanRoutePreviousClockState = saveViewerClockState(viewer);
    viewer.clock.startTime = Cesium.JulianDate.clone(start);
    viewer.clock.stopTime = Cesium.JulianDate.clone(stop);
    viewer.clock.currentTime = Cesium.JulianDate.clone(start);
    viewer.clock.clockRange = Cesium.ClockRange.LOOP_STOP;
    viewer.clock.multiplier = 1;
    viewer.clock.shouldAnimate = true;

    const velocityOrientation = new Cesium.VelocityOrientationProperty(
        sampledPosition,
    );
    const headingOffsetQuaternion = Cesium.Quaternion.fromAxisAngle(
        Cesium.Cartesian3.UNIT_Z,
        Cesium.Math.toRadians(SICHUAN_ROUTE_MODEL_HEADING_OFFSET_DEGREES),
    );
    const vehicleOrientation = new Cesium.CallbackProperty((time) => {
        if (!time) {
            return undefined;
        }

        const baseOrientation = velocityOrientation.getValue(time);
        if (!baseOrientation) {
            return undefined;
        }

        return Cesium.Quaternion.multiply(
            baseOrientation,
            headingOffsetQuaternion,
            new Cesium.Quaternion(),
        );
    }, false);

    sichuanRouteVehicleEntity = viewer.entities.add({
        id: SICHUAN_ROUTE_VEHICLE_ID,
        availability: new Cesium.TimeIntervalCollection([
            new Cesium.TimeInterval({
                start,
                stop,
            }),
        ]),
        position: sampledPosition,
        orientation: vehicleOrientation,
        model: {
            uri: `${globelvar.projectUrl}/2che.glb`,
            minimumPixelSize: 34,
            maximumScale: 1500,
            scale: SICHUAN_ROUTE_VEHICLE_MODEL_SCALE,
            runAnimations: false,
            heightReference: Cesium.HeightReference.NONE,
        },
    });
    sichuanRouteCameraLocker = createCameraLocker(viewer, sampledPosition);

    return sichuanRouteVehicleEntity;
};

const getSichuanRouteCameraHeights = (viewer: Cesium.Viewer) => {
    const maximumZoomDistance = Number(
        viewer.scene.screenSpaceCameraController.maximumZoomDistance,
    );
    const maxCameraHeight =
        Number.isFinite(maximumZoomDistance) && maximumZoomDistance > 0
            ? maximumZoomDistance
            : SICHUAN_ROUTE_MAX_HEIGHT_FALLBACK;

    return {
        nearHeight: maxCameraHeight * SICHUAN_ROUTE_NEAR_HEIGHT_RATIO,
        middleHeight: maxCameraHeight * SICHUAN_ROUTE_MIDDLE_HEIGHT_RATIO,
    };
};

const updateSichuanRouteDisplayByCamera = (viewer: Cesium.Viewer) => {
    if (
        !sichuanRouteFarCollection ||
        !sichuanRouteMiddleCollection ||
        !sichuanRouteNearCollection
    ) {
        return;
    }

    const cameraHeight = viewer.camera.positionCartographic.height;
    const { nearHeight, middleHeight } = getSichuanRouteCameraHeights(viewer);
    const showNearRoad = cameraHeight <= nearHeight;
    const showMiddleRoad =
        cameraHeight > nearHeight &&
        cameraHeight <= middleHeight;

    sichuanRouteFarCollection.show = !showNearRoad && !showMiddleRoad;
    sichuanRouteMiddleCollection.show = showMiddleRoad;
    sichuanRouteNearCollection.show = showNearRoad;
    viewer.scene.requestRender();
};

const addCameraListener = (viewer: Cesium.Viewer) => {
    if (sichuanRouteCameraListener) {
        viewer.camera.changed.removeEventListener(sichuanRouteCameraListener);
    }

    sichuanRouteCameraListener = () => {
        updateSichuanRouteDisplayByCamera(viewer);
    };
    viewer.camera.changed.addEventListener(sichuanRouteCameraListener);
    updateSichuanRouteDisplayByCamera(viewer);
};

const removeCameraListener = (viewer: Cesium.Viewer) => {
    if (!sichuanRouteCameraListener) {
        return;
    }

    viewer.camera.changed.removeEventListener(sichuanRouteCameraListener);
    sichuanRouteCameraListener = null;
};

export const clearSichuanRouteMap = (viewer: Cesium.Viewer) => {
    sichuanRouteLoadToken++;

    if (!viewer || viewer.isDestroyed()) {
        sichuanRouteDataSource = null;
        sichuanRouteRootCollection = null;
        sichuanRouteFarCollection = null;
        sichuanRouteMiddleCollection = null;
        sichuanRouteNearCollection = null;
        sichuanRouteCameraListener = null;
        sichuanRouteVehicleEntity = null;
        sichuanRouteCameraLocker = null;
        sichuanRoutePreviousClockState = null;
        activeSichuanRouteController = null;
        return;
    }

    removeCameraListener(viewer);
    clearSichuanRouteVehicle(viewer);
    activeSichuanRouteController = null;

    if (sichuanRouteDataSource) {
        viewer.dataSources.remove(sichuanRouteDataSource, true);
        sichuanRouteDataSource = null;
    }

    for (let index = viewer.dataSources.length - 1; index >= 0; index--) {
        const dataSource = viewer.dataSources.get(index);
        if (dataSource.name === SICHUAN_ROUTE_DATA_SOURCE_NAME) {
            viewer.dataSources.remove(dataSource, true);
        }
    }

    if (sichuanRouteRootCollection) {
        viewer.scene.primitives.remove(sichuanRouteRootCollection);
        if (!sichuanRouteRootCollection.isDestroyed()) {
            sichuanRouteRootCollection.destroy();
        }
        sichuanRouteRootCollection = null;
    }

    sichuanRouteFarCollection = null;
    sichuanRouteMiddleCollection = null;
    sichuanRouteNearCollection = null;
};

export const addSichuanRouteMap = async (
    viewer: Cesium.Viewer,
): Promise<SichuanRouteMapController | null> => {
    clearSichuanRouteMap(viewer);
    const loadToken = sichuanRouteLoadToken;

    const response = await fetch(SICHUAN_ROUTE_GEOJSON_URL);
    const geojson = (await response.json()) as GeoJsonFeatureCollection;
    const routeLines = collectRouteLines(geojson);

    if (loadToken !== sichuanRouteLoadToken) {
        return null;
    }

    const rootCollection = new Cesium.PrimitiveCollection();
    const farCollection = new Cesium.PrimitiveCollection();
    const middleCollection = new Cesium.PrimitiveCollection();
    const nearCollection = new Cesium.PrimitiveCollection();

    rootCollection.add(farCollection);
    rootCollection.add(middleCollection);
    rootCollection.add(nearCollection);
    sichuanRouteRootCollection = viewer.scene.primitives.add(rootCollection);
    sichuanRouteFarCollection = farCollection;
    sichuanRouteMiddleCollection = middleCollection;
    sichuanRouteNearCollection = nearCollection;
    updateSichuanRouteDisplayByCamera(viewer);

    const farMaterial = Cesium.Material.fromType(Cesium.Material.ColorType, {
        color: Cesium.Color.fromCssColorString("#f7d35a").withAlpha(0.94),
    });
    const middleMaterial = Cesium.Material.fromType(Cesium.Material.ColorType, {
        color: Cesium.Color.fromCssColorString("#f7d35a").withAlpha(0.92),
    });
    const edgeMaterial = Cesium.Material.fromType(Cesium.Material.ColorType, {
        color: Cesium.Color.WHITE.withAlpha(0.95),
    });
    const surfaceMaterial = Cesium.Material.fromType(Cesium.Material.ColorType, {
        color: Cesium.Color.fromCssColorString("#2f3337").withAlpha(0.96),
    });
    const centerMaterial = Cesium.Material.fromType(
        Cesium.Material.PolylineDashType,
        {
            color: Cesium.Color.WHITE.withAlpha(0.92),
            gapColor: Cesium.Color.TRANSPARENT,
            dashLength: 24,
        },
    );

    for (let index = 0; index < routeLines.length; index += SICHUAN_ROUTE_CHUNK_SIZE) {
        if (
            loadToken !== sichuanRouteLoadToken ||
            !sichuanRouteRootCollection ||
            sichuanRouteRootCollection !== rootCollection ||
            rootCollection.isDestroyed()
        ) {
            return null;
        }

        const chunk = routeLines.slice(index, index + SICHUAN_ROUTE_CHUNK_SIZE);
        const farPrimitive = createRoutePrimitive(
            chunk,
            SICHUAN_ROUTE_FAR_WIDTH,
            farMaterial,
            `${SICHUAN_ROUTE_PRIMITIVE_ID_PREFIX}far-${index}-`,
        );
        const middlePrimitive = createRoutePrimitive(
            chunk,
            SICHUAN_ROUTE_MIDDLE_WIDTH,
            middleMaterial,
            `${SICHUAN_ROUTE_PRIMITIVE_ID_PREFIX}middle-${index}-`,
        );
        const nearEdgePrimitive = createRoutePrimitive(
            chunk,
            SICHUAN_ROUTE_NEAR_EDGE_WIDTH,
            edgeMaterial,
            `${SICHUAN_ROUTE_PRIMITIVE_ID_PREFIX}near-edge-${index}-`,
        );
        const nearSurfacePrimitive = createRoutePrimitive(
            chunk,
            SICHUAN_ROUTE_NEAR_SURFACE_WIDTH,
            surfaceMaterial,
            `${SICHUAN_ROUTE_PRIMITIVE_ID_PREFIX}near-surface-${index}-`,
        );
        const nearCenterPrimitive = createRoutePrimitive(
            chunk,
            SICHUAN_ROUTE_NEAR_CENTER_WIDTH,
            centerMaterial,
            `${SICHUAN_ROUTE_PRIMITIVE_ID_PREFIX}near-center-${index}-`,
        );

        if (farPrimitive) {
            farCollection.add(farPrimitive);
        }
        if (middlePrimitive) {
            middleCollection.add(middlePrimitive);
        }
        if (nearEdgePrimitive) {
            nearCollection.add(nearEdgePrimitive);
        }
        if (nearSurfacePrimitive) {
            nearCollection.add(nearSurfacePrimitive);
        }
        if (nearCenterPrimitive) {
            nearCollection.add(nearCenterPrimitive);
        }

        updateSichuanRouteDisplayByCamera(viewer);
        await waitNextFrame();
    }

    addCameraListener(viewer);

    if (
        loadToken !== sichuanRouteLoadToken ||
        !sichuanRouteRootCollection ||
        sichuanRouteRootCollection !== rootCollection
    ) {
        return null;
    }

    const controller: SichuanRouteMapController = {
        destroy: () => {
            if (activeSichuanRouteController === controller) {
                activeSichuanRouteController = null;
            }
            clearSichuanRouteMap(viewer);
        },
    };
    activeSichuanRouteController = controller;

    // viewer.camera.flyTo({
    //     destination: SICHUAN_ROUTE_VIEW_RECTANGLE,
    //     duration: 1.2,
    // });

    return controller;
};

export const loadWaysTileset = addSichuanRouteMap;
