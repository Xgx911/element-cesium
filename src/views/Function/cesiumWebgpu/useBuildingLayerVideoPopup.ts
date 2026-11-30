import { reactive } from "vue";
import * as Cesium from "cesium";
import {
  BUILDING_LAYER_VIDEO_BILLBOARD_PICK_TYPE,
  type BuildingLayerBillboardPickInfo,
} from "./useBuildingLayers";

export type BuildingLayerVideoPopupState = {
  visible: boolean;
  point: BuildingLayerBillboardPickInfo["point"] | null;
  videoUrl: string;
  message: string;
  popupStyle: Record<string, string>;
  lineStyle: Record<string, string>;
  lineVisible: boolean;
};

const POPUP_WIDTH = 320;
const POPUP_HEIGHT = 216;
const EDGE_PADDING = 8;
const POPUP_OFFSET_X = 64;
const POPUP_OFFSET_Y = 230;
// 鼠标从标牌移到弹窗中间有一段空隙，给一个短延迟，避免快速移到视频上时弹窗被关掉。
const HOVER_CLOSE_DELAY = 500;

export const isBuildingLayerVideoBillboard = (id: unknown): id is BuildingLayerBillboardPickInfo => {
  return Boolean(
    id &&
    typeof id === "object" &&
    (id as BuildingLayerBillboardPickInfo).type === BUILDING_LAYER_VIDEO_BILLBOARD_PICK_TYPE &&
    typeof (id as BuildingLayerBillboardPickInfo).getWorldPosition === "function" &&
    typeof (id as BuildingLayerBillboardPickInfo).getScreenAnchor === "function"
  );
};

const toPixel = (value: number) => `${Math.round(value)}px`;

const setStyleValue = (
  style: Record<string, string>,
  key: string,
  value: string
) => {
  if (style[key] === value) return;
  style[key] = value;
};

export const useBuildingLayerVideoPopup = (getViewer: () => Cesium.Viewer | null | undefined) => {
  // 弹窗和连线都走 DOM 层，Cesium 每帧渲染后只同步屏幕坐标。
  const state = reactive<BuildingLayerVideoPopupState>({
    visible: false,
    point: null,
    videoUrl: "",
    message: "",
    popupStyle: {
      left: "0px",
      top: "0px",
      "--building-layer-video-popup-enter-x": "0px",
      "--building-layer-video-popup-enter-y": "0px",
    },
    lineStyle: {
      left: "0px",
      top: "0px",
      width: "0px",
      transform: "rotate(0deg)",
    },
    lineVisible: false,
  });

  let activeBillboard: BuildingLayerBillboardPickInfo | null = null;
  let removePostRender: (() => void) | null = null;
  let closeTimer: number | null = null;

  const clearCloseTimer = () => {
    if (closeTimer === null) return;
    window.clearTimeout(closeTimer);
    closeTimer = null;
  };

  const hidePosition = () => {
    if (state.lineVisible) state.lineVisible = false;
    setStyleValue(state.popupStyle, "display", "none");
  };

  const getMarkerScreenPosition = (viewer: Cesium.Viewer) => {
    if (!activeBillboard) return undefined;

    // 优先使用 billboard 自己计算出的顶部锚点；旧数据没有该方法时再回退到世界坐标投屏。
    const screenAnchor = activeBillboard.getScreenAnchor(viewer);
    if (screenAnchor) return screenAnchor;

    return Cesium.SceneTransforms.worldToWindowCoordinates(
      viewer.scene,
      activeBillboard.getWorldPosition(),
      new Cesium.Cartesian2()
    ) as Cesium.Cartesian2 | undefined;
  };

  const updatePosition = () => {
    const viewer = getViewer();
    if (!viewer || viewer.isDestroyed() || !state.visible || !activeBillboard) return;

    const markerPosition = getMarkerScreenPosition(viewer);
    if (!markerPosition) {
      hidePosition();
      return;
    }

    const container = viewer.container as HTMLElement;
    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;
    // 屏幕坐标按像素取整，减少拖动过程中不必要的亚像素 DOM 更新。
    const markerX = Math.round(markerPosition.x);
    const markerY = Math.round(markerPosition.y);
    // 弹窗固定放在标牌右上方，并限制在 viewer 容器内部。
    const popupLeft = Math.min(
      Math.max(markerX + POPUP_OFFSET_X, EDGE_PADDING),
      Math.max(containerWidth - POPUP_WIDTH - EDGE_PADDING, EDGE_PADDING)
    );
    const popupTop = Math.min(
      Math.max(markerY - POPUP_OFFSET_Y, EDGE_PADDING),
      Math.max(containerHeight - POPUP_HEIGHT - EDGE_PADDING, EDGE_PADDING)
    );
    const anchorX = popupLeft;
    const anchorY = popupTop + POPUP_HEIGHT;
    // 弹窗进入动画从标牌位置开始：
    // DOM 实际放在最终位置，初始帧用 transform 把弹窗左下角平移到标牌顶部，再缩小弹出。
    const enterOffsetX = markerX - anchorX;
    const enterOffsetY = markerY - anchorY;
    // 连线从弹窗左下角连到标牌顶部，拖动地图时由 postRender 持续更新。
    const lineLength = Math.hypot(markerX - anchorX, markerY - anchorY);
    const lineAngle = Math.atan2(markerY - anchorY, markerX - anchorX);

    setStyleValue(state.popupStyle, "display", "block");
    setStyleValue(state.popupStyle, "left", toPixel(popupLeft));
    setStyleValue(state.popupStyle, "top", toPixel(popupTop));
    setStyleValue(state.popupStyle, "--building-layer-video-popup-enter-x", toPixel(enterOffsetX));
    setStyleValue(state.popupStyle, "--building-layer-video-popup-enter-y", toPixel(enterOffsetY));
    setStyleValue(state.lineStyle, "left", toPixel(anchorX));
    setStyleValue(state.lineStyle, "top", toPixel(anchorY));
    setStyleValue(state.lineStyle, "width", toPixel(lineLength));
    setStyleValue(state.lineStyle, "transform", `rotate(${lineAngle}rad)`);
    const nextLineVisible = lineLength > 1;
    if (state.lineVisible !== nextLineVisible) state.lineVisible = nextLineVisible;
  };

  const ensurePostRender = () => {
    const viewer = getViewer();
    if (!viewer || viewer.isDestroyed() || removePostRender) return;
    // Cesium 没有合适的内置 HTML 视频弹窗 + primitive billboard 连线能力，这里用 postRender 跟随相机变化。
    removePostRender = viewer.scene.postRender.addEventListener(updatePosition);
  };

  const removePostRenderListener = () => {
    if (!removePostRender) return;
    removePostRender();
    removePostRender = null;
  };

  const close = () => {
    clearCloseTimer();
    state.visible = false;
    state.point = null;
    state.videoUrl = "";
    state.message = "";
    state.lineVisible = false;
    activeBillboard = null;
    removePostRenderListener();
  };

  const open = (billboardInfo: BuildingLayerBillboardPickInfo) => {
    clearCloseTimer();
    activeBillboard = billboardInfo;
    state.visible = true;
    state.point = billboardInfo.point;
    // 视频地址来自 useBuildingLayers.ts 里的 pointList.videoUrl。
    state.videoUrl = billboardInfo.point.videoUrl || "";
    state.message = billboardInfo.point.videoUrl ? "" : "未配置视频地址";

    ensurePostRender();
    updatePosition();
  };

  const scheduleClose = (delay = HOVER_CLOSE_DELAY) => {
    if (!state.visible || closeTimer !== null) return;
    closeTimer = window.setTimeout(() => {
      closeTimer = null;
      close();
    }, delay);
  };

  const keepOpen = () => {
    clearCloseTimer();
  };

  return {
    state,
    open,
    close,
    scheduleClose,
    keepOpen,
    destroy: close,
    updatePosition,
  };
};
