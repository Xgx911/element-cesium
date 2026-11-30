import * as Cesium from "cesium";
import { lineList2 } from "./line1";
const route = lineList2.map(e => {
    return [e.lng, e.lat, 500]
})
// [
//     [103.553279, 30.189788, 500],
//     [103.598546, 30.202154, 500],
//     [103.667604, 30.185028, 500],
//     [103.708604, 30.247621, 500],
// ];

const trainEntities: Cesium.Entity[] = [];


//火车实例
/**
 * 每隔 stepMeters 米插值
 */
function interpolateLine(
    points: number[][],
    stepMeters = 100
): Cesium.Cartesian3[] {
    const result: Cesium.Cartesian3[] = [];

    for (let i = 0; i < points.length - 1; i++) {
        const p1 = Cesium.Cartesian3.fromDegrees(...points[i]);
        const p2 = Cesium.Cartesian3.fromDegrees(...points[i + 1]);

        const distance = Cesium.Cartesian3.distance(p1, p2);
        const count = Math.ceil(distance / stepMeters);

        for (let j = 0; j < count; j++) {
            const t = j / count;
            result.push(
                Cesium.Cartesian3.lerp(
                    p1,
                    p2,
                    t,
                    new Cesium.Cartesian3()
                )
            );
        }
    }

    result.push(
        Cesium.Cartesian3.fromDegrees(
            ...points[points.length - 1]
        )
    );

    return result;
}

/**
 * 获取地形高度
 */
async function getTerrainPositions(
    viewer: Cesium.Viewer,
    positions: Cesium.Cartesian3[]
): Promise<Cesium.Cartesian3[]> {
    const cartographics = positions.map((p) =>
        Cesium.Cartographic.fromCartesian(p)
    );

    const sampled = await Cesium.sampleTerrain(
        viewer.terrainProvider,
        12,
        cartographics
    );

    return sampled.map((c) =>
        Cesium.Cartesian3.fromRadians(
            c.longitude,
            c.latitude,
            c.height || 0
        )
    );
}

/**
 * ✅ 修复后的位置朝向计算
 */
function calculateHeadingPitch(
    prevPos: Cesium.Cartesian3,
    currPos: Cesium.Cartesian3,
    nextPos: Cesium.Cartesian3
): { heading: number; pitch: number } {
    // 1. 计算前进方向向量 (世界坐标系下)
    const direction = Cesium.Cartesian3.subtract(
        nextPos,
        prevPos,
        new Cesium.Cartesian3()
    );

    // 如果两点极近，防止归一化报错
    if (Cesium.Cartesian3.equalsEpsilon(direction, Cesium.Cartesian3.ZERO, 1e-6)) {
        return { heading: 0, pitch: 0 };
    }
    Cesium.Cartesian3.normalize(direction, direction);

    // 2. 建立东北天坐标系 (ENU -> World)
    const frame = Cesium.Transforms.eastNorthUpToFixedFrame(currPos);
    const matrix3 = Cesium.Matrix4.getMatrix3(frame, new Cesium.Matrix3());

    // ✅ 核心修复 1：求逆矩阵 (World -> ENU)
    // 必须转置矩阵，才能把世界坐标系的方向向量转换回本地（东北天）坐标系
    const inverseMatrix = Cesium.Matrix3.transpose(matrix3, new Cesium.Matrix3());

    // 转换到本地坐标系
    const localDir = Cesium.Matrix3.multiplyByVector(
        inverseMatrix,
        direction,
        new Cesium.Cartesian3()
    );

    // ✅ 核心修复 2：修正航向角基准
    // Cesium 的 heading 是以正北(y轴)为0度，顺时针向东(x轴)增加的角度。
    // Math.atan2(y, x) 是以 x 轴为起点的逆时针角度，必须修改为 Math.atan2(x, y)！
    const heading = Math.atan2(localDir.x, localDir.y);

    const magnitude = Math.sqrt(localDir.x * localDir.x + localDir.y * localDir.y);
    const pitch = magnitude > 0 ? Math.atan2(localDir.z, magnitude) : 0;

    return { heading, pitch };
}

/**
 * ✅ 统一的朝向计算函数 - pitch 固定为 0
 */
function getOrientationForIndex(
    designPositions: Cesium.Cartesian3[],
    currPos: Cesium.Cartesian3,
    currentIndex: number,
    headingOffset: number
): Cesium.Quaternion | undefined {
    // ✅ 处理边界
    let prevPos: Cesium.Cartesian3;
    let nextPos: Cesium.Cartesian3;

    if (currentIndex <= 0) {
        prevPos = designPositions[0];
        nextPos = designPositions[1];
    } else if (currentIndex >= designPositions.length - 1) {
        prevPos = designPositions[designPositions.length - 2];
        nextPos = designPositions[designPositions.length - 1];
    } else {
        prevPos = designPositions[currentIndex - 1];
        nextPos = designPositions[currentIndex + 1];
    }

    const { heading, pitch } = calculateHeadingPitch(
        prevPos,
        currPos,
        nextPos
    );

    return Cesium.Transforms.headingPitchRollQuaternion(
        currPos,
        new Cesium.HeadingPitchRoll(
            heading + Cesium.Math.toRadians(headingOffset),
            pitch,  // ✅ pitch 固定为 0
            0
        )
    );
}


/**
 * ✅ 专用于运动物体的平滑朝向计算
 */
function getSmoothOrientation(
    posProperty: Cesium.PositionProperty,
    time: Cesium.JulianDate,
    currPos: Cesium.Cartesian3,
    headingOffset: number
): Cesium.Quaternion | undefined {
    const delta = 0.1; // 取前后0.1秒的时间差获取方向，实现丝滑转弯

    const prevTime = Cesium.JulianDate.addSeconds(time, -delta, new Cesium.JulianDate());
    const nextTime = Cesium.JulianDate.addSeconds(time, delta, new Cesium.JulianDate());

    const prevPos = posProperty.getValue(prevTime) || currPos;
    const nextPos = posProperty.getValue(nextTime) || currPos;

    const { heading, pitch } = calculateHeadingPitch(prevPos, currPos, nextPos);

    return Cesium.Transforms.headingPitchRollQuaternion(
        currPos,
        new Cesium.HeadingPitchRoll(
            heading + Cesium.Math.toRadians(headingOffset),
            pitch,
            0
        )
    );
}

export const trainActive = async (
    viewer: Cesium.Viewer
) => {


    const showJiaziIds: Cesium.Entity[] = [];
    const showBridgeIds: Cesium.Entity[] = [];
    const showRailIds: Cesium.Entity[] = [];
    //-----------------------------------
    // 1. 插值线路
    //-----------------------------------
    const designPositions = interpolateLine(route, 100);

    //-----------------------------------
    // 2. 获取地形线路
    //-----------------------------------
    const terrainPositions = await getTerrainPositions(
        viewer,
        designPositions
    );

    //-----------------------------------
    // 3. 地形路线
    //-----------------------------------



    function removeFirstRail() {
        const rail = showRailIds.shift();

        if (rail) {
            viewer.entities.remove(rail);
        }
    }

    function removeFirstBridge() {
        const bridge = showBridgeIds.shift();

        if (bridge) {
            viewer.entities.remove(bridge);
        }
    }

    function removeFirstJiazi() {
        const jiazi = showJiaziIds.shift();

        if (jiazi) {
            viewer.entities.remove(jiazi);
        }
    }


    function addRail(index: number) {
        if (
            index < 0 ||
            index >= designPositions.length
        ) {
            return;
        }

        const pos = designPositions[index];

        const orientation =
            getOrientationForIndex(
                designPositions,
                pos,
                index,
                0
            );

        //---------------------------------
        // 铁轨
        //---------------------------------
        const rail = addTrainEntity({
            position: pos,
            orientation,
            model: {
                uri: `${globelvar.projectUrl}/modal/huoche/railway.glb`,
                scale: 0.005
            }
        });

        showRailIds.push(rail);

        //---------------------------------
        // 桥
        //---------------------------------
        if (index % 5 === 0) {
            const bridge = addTrainEntity({
                position: pos,
                orientation,
                model: {
                    uri: `${globelvar.projectUrl}/modal/huoche/bridge.glb`,
                    scale: 0.005
                }
            });

            showBridgeIds.push(bridge);

            // if (showBridgeIds.length > MAX_BRIDGE) {
            //     const old = showBridgeIds.shift();
            //     viewer.entities.remove(old);
            // }
        }

        //---------------------------------
        // 柱子
        //---------------------------------
        if (index % 12 === 0) {
            const jiazi = addTrainEntity({
                position: pos,
                orientation,
                model: {
                    uri: `${globelvar.projectUrl}/modal/huoche/jiazi.glb`,
                    scale: 0.005
                }
            });

            showJiaziIds.push(jiazi);

        }
    }
    // addTrainEntity({
    //     name: "terrainLine",
    //     polyline: {
    //         positions: terrainPositions,
    //         width: 3,
    //         material: Cesium.Color.YELLOW
    //     }
    // });

    //-----------------------------------
    // 4. 设计路线
    //-----------------------------------
    // addTrainEntity({
    //     name: "designLine",
    //     polyline: {
    //         positions: designPositions,
    //         width: 3,
    //         material: new Cesium.PolylineDashMaterialProperty({
    //             color: Cesium.Color.RED,
    //             dashLength: 100
    //         })
    //     }
    // });

    //-----------------------------------
    // 5. 构造列车轨迹
    //-----------------------------------
    const property = new Cesium.SampledPositionProperty();

    const speed = 350; // km/h = 50 m/s
    const stepDistance = 100; // 插值间距(米)
    const timePerStep = stepDistance / (speed / 3.6); // 每段耗时(秒)

    const start = Cesium.JulianDate.now();

    // 基于designPositions创建位置轨迹
    for (let i = 0; i < designPositions.length; i++) {
        const time = Cesium.JulianDate.addSeconds(
            start,
            i * timePerStep,
            new Cesium.JulianDate()
        );

        property.addSample(time, designPositions[i]);
    }

    property.setInterpolationOptions({
        interpolationDegree: 1,
        interpolationAlgorithm: Cesium.LinearApproximation
    });
    // ✅ 新增：允许轨迹向过去和未来无限延伸 (时长设大一点，比如99999秒) 双向无限延伸
    property.backwardExtrapolationType = Cesium.ExtrapolationType.EXTRAPOLATE;
    property.backwardExtrapolationDuration = 99999;
    property.forwardExtrapolationType = Cesium.ExtrapolationType.EXTRAPOLATE;
    property.forwardExtrapolationDuration = 99999;


    const stop = Cesium.JulianDate.addSeconds(
        start,
        (designPositions.length - 1) * timePerStep,
        new Cesium.JulianDate()
    );

    // ✅ 配置参数
    const headingOffsetHead = 180;
    const headingOffsetBody = 0;
    const headingOffsetRear = 0;

    //-----------------------------------
    // 6. 车头
    //-----------------------------------
    const trainHead = addTrainEntity({
        availability: new Cesium.TimeIntervalCollection([
            new Cesium.TimeInterval({ start, stop })
        ]),

        position: property,

        orientation: new Cesium.CallbackProperty((time) => {
            const currPos = property.getValue(time);
            if (!currPos) return undefined;
            return getSmoothOrientation(property, time, currPos, headingOffsetHead);
        }, false),

        model: {
            uri: `${globelvar.projectUrl}/modal/huoche/heada.glb`,
            scale: 0.005,
            minimumPixelSize: 32
        }
    });

    //-----------------------------------
    // 7. 车身(8节)
    //-----------------------------------
    const carriageLength = 101; // 米
    const carriageOffset = carriageLength / (speed / 3.6); // 时间偏移

    for (let i = 1; i <= 8; i++) {
        const offsetSeconds = carriageOffset * i;

        const bodyPos = new Cesium.CallbackPositionProperty(
            (time) => {
                const shifted = Cesium.JulianDate.addSeconds(
                    time,
                    -offsetSeconds,
                    new Cesium.JulianDate()
                );

                // // 核心修复：如果倒退后的时间比整个动画的起点还要早  双向无限延伸
                // if (Cesium.JulianDate.compare(shifted, start) < 0) {
                //     // 那就让这节车厢直接停留在起点（第一辆车头的位置）
                //     return designPositions[0];
                // }

                return property.getValue(shifted);
            },
            false
        );

        addTrainEntity({
            // 允许在整个动画区间内都可见
            availability: new Cesium.TimeIntervalCollection([
                new Cesium.TimeInterval({ start, stop })
            ]),
            position: bodyPos,

            orientation: new Cesium.CallbackProperty((time) => {
                const currPos = bodyPos.getValue(time);
                if (!currPos) return undefined;

                const shifted = Cesium.JulianDate.addSeconds(
                    time,
                    -offsetSeconds,
                    new Cesium.JulianDate()
                );

                // // 朝向同理：如果在动画开始前，直接使用前两点的方向作为初始朝向  双向无限延伸
                // if (Cesium.JulianDate.compare(shifted, start) < 0) {
                //     return getSmoothOrientation(property, start, designPositions[0], headingOffsetBody);
                // }

                return getSmoothOrientation(bodyPos, time, currPos, headingOffsetBody);
            }, false),

            model: {
                uri: `${globelvar.projectUrl}/modal/huoche/body.glb`,
                scale: 0.005,
                minimumPixelSize: 32
            }
        });
    }

    //-----------------------------------
    // 8. 车尾
    //-----------------------------------
    //-----------------------------------
    // 8. 车尾
    //-----------------------------------
    const rearOffsetSeconds = carriageOffset * 9;
    const rearPos = new Cesium.CallbackPositionProperty(
        (time) => {
            const shifted = Cesium.JulianDate.addSeconds(
                time,
                -rearOffsetSeconds,
                new Cesium.JulianDate()
            );

            // // 核心修复：如果车尾计算时间早于起点，使其停留在起点  双向无限延伸
            // if (Cesium.JulianDate.compare(shifted, start) < 0) {
            //     return designPositions[0];
            // }

            return property.getValue(shifted);
        },
        false
    );

    const trainRear = addTrainEntity({
        availability: new Cesium.TimeIntervalCollection([
            new Cesium.TimeInterval({ start, stop })
        ]),
        position: rearPos,

        orientation: new Cesium.CallbackProperty((time) => {
            const currPos = rearPos.getValue(time);
            if (!currPos) return undefined;

            const shifted = Cesium.JulianDate.addSeconds(
                time,
                -rearOffsetSeconds,
                new Cesium.JulianDate()
            );

            // // 朝向边界保护  双向无限延伸
            // if (Cesium.JulianDate.compare(shifted, start) < 0) {
            //     return getSmoothOrientation(property, start, designPositions[0], headingOffsetRear);
            // }

            return getSmoothOrientation(rearPos, time, currPos, headingOffsetRear);
        }, false),

        model: {
            uri: `${globelvar.projectUrl}/modal/huoche/heada.glb`, // 或者是你车尾的glb
            scale: 0.005,
            minimumPixelSize: 32
        }
    });

    //-----------------------------------
    // 9. 铁轨 - ✅ 传送带效果：动态循环
    //-----------------------------------



    const INIT_LENGTH = Math.min(
        15,
        designPositions.length
    );



    for (let i = 0; i < INIT_LENGTH; i++) {
        addRail(i);
    }

    let currentAddIndex = INIT_LENGTH - 1;

    let lastTickIndex = -1;

    //-----------------------------------
    // 11. 桥 - ✅ 固定位置：不动
    //-----------------------------------
    const bridgePool: Cesium.Entity[] = [];
    const bridgePositions: Cesium.Cartesian3[] = [];
    const bridgeIndices: number[] = [];

    //-----------------------------------
    // 12. 时钟设置
    //-----------------------------------
    viewer.clock.startTime = start.clone();
    viewer.clock.stopTime = stop.clone();
    // viewer.clock.currentTime = start.clone();  //双向无限延伸
    // ✅ 核心魔法：让初始画面直接快进到“车尾刚刚到达起点”的那一刻
    viewer.clock.currentTime = Cesium.JulianDate.addSeconds(
        start,
        rearOffsetSeconds, // 快进整个火车的长度所需的时间
        new Cesium.JulianDate()
    );
    viewer.clock.multiplier = 1;
    viewer.clock.shouldAnimate = true;
    viewer.clock.clockRange = Cesium.ClockRange.CLAMPED;

    //-----------------------------------
    // 13. 相机跟随
    //-----------------------------------


    //-----------------------------------
    // 14. 飞到起点
    //-----------------------------------
    viewer.flyTo(trainHead, {
        duration: 2
    }).then(() => {
        viewer.trackedEntity = trainHead;
    });

    //-----------------------------------
    // 15. ✅ 铁轨传送带效果：前面新增，后面删除，中间架子不动
    //-----------------------------------

    const tickHandler = () => {






        // viewer.clock.onTick.addEventListener(() => {

        const elapsed =
            Cesium.JulianDate.secondsDifference(
                viewer.clock.currentTime,
                start
            );

        const tickIndex =
            Math.floor(elapsed / timePerStep);

        if (tickIndex <= lastTickIndex) {
            return;
        }

        lastTickIndex = tickIndex;

        //----------------------------------
        // 前方补轨道
        //----------------------------------

        const desiredEnd =
            Math.min(
                tickIndex + 10,
                designPositions.length - 1
            );

        while (currentAddIndex < desiredEnd) {
            currentAddIndex++;
            addRail(currentAddIndex);
        }

        //----------------------------------
        // 控制总长度
        //----------------------------------

        while (showRailIds.length > 25) {
            removeFirstRail();
        }

        while (showBridgeIds.length > 5) {
            removeFirstBridge();
        }

        while (showJiaziIds.length > 3) {
            removeFirstJiazi();
        }
        // });
    };

    viewer.clock.onTick.addEventListener(
        tickHandler
    );
    const closeCamera = () => {
        viewer.trackedEntity = undefined;
    }
    const lookCamera = () => {
        viewer.trackedEntity = trainHead;
    }

    function addTrainEntity(
        options: Cesium.Entity.ConstructorOptions
    ) {
        const entity = viewer.entities.add(options);
        trainEntities.push(entity);
        return entity;
    }

    const destroy = () => {

        // 1. 停止相机跟随
        viewer.trackedEntity = undefined;

        // 2. 停止时钟
        viewer.clock.shouldAnimate = false;

        // 3. 移除 tick
        viewer.clock.onTick.removeEventListener(tickHandler);

        // 4. 删除所有 trainEntities（核心）
        for (const entity of trainEntities) {
            viewer.entities.remove(entity);
        }
        trainEntities.length = 0;

        // 5. 删除 rail / bridge / jiazi（必须逐个删）
        const removeList = [
            ...showRailIds,
            ...showBridgeIds,
            ...showJiaziIds
        ];

        for (const e of removeList) {
            viewer.entities.remove(e);
        }

        showRailIds.length = 0;
        showBridgeIds.length = 0;
        showJiaziIds.length = 0;
        // viewer.clock.currentTime = Cesium.JulianDate.now();
        // viewer.scene.primitives.removeAll();
        // 6. ⚠️ 强制清理 Cesium 内部缓存（很关键）
        viewer.scene.requestRender();
    };
    return {
        trainHead,
        closeCamera,
        lookCamera,
        destroy,
        trainRear,
        property,
        start,
        stop,
        designPositions,
        terrainPositions
    };
};


