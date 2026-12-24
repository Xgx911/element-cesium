import * as Cesium from 'cesium';

export interface ForestPoint {
  lon: number;
  lat: number;
  height: number;
}

export interface ForestDrawCallbacks {
  /** 顶点数量变化（包含新加的点） */
  onPoint?: (points: ForestPoint[]) => void;
  /** 双击 / 右键 / 回车结束，返回至少 3 个顶点的多边形 */
  onFinish?: (points: ForestPoint[]) => void;
  /** Esc 或再次点击按钮取消 */
  onCancel?: () => void;
}

const DEG = Math.PI / 180;
const M_PER_DEG_LAT = 111132;

/** 两个经纬度点之间的近似地面距离（米） */
function distanceMeters(a: ForestPoint, b: ForestPoint): number {
  const latRef = ((a.lat + b.lat) / 2) * DEG;
  const dx = (a.lon - b.lon) * 111320 * Math.cos(latRef);
  const dy = (a.lat - b.lat) * M_PER_DEG_LAT;
  return Math.hypot(dx, dy);
}

/** 去掉相邻过近的点（双击会带出重复点击，末尾也可能和起点重合） */
function dedupePoints(points: ForestPoint[], minMeters = 0.8): ForestPoint[] {
  const out: ForestPoint[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && distanceMeters(last, p) < minMeters) continue;
    out.push(p);
  }
  if (out.length > 2 && distanceMeters(out[0], out[out.length - 1]) < minMeters) out.pop();
  return out;
}

/** 从屏幕坐标拾取地表经纬度与高程：优先深度拾取，其次地形求交，最后退到椭球面。 */
export function pickTerrainPoint(
  viewer: Cesium.Viewer,
  windowPosition: Cesium.Cartesian2,
): ForestPoint | null {
  const scene = viewer.scene;
  let cartesian: Cesium.Cartesian3 | undefined;

  if (scene.pickPositionSupported) {
    try {
      cartesian = scene.pickPosition(windowPosition);
    } catch {
      cartesian = undefined;
    }
  }
  if (!cartesian) {
    const ray = viewer.camera.getPickRay(windowPosition);
    if (ray) cartesian = scene.globe.pick(ray, scene);
  }
  if (!cartesian) {
    cartesian = viewer.camera.pickEllipsoid(windowPosition, scene.globe.ellipsoid);
  }
  if (!cartesian) return null;

  const carto = Cesium.Cartographic.fromCartesian(cartesian);
  if (!carto) return null;
  const lon = Cesium.Math.toDegrees(carto.longitude);
  const lat = Cesium.Math.toDegrees(carto.latitude);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  return {
    lon,
    lat,
    height: Number.isFinite(carto.height) ? carto.height : 0,
  };
}

/**
 * 地图上圈选多边形的交互器：
 *   左键添加顶点 → 双击 / 右键 / 回车结束；Esc 取消；移动鼠标显示橡皮筋预览。
 * 绘制过程中用贴地多边形 + 折线 + 顶点圆点提示范围。
 */
export class ForestPolygonDrawer {
  private viewer: Cesium.Viewer;
  private handler: Cesium.ScreenSpaceEventHandler | null = null;
  private active = false;
  private points: ForestPoint[] = [];
  private cursor: ForestPoint | null = null;
  private draftPolygon: Cesium.Entity | null = null;
  private draftOutline: Cesium.Entity | null = null;
  private draftRubber: Cesium.Entity | null = null;
  private vertexEntities: Cesium.Entity[] = [];
  private callbacks: ForestDrawCallbacks = {};
  private previousCursor = '';

  constructor(viewer: Cesium.Viewer) {
    this.viewer = viewer;
  }

  get isActive(): boolean {
    return this.active;
  }

  get currentPoints(): ForestPoint[] {
    return this.points.slice();
  }

  start(callbacks: ForestDrawCallbacks = {}): void {
    if (!this.viewer || this.viewer.isDestroyed()) return;
    if (this.active) this.cancel();
    this.callbacks = callbacks;
    this.active = true;
    this.points = [];
    this.cursor = null;
    this.previousCursor = this.viewer.canvas.style.cursor;
    this.viewer.canvas.style.cursor = 'crosshair';
    this.bindEvents();
    window.addEventListener('keydown', this.handleKeyDown);
    callbacks.onPoint?.([]);
  }

  /** 取消绘制（会触发 onCancel 回调） */
  cancel(): void {
    if (!this.active) return;
    const cb = this.callbacks;
    this.cleanup();
    cb.onCancel?.();
  }

  destroy(): void {
    if (this.active) this.cleanup();
    else this.callbacks = {};
  }

  private bindEvents(): void {
    const handler = new Cesium.ScreenSpaceEventHandler(this.viewer.scene.canvas);
    this.handler = handler;

    handler.setInputAction((movement: any) => {
      const p = pickTerrainPoint(this.viewer, movement.position);
      if (!p) return;
      const last = this.points[this.points.length - 1];
      if (last && distanceMeters(last, p) < 0.8) return;
      this.points.push(p);
      this.addVertexEntity(p);
      this.syncDraftEntities();
      this.callbacks.onPoint?.(this.points.slice());
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    handler.setInputAction((movement: any) => {
      this.cursor = pickTerrainPoint(this.viewer, movement.endPosition);
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    handler.setInputAction(() => this.finish(), Cesium.ScreenSpaceEventType.RIGHT_CLICK);
    handler.setInputAction(() => this.finish(), Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
  }

  private finish(): void {
    if (!this.active) return;
    const pts = dedupePoints(this.points);
    if (pts.length < 3) return; // 顶点不够时保持绘制，让用户继续点
    const cb = this.callbacks;
    this.cleanup();
    cb.onFinish?.(pts);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.cancel();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this.finish();
    }
  };

  private cleanup(): void {
    this.active = false;
    this.handler?.destroy();
    this.handler = null;
    window.removeEventListener('keydown', this.handleKeyDown);
    const destroyed = this.viewer.isDestroyed();
    if (!destroyed) {
      const entities = this.viewer.entities;
      for (const e of [this.draftPolygon, this.draftOutline, this.draftRubber, ...this.vertexEntities]) {
        if (e && entities) entities.remove(e);
      }
      this.viewer.canvas.style.cursor = this.previousCursor;
    }
    this.draftPolygon = null;
    this.draftOutline = null;
    this.draftRubber = null;
    this.vertexEntities = [];
    this.points = [];
    this.cursor = null;
  }

  /**
   * 实体按需创建：Cesium 的多边形 / 贴地折线不接受空坐标数组（会抛 computeRectangleFromPositions 异常），
   * 所以顶点够数之后才挂对应的实体，回调里也始终返回至少两个点。
   */
  private syncDraftEntities(): void {
    const entities = this.viewer.entities;
    const lineColor = Cesium.Color.fromCssColorString('#7ff0c4');
    const rubberColor = Cesium.Color.fromCssColorString('#a8ffe0').withAlpha(0.85);

    if (!this.draftOutline) {
      this.draftOutline = entities.add({
        polyline: {
          positions: new Cesium.CallbackProperty(() => {
            const list = this.points.map((p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat));
            if (!list.length) return list;
            // 不足 2 点或闭合前补一个点，避免空 / 单点折线触发异常
            if (list.length === 1) list.push(list[0]);
            else if (list.length >= 3) list.push(list[0]);
            return list;
          }, false),
          width: 2,
          material: lineColor,
          clampToGround: true,
        },
      });
    }

    if (!this.draftRubber) {
      this.draftRubber = entities.add({
        polyline: {
          positions: new Cesium.CallbackProperty(() => {
            const last = this.points[this.points.length - 1];
            if (!last) return [];
            const end = this.cursor ?? last;
            return [
              Cesium.Cartesian3.fromDegrees(last.lon, last.lat),
              Cesium.Cartesian3.fromDegrees(end.lon, end.lat),
            ];
          }, false),
          width: 1.5,
          material: rubberColor,
          clampToGround: true,
        },
      });
    }

    if (!this.draftPolygon && this.points.length >= 3) {
      this.draftPolygon = entities.add({
        polygon: {
          hierarchy: new Cesium.CallbackProperty(
            () =>
              new Cesium.PolygonHierarchy(
                this.points.map((p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat)),
              ),
            false,
          ),
          material: Cesium.Color.fromCssColorString('#59d6a6').withAlpha(0.16),
          outline: false,
        },
      });
    }
  }

  private addVertexEntity(p: ForestPoint): void {
    const isFirst = this.points.length === 1;
    const entity = this.viewer.entities.add({
      position: Cesium.Cartesian3.fromDegrees(p.lon, p.lat),
      point: {
        pixelSize: isFirst ? 9 : 7,
        color: isFirst ? Cesium.Color.fromCssColorString('#ffd166') : Cesium.Color.WHITE,
        outlineColor: Cesium.Color.fromCssColorString('#0e3b2e'),
        outlineWidth: 2,
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
    this.vertexEntities.push(entity);
  }
}
