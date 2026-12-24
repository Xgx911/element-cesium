/**
 * cesium-forest.js — 在四角经纬度围成的范围内，按地形生成树木（几何体版）
 *
 * 远近景共用树形种子，自动模式只加密镜头周围的树。
 * 流程：
 *   1. 采样地形    栅格化范围包围盒，分块 async 调用 sampleTerrainMostDetailed；
 *   2. 撒点        抖动网格 + 多边形裁剪 + 坡度 / 高程 / 边缘羽化 / 自定义 filter；
 *   3. 落地        双线性插值取地面高程，ENU 局部坐标系放到 WGS84 表面；
 *   4. 渲染        每个树种两套几何（树干 / 树冠），用 GeometryInstance 批量实例化，
 *                  每套一个 Primitive（一次 draw call），按株数选基础细节，靠近时替换为精细模型。
 *
 * 用法：
 *   import { createForest } from './cesium-forest.js';
 *   const forest = createForest({ viewer, corners: [[lon,lat] × 4], density: 0.008 });
 *   await forest.build((p, text) => console.log(p, text));
 */

const DEG = Math.PI / 180;
const M_PER_DEG_LAT = 111132;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 树种表。form 决定几何形态：cone 针叶 / broad 阔叶 / shrub 灌木。
 * height 是树高区间（米），aspect 是冠幅 ÷ 树高。
 */
export const DEFAULT_SPECIES = [
  { name: '常绿针叶', weight: 0.34, height: [9, 16], aspect: [0.42, 0.60], form: 'cone', color: '#3f5c37', bark: '#4a4038' },
  { name: '落叶阔叶', weight: 0.30, height: [8, 14], aspect: [0.58, 0.84], form: 'broad', color: '#55743a', bark: '#5a4d40' },
  { name: '小冠乔木', weight: 0.14, height: [5, 9], aspect: [0.42, 0.60], form: 'broad', color: '#5c7a3c', bark: '#54483c' },
  // { name: '低矮灌木', weight: 0.22, height: [1.2, 2.8], aspect: [0.75, 1.10], form: 'shrub', color: '#647d46', bark: '#4e4536' },
];

/* ------------------------------------------------------------------ 地形栅格 */

class TerrainGrid {
  constructor(C, { west, south, east, north, cols, rows, heights }) {
    this.C = C;
    this.west = west; this.south = south; this.east = east; this.north = north;
    this.cols = cols; this.rows = rows;
    this.heights = heights;
    const latRef = (south + north) / 2;
    this.mPerDegLat = M_PER_DEG_LAT;
    this.mPerDegLon = 111320 * Math.cos(latRef * DEG);
  }

  get cellLon() { return (this.east - this.west) / (this.cols - 1); }
  get cellLat() { return (this.north - this.south) / (this.rows - 1); }

  heightAt(lon, lat) {
    const u = clamp((lon - this.west) / (this.east - this.west || 1e-9), 0, 1) * (this.cols - 1);
    const v = clamp((lat - this.south) / (this.north - this.south || 1e-9), 0, 1) * (this.rows - 1);
    const x0 = Math.floor(u), y0 = Math.floor(v);
    const x1 = Math.min(x0 + 1, this.cols - 1), y1 = Math.min(y0 + 1, this.rows - 1);
    const fx = u - x0, fy = v - y0;
    const h = this.heights;
    const at = (x, y) => h[y * this.cols + x];
    return lerp(lerp(at(x0, y0), at(x1, y0), fx), lerp(at(x0, y1), at(x1, y1), fx), fy);
  }

  slopeAt(lon, lat) {
    const dLon = this.cellLon, dLat = this.cellLat;
    const dx = (this.heightAt(lon + dLon, lat) - this.heightAt(lon - dLon, lat)) / (2 * dLon * this.mPerDegLon);
    const dy = (this.heightAt(lon, lat + dLat) - this.heightAt(lon, lat - dLat)) / (2 * dLat * this.mPerDegLat);
    return Math.hypot(dx, dy);
  }
}

/* -------------------------------------------------------------- 几何小工具 */

function orderCorners(corners) {
  const cx = corners.reduce((s, p) => s + p[0], 0) / corners.length;
  const cy = corners.reduce((s, p) => s + p[1], 0) / corners.length;
  return corners.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
}

function pointInPolygon(lon, lat, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi) inside = !inside;
  }
  return inside;
}

function distanceToPolygon(lon, lat, poly, mPerDegLon, mPerDegLat) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const ax = (poly[j][0] - lon) * mPerDegLon, ay = (poly[j][1] - lat) * mPerDegLat;
    const bx = (poly[i][0] - lon) * mPerDegLon, by = (poly[i][1] - lat) * mPerDegLat;
    const vx = bx - ax, vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 ? clamp(-(ax * vx + ay * vy) / len2, 0, 1) : 0;
    best = Math.min(best, Math.hypot(ax + vx * t, ay + vy * t));
  }
  return best;
}

function polygonAreaM2(poly, mPerDegLon, mPerDegLat) {
  let area = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    area += (poly[j][0] - poly[i][0]) * mPerDegLon * (poly[j][1] + poly[i][1]) * mPerDegLat * 0.5;
  }
  return Math.abs(area);
}

/* --------------------------------------------------------------- 树木几何体 */

import { ForestInstances } from './forest-instances.js';
import { buildTreeParts } from './tree-shape.js';
import { makeLeafTexture, foliageMaterial } from './foliage.js';
export { buildTreeParts };

function toCesiumGeometry(C, buf, withSt = false) {
  // position 必须用 DOUBLE：Cesium 的 PrimitivePipeline 只在 DOUBLE 顶点上计算
  // boundingSphereCV（2D 投影包围球），缺了它 Primitive 更新时读 .center 会直接崩。
  const positions = new Float64Array(buf.p);
  const normals = new Float32Array(buf.n);
  const attributes = {
    position: new C.GeometryAttribute({
      componentDatatype: C.ComponentDatatype.DOUBLE, componentsPerAttribute: 3, values: positions,
    }),
    normal: new C.GeometryAttribute({
      componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 3, values: normals,
    }),
  };
  if (withSt) {
    attributes.st = new C.GeometryAttribute({
      componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 2, values: new Float32Array(buf.uv),
    });
  }
  return new C.Geometry({
    attributes,
    indices: new Uint16Array(buf.i),
    primitiveType: C.PrimitiveType.TRIANGLES,
    boundingSphere: C.BoundingSphere.fromVertices(buf.p),
  });
}

/* ------------------------------------------------------------------ 主入口 */

export class CesiumForest {
  constructor(options = {}) {
    const C = options.Cesium || globalThis.Cesium;
    if (!C) throw new Error('cesium-forest: 没有拿到 Cesium，请传入 options.Cesium 或保证 window.Cesium 存在');
    if (!options.viewer) throw new Error('cesium-forest: 缺少 viewer');

    this.C = C;
    this.viewer = options.viewer;
    this.scene = options.viewer.scene || options.viewer;

    this.species = options.species || DEFAULT_SPECIES;
    this.density = options.density ?? 0.008;
    this.seed = options.seed ?? 20261214;
    this.terrainResolution = options.terrainResolution ?? 30;
    this.maxTerrainSamples = options.maxTerrainSamples ?? 40000;
    this.slopeLimit = options.slopeLimit ?? 0.62;
    this.elevationRange = options.elevationRange ?? null;
    this.edgeFeather = options.edgeFeather ?? 0;
    this.heightOffset = options.heightOffset ?? 0;
    this.maxTrees = options.maxTrees ?? 12000;
    this.detailOption = options.detail ?? 'auto';
    this.colorBrighten = options.colorBrighten ?? 1.3;
    this.filter = options.filter || null;
    this.terrainProvider = options.terrainProvider || null;

    this._objects = [];
    this._geometries = new Map();
    this._materials = new Map();
    this._grid = null;
    this._trees = [];
    this._polygon = null;
    this._stats = null;

    if (options.corners) this.setCorners(options.corners);
  }

  setCorners(corners) {
    if (!Array.isArray(corners) || corners.length < 2) throw new Error('cesium-forest: corners 需要 2 或 4 个 [lon, lat]');
    let list = corners.map((p) => [Number(p[0]), Number(p[1])]);
    if (list.length === 2) {
      const [[w, s], [e, n]] = list;
      list = [[w, s], [e, s], [e, n], [w, n]];
    }
    this._polygon = orderCorners(list);
    this._bounds = {
      west: Math.min(...list.map((p) => p[0])),
      east: Math.max(...list.map((p) => p[0])),
      south: Math.min(...list.map((p) => p[1])),
      north: Math.max(...list.map((p) => p[1])),
    };
    const latRef = (this._bounds.south + this._bounds.north) / 2;
    this._mPerDegLon = 111320 * Math.cos(latRef * DEG);
    this._mPerDegLat = M_PER_DEG_LAT;
    this._areaM2 = polygonAreaM2(this._polygon, this._mPerDegLon, this._mPerDegLat);
    return this;
  }

  get polygon() { return this._polygon ? this._polygon.slice() : null; }
  get stats() { return this._stats; }
  get trees() { return this._trees; }

  _terrainProvider() {
    if (this.terrainProvider) return this.terrainProvider;
    const v = this.viewer;
    return v.terrainProvider || (v.scene && v.scene.terrainProvider) || (v.scene && v.scene.globe && v.scene.globe.terrainProvider) || null;
  }

  async _sampleTerrain(onProgress) {
    const C = this.C;
    const tp = this._terrainProvider();
    const { west, east, south, north } = this._bounds;
    const widthM = (east - west) * this._mPerDegLon;
    const heightM = (north - south) * this._mPerDegLat;
    const res = this.terrainResolution;

    let cols = clamp(Math.ceil(widthM / res) + 1, 2, 300);
    let rows = clamp(Math.ceil(heightM / res) + 1, 2, 300);
    while (cols * rows > this.maxTerrainSamples) {
      cols = Math.max(2, Math.floor(cols * 0.85));
      rows = Math.max(2, Math.floor(rows * 0.85));
    }

    const carts = new Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const lat = south + ((north - south) * r) / (rows - 1);
      for (let c = 0; c < cols; c++) {
        carts[r * cols + c] = C.Cartographic.fromDegrees(west + ((east - west) * c) / (cols - 1), lat);
      }
    }

    const heights = new Float32Array(cols * rows);
    if (!tp) {
      console.warn('cesium-forest: 未取到 terrainProvider，按 0 高程生成');
      return new TerrainGrid(this.C, { west, south, east, north, cols, rows, heights });
    }

    // sampleTerrainMostDetailed 依赖 availability.computeMaximumLevelAtPosition，
    // 椭球地形或某些自定义 provider 没有这个方法，要退回固定层级采样。
    const availability = tp.availability || tp._availability;
    const mostDetailed = C.sampleTerrainMostDetailed && availability &&
      typeof availability.computeMaximumLevelAtPosition === 'function';
    const sample = async (list) => {
      try {
        if (mostDetailed) return await C.sampleTerrainMostDetailed(tp, list);
        return await C.sampleTerrain(tp, 14, list);
      } catch (error) {
        return C.sampleTerrain(tp, 8, list);
      }
    };

    const CHUNK = 1600;
    for (let i = 0; i < carts.length; i += CHUNK) {
      const slice = carts.slice(i, i + CHUNK);
      await sample(slice);
      for (let k = 0; k < slice.length; k++) {
        const h = slice[k].height;
        heights[i + k] = Number.isFinite(h) ? h : NaN;
      }
      if (onProgress) onProgress(0.05 + 0.45 * ((i + slice.length) / carts.length), '采样地形高程…');
      await new Promise((r) => setTimeout(r, 0));
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const id = r * cols + c;
        if (Number.isFinite(heights[id])) continue;
        let sum = 0, n = 0;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const rr = r + dr, cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            const v = heights[rr * cols + cc];
            if (Number.isFinite(v)) { sum += v; n++; }
          }
        }
        heights[id] = n ? sum / n : 0;
      }
    }

    return new TerrainGrid(this.C, { west, south, east, north, cols, rows, heights });
  }

  _scatter(grid, onProgress) {
    const rnd = mulberry32(this.seed);
    const poly = this._polygon;
    const { west, east, south, north } = this._bounds;

    const areaKm2 = this._areaM2 / 1e6;
    let density = this.density;
    let capped = false;
    if (this._areaM2 * density > this.maxTrees) {
      density = this.maxTrees / this._areaM2;
      capped = true;
    }
    const spacing = 1 / Math.sqrt(density);

    const totalWeight = this.species.reduce((s, sp) => s + Math.max(0, sp.weight), 0) || 1;
    const cumulative = [];
    let acc = 0;
    for (const sp of this.species) {
      acc += Math.max(0, sp.weight) / totalWeight;
      cumulative.push(acc);
    }
    const pickSpecies = () => {
      const r = rnd();
      for (let i = 0; i < cumulative.length; i++) if (r <= cumulative[i]) return i;
      return cumulative.length - 1;
    };

    const trees = [];
    const counts = new Array(this.species.length).fill(0);
    let row = 0;
    const rowsTotal = Math.max(1, Math.ceil(((north - south) * this._mPerDegLat) / spacing));

    for (let y = south; y <= north; y += spacing / this._mPerDegLat) {
      row++;
      for (let x = west; x <= east; x += spacing / this._mPerDegLon) {
        const lon = x + ((rnd() - 0.5) * spacing * 0.95) / this._mPerDegLon;
        const lat = y + ((rnd() - 0.5) * spacing * 0.95) / this._mPerDegLat;
        if (!pointInPolygon(lon, lat, poly)) continue;

        const h = grid.heightAt(lon, lat);
        if (this.elevationRange) {
          const [lo, hi] = this.elevationRange;
          if (h < lo || h > hi) continue;
        }
        const slope = grid.slopeAt(lon, lat);
        if (slope > this.slopeLimit) continue;

        if (this.edgeFeather > 0) {
          const d = distanceToPolygon(lon, lat, poly, this._mPerDegLon, this._mPerDegLat);
          if (rnd() > smoothstep(0, this.edgeFeather, d)) continue;
        }
        if (this.filter && !this.filter({ lon, lat, height: h, slope })) continue;

        const si = pickSpecies();
        const sp = this.species[si];
        const t = Math.pow(rnd(), 1.35);
        const height = lerp(sp.height[0], sp.height[1], t);
        const aspect = lerp(sp.aspect[0], sp.aspect[1], rnd());

        trees.push({
          lon, lat, ground: h, slope,
          species: si,
          treeHeight: height * (0.92 + rnd() * 0.16),
          crownWidth: Math.max(0.4, height * aspect) * (0.92 + rnd() * 0.16),
          yaw: rnd() * Math.PI * 2,
          tint: 0.88 + rnd() * 0.26,
        });
        counts[si]++;
      }
      if (onProgress && row % 24 === 0) onProgress(0.52 + 0.1 * (row / rowsTotal), '按地形撒点…');
    }

    this._stats = {
      areaKm2: +areaKm2.toFixed(4),
      count: trees.length,
      spacing: +spacing.toFixed(2),
      density: +(density * 1e4).toFixed(1),
      capped,
      bySpecies: this.species.map((sp, i) => ({ name: sp.name, count: counts[i] })),
    };
    return trees;
  }

  _pickDetail(count) {
    if (this.detailOption !== 'auto') return clamp(Math.round(this.detailOption), 0, 2);
    if (count > 6000) return 0;
    if (count > 2000) return 1;
    return 2;
  }

  async build(onProgress) {
    if (!this._polygon) throw new Error('cesium-forest: 先调用 setCorners() 设置范围');
    const t0 = performance.now();
    this.clear();
    if (onProgress) onProgress(0.01, '准备…');

    const grid = await this._sampleTerrain(onProgress);
    this._grid = grid;
    const trees = this._scatter(grid, onProgress);
    this._trees = trees;
    // 记录实际落地高程区间，面板上直接能看出树是否跟着地形起伏
    if (trees.length) {
      let lo = Infinity, hi = -Infinity;
      for (const t of trees) { if (t.ground < lo) lo = t.ground; if (t.ground > hi) hi = t.ground; }
      this._stats.groundMin = Math.round(lo);
      this._stats.groundMax = Math.round(hi);
    }

    const detail = this._pickDetail(trees.length);
    this._stats.detail = detail;
    if (onProgress) onProgress(0.64, `生成几何（细节 ${detail}）…`);
    trees.forEach((t,i) => {
      t.variant = i % 3;
      t.position = this.C.Cartesian3.fromDegrees(t.lon,t.lat,t.ground + this.heightOffset);
    });
    const C = this.C;
    // WebGPU 后端（含 webgpu-compat）下低层 DrawCommand / ShaderProgram 的实例化管线兼容性不稳定，
    // 统一走 Cesium 官方 Primitive + GeometryInstance 方案，由引擎自己管理管线。
    const rendererType = String(this.scene.context?.rendererType || '');
    const preferPrimitive = rendererType.startsWith('webgpu');
    const instanced = !preferPrimitive && trees.length && this.scene.scene3DOnly && this.scene.context?.instancedArrays &&
      C.DrawCommand && C.Buffer && C.VertexArray && C.ShaderProgram && C.Texture;
    let built = false;
    if (instanced) {
      // WebGPU / 不同 Cesium 版本下低层着色器接口可能有差异：这里同步初始化一次，
      // 失败就当场退回 Primitive 方案，而不是等到渲染循环里每帧抛错。
      const primitive = new ForestInstances(this, trees, detail);
      try {
        primitive.init(this.scene.context);
        this._objects.push(this.scene.primitives.add(primitive));
        built = true;
      } catch (error) {
        console.warn('[cesium-forest] 实例化渲染初始化失败，已改用 Primitive 方案：', error);
        try { primitive.destroy(); } catch (_) { /* 忽略半初始化资源的清理错误 */ }
      }
    }
    if (!built) {
      this._buildPrimitives(trees, detail);
      if (this.detailOption === 'auto' && detail < 2) this._watchCamera(trees);
    }

    if (this.scene.requestRender) this.scene.requestRender();
    this._stats.triangles = this._stats.triangles || 0;
    this._stats.buildMs = Math.round(performance.now() - t0);
    if (onProgress) onProgress(1, `完成：${trees.length} 株 / ${this._stats.areaKm2} km²`);
    return this._stats;
  }

  _watchCamera(trees) {
    const C = this.C;
    let last, active = new Set(), closeObjects = [];
    const baseTriangles = this._stats.triangles;
    const base = this._objects.slice();
    const show = (t, value) => {
      for (const prim of t.base) {
        const attrs = prim.getGeometryInstanceAttributes(t);
        attrs.show = C.ShowGeometryInstanceAttribute.toValue(value);
      }
    };
    this._stopWatching = this.scene.preUpdate.addEventListener(() => {
      if (!base.length || !base.every(o => o.ready && o.show)) return;
      const eye = this.scene.camera.positionWC;
      if (last && C.Cartesian3.distanceSquared(last, eye) < 12*12) return;
      last = C.Cartesian3.clone(eye,last);
      // 进出使用不同半径，避免临界距离反复切换。限制高密度地块的开销。
      const nearby = [];
      for (const t of trees) {
        const radius = Math.min(115, 28 + t.treeHeight*7) + (active.has(t) ? 16 : 0);
        t.distance = C.Cartesian3.distanceSquared(eye,t.position);
        if (t.distance < radius*radius) nearby.push(t);
      }
      nearby.sort((a,b) => a.distance-b.distance);
      const next = new Set(nearby.slice(0,260));
      if (next.size === active.size && [...next].every(t => active.has(t))) return;
      for (const t of active) if (!next.has(t)) show(t,true);
      for (const t of next) if (!active.has(t)) show(t,false);
      for (const o of closeObjects) this.scene.primitives.remove(o);
      this._objects = base.slice();
      this._stats.triangles = baseTriangles;
      for (const t of next) this._stats.triangles -= t.baseTriangles;
      if (next.size) this._buildPrimitives([...next],2,true);
      closeObjects = this._objects.slice(base.length);
      active = next;
      this.scene.requestRender();
    });
  }

  _buildPrimitives(trees, detail, close = false) {
    const C = this.C;
    const colorAppearance = new C.PerInstanceColorAppearance({ translucent: false, closed: false });
    const zero = new C.Cartesian3(0, 0, 0);
    const variantCount = 3;

    for (let si = 0; si < this.species.length; si++) {
      const list = trees.filter((t) => t.species === si);
      if (!list.length) continue;
      const sp = this.species[si];

      const leafTint = C.Color.fromCssColorString(sp.color).clone();
      C.Color.multiplyByScalar(leafTint, this.colorBrighten, leafTint);
      const barkColor = C.Color.fromCssColorString(sp.bark).clone();
      // 树皮比叶子暗一点更像原工程：亮度系数打个折
      C.Color.multiplyByScalar(barkColor, this.colorBrighten * 0.78, barkColor);

      const groups = Array.from({ length: variantCount }, () => []);
      list.forEach(t => groups[t.variant].push(t));

      for (let v = 0; v < variantCount; v++) {
        const group = groups[v];
        if (!group.length) continue;

        const key = `${si}-${v}-${sp.form ?? 'broad'}-${detail}`;
        if (!this._geometries.has(key)) {
          const parts = buildTreeParts(this.seed + si * 977 + v * 131, sp.form ?? 'broad', detail);
          this._geometries.set(key, {
            bark: toCesiumGeometry(C, parts.bark, false),
            leaf: toCesiumGeometry(C, parts.leaf, true),
            width: parts.width || 0.6,
          });
        }
        const geo = this._geometries.get(key);

        // 变体之间错开一点亮度和叶簇形态
        const shade = 0.94 + v * 0.08;
        const tint = C.Color.multiplyByScalar(leafTint, shade, new C.Color());

        const materialKey = si*variantCount+v;
        if (!this._materials.has(materialKey)) {
          const canvas = makeLeafTexture(this.seed + si*37 + v*191, 256, sp.form);
          const material = foliageMaterial(C, canvas, tint, 0.39);
          this._materials.set(materialKey, material);
        }
        const appearance = new C.MaterialAppearance({
          material: this._materials.get(materialKey), translucent: false, closed: false, faceForward: true,
        });

        const barkInstances = [];
        const leafInstances = [];
        let tris = 0;
        const sxy = (t) => t.crownWidth / geo.width;

        for (const t of group) {
          const position = t.position;
          const enu = C.Transforms.eastNorthUpToFixedFrame(position);
          const scale = C.Matrix4.fromScale(new C.Cartesian3(sxy(t), sxy(t), t.treeHeight), new C.Matrix4());
          const rot = C.Matrix4.fromRotationTranslation(C.Matrix3.fromRotationZ(t.yaw), zero, new C.Matrix4());
          const modelMatrix = C.Matrix4.multiply(enu, C.Matrix4.multiply(rot, scale, new C.Matrix4()), new C.Matrix4());

          barkInstances.push(new C.GeometryInstance({
            id: t, geometry: geo.bark,
            // 每个实例给独立的矩阵对象：合并几何时 Cesium 会就地改写 modelMatrix，
            // 共享同一个 Matrix4 会让后面的实例被重复变换（表现为树被压扁铺在地上）。
            modelMatrix: C.Matrix4.clone(modelMatrix, new C.Matrix4()),
            attributes: { show: new C.ShowGeometryInstanceAttribute(true), color: C.ColorGeometryInstanceAttribute.fromColor(barkColor) },
          }));
          leafInstances.push(new C.GeometryInstance({
            id: t, geometry: geo.leaf,
            modelMatrix: C.Matrix4.clone(modelMatrix, new C.Matrix4()),
            attributes: { show: new C.ShowGeometryInstanceAttribute(true) },
          }));
          if (!close) {
            t.base = [];
            t.baseTriangles = (geo.bark.indices.length + geo.leaf.indices.length) / 3;
          }
          tris += (geo.bark.indices.length + geo.leaf.indices.length) / 3;
        }

        for (const [instances, name, app] of [
          [barkInstances, `${sp.name}-树干`, colorAppearance],
          [leafInstances, `${sp.name}-树冠${variantCount > 1 ? `-${v + 1}` : ''}`, appearance],
        ]) {
          const prim = new C.Primitive({
            geometryInstances: instances,
            appearance: app,
            asynchronous: false,
            allowPicking: false,
          });
          prim.name = `forest-${name}`;
          if (!close) for (const t of group) t.base.push(prim);
          this._objects.push(prim);
          this.scene.primitives.add(prim);
        }

        this._stats.triangles = (this._stats.triangles || 0) + tris;
      }
    }
  }

  setVisible(visible) {
    for (const o of this._objects) o.show = visible;
    if (this.scene.requestRender) this.scene.requestRender();
  }

  clear() {
    this._stopWatching?.();
    this._stopWatching = null;
    for (const o of this._objects) this.scene.primitives.remove(o);
    this._objects = [];
    // 几何体随 Primitive 一起销毁，下次 build 重新生成，避免复用到已释放的 buffer
    this._geometries.clear();
    for (const texture of this._materials.values()) {
      if (texture && !texture.isDestroyed()) texture.destroy();
    }
    this._materials.clear();
    this._trees = [];
    this._grid = null;
  }

  destroy() {
    this.clear();
    this._geometries.clear();
    this._stats = null;
  }
}

export function createForest(options) {
  return new CesiumForest(options);
}

export default createForest;
