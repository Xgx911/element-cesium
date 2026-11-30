import * as Cesium from "cesium";
import {
  isBuildingLayerVideoBillboard,
  type BuildingLayerVideoPopupState,
} from "./useBuildingLayerVideoPopup";
import type { BuildingLayerBillboardPickInfo } from "./useBuildingLayers";

type BuildingLayerVideoPopupController = {
  state: BuildingLayerVideoPopupState;
  open: (billboardInfo: BuildingLayerBillboardPickInfo) => void;
  close: () => void;
  scheduleClose: () => void;
  keepOpen: () => void;
};

type UseBuildingLayerVideoHoverOptions = {
  popup: BuildingLayerVideoPopupController;
  getNavigationPickMode: () => boolean;
};

const HOVER_PICK_INTERVAL = 50;
const HOVER_PICK_PIXEL_THRESHOLD = 2;

const getFixedCesiumPosition = (
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2
) => {
  const canvas = viewer.canvas;
  const rect = canvas.getBoundingClientRect();

  return new Cesium.Cartesian2(
    // scene.pick 接收 CSS 像素，用 clientWidth 才能兼容设备像素比和页面缩放。
    position.x * (canvas.clientWidth / rect.width),
    position.y * (canvas.clientHeight / rect.height)
  );
};

export const useBuildingLayerVideoHover = ({
  popup,
  getNavigationPickMode,
}: UseBuildingLayerVideoHoverOptions) => {
  let handler: Cesium.ScreenSpaceEventHandler | null = null;
  let activeHoverId: unknown = null;
  let pendingPickPosition: Cesium.Cartesian2 | null = null;
  let lastPickPosition: Cesium.Cartesian2 | null = null;
  let pickRaf: number | null = null;
  let pickTimer: number | null = null;
  let lastPickTime = 0;
  let isPointerDown = false;

  const close = () => {
    activeHoverId = null;
    popup.close();
  };

  const scheduleClose = () => {
    activeHoverId = null;
    popup.scheduleClose();
  };

  const clearPickSchedule = () => {
    pendingPickPosition = null;

    if (pickRaf !== null) {
      window.cancelAnimationFrame(pickRaf);
      pickRaf = null;
    }

    if (pickTimer !== null) {
      window.clearTimeout(pickTimer);
      pickTimer = null;
    }
  };

  const handlePick = (
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2
  ) => {
    if (viewer.isDestroyed() || isPointerDown) return;

    lastPickPosition = Cesium.Cartesian2.clone(
      position,
      lastPickPosition || new Cesium.Cartesian2()
    );

    if (getNavigationPickMode()) {
      close();
      return;
    }

    const picked = viewer.scene.pick(getFixedCesiumPosition(viewer, position));
    if (isBuildingLayerVideoBillboard(picked?.id)) {
      if (activeHoverId !== picked.id || !popup.state.visible) {
        activeHoverId = picked.id;
        popup.open(picked.id);
      } else {
        popup.keepOpen();
      }
      return;
    }

    if (activeHoverId) {
      scheduleClose();
    }
  };

  const requestPickFrame = (viewer: Cesium.Viewer) => {
    if (pickRaf !== null) return;

    pickRaf = window.requestAnimationFrame(() => {
      pickRaf = null;
      const position = pendingPickPosition;
      pendingPickPosition = null;
      if (!position) return;

      lastPickTime = performance.now();
      handlePick(viewer, position);
    });
  };

  const schedulePick = (
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2
  ) => {
    if (isPointerDown) return;

    const basePosition = pendingPickPosition || lastPickPosition;
    if (
      basePosition &&
      Cesium.Cartesian2.distanceSquared(position, basePosition) <
      HOVER_PICK_PIXEL_THRESHOLD * HOVER_PICK_PIXEL_THRESHOLD
    ) {
      return;
    }

    pendingPickPosition = Cesium.Cartesian2.clone(
      position,
      pendingPickPosition || new Cesium.Cartesian2()
    );

    const now = performance.now();
    const waitTime = Math.max(HOVER_PICK_INTERVAL - (now - lastPickTime), 0);

    // 第一次 hover 下一帧立即 pick；连续移动时限流，避免 scene.pick 过密造成掉帧。
    if (waitTime <= 0) {
      if (pickTimer !== null) {
        window.clearTimeout(pickTimer);
        pickTimer = null;
      }
      requestPickFrame(viewer);
      return;
    }

    if (pickTimer !== null || pickRaf !== null) return;
    pickTimer = window.setTimeout(() => {
      pickTimer = null;
      requestPickFrame(viewer);
    }, waitTime);
  };

  const setPointerDown = (nextIsPointerDown: boolean) => {
    isPointerDown = nextIsPointerDown;

    if (nextIsPointerDown) {
      clearPickSchedule();
      return;
    }

    // 松开鼠标后的下一次 hover 立即响应，不继承拖动前的限流时间。
    lastPickTime = 0;
  };

  const destroy = () => {
    clearPickSchedule();
    if (handler && !handler.isDestroyed()) {
      handler.destroy();
    }
    handler = null;
    activeHoverId = null;
    isPointerDown = false;
    lastPickPosition = null;
  };

  const init = (viewer: Cesium.Viewer) => {
    destroy();

    handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction(
      (event: Cesium.ScreenSpaceEventHandler.MotionEvent) => {
        if (getNavigationPickMode()) {
          clearPickSchedule();
          close();
          return;
        }

        schedulePick(viewer, event.endPosition);
      },
      Cesium.ScreenSpaceEventType.MOUSE_MOVE
    );
    handler.setInputAction(
      () => setPointerDown(true),
      Cesium.ScreenSpaceEventType.LEFT_DOWN
    );
    handler.setInputAction(
      () => setPointerDown(false),
      Cesium.ScreenSpaceEventType.LEFT_UP
    );
    handler.setInputAction(
      () => setPointerDown(true),
      Cesium.ScreenSpaceEventType.RIGHT_DOWN
    );
    handler.setInputAction(
      () => setPointerDown(false),
      Cesium.ScreenSpaceEventType.RIGHT_UP
    );
    handler.setInputAction(
      () => setPointerDown(true),
      Cesium.ScreenSpaceEventType.MIDDLE_DOWN
    );
    handler.setInputAction(
      () => setPointerDown(false),
      Cesium.ScreenSpaceEventType.MIDDLE_UP
    );
  };

  return {
    init,
    destroy,
    close,
    scheduleClose,
  };
};
