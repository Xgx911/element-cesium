import * as Cesium from "cesium";
import { applyTilesetTransform } from "./showNewBuilding";

type AxisName = "x" | "y" | "z";

export type ModelTransformMode = "translate" | "rotate" | "scale";

export interface ModelTransformValues {
  lng: number;
  lat: number;
  height: number;
  heading: number;
  scale: number;
  pitch?: number;
  roll?: number;
  offsetX?: number;
  offsetY?: number;
  offsetZ?: number;
}

export interface ModelTransformGizmo {
  setMode: (mode: ModelTransformMode) => void;
  update: (patch: Partial<ModelTransformValues>) => void;
  destroy: () => void;
}

interface ModelTransformGizmoOptions {
  mode?: ModelTransformMode;
  initial: ModelTransformValues;
  onChange?: (values: ModelTransformValues) => void;
}

interface AxisDefinition {
  name: AxisName;
  label: string;
  color: Cesium.Color;
  direction: Cesium.Cartesian3;
}

type PickAction =
  | { kind: "translate"; axis: AxisDefinition }
  | { kind: "rotate" }
  | { kind: "scale" };

type DragState =
  | {
      kind: "translate";
      axis: AxisDefinition;
      startMouse: Cesium.Cartesian2;
      screenDirection: Cesium.Cartesian2;
      metersPerPixel: number;
      startCenter: Cesium.Cartesian3;
      cameraInputsWereEnabled: boolean;
    }
  | {
      kind: "rotate";
      centerScreen: Cesium.Cartesian2;
      startAngle: number;
      startHeading: number;
      cameraInputsWereEnabled: boolean;
    }
  | {
      kind: "scale";
      startMouse: Cesium.Cartesian2;
      screenDirection: Cesium.Cartesian2;
      startScale: number;
      cameraInputsWereEnabled: boolean;
    };

let gizmoSequence = 0;

const getEnuDirection = (frame: Cesium.Matrix4, column: 0 | 1 | 2) => {
  const value = Cesium.Matrix4.getColumn(frame, column, new Cesium.Cartesian4());
  return Cesium.Cartesian3.normalize(
    new Cesium.Cartesian3(value.x, value.y, value.z),
    new Cesium.Cartesian3(),
  );
};

const normalizeHeading = (value: number) => {
  const normalized = ((value + 180) % 360 + 360) % 360 - 180;
  return Math.abs(normalized) < 1e-10 ? 0 : normalized;
};

const distanceToSegment = (
  point: Cesium.Cartesian2,
  start: Cesium.Cartesian2,
  end: Cesium.Cartesian2,
) => {
  const segment = Cesium.Cartesian2.subtract(end, start, new Cesium.Cartesian2());
  const segmentLengthSquared = Cesium.Cartesian2.magnitudeSquared(segment);
  if (segmentLengthSquared < Cesium.Math.EPSILON7) {
    return Cesium.Cartesian2.distance(point, start);
  }
  const fromStart = Cesium.Cartesian2.subtract(point, start, new Cesium.Cartesian2());
  const ratio = Cesium.Math.clamp(
    Cesium.Cartesian2.dot(fromStart, segment) / segmentLengthSquared,
    0,
    1,
  );
  const closest = Cesium.Cartesian2.add(
    start,
    Cesium.Cartesian2.multiplyByScalar(segment, ratio, new Cesium.Cartesian2()),
    new Cesium.Cartesian2(),
  );
  return Cesium.Cartesian2.distance(point, closest);
};

/**
 * 编辑单个 3D Tiles 模型的规范参数。
 * 平移轴固定为当前位置的 ENU：X=东、Y=北、Z=天；旋转只修改 heading；缩放为统一缩放。
 */
export const createModelTransformGizmo = (
  viewer: Cesium.Viewer,
  tileset: Cesium.Cesium3DTileset,
  options: ModelTransformGizmoOptions,
): ModelTransformGizmo | undefined => {
  if (viewer.isDestroyed() || tileset.isDestroyed()) return undefined;

  const idPrefix = `model-transform-gizmo-${++gizmoSequence}`;
  const state: ModelTransformValues = {
    ...options.initial,
    pitch: options.initial.pitch ?? 0,
    roll: options.initial.roll ?? 0,
    offsetX: options.initial.offsetX ?? 0,
    offsetY: options.initial.offsetY ?? 0,
    offsetZ: options.initial.offsetZ ?? 0,
  };
  let mode: ModelTransformMode = options.mode ?? "translate";
  const scene = viewer.scene;
  const canvas = scene.canvas;
  const controller = scene.screenSpaceCameraController;
  const handler = new Cesium.ScreenSpaceEventHandler(canvas);
  const previousCursor = canvas.style.cursor;
  const entities: Cesium.Entity[] = [];
  const translateEntities: Cesium.Entity[] = [];
  const rotateEntities: Cesium.Entity[] = [];
  const scaleEntities: Cesium.Entity[] = [];
  let rotateRingPositions: Cesium.Cartesian3[] = [];
  let scaleEndPosition = new Cesium.Cartesian3();
  let dragState: DragState | null = null;
  let capturedCameraInputsWereEnabled: boolean | null = null;
  let applyFrame: number | null = null;
  let destroyed = false;

  const centerEntity = viewer.entities.add({
    id: `${idPrefix}-center`,
    position: Cesium.Cartesian3.fromDegrees(state.lng, state.lat, state.height),
    point: {
      pixelSize: 14,
      color: Cesium.Color.WHITE,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 2,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });
  entities.push(centerEntity);

  const translateVisuals = new Map<AxisName, {
    line: Cesium.Entity;
    handle: Cesium.Entity;
    label: Cesium.Entity;
  }>();

  const getOrigin = () => Cesium.Cartesian3.fromDegrees(
    state.lng,
    state.lat,
    state.height,
  );

  const getDirections = () => {
    const frame = Cesium.Transforms.eastNorthUpToFixedFrame(getOrigin());
    return {
      east: getEnuDirection(frame, 0),
      north: getEnuDirection(frame, 1),
      up: getEnuDirection(frame, 2),
    };
  };

  const getAxisLength = () => {
    const origin = getOrigin();
    const pixelSize = viewer.camera.getPixelSize(
      new Cesium.BoundingSphere(origin, 1),
      Math.max(canvas.clientWidth, 1),
      Math.max(canvas.clientHeight, 1),
    );
    const fallback = Cesium.Cartesian3.distance(viewer.camera.positionWC, origin) * 0.06;
    const visibleLength = Number.isFinite(pixelSize) && pixelSize > 0
      ? pixelSize * 115
      : fallback;
    return Cesium.Math.clamp(visibleLength, 12, 20_000);
  };

  const axisSeed = getDirections();
  const axisDefinitions: AxisDefinition[] = [
    { name: "x", label: "X", color: Cesium.Color.RED, direction: axisSeed.east },
    { name: "y", label: "Y", color: Cesium.Color.LIME, direction: axisSeed.north },
    { name: "z", label: "Z", color: Cesium.Color.DODGERBLUE, direction: axisSeed.up },
  ];

  axisDefinitions.forEach((axis) => {
    const line = viewer.entities.add({
      id: `${idPrefix}-translate-${axis.name}-line`,
      polyline: {
        positions: [],
        width: 9,
        arcType: Cesium.ArcType.NONE,
        material: new Cesium.ColorMaterialProperty(axis.color),
        depthFailMaterial: new Cesium.ColorMaterialProperty(axis.color),
      },
    });
    const handle = viewer.entities.add({
      id: `${idPrefix}-translate-${axis.name}-handle`,
      position: getOrigin(),
      point: {
        pixelSize: 20,
        color: axis.color,
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 3,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
    const label = viewer.entities.add({
      id: `${idPrefix}-translate-${axis.name}-label`,
      position: getOrigin(),
      label: {
        text: axis.label,
        font: "bold 26px sans-serif",
        fillColor: axis.color,
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 4,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(0, -27),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
    translateVisuals.set(axis.name, { line, handle, label });
    translateEntities.push(line, handle, label);
    entities.push(line, handle, label);
  });

  const rotateRing = viewer.entities.add({
    id: `${idPrefix}-rotate-ring`,
    polyline: {
      positions: [],
      width: 10,
      arcType: Cesium.ArcType.NONE,
      material: new Cesium.ColorMaterialProperty(Cesium.Color.YELLOW),
      depthFailMaterial: new Cesium.ColorMaterialProperty(Cesium.Color.YELLOW),
    },
  });
  const rotateHandle = viewer.entities.add({
    id: `${idPrefix}-rotate-handle`,
    position: getOrigin(),
    point: {
      pixelSize: 22,
      color: Cesium.Color.YELLOW,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 3,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });
  const rotateLabel = viewer.entities.add({
    id: `${idPrefix}-rotate-label`,
    position: getOrigin(),
    label: {
      text: "旋转 H",
      font: "bold 22px sans-serif",
      fillColor: Cesium.Color.YELLOW,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 4,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cesium.Cartesian2(0, -28),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });
  rotateEntities.push(rotateRing, rotateHandle, rotateLabel);
  entities.push(rotateRing, rotateHandle, rotateLabel);

  const scaleLine = viewer.entities.add({
    id: `${idPrefix}-scale-line`,
    polyline: {
      positions: [],
      width: 10,
      arcType: Cesium.ArcType.NONE,
      material: new Cesium.ColorMaterialProperty(Cesium.Color.MAGENTA),
      depthFailMaterial: new Cesium.ColorMaterialProperty(Cesium.Color.MAGENTA),
    },
  });
  const scaleHandle = viewer.entities.add({
    id: `${idPrefix}-scale-handle`,
    position: getOrigin(),
    point: {
      pixelSize: 24,
      color: Cesium.Color.MAGENTA,
      outlineColor: Cesium.Color.WHITE,
      outlineWidth: 3,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });
  const scaleLabel = viewer.entities.add({
    id: `${idPrefix}-scale-label`,
    position: getOrigin(),
    label: {
      text: "缩放 S",
      font: "bold 22px sans-serif",
      fillColor: Cesium.Color.MAGENTA,
      outlineColor: Cesium.Color.BLACK,
      outlineWidth: 4,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cesium.Cartesian2(0, -30),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });
  scaleEntities.push(scaleLine, scaleHandle, scaleLabel);
  entities.push(scaleLine, scaleHandle, scaleLabel);

  const refreshVisuals = () => {
    const origin = getOrigin();
    const directions = getDirections();
    const length = getAxisLength();
    const currentDirections: Record<AxisName, Cesium.Cartesian3> = {
      x: directions.east,
      y: directions.north,
      z: directions.up,
    };

    centerEntity.position = new Cesium.ConstantPositionProperty(origin);
    axisDefinitions.forEach((axis) => {
      Cesium.Cartesian3.clone(currentDirections[axis.name], axis.direction);
      const end = Cesium.Cartesian3.add(
        origin,
        Cesium.Cartesian3.multiplyByScalar(axis.direction, length, new Cesium.Cartesian3()),
        new Cesium.Cartesian3(),
      );
      const visual = translateVisuals.get(axis.name);
      if (!visual) return;
      if (visual.line.polyline) {
        visual.line.polyline.positions = new Cesium.ConstantProperty([origin, end]);
      }
      visual.handle.position = new Cesium.ConstantPositionProperty(end);
      visual.label.position = new Cesium.ConstantPositionProperty(end);
    });

    const ringRadius = length * 0.72;
    const ringPositions: Cesium.Cartesian3[] = [];
    for (let index = 0; index <= 72; index += 1) {
      const angle = index / 72 * Cesium.Math.TWO_PI;
      const eastPart = Cesium.Cartesian3.multiplyByScalar(
        directions.east,
        Math.cos(angle) * ringRadius,
        new Cesium.Cartesian3(),
      );
      const northPart = Cesium.Cartesian3.multiplyByScalar(
        directions.north,
        Math.sin(angle) * ringRadius,
        new Cesium.Cartesian3(),
      );
      ringPositions.push(Cesium.Cartesian3.add(
        origin,
        Cesium.Cartesian3.add(eastPart, northPart, eastPart),
        new Cesium.Cartesian3(),
      ));
    }
    if (rotateRing.polyline) {
      rotateRing.polyline.positions = new Cesium.ConstantProperty(ringPositions);
    }
    rotateRingPositions = ringPositions;
    const rotateEnd = ringPositions[0];
    rotateHandle.position = new Cesium.ConstantPositionProperty(rotateEnd);
    rotateLabel.position = new Cesium.ConstantPositionProperty(rotateEnd);

    const scaleDirection = Cesium.Cartesian3.normalize(
      Cesium.Cartesian3.add(
        Cesium.Cartesian3.add(directions.east, directions.north, new Cesium.Cartesian3()),
        directions.up,
        new Cesium.Cartesian3(),
      ),
      new Cesium.Cartesian3(),
    );
    const scaleEnd = Cesium.Cartesian3.add(
      origin,
      Cesium.Cartesian3.multiplyByScalar(scaleDirection, length, new Cesium.Cartesian3()),
      new Cesium.Cartesian3(),
    );
    Cesium.Cartesian3.clone(scaleEnd, scaleEndPosition);
    if (scaleLine.polyline) {
      scaleLine.polyline.positions = new Cesium.ConstantProperty([origin, scaleEnd]);
    }
    scaleHandle.position = new Cesium.ConstantPositionProperty(scaleEnd);
    scaleLabel.position = new Cesium.ConstantPositionProperty(scaleEnd);
  };

  const setEntityVisible = (entity: Cesium.Entity, visible: boolean) => {
    entity.show = visible;
    // 当前 WebGPU fork 对已经创建的静态 polyline 偶尔不会及时响应 Entity.show，
    // 同时设置 Graphics.show，保证切换模式后只留下当前控制器。
    if (entity.polyline) entity.polyline.show = new Cesium.ConstantProperty(visible);
    if (entity.point) entity.point.show = new Cesium.ConstantProperty(visible);
    if (entity.label) entity.label.show = new Cesium.ConstantProperty(visible);
  };

  const updateVisibility = () => {
    translateEntities.forEach((entity) => setEntityVisible(entity, mode === "translate"));
    rotateEntities.forEach((entity) => setEntityVisible(entity, mode === "rotate"));
    scaleEntities.forEach((entity) => setEntityVisible(entity, mode === "scale"));
  };

  const notifyChange = () => options.onChange?.({ ...state });

  /**
   * 这里不用 scene.pick()：当前 WebGPU 分支的同步拾取第一次读取的是上一帧缓冲，
   * 会在首次按下控制器时返回空值。按屏幕投影直接命中可保证第一次拖拽就生效，
   * 也能在按下当帧关闭相机输入，避免误转动整个 Cesium 场景。
   */
  const hitTestVisibleAction = (position: Cesium.Cartesian2): PickAction | undefined => {
    const origin = getOrigin();
    const originScreen = Cesium.SceneTransforms.worldToWindowCoordinates(
      scene,
      origin,
      new Cesium.Cartesian2(),
    );
    if (!originScreen) return undefined;

    if (mode === "translate") {
      const length = getAxisLength();
      let best: { action: PickAction; distance: number } | undefined;
      axisDefinitions.forEach((axis) => {
        const end = Cesium.Cartesian3.add(
          origin,
          Cesium.Cartesian3.multiplyByScalar(axis.direction, length, new Cesium.Cartesian3()),
          new Cesium.Cartesian3(),
        );
        const endScreen = Cesium.SceneTransforms.worldToWindowCoordinates(
          scene,
          end,
          new Cesium.Cartesian2(),
        );
        if (!endScreen) return;
        const distance = Math.min(
          distanceToSegment(position, originScreen, endScreen),
          Cesium.Cartesian2.distance(position, endScreen),
        );
        if (distance <= 18 && (!best || distance < best.distance)) {
          best = { action: { kind: "translate", axis }, distance };
        }
      });
      return best?.action;
    }

    if (mode === "rotate") {
      let bestDistance = Number.POSITIVE_INFINITY;
      let previousScreen: Cesium.Cartesian2 | undefined;
      rotateRingPositions.forEach((worldPosition) => {
        const currentScreen = Cesium.SceneTransforms.worldToWindowCoordinates(
          scene,
          worldPosition,
          new Cesium.Cartesian2(),
        );
        if (previousScreen && currentScreen) {
          bestDistance = Math.min(
            bestDistance,
            distanceToSegment(position, previousScreen, currentScreen),
          );
        }
        previousScreen = currentScreen;
      });
      return bestDistance <= 18 ? { kind: "rotate" } : undefined;
    }

    const scaleEndScreen = Cesium.SceneTransforms.worldToWindowCoordinates(
      scene,
      scaleEndPosition,
      new Cesium.Cartesian2(),
    );
    if (!scaleEndScreen) return undefined;
    return distanceToSegment(position, originScreen, scaleEndScreen) <= 18
      ? { kind: "scale" }
      : undefined;
  };

  const applyState = () => {
    applyFrame = null;
    if (destroyed || viewer.isDestroyed() || tileset.isDestroyed()) return;
    applyTilesetTransform(tileset, state);
    refreshVisuals();
    notifyChange();
    scene.requestRender();
  };

  const scheduleApply = () => {
    if (applyFrame === null) applyFrame = window.requestAnimationFrame(applyState);
  };

  const finishDrag = () => {
    if (!dragState) {
      if (capturedCameraInputsWereEnabled !== null) {
        controller.enableInputs = capturedCameraInputsWereEnabled;
        capturedCameraInputsWereEnabled = null;
      }
      return;
    }
    if (applyFrame !== null) {
      window.cancelAnimationFrame(applyFrame);
      applyState();
    }
    controller.enableInputs = dragState.cameraInputsWereEnabled;
    capturedCameraInputsWereEnabled = null;
    dragState = null;
    canvas.style.cursor = previousCursor;
  };

  const handleWindowPointerUp = () => finishDrag();
  const handleWindowBlur = () => finishDrag();
  const handleCanvasPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || destroyed) return;
    const bounds = canvas.getBoundingClientRect();
    const position = new Cesium.Cartesian2(
      event.clientX - bounds.left,
      event.clientY - bounds.top,
    );
    if (!hitTestVisibleAction(position)) return;
    capturedCameraInputsWereEnabled = controller.enableInputs;
    controller.enableInputs = false;
  };
  // Cesium 相机监听使用冒泡阶段；捕获阶段先停用相机，避免按住控制轴时场景抢先旋转。
  canvas.addEventListener("pointerdown", handleCanvasPointerDown, true);
  window.addEventListener("pointerup", handleWindowPointerUp);
  window.addEventListener("blur", handleWindowBlur);

  handler.setInputAction((movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
    const action = hitTestVisibleAction(movement.position);
    if (!action) return;

    const cameraInputsWereEnabled = capturedCameraInputsWereEnabled ?? controller.enableInputs;
    capturedCameraInputsWereEnabled = null;
    controller.enableInputs = false;

    const origin = getOrigin();
    const originScreen = Cesium.SceneTransforms.worldToWindowCoordinates(
      scene,
      origin,
      new Cesium.Cartesian2(),
    );
    if (!originScreen) {
      controller.enableInputs = cameraInputsWereEnabled;
      return;
    }

    if (action.kind === "translate") {
      const length = getAxisLength();
      const end = Cesium.Cartesian3.add(
        origin,
        Cesium.Cartesian3.multiplyByScalar(action.axis.direction, length, new Cesium.Cartesian3()),
        new Cesium.Cartesian3(),
      );
      const endScreen = Cesium.SceneTransforms.worldToWindowCoordinates(
        scene,
        end,
        new Cesium.Cartesian2(),
      );
      if (!endScreen) {
        controller.enableInputs = cameraInputsWereEnabled;
        return;
      }
      const projectedAxis = Cesium.Cartesian2.subtract(endScreen, originScreen, new Cesium.Cartesian2());
      const projectedLength = Cesium.Cartesian2.magnitude(projectedAxis);
      if (projectedLength < 3) {
        controller.enableInputs = cameraInputsWereEnabled;
        return;
      }
      dragState = {
        kind: "translate",
        axis: action.axis,
        startMouse: Cesium.Cartesian2.clone(movement.position),
        screenDirection: Cesium.Cartesian2.divideByScalar(projectedAxis, projectedLength, projectedAxis),
        metersPerPixel: length / projectedLength,
        startCenter: origin,
        cameraInputsWereEnabled,
      };
    } else if (action.kind === "rotate") {
      dragState = {
        kind: "rotate",
        centerScreen: originScreen,
        startAngle: Math.atan2(
          movement.position.y - originScreen.y,
          movement.position.x - originScreen.x,
        ),
        startHeading: state.heading,
        cameraInputsWereEnabled,
      };
    } else {
      const directions = getDirections();
      const scaleDirection = Cesium.Cartesian3.normalize(
        Cesium.Cartesian3.add(
          Cesium.Cartesian3.add(directions.east, directions.north, new Cesium.Cartesian3()),
          directions.up,
          new Cesium.Cartesian3(),
        ),
        new Cesium.Cartesian3(),
      );
      const endScreen = Cesium.SceneTransforms.worldToWindowCoordinates(
        scene,
        Cesium.Cartesian3.add(
          origin,
          Cesium.Cartesian3.multiplyByScalar(scaleDirection, getAxisLength(), new Cesium.Cartesian3()),
          new Cesium.Cartesian3(),
        ),
        new Cesium.Cartesian2(),
      );
      if (!endScreen) {
        controller.enableInputs = cameraInputsWereEnabled;
        return;
      }
      const projected = Cesium.Cartesian2.subtract(endScreen, originScreen, new Cesium.Cartesian2());
      const projectedLength = Cesium.Cartesian2.magnitude(projected);
      if (projectedLength < 3) {
        controller.enableInputs = cameraInputsWereEnabled;
        return;
      }
      dragState = {
        kind: "scale",
        startMouse: Cesium.Cartesian2.clone(movement.position),
        screenDirection: Cesium.Cartesian2.divideByScalar(projected, projectedLength, projected),
        startScale: state.scale,
        cameraInputsWereEnabled,
      };
    }

    canvas.style.cursor = "grabbing";
  }, Cesium.ScreenSpaceEventType.LEFT_DOWN);

  handler.setInputAction((movement: Cesium.ScreenSpaceEventHandler.MotionEvent) => {
    if (!dragState) {
      canvas.style.cursor = hitTestVisibleAction(movement.endPosition) ? "grab" : previousCursor;
      return;
    }

    if (dragState.kind === "translate") {
      const screenDelta = Cesium.Cartesian2.subtract(
        movement.endPosition,
        dragState.startMouse,
        new Cesium.Cartesian2(),
      );
      const distance = Cesium.Cartesian2.dot(screenDelta, dragState.screenDirection)
        * dragState.metersPerPixel;
      const moved = Cesium.Cartesian3.add(
        dragState.startCenter,
        Cesium.Cartesian3.multiplyByScalar(dragState.axis.direction, distance, new Cesium.Cartesian3()),
        new Cesium.Cartesian3(),
      );
      const cartographic = Cesium.Cartographic.fromCartesian(moved);
      if (!cartographic) return;
      state.lng = Cesium.Math.toDegrees(cartographic.longitude);
      state.lat = Cesium.Math.toDegrees(cartographic.latitude);
      state.height = cartographic.height;
    } else if (dragState.kind === "rotate") {
      const currentAngle = Math.atan2(
        movement.endPosition.y - dragState.centerScreen.y,
        movement.endPosition.x - dragState.centerScreen.x,
      );
      state.heading = normalizeHeading(
        dragState.startHeading - Cesium.Math.toDegrees(currentAngle - dragState.startAngle),
      );
    } else {
      const screenDelta = Cesium.Cartesian2.subtract(
        movement.endPosition,
        dragState.startMouse,
        new Cesium.Cartesian2(),
      );
      const projectedPixels = Cesium.Cartesian2.dot(screenDelta, dragState.screenDirection);
      state.scale = Cesium.Math.clamp(
        dragState.startScale * Math.exp(projectedPixels / 160),
        0.01,
        100,
      );
    }
    scheduleApply();
  }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

  handler.setInputAction(finishDrag, Cesium.ScreenSpaceEventType.LEFT_UP);

  refreshVisuals();
  updateVisibility();
  notifyChange();
  scene.requestRender();

  return {
    setMode: (nextMode) => {
      finishDrag();
      mode = nextMode;
      refreshVisuals();
      updateVisibility();
      scene.requestRender();
    },
    update: (patch) => {
      Object.assign(state, patch);
      state.scale = Cesium.Math.clamp(state.scale, 0.01, 100);
      state.heading = normalizeHeading(state.heading);
      if (applyFrame !== null) window.cancelAnimationFrame(applyFrame);
      applyState();
    },
    destroy: () => {
      if (destroyed) return;
      finishDrag();
      destroyed = true;
      if (applyFrame !== null) {
        window.cancelAnimationFrame(applyFrame);
        applyFrame = null;
      }
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("blur", handleWindowBlur);
      canvas.removeEventListener("pointerdown", handleCanvasPointerDown, true);
      handler.destroy();
      entities.forEach((entity) => viewer.entities.remove(entity));
      canvas.style.cursor = previousCursor;
      scene.requestRender();
    },
  };
};
