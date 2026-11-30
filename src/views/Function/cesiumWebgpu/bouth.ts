import * as Cesium from "cesium";

const POLYGON = [
[102.717199465,29.996951],
[102.915699456,31.09828407],
[105.24252573,30.9104266],
[105.24252573,29.996951],
];

// 兜底范围：远大于 POLYGON，用来直接约束相机自身经纬度。
// POLYGON 检查只判断“屏幕中心对应的地面点”，贴近地平线拖拽/大幅缩小时该点仍可能落在范围内，
// 但相机本身已经飘出很远——这个矩形防止相机位置本身跑出四川范围。
const CAMERA_OUTER_BOUNDS = Cesium.Rectangle.fromDegrees(97.0, 26.0, 109.5, 34.5);

function isPointInPolygon(
  lon: number,
  lat: number,
  polygon: number[][]
) {
  let inside = false;

  for (
    let i = 0, j = polygon.length - 1;
    i < polygon.length;
    j = i++
  ) {
    const xi = polygon[i][0];
    const yi = polygon[i][1];

    const xj = polygon[j][0];
    const yj = polygon[j][1];

    const intersect =
      ((yi > lat) !== (yj > lat)) &&
      lon <
        ((xj - xi) * (lat - yi)) /
          (yj - yi) +
          xi;

    if (intersect) {
      inside = !inside;
    }
  }

  return inside;
}

const lastValidCamera = {
  position: new Cesium.Cartesian3(),
  direction: new Cesium.Cartesian3(),
  up: new Cesium.Cartesian3()
};

let boundsListener: (() => void) | null = null;

// 是否开启限制
let boundsEnabled = false;

// 是否正在执行程序飞行
let isFlying = false;

export function setBoundsEnabled(enable: boolean) {
  boundsEnabled = enable;
}

let boundsDebugEntities: Cesium.Entity[] = [];

// 调试用：用红色边框在地图上画出 POLYGON 和 CAMERA_OUTER_BOUNDS 的实际位置。
// export function drawBoundsDebug(viewer: Cesium.Viewer) {
  // clearBoundsDebug(viewer);

  // const polygonPositions = POLYGON.map(([lon, lat]) =>
  //   Cesium.Cartesian3.fromDegrees(lon, lat)
  // );
  // polygonPositions.push(polygonPositions[0]);

  // boundsDebugEntities.push(
  //   viewer.entities.add({
  //     polyline: {
  //       positions: polygonPositions,
  //       width: 4,
  //       material: Cesium.Color.RED,
  //       clampToGround: true,
  //     },
  //   })
  // );

  // const west = Cesium.Math.toDegrees(CAMERA_OUTER_BOUNDS.west);
  // const south = Cesium.Math.toDegrees(CAMERA_OUTER_BOUNDS.south);
  // const east = Cesium.Math.toDegrees(CAMERA_OUTER_BOUNDS.east);
  // const north = Cesium.Math.toDegrees(CAMERA_OUTER_BOUNDS.north);

  // boundsDebugEntities.push(
  //   viewer.entities.add({
  //     polyline: {
  //       positions: [
  //         Cesium.Cartesian3.fromDegrees(west, south),
  //         Cesium.Cartesian3.fromDegrees(east, south),
  //         Cesium.Cartesian3.fromDegrees(east, north),
  //         Cesium.Cartesian3.fromDegrees(west, north),
  //         Cesium.Cartesian3.fromDegrees(west, south),
  //       ],
  //       width: 4,
  //       material: Cesium.Color.RED,
  //       clampToGround: true,
  //     },
  //   })
  // );
// }

export function clearBoundsDebug(viewer: Cesium.Viewer) {
  boundsDebugEntities.forEach((entity) => viewer.entities.remove(entity));
  boundsDebugEntities = [];
}

export function safeFlyTo(
  viewer: Cesium.Viewer,
  options: Cesium.Camera.FlightOptions
) {

  isFlying = true;

  viewer.camera.flyTo({

    ...options,

    complete() {

      isFlying = false;

      options.complete?.();
    },

    cancel() {

      isFlying = false;

      options.cancel?.();
    }
  });
}

export function enableCameraBoundsLock(
  viewer: Cesium.Viewer
) {

  disableCameraBoundsLock(viewer);

  boundsListener = () => {

    // 首页模式
    if (!boundsEnabled) {
      return;
    }

    // flyTo过程中
    if (isFlying) {
      return;
    }

    const scene = viewer.scene;
    const camera = viewer.camera;

    const restore = () => {
      camera.setView({
        destination:
          lastValidCamera.position,
        orientation: {
          direction:
            lastValidCamera.direction,
          up:
            lastValidCamera.up
        }
      });
    };

    // 先兜底校验相机自身位置，避免只看屏幕中心点漏掉相机本身早已飘出范围的情况。
    const cameraCartographic = Cesium.Cartographic.fromCartesian(
      camera.positionWC
    );

    if (!Cesium.Rectangle.contains(CAMERA_OUTER_BOUNDS, cameraCartographic)) {
      restore();
      return;
    }

    const center = new Cesium.Cartesian2(
      scene.canvas.clientWidth / 2,
      scene.canvas.clientHeight / 2
    );

    const ray = camera.getPickRay(center);

    const centerCartesian =
      ray &&
      (scene.globe.pick(ray, scene) ||
        camera.pickEllipsoid(center));

    if (!centerCartesian) {
      // 拾取不到地面点（比如贴地平线看向天空），无法判断是否越界，按越界处理更安全，
      // 避免这一帧漏掉限制。
      restore();
      return;
    }

    const cartographic =
      Cesium.Cartographic.fromCartesian(
        centerCartesian
      );

    const lon =
      Cesium.Math.toDegrees(
        cartographic.longitude
      );

    const lat =
      Cesium.Math.toDegrees(
        cartographic.latitude
      );

    const inside =
      isPointInPolygon(
        lon,
        lat,
        POLYGON
      );

    if (inside) {

      Cesium.Cartesian3.clone(
        camera.position,
        lastValidCamera.position
      );

      Cesium.Cartesian3.clone(
        camera.direction,
        lastValidCamera.direction
      );

      Cesium.Cartesian3.clone(
        camera.up,
        lastValidCamera.up
      );

      return;
    }

    restore();
  };

  viewer.scene.preRender.addEventListener(
    boundsListener
  );
}

export function disableCameraBoundsLock(
  viewer: Cesium.Viewer
) {

  if (boundsListener) {

    viewer.scene.preRender.removeEventListener(
      boundsListener
    );

    boundsListener = null;
  }
}