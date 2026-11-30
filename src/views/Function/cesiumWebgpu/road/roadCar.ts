import * as Cesium from "cesium";

const CAR_URL = `${globelvar.projectUrl}/modal/car.glb`;

const lineList = [
    {
        lng: 103.4944282847648, lat: 30.193194161095132
    },
    {
        lng: 103.49460492464297, lat: 30.193339003874367
    },
    {
        lng:103.49503411028375, lat: 30.193693265340144
    },
    { lng: 103.49553639685894, lat: 30.194134025899807 },
    {
        lng: 103.49593571231902, lat: 30.194495926099307
    },
    {
        lng: 103.49620046921699, lat:30.194741391416393
    },
];

const CAR_IDS = [
    "car2",
    "car1",
];

let viewerRef: Cesium.Viewer | null = null;

/**
 * 经纬度转Cartesian3
 */
function getRoutePositions(): Cesium.Cartesian3[] {
    return lineList.map((p) =>
        Cesium.Cartesian3.fromDegrees(
            p.lng,
            p.lat,
            0.85 // 抬高一点
        )
    );
}

/**
 * 创建轨迹
 */
function createPositionProperty(
    positions: Cesium.Cartesian3[],
    speed = 10
) {
    const property = new Cesium.SampledPositionProperty();

    const start = Cesium.JulianDate.now();

    property.addSample(start, positions[0]);

    let seconds = 0;

    for (let i = 1; i < positions.length; i++) {
        const dis = Cesium.Cartesian3.distance(
            positions[i - 1],
            positions[i]
        );

        seconds += dis / speed;

        property.addSample(
            Cesium.JulianDate.addSeconds(
                start,
                seconds,
                new Cesium.JulianDate()
            ),
            positions[i]
        );
    }

    return {
        property,
        start,
        stop: Cesium.JulianDate.addSeconds(
            start,
            seconds,
            new Cesium.JulianDate()
        ),
    };
}

function offsetRoute(
    positions: Cesium.Cartesian3[],
    offsetMeters: number
): Cesium.Cartesian3[] {

    const result: Cesium.Cartesian3[] = [];

    for (let i = 0; i < positions.length; i++) {

        const p = positions[i];

        const prev = positions[Math.max(i - 1, 0)];
        const next = positions[Math.min(i + 1, positions.length - 1)];

        // 前进方向
        const dir = Cesium.Cartesian3.normalize(
            Cesium.Cartesian3.subtract(
                next,
                prev,
                new Cesium.Cartesian3()
            ),
            new Cesium.Cartesian3()
        );

        // 当前点Up方向
        const up = Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(
            p,
            new Cesium.Cartesian3()
        );

        // 左法线
        const left = Cesium.Cartesian3.normalize(
            Cesium.Cartesian3.cross(
                up,
                dir,
                new Cesium.Cartesian3()
            ),
            new Cesium.Cartesian3()
        );

        const offset = Cesium.Cartesian3.multiplyByScalar(
            left,
            offsetMeters,
            new Cesium.Cartesian3()
        );

        result.push(
            Cesium.Cartesian3.add(
                p,
                offset,
                new Cesium.Cartesian3()
            )
        );
    }

    return result;
}

/**
 * 创建车辆
 *
 * headingOffset：
 * 0      正常
 * 180    掉头
 * 90/-90 左右旋转
 */
function createCar(
    viewer: Cesium.Viewer,
    id: string,
    positions: Cesium.Cartesian3[],
    headingOffset = 0
) {
    const { property, start, stop } =
        createPositionProperty(positions);

    const orientation =
        new Cesium.VelocityOrientationProperty(property);

    const hpr = new Cesium.HeadingPitchRoll(
        Cesium.Math.toRadians(headingOffset),
        0,
        0
    );

    return viewer.entities.add({
        id,

        availability: new Cesium.TimeIntervalCollection([
            new Cesium.TimeInterval({
                start,
                stop,
            }),
        ]),

        position: property,

        orientation: new Cesium.CallbackProperty((time) => {
            const q = orientation.getValue(time);

            if (!q) return undefined;

            const matrix =
                Cesium.Matrix3.fromQuaternion(q);

            const fix =
                Cesium.Matrix3.fromHeadingPitchRoll(hpr);

            const result =
                Cesium.Matrix3.multiply(
                    matrix,
                    fix,
                    new Cesium.Matrix3()
                );

            return Cesium.Quaternion.fromRotationMatrix(
                result
            );
        }, false),

        model: {
            uri: CAR_URL,
            scale: 1.5,
            minimumPixelSize: 24,
            maximumScale: 200,
            runAnimations: true,
            heightReference:
                Cesium.HeightReference.RELATIVE_TO_GROUND,
            scaleByDistance:
                new Cesium.NearFarScalar(
                    100, 1.5,      // 100米以内，正常大小
                    3000, 0.2      // 3000米，缩小到20%
                ),
            distanceDisplayCondition:
                new Cesium.DistanceDisplayCondition(
                    0,       // 最近距离
                    5000     // 超过5000米隐藏
                ),
        },
    });
}

/**
 * 创建两个小车
 */
let firstNum = false
export const CarModel = (viewer: Cesium.Viewer) => {
    if (firstNum) return
    firstNum = true
    viewerRef = viewer;

    CarDestroy();

    const route = getRoutePositions();

    // 正向车道
    const leftRoute = offsetRoute(route, 4);

    // 反向车道
    const rightRoute = offsetRoute(route, -3);
    const car1 = createCar(
        viewer,
        "car1",
        rightRoute,
        90
    );

    createCar(
        viewer,
        "car2",
        [...leftRoute].reverse(),
        90
    );

    const interval = car1.availability?.get(0);

    if (!interval) return;

    viewer.clock.startTime = interval.start.clone();
    viewer.clock.stopTime = interval.stop.clone();
    viewer.clock.currentTime = interval.start.clone();
    viewer.clock.clockRange = Cesium.ClockRange.LOOP_STOP;
    viewer.clock.multiplier = 1;
    viewer.clock.shouldAnimate = true;
}

/**
 * 销毁
 */
export const CarDestroy = () => {
    if (!viewerRef) return;
    firstNum = false
    CAR_IDS.forEach((id) => {
        viewerRef!.entities.removeById(id);
    });

    viewerRef.clock.shouldAnimate = false;
}