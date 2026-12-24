import * as Cesium from 'cesium';
import { createForest } from './cesium-forest.js';
import { ForestPolygonDrawer, type ForestPoint } from './forest-draw';

export interface ForestBuildOptions {
  /** 株 / 公顷 */
  densityPerHa: number;
  detail: 'auto' | number;
  maxTrees: number;
}

export interface ForestStats {
  areaKm2: number;
  count: number;
  spacing: number;
  density: number;
  capped: boolean;
  bySpecies: { name: string; count: number }[];
  groundMin?: number;
  groundMax?: number;
  detail?: number;
  triangles?: number;
  buildMs?: number;
  visible?: number;
  visibleTriangles?: number;
}

interface ForestHandle {
  setCorners(corners: number[][]): unknown;
  build(onProgress?: (progress: number, text: string) => void): Promise<ForestStats>;
  clear(): void;
  destroy(): void;
  setVisible(visible: boolean): void;
}

/**
 * 树林场景控制器：
 *   · 管理多个种植范围（每个范围一个 CesiumForest 实例）；
 *   · 负责地图上的范围边框、定位镜头；
 *   · 底层仍用 forest/cesium-forest.js 按地形采样、撒点、渲染。
 */
export class ForestSceneController {
  readonly drawer: ForestPolygonDrawer;
  readonly viewer: Cesium.Viewer;
  private forests = new Map<string, ForestHandle>();
  private outlines = new Map<string, Cesium.Entity[]>();

  constructor(viewer: Cesium.Viewer) {
    this.viewer = viewer;
    this.drawer = new ForestPolygonDrawer(viewer);
  }

  /** 在场景里画出范围边界（贴地填充 + 贴地描边） */
  createOutline(id: string, points: ForestPoint[]): void {
    this.removeOutline(id);
    if (!points.length || this.viewer.isDestroyed()) return;
    const entities = this.viewer.entities;
    const positions = points.map((p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat));

    const fill = entities.add({
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(positions),
        material: Cesium.Color.fromCssColorString('#59d6a6').withAlpha(0.1),
        outline: false,
      },
    });
    const outline = entities.add({
      polyline: {
        positions: [...positions, positions[0]],
        width: 2,
        material: Cesium.Color.fromCssColorString('#7ff0c4').withAlpha(0.9),
        clampToGround: true,
      },
    });
    this.outlines.set(id, [fill, outline]);
  }

  removeOutline(id: string): void {
    const list = this.outlines.get(id);
    if (!list) return;
    if (!this.viewer.isDestroyed()) {
      for (const entity of list) this.viewer.entities.remove(entity);
    }
    this.outlines.delete(id);
  }

  /** 按地形生成 / 重建某个范围的树林 */
  async build(
    id: string,
    points: ForestPoint[],
    options: ForestBuildOptions,
    onProgress?: (progress: number, text: string) => void,
  ): Promise<ForestStats> {
    this.removeForest(id);
    const forest = createForest({
      Cesium,
      viewer: this.viewer,
      corners: points.map((p) => [p.lon, p.lat]),
      density: Math.max(1, Number(options.densityPerHa) || 80) / 10000,
      detail: options.detail,
      maxTrees: Math.max(100, Math.round(Number(options.maxTrees) || 12000)),
      terrainResolution: 30,
      edgeFeather: 8,
      slopeLimit: 0.62,
      colorBrighten: 1.3,
    }) as ForestHandle;
    this.forests.set(id, forest);
    try {
      return await forest.build((p, text) => onProgress?.(p, text));
    } catch (error) {
      this.removeForest(id);
      throw error;
    }
  }

  removeForest(id: string): void {
    const forest = this.forests.get(id);
    if (!forest) return;
    if (!this.viewer.isDestroyed()) {
      try {
        forest.destroy();
      } catch (error) {
        console.warn('[forest] 销毁树林失败', error);
      }
    }
    this.forests.delete(id);
  }

  remove(id: string): void {
    this.removeForest(id);
    this.removeOutline(id);
  }

  clearAll(): void {
    for (const id of [...this.forests.keys()]) this.removeForest(id);
    for (const id of [...this.outlines.keys()]) this.removeOutline(id);
  }

  setVisible(id: string, visible: boolean): void {
    this.forests.get(id)?.setVisible(visible);
  }

  flyTo(points: ForestPoint[]): void {
    if (!points.length || this.viewer.isDestroyed()) return;
    const cartesians = points.map((p) => Cesium.Cartesian3.fromDegrees(p.lon, p.lat, p.height || 0));
    const sphere = Cesium.BoundingSphere.fromPoints(cartesians);
    const range = Math.max(sphere.radius * 2.4, 120);
    this.viewer.camera.flyToBoundingSphere(sphere, {
      duration: 1.2,
      offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-35), range),
    });
  }

  destroy(): void {
    this.drawer.destroy();
    this.clearAll();
  }
}
