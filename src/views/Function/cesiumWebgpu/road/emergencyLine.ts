import * as Cesium from 'cesium'

declare const globelvar: any

export type RouteType = 'green' | 'red'

export interface RoutePoint {
  lat: number
  lng: number
}

export interface RescueRouteResult {
  glow: Cesium.Entity
//   line: Cesium.Entity
  destroy: () => void
}

/**
 * 添加救援路线
 */
export  const addRescueRoute = (
  viewer: Cesium.Viewer,
  lineList: RoutePoint[],
  type: RouteType = 'green'
): RescueRouteResult | null => {

  if (!viewer || !lineList || lineList.length < 2) {
    return null
  }

  // 你的数据是 { lat, lng }
  // Cesium 要求的是 lng, lat
  const positions = Cesium.Cartesian3.fromDegreesArray(
    lineList.flatMap(item => [
      item.lng,
      item.lat
    ])
  )

 const color =
  type === 'green'
    ? Cesium.Color.fromCssColorString('#22FFCB')
    : Cesium.Color.fromCssColorString('#FF311A')

// 外发光
const glow = viewer.entities.add({
  polyline: {
    positions,
    width: 14,
    clampToGround: true,

    material:  color.withAlpha(0.4)
  }
})

// // 中间纯色
// const line = viewer.entities.add({
//   polyline: {
//     positions,
//     width: 7,
//     clampToGround: true,

//     material: color.withAlpha(0)
//   }
// })

  // 销毁
  const destroy = () => {
    if (!viewer.isDestroyed()) {
      viewer.entities.remove(glow)
      // viewer.entities.remove(line)
    }
  }

  return {
    glow,
    destroy
  }
}

const RESCUE_RUNNER_ID_PREFIX = "rescue-route-runner-";
const RESCUE_RUNNER_STEP_METERS = 8;
const RESCUE_RUNNER_SPEED = 30;
const RESCUE_RUNNER_BASE_ALPHA = 0.16;
const RESCUE_RUNNER_GLOW_WIDTH = 14;
const RESCUE_RUNNER_SOLID_WIDTH = 7;
const RESCUE_RUNNER_GLOW_ALPHA = 0.45;

export interface RescueRouteRunnerOptions {
  speed?: number;
  iconUrl?: string;
  iconScale?: number;
}

export interface RescueRouteRunnerController {
  destroy: () => void;
}

let activeRescueRouteRunnerDestroy: (() => void) | null = null;

const getRouteColor = (type: RouteType) => {
  return type === "green"
    ? Cesium.Color.fromCssColorString("#22FFCB")
    : Cesium.Color.fromCssColorString("#FF311A");
};

const interpolateRunnerRoute = (lineList: RoutePoint[]) => {
  const positions = Cesium.Cartesian3.fromDegreesArray(
    lineList.flatMap((item) => [item.lng, item.lat]),
  );
  if (positions.length < 2) {
    return positions;
  }

  const interpolated: Cesium.Cartesian3[] = [];
  for (let index = 0; index < positions.length - 1; index++) {
    const start = positions[index];
    const end = positions[index + 1];
    const distance = Cesium.Cartesian3.distance(start, end);
    const segmentCount = Math.max(1, Math.ceil(distance / RESCUE_RUNNER_STEP_METERS));

    for (let step = 0; step < segmentCount; step++) {
      interpolated.push(
        Cesium.Cartesian3.lerp(start, end, step / segmentCount, new Cesium.Cartesian3()),
      );
    }
  }

  interpolated.push(Cesium.Cartesian3.clone(positions[positions.length - 1]));
  return interpolated;
};

const buildCumulativeDistances = (positions: Cesium.Cartesian3[]) => {
  const distances = [0];
  for (let index = 1; index < positions.length; index++) {
    distances.push(
      distances[index - 1] + Cesium.Cartesian3.distance(positions[index - 1], positions[index]),
    );
  }
  return distances;
};

const getPositionAtDistance = (
  positions: Cesium.Cartesian3[],
  cumulativeDistances: number[],
  targetDistance: number,
) => {
  const result = Cesium.Cartesian3.clone(positions[0]);

  for (let index = 0; index < positions.length - 1; index++) {
    const startDistance = cumulativeDistances[index];
    const endDistance = cumulativeDistances[index + 1];
    const segmentDistance = endDistance - startDistance;

    if (targetDistance <= endDistance || segmentDistance <= Cesium.Math.EPSILON7) {
      const ratio =
        segmentDistance <= Cesium.Math.EPSILON7
          ? 0
          : (targetDistance - startDistance) / segmentDistance;
      return Cesium.Cartesian3.lerp(positions[index], positions[index + 1], ratio, result);
    }
  }

  return Cesium.Cartesian3.clone(positions[positions.length - 1], result);
};

const getTraveledPositions = (
  positions: Cesium.Cartesian3[],
  cumulativeDistances: number[],
  targetDistance: number,
) => {
  const traveled = [Cesium.Cartesian3.clone(positions[0])];

  for (let index = 0; index < positions.length - 1; index++) {
    const startDistance = cumulativeDistances[index];
    const endDistance = cumulativeDistances[index + 1];
    const segmentDistance = endDistance - startDistance;

    if (targetDistance <= endDistance) {
      const ratio =
        segmentDistance <= Cesium.Math.EPSILON7
          ? 0
          : (targetDistance - startDistance) / segmentDistance;
      traveled.push(
        Cesium.Cartesian3.lerp(positions[index], positions[index + 1], ratio, new Cesium.Cartesian3()),
      );
      return traveled;
    }

    traveled.push(Cesium.Cartesian3.clone(positions[index + 1]));
  }

  return traveled;
};

/**
 * 添加沿救援路线运行的发光动画。
 *
 * 参考 TrainDemo 的车辆路线插值思路：
 * - 底部线始终保留一条低透明度的完整路线；
 * - 已行驶部分显示为不透明线，并叠加一层外发光；
 * - 小图标沿路线移动，图标走到哪里，不透明线就亮到哪里。
 */
let rescueRouteRunnerIndex = 0;

export const addRescueRouteRunner = (
  viewer: Cesium.Viewer,
  lineList: RoutePoint[],
  type: RouteType = "green",
  urlPath: string,
  options: RescueRouteRunnerOptions = {},
): RescueRouteRunnerController | null => {

  if (
    !viewer ||
    typeof viewer.isDestroyed !== "function" ||
    viewer.isDestroyed() ||
    !viewer.scene ||
    !lineList ||
    lineList.length < 2
  ) {
    return null;
  }

  const scene = viewer.scene;

  // 每条路线独立 ID
  const runnerId = `${RESCUE_RUNNER_ID_PREFIX}${type}-${++rescueRouteRunnerIndex}`;

  const color = getRouteColor(type);

  const speed = options.speed ?? RESCUE_RUNNER_SPEED;

  const iconUrl =
    options.iconUrl ??
    `${globelvar.projectUrl}/${urlPath}`;

  const iconScale = options.iconScale ?? 0.5;

  const routePositions = interpolateRunnerRoute(lineList);

  const cumulativeDistances =
    buildCumulativeDistances(routePositions);

  const totalDistance =
    cumulativeDistances[cumulativeDistances.length - 1];

  const durationSeconds =
    totalDistance / speed;

  const startTime =
    Cesium.JulianDate.now();


  // ==============================
  // 创建路线动画位置
  // ==============================

  const createRescueSampledPosition = (
    positions: Cesium.Cartesian3[],
    start: Cesium.JulianDate,
    moveSpeed: number,
  ) => {

    const sampledPosition =
      new Cesium.SampledPositionProperty();

    sampledPosition.addSample(
      start,
      positions[0]
    );

    let elapsedSeconds = 0;

    for (
      let index = 1;
      index < positions.length;
      index++
    ) {

      const distance =
        Cesium.Cartesian3.distance(
          positions[index - 1],
          positions[index]
        );

      elapsedSeconds += Math.max(
        distance / moveSpeed,
        0.2
      );

      sampledPosition.addSample(
        Cesium.JulianDate.addSeconds(
          start,
          elapsedSeconds,
          new Cesium.JulianDate()
        ),
        positions[index]
      );
    }

    sampledPosition.setInterpolationOptions({
      interpolationDegree: 1,
      interpolationAlgorithm:
        Cesium.LinearApproximation,
    });

    sampledPosition.forwardExtrapolationType =
      Cesium.ExtrapolationType.HOLD;

    sampledPosition.forwardExtrapolationDuration = 0;

    return {
      sampledPosition,
      stopTime:
        Cesium.JulianDate.addSeconds(
          start,
          elapsedSeconds,
          new Cesium.JulianDate()
        ),
    };
  };


  const {
    sampledPosition,
    stopTime
  } = createRescueSampledPosition(
    routePositions,
    startTime,
    speed
  );


  // ==============================
  // 保存 Cesium Clock
  // ==============================

  const previousClockState = {
    startTime: Cesium.JulianDate.clone(
      viewer.clock.startTime
    ),

    stopTime: Cesium.JulianDate.clone(
      viewer.clock.stopTime
    ),

    currentTime: Cesium.JulianDate.clone(
      viewer.clock.currentTime
    ),

    clockRange: viewer.clock.clockRange,

    multiplier: viewer.clock.multiplier,

    shouldAnimate: viewer.clock.shouldAnimate,
  };


  viewer.clock.startTime =
    Cesium.JulianDate.clone(startTime);

  viewer.clock.stopTime =
    Cesium.JulianDate.clone(stopTime);

  viewer.clock.currentTime =
    Cesium.JulianDate.clone(startTime);

  viewer.clock.clockRange =
    Cesium.ClockRange.UNBOUNDED;

  viewer.clock.multiplier = 1;

  viewer.clock.shouldAnimate = true;


  // ==============================
  // 底部完整路线
  // ==============================

  const baseLine = viewer.entities.add({

    id: `${runnerId}-base-line`,

    polyline: {

      positions: routePositions,

      width: RESCUE_RUNNER_SOLID_WIDTH,

      clampToGround: true,

      material:
        color.withAlpha(
          RESCUE_RUNNER_BASE_ALPHA
        ),
    },
  });


  // ==============================
  // 已经走过的路线
  // ==============================

  const traveledPositionsProperty =
    new Cesium.CallbackProperty(

      (time: Cesium.JulianDate) => {

        const elapsedSeconds =
          Cesium.JulianDate.secondsDifference(
            time,
            startTime
          );

        const progress =
          Math.min(
            1,
            Math.max(
              0,
              elapsedSeconds /
                durationSeconds
            )
          );

        const targetDistance =
          progress * totalDistance;

        return getTraveledPositions(
          routePositions,
          cumulativeDistances,
          targetDistance
        );
      },

      false
    ) as any;


  // ==============================
  // 发光路线
  // ==============================

  const glowLine = viewer.entities.add({

    id: `${runnerId}-glow-line`,

    polyline: {

      positions:
        traveledPositionsProperty,

      width:
        RESCUE_RUNNER_GLOW_WIDTH,

      clampToGround: true,

      material:
        color.withAlpha(
          RESCUE_RUNNER_GLOW_ALPHA
        ),
    },
  });


  // ==============================
  // 实线路线
  // ==============================

  const solidLine = viewer.entities.add({

    id: `${runnerId}-solid-line`,

    polyline: {

      positions:
        traveledPositionsProperty,

      width:
        RESCUE_RUNNER_SOLID_WIDTH,

      clampToGround: true,

      material:
        color.withAlpha(1),
    },
  });


  // ==============================
  // 🔥 每条路线独立图标
  // ==============================

  const icon = viewer.entities.add({

    id: `${runnerId}-icon`,

    position: sampledPosition,

    billboard: {

      image: iconUrl,

      scale: iconScale,

      verticalOrigin:
        Cesium.VerticalOrigin.BOTTOM,

      horizontalOrigin:
        Cesium.HorizontalOrigin.CENTER,

      pixelOffset:
        new Cesium.Cartesian2(0, 14),

      heightReference:
        Cesium.HeightReference.CLAMP_TO_GROUND,

      disableDepthTestDistance:
        Number.POSITIVE_INFINITY,
    },
  });


  scene.requestRender();


  // ==============================
  // 销毁
  // ==============================

  let destroyed = false;

  const destroy = () => {

    if (destroyed) {
      return;
    }

    destroyed = true;

    if (!viewer.isDestroyed()) {

      viewer.entities.remove(baseLine);

      viewer.entities.remove(glowLine);

      viewer.entities.remove(solidLine);

      viewer.entities.remove(icon);


      // 恢复 Clock
      viewer.clock.startTime =
        previousClockState.startTime;

      viewer.clock.stopTime =
        previousClockState.stopTime;

      viewer.clock.currentTime =
        previousClockState.currentTime;

      viewer.clock.clockRange =
        previousClockState.clockRange;

      viewer.clock.multiplier =
        previousClockState.multiplier;

      viewer.clock.shouldAnimate =
        previousClockState.shouldAnimate;


      scene.requestRender();
    }
  };


  return {
    destroy,
  };
};
