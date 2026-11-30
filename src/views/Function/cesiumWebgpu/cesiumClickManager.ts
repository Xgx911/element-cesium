import * as Cesium from "cesium";

type PickCallback = (
  picked: any,
  event: Cesium.ScreenSpaceEventHandler.PositionedEvent,
  viewer: Cesium.Viewer,
  position: Cesium.Cartesian2
) => void;

class CesiumClickManager {
  private handler: Cesium.ScreenSpaceEventHandler | null = null;
  private viewer: Cesium.Viewer | null = null;

  /** 单击回调 */
  private clickCallbacks = new Set<PickCallback>();

  /** 双击回调 */
  private doubleClickCallbacks = new Set<PickCallback>();

  /** 双击判断时间 */
  private readonly DOUBLE_CLICK_DELAY = 250;

  /** 单击定时器 */
  private clickTimer: number | null = null;

  /** 上一次点击事件 */
  private lastEvent:
    | Cesium.ScreenSpaceEventHandler.PositionedEvent
    | null = null;

  /**
   * 修正 v-scale-screen 导致的坐标偏移
   */
  private getFixedPosition(
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2
  ) {
    const canvas = viewer.canvas;
    const rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) {
      return Cesium.Cartesian2.clone(position);
    }

    return new Cesium.Cartesian2(
      // scene.pick 接收的是窗口坐标，不能使用受设备像素比影响的 canvas.width。
      position.x * (canvas.clientWidth / rect.width),
      position.y * (canvas.clientHeight / rect.height)
    );
  }

  /**
   * 执行回调
   */
  private executeCallbacks(
    callbacks: Set<PickCallback>,
    event: Cesium.ScreenSpaceEventHandler.PositionedEvent
  ) {
    if (!this.viewer) return;

    const fixedPosition = this.getFixedPosition(
      this.viewer,
      event.position
    );

    const picked =
      this.viewer.scene.pick(fixedPosition);

    callbacks.forEach((cb) => {
      cb(
        picked,
        event,
        this.viewer!,
        fixedPosition
      );
    });
  }

  /**
   * 初始化
   */
  init(viewer: Cesium.Viewer) {
    this.viewer = viewer;

    if (
      this.handler &&
      !this.handler.isDestroyed()
    ) {
      this.handler.destroy();
    }

    this.handler =
      new Cesium.ScreenSpaceEventHandler(
        viewer.scene.canvas
      );

    // 移除 Cesium 默认双击缩放
    viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(
      Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK
    );

    this.handler.setInputAction(
      (
        event: Cesium.ScreenSpaceEventHandler.PositionedEvent
      ) => {
        // 已存在一次点击
        if (this.clickTimer !== null) {
          clearTimeout(this.clickTimer);

          this.clickTimer = null;

          // 真正双击
          this.executeCallbacks(
            this.doubleClickCallbacks,
            event
          );

          this.lastEvent = null;

          return;
        }

        // 保存第一次点击
        this.lastEvent = event;

        this.clickTimer = window.setTimeout(
          () => {
            // 真正单击
            if (this.lastEvent) {
              this.executeCallbacks(
                this.clickCallbacks,
                this.lastEvent
              );
            }

            this.clickTimer = null;
            this.lastEvent = null;
          },
          this.DOUBLE_CLICK_DELAY
        );
      },
      Cesium.ScreenSpaceEventType.LEFT_CLICK
    );
  }

  /**
   * 注册单击
   */
  onPick(callback: PickCallback) {
    this.clickCallbacks.add(callback);
  }

  /**
   * 注销单击
   */
  offPick(callback: PickCallback) {
    this.clickCallbacks.delete(callback);
  }

  /**
   * 注册双击
   */
  onDoublePick(callback: PickCallback) {
    this.doubleClickCallbacks.add(callback);
  }

  /**
   * 注销双击
   */
  offDoublePick(callback: PickCallback) {
    this.doubleClickCallbacks.delete(callback);
  }

  /**
   * 清空所有事件
   */
  clear() {
    this.clickCallbacks.clear();
    this.doubleClickCallbacks.clear();
  }

  /**
   * 销毁
   */
  destroy() {
    if (this.clickTimer !== null) {
      clearTimeout(this.clickTimer);
    }

    this.handler?.destroy();

    this.handler = null;
    this.viewer = null;

    this.clickTimer = null;
    this.lastEvent = null;

    this.clickCallbacks.clear();
    this.doubleClickCallbacks.clear();
  }
}

export const cesiumClickManager =
  new CesiumClickManager();
