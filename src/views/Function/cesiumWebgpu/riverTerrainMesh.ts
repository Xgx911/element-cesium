import * as Cesium from "cesium";
import { featureCollection, polygon } from "@turf/helpers";
import { union } from "@turf/union";

type LngLat = [number, number];
type LngLatHeight = [number, number, number];
type Polygon2D = LngLat[][];

export interface TerrainWidthProfile {
  minHalfWidth?: number;
  maxHalfWidth?: number;
  bankRise?: number;
}

export interface RiverMeshSource {
  id: number;
  river: string;
  name: string;
  height: number;
  centerlineGeoJson: any;
  waterGeoJson: any;
  terrainWidth?: TerrainWidthProfile;
}

export interface RiverTerrainMeshOptions {
  terrainAdaptive?: boolean;
  terrainWaitMs?: number;
  meshSpacingMeters?: number;
  terrainSampleSpacingMeters?: number;
  crossSectionSamples?: number;
  junctionTaperMeters?: number;
  surfaceOffset?: number;
}

export interface RiverMeshPart {
  positions: LngLatHeight[];
  holes: LngLatHeight[][];
}

export interface RiverMeshResult {
  source: RiverMeshSource;
  parts: RiverMeshPart[];
  centerlineGeoJson: {
    type: "Feature";
    properties: Record<string, unknown>;
    geometry: { type: "MultiLineString"; coordinates: LngLat[][] };
  };
  terrainAdjusted: boolean;
  terrainSamples: number;
  bankHits: number;
  width: { min: number; max: number; average: number };
}

interface CenterPoint {
  lng: number;
  lat: number;
  height: number;
  fallbackHalfWidth: number;
  leftHalfWidth: number;
  rightHalfWidth: number;
  nx: number;
  ny: number;
  distance: number;
}

interface ClippedLine {
  points: LngLat[];
  startsAtJunction: boolean;
  endsAtJunction: boolean;
}

interface WidthConfig {
  minHalfWidth: number;
  maxHalfWidth: number;
  bankRise: number;
}

const DEFAULT_OPTIONS: Required<RiverTerrainMeshOptions> = {
  terrainAdaptive: true,
  terrainWaitMs: 7_000,
  meshSpacingMeters: 160,
  terrainSampleSpacingMeters: 500,
  crossSectionSamples: 9,
  junctionTaperMeters: 240,
  surfaceOffset: 0.08,
};

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

const metersPerDegree = (lat: number) => ({
  x: 111_320 * Math.cos(Cesium.Math.toRadians(lat)),
  y: 110_540,
});

const distanceMeters = (a: LngLat, b: LngLat) => {
  const scale = metersPerDegree((a[1] + b[1]) * 0.5);
  return Math.hypot((b[0] - a[0]) * scale.x, (b[1] - a[1]) * scale.y);
};

const same2D = (a: LngLat, b: LngLat, epsilon = 1e-10) =>
  Math.abs(a[0] - b[0]) <= epsilon && Math.abs(a[1] - b[1]) <= epsilon;

const closeRing = (ring: LngLat[]) => {
  if (!ring.length) return ring;
  return same2D(ring[0], ring[ring.length - 1]) ? ring : [...ring, ring[0]];
};

const getGeometry = (geoJson: any) => {
  if (geoJson?.type === "FeatureCollection") return geoJson.features?.map((feature: any) => feature?.geometry).filter(Boolean) ?? [];
  if (geoJson?.type === "Feature") return geoJson.geometry ? [geoJson.geometry] : [];
  return geoJson?.type ? [geoJson] : [];
};

const extractLines = (geoJson: any): LngLat[][] => {
  const lines: LngLat[][] = [];
  getGeometry(geoJson).forEach((geometry: any) => {
    if (geometry.type === "LineString") lines.push(geometry.coordinates);
    if (geometry.type === "MultiLineString") lines.push(...geometry.coordinates);
  });
  return lines
    .map((line) => line
      .filter((point: unknown) => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]))
      .map((point: number[]) => [point[0], point[1]] as LngLat)
      .filter((point, index, list) => index === 0 || !same2D(point, list[index - 1])))
    .filter((line) => line.length >= 2);
};

const extractPolygons = (geoJson: any, fallbackHeight: number): LngLatHeight[][][] => {
  const polygons: LngLatHeight[][][] = [];
  getGeometry(geoJson).forEach((geometry: any) => {
    const raw = geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
    raw.forEach((poly: number[][][]) => {
      const rings = poly
        .map((ring) => ring
          .filter((point) => Number.isFinite(point?.[0]) && Number.isFinite(point?.[1]))
          .map((point) => [point[0], point[1], Number.isFinite(point[2]) ? point[2] : fallbackHeight] as LngLatHeight))
        .filter((ring) => ring.length >= 4);
      if (rings.length) polygons.push(rings);
    });
  });
  return polygons;
};

const pointInRing = (point: LngLat, ring: LngLat[]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    const crosses = (a[1] > point[1]) !== (b[1] > point[1])
      && point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / ((b[1] - a[1]) || 1e-15) + a[0];
    if (crosses) inside = !inside;
  }
  return inside;
};

const pointInPolygon = (point: LngLat, polygonRings: Polygon2D) =>
  pointInRing(point, polygonRings[0])
  && !polygonRings.slice(1).some((hole) => pointInRing(point, hole));

const pointInMasks = (point: LngLat, masks: Polygon2D[]) =>
  masks.some((mask) => pointInPolygon(point, mask));

const interpolatePoint = (a: LngLat, b: LngLat, t: number): LngLat => [
  Cesium.Math.lerp(a[0], b[0], t),
  Cesium.Math.lerp(a[1], b[1], t),
];

const cross2D = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;

/** 返回 ab 与 cd 的交点在 ab 上的参数 t；平行或不相交时返回 null。 */
const segmentIntersectionT = (a: LngLat, b: LngLat, c: LngLat, d: LngLat) => {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const denominator = cross2D(rx, ry, sx, sy);
  if (Math.abs(denominator) < 1e-15) return null;
  const qx = c[0] - a[0];
  const qy = c[1] - a[1];
  const t = cross2D(qx, qy, sx, sy) / denominator;
  const u = cross2D(qx, qy, rx, ry) / denominator;
  if (t < -1e-10 || t > 1 + 1e-10 || u < -1e-10 || u > 1 + 1e-10) return null;
  return Cesium.Math.clamp(t, 0, 1);
};

const maskBoundaryParameters = (a: LngLat, b: LngLat, masks: Polygon2D[]) => {
  const parameters = [0, 1];
  const boundaryHits: number[] = [];
  masks.forEach((mask) => {
    mask.forEach((rawRing) => {
      const ring = closeRing(rawRing);
      for (let i = 1; i < ring.length; i += 1) {
        const t = segmentIntersectionT(a, b, ring[i - 1], ring[i]);
        if (t !== null) {
          parameters.push(t);
          boundaryHits.push(t);
        }
      }
    });
  });
  parameters.sort((aValue, bValue) => aValue - bValue);
  return {
    parameters: parameters.filter((value, index) => index === 0 || Math.abs(value - parameters[index - 1]) > 1e-9),
    isBoundary: (value: number) => boundaryHits.some((hit) => Math.abs(hit - value) <= 1e-9),
  };
};

/**
 * 支流中心线进入已生成的主河面时，在共享边界处截断。
 * 河口随后会在 buildRibbon 中收尖，因此不会再生成两层透明水面。
 */
const clipLineOutsideMasks = (line: LngLat[], masks: Polygon2D[]): ClippedLine[] => {
  if (!masks.length) return [{ points: line, startsAtJunction: false, endsAtJunction: false }];

  const result: ClippedLine[] = [];
  let current: ClippedLine | null = null;

  const flushCurrent = () => {
    if (current && current.points.length >= 2) result.push(current);
    current = null;
  };

  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1];
    const b = line[i];
    const { parameters, isBoundary } = maskBoundaryParameters(a, b, masks);
    for (let partIndex = 1; partIndex < parameters.length; partIndex += 1) {
      const fromT = parameters[partIndex - 1];
      const toT = parameters[partIndex];
      if (toT - fromT < 1e-10) continue;
      const from = interpolatePoint(a, b, fromT);
      const to = interpolatePoint(a, b, toT);
      const midpoint = interpolatePoint(a, b, (fromT + toT) * 0.5);
      const outside = !pointInMasks(midpoint, masks);
      const startsAtBoundary = isBoundary(fromT);
      const endsAtBoundary = isBoundary(toT);

      if (!outside) {
        if (current) {
          current.endsAtJunction = true;
          flushCurrent();
        }
        continue;
      }

      const last = current?.points[current.points.length - 1];
      if (!current || !last || !same2D(last, from, 1e-9)) {
        flushCurrent();
        current = {
          points: [from],
          startsAtJunction: startsAtBoundary || pointInMasks(a, masks),
          endsAtJunction: false,
        };
      }
      if (!same2D(current.points[current.points.length - 1], to, 1e-10)) current.points.push(to);
      current.endsAtJunction = endsAtBoundary;
      if (endsAtBoundary) flushCurrent();
    }
  }

  flushCurrent();
  return result;
};

/** 保留原折点，只对过长线段加密，保证汇流口渐缩至少有数个网格截面。 */
const densifyLine = (line: LngLat[], maxSpacing: number) => {
  if (line.length <= 1 || maxSpacing <= 0) return line;
  const result: LngLat[] = [line[0]];
  for (let i = 1; i < line.length; i += 1) {
    const from = line[i - 1];
    const to = line[i];
    const steps = Math.max(1, Math.ceil(distanceMeters(from, to) / maxSpacing));
    for (let step = 1; step <= steps; step += 1) {
      result.push(interpolatePoint(from, to, step / steps));
    }
  }
  return result;
};

const nearestBoundary = (
  point: LngLat,
  polygons: LngLatHeight[][][],
  fallbackHeight: number,
) => {
  const scale = metersPerDegree(point[1]);
  let bestDistance = Number.POSITIVE_INFINITY;
  let bestHeight = fallbackHeight;

  // 只用外环估算河宽；岛屿/洞不是整条河道的外岸。
  polygons.forEach((poly) => {
    const ring = poly[0];
    for (let i = 1; i < ring.length; i += 1) {
      const a = ring[i - 1];
      const b = ring[i];
      const ax = (a[0] - point[0]) * scale.x;
      const ay = (a[1] - point[1]) * scale.y;
      const bx = (b[0] - point[0]) * scale.x;
      const by = (b[1] - point[1]) * scale.y;
      const dx = bx - ax;
      const dy = by - ay;
      const lengthSquared = dx * dx + dy * dy;
      const t = lengthSquared > 0
        ? Cesium.Math.clamp(-(ax * dx + ay * dy) / lengthSquared, 0, 1)
        : 0;
      const x = ax + dx * t;
      const y = ay + dy * t;
      const distance = Math.hypot(x, y);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestHeight = Cesium.Math.lerp(a[2] ?? fallbackHeight, b[2] ?? fallbackHeight, t);
      }
    }
  });
  return { distance: bestDistance, height: bestHeight };
};

const resolveWidthConfig = (source: RiverMeshSource): WidthConfig => {
  const isSmallFuzhouRiver = source.river.includes("白龙江");
  return {
    minHalfWidth: source.terrainWidth?.minHalfWidth ?? (isSmallFuzhouRiver ? 10 : 35),
    maxHalfWidth: source.terrainWidth?.maxHalfWidth ?? (isSmallFuzhouRiver ? 180 : 1_400),
    bankRise: source.terrainWidth?.bankRise ?? (isSmallFuzhouRiver ? 1.5 : 2.5),
  };
};

const makeCenterPoints = (
  line: LngLat[],
  waterPolygons: LngLatHeight[][][],
  source: RiverMeshSource,
  config: WidthConfig,
) => {
  const points: CenterPoint[] = [];
  let cumulative = 0;
  line.forEach((point, index) => {
    if (index > 0) cumulative += distanceMeters(line[index - 1], point);
    const prev = line[Math.max(0, index - 1)];
    const next = line[Math.min(line.length - 1, index + 1)];
    const scale = metersPerDegree(point[1]);
    const tx = (next[0] - prev[0]) * scale.x;
    const ty = (next[1] - prev[1]) * scale.y;
    const length = Math.hypot(tx, ty) || 1;
    const boundary = nearestBoundary(point, waterPolygons, source.height);
    const fallbackHalfWidth = Cesium.Math.clamp(
      Number.isFinite(boundary.distance) ? boundary.distance : config.minHalfWidth * 2,
      config.minHalfWidth,
      config.maxHalfWidth,
    );
    points.push({
      lng: point[0],
      lat: point[1],
      height: boundary.height,
      fallbackHalfWidth,
      leftHalfWidth: fallbackHalfWidth,
      rightHalfWidth: fallbackHalfWidth,
      nx: -ty / length,
      ny: tx / length,
      distance: cumulative,
    });
  });
  return points;
};

const offsetPoint = (point: CenterPoint, meters: number): Cesium.Cartographic => {
  const scale = metersPerDegree(point.lat);
  return Cesium.Cartographic.fromDegrees(
    point.lng + (point.nx * meters) / scale.x,
    point.lat + (point.ny * meters) / scale.y,
  );
};

const isUsableTerrain = (provider: Cesium.TerrainProvider | undefined) => {
  if (!provider) return false;
  const name = provider.constructor?.name ?? "";
  return !(provider instanceof Cesium.EllipsoidTerrainProvider) && !name.includes("EllipsoidTerrainProvider");
};

const waitForTerrain = async (viewer: Cesium.Viewer, timeoutMs: number) => {
  const started = performance.now();
  while (!viewer.isDestroyed() && performance.now() - started < timeoutMs) {
    if (isUsableTerrain(viewer.terrainProvider)) return viewer.terrainProvider;
    await sleep(100);
  }
  return !viewer.isDestroyed() && isUsableTerrain(viewer.terrainProvider)
    ? viewer.terrainProvider
    : null;
};

const sampleTerrain = async (
  provider: Cesium.TerrainProvider,
  positions: Cesium.Cartographic[],
) => {
  const result: Cesium.Cartographic[] = [];
  const batchSize = 600;
  for (let i = 0; i < positions.length; i += batchSize) {
    const batch = positions.slice(i, i + batchSize);
    result.push(...await Cesium.sampleTerrainMostDetailed(provider, batch));
  }
  return result;
};

const median = (values: number[]) => {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length * 0.5)] ?? 0;
};

const smoothWidths = (values: number[], config: WidthConfig) => {
  if (values.length < 3) return values.map((value) => Cesium.Math.clamp(value, config.minHalfWidth, config.maxHalfWidth));
  const medianFiltered = values.map((_, index) => median(
    values.slice(Math.max(0, index - 1), Math.min(values.length, index + 2)),
  ));
  const forward = medianFiltered.slice();
  for (let i = 1; i < forward.length; i += 1) {
    const blended = Cesium.Math.lerp(forward[i - 1], forward[i], 0.42);
    forward[i] = Cesium.Math.clamp(blended, forward[i - 1] * 0.62, forward[i - 1] * 1.62);
  }
  for (let i = forward.length - 2; i >= 0; i -= 1) {
    const blended = Cesium.Math.lerp(forward[i + 1], forward[i], 0.58);
    forward[i] = Cesium.Math.clamp(blended, forward[i + 1] * 0.62, forward[i + 1] * 1.62);
  }
  return forward.map((value) => Cesium.Math.clamp(value, config.minHalfWidth, config.maxHalfWidth));
};

const findBankWidth = (
  centerHeight: number,
  distances: number[],
  heights: number[],
  fallback: number,
  config: WidthConfig,
) => {
  if (!Number.isFinite(centerHeight)) return { width: fallback, hit: false };
  let floor = centerHeight;
  for (let i = 0; i < Math.min(2, heights.length); i += 1) {
    if (Number.isFinite(heights[i])) floor = Math.min(floor, heights[i]);
  }

  for (let i = 0; i < heights.length; i += 1) {
    const height = heights[i];
    if (!Number.isFinite(height)) continue;
    const previousHeight = i > 0 && Number.isFinite(heights[i - 1]) ? heights[i - 1] : centerHeight;
    const previousDistance = i > 0 ? distances[i - 1] : 0;
    const rise = height - floor;
    const slope = (height - previousHeight) / Math.max(1, distances[i] - previousDistance);
    const next = heights[Math.min(heights.length - 1, i + 1)];
    const sustained = i === heights.length - 1 || (Number.isFinite(next) && next - floor >= config.bankRise * 0.75);
    if (sustained && (rise >= config.bankRise || (rise >= config.bankRise * 0.55 && slope >= 0.06))) {
      const bankDistance = Cesium.Math.lerp(previousDistance, distances[i], 0.65);
      return {
        width: Cesium.Math.clamp(bankDistance, config.minHalfWidth, config.maxHalfWidth),
        hit: true,
      };
    }
  }
  return { width: fallback, hit: false };
};

const adaptWidthsToTerrain = async (
  provider: Cesium.TerrainProvider,
  points: CenterPoint[],
  config: WidthConfig,
  options: Required<RiverTerrainMeshOptions>,
) => {
  const controls: number[] = [0];
  let lastDistance = points[0].distance;
  for (let i = 1; i < points.length - 1; i += 1) {
    if (points[i].distance - lastDistance >= options.terrainSampleSpacingMeters) {
      controls.push(i);
      lastDistance = points[i].distance;
    }
  }
  if (controls[controls.length - 1] !== points.length - 1) controls.push(points.length - 1);

  const probes: Cesium.Cartographic[] = [];
  const layouts: { center: number; left: number[]; right: number[]; distances: number[] }[] = [];
  controls.forEach((pointIndex) => {
    const point = points[pointIndex];
    const search = Cesium.Math.clamp(
      Math.max(point.fallbackHalfWidth * 1.45, config.minHalfWidth * 2.5),
      config.minHalfWidth,
      config.maxHalfWidth,
    );
    const distances = Array.from({ length: options.crossSectionSamples }, (_, index) =>
      search * Math.pow((index + 1) / options.crossSectionSamples, 1.35));
    const center = probes.push(Cesium.Cartographic.fromDegrees(point.lng, point.lat)) - 1;
    const left = distances.map((distance) => probes.push(offsetPoint(point, distance)) - 1);
    const right = distances.map((distance) => probes.push(offsetPoint(point, -distance)) - 1);
    layouts.push({ center, left, right, distances });
  });

  const sampled = await sampleTerrain(provider, probes);
  const leftWidths: number[] = [];
  const rightWidths: number[] = [];
  let hits = 0;
  layouts.forEach((layout, index) => {
    const point = points[controls[index]];
    const centerHeight = sampled[layout.center]?.height;
    const left = findBankWidth(
      centerHeight,
      layout.distances,
      layout.left.map((sampleIndex) => sampled[sampleIndex]?.height),
      point.fallbackHalfWidth,
      config,
    );
    const right = findBankWidth(
      centerHeight,
      layout.distances,
      layout.right.map((sampleIndex) => sampled[sampleIndex]?.height),
      point.fallbackHalfWidth,
      config,
    );
    leftWidths.push(left.width);
    rightWidths.push(right.width);
    if (left.hit) hits += 1;
    if (right.hit) hits += 1;
  });

  const smoothedLeft = smoothWidths(leftWidths, config);
  const smoothedRight = smoothWidths(rightWidths, config);
  let controlCursor = 0;
  points.forEach((point, index) => {
    while (controlCursor < controls.length - 2 && index > controls[controlCursor + 1]) controlCursor += 1;
    const from = controls[controlCursor];
    const to = controls[Math.min(controls.length - 1, controlCursor + 1)];
    const span = Math.max(1, points[to].distance - points[from].distance);
    const t = Cesium.Math.clamp((point.distance - points[from].distance) / span, 0, 1);
    point.leftHalfWidth = Cesium.Math.lerp(smoothedLeft[controlCursor], smoothedLeft[Math.min(smoothedLeft.length - 1, controlCursor + 1)], t);
    point.rightHalfWidth = Cesium.Math.lerp(smoothedRight[controlCursor], smoothedRight[Math.min(smoothedRight.length - 1, controlCursor + 1)], t);
  });
  return { samples: probes.length, hits };
};

/**
 * 将某一侧横断面限制在既有主河面之外。即使中心线仍在河外，横向宽度也可能
 * 伸进主河；这里沿法线找到第一次进入 mask 的位置，并留 25cm 安全缝。
 */
const limitWidthOutsideMasks = (
  point: CenterPoint,
  signedWidth: number,
  masks: Polygon2D[],
) => {
  const width = Math.abs(signedWidth);
  if (!masks.length || width <= 0) return width;
  const scale = metersPerDegree(point.lat);
  const start: LngLat = [point.lng, point.lat];
  const end: LngLat = [
    point.lng + (point.nx * signedWidth) / scale.x,
    point.lat + (point.ny * signedWidth) / scale.y,
  ];
  const { parameters } = maskBoundaryParameters(start, end, masks);
  for (let index = 1; index < parameters.length; index += 1) {
    const fromT = parameters[index - 1];
    const toT = parameters[index];
    if (toT - fromT < 1e-10) continue;
    const midpoint = interpolatePoint(start, end, (fromT + toT) * 0.5);
    if (pointInMasks(midpoint, masks)) return Math.max(0, width * fromT - 0.25);
  }
  return pointInMasks(end, masks) ? 0 : width;
};

const buildRibbon = (
  points: CenterPoint[],
  line: ClippedLine,
  options: Required<RiverTerrainMeshOptions>,
  occupiedMasks: Polygon2D[],
) => {
  const total = points[points.length - 1]?.distance ?? 0;
  const left: LngLatHeight[] = [];
  const right: LngLatHeight[] = [];
  points.forEach((point) => {
    let taper = 1;
    if (line.startsAtJunction) taper = Math.min(taper, point.distance / options.junctionTaperMeters);
    if (line.endsAtJunction) taper = Math.min(taper, (total - point.distance) / options.junctionTaperMeters);
    taper = Cesium.Math.clamp(taper, 0, 1);

    const leftWidth = limitWidthOutsideMasks(point, point.leftHalfWidth * taper, occupiedMasks);
    const rightWidth = limitWidthOutsideMasks(point, -point.rightHalfWidth * taper, occupiedMasks);
    const scale = metersPerDegree(point.lat);
    const z = point.height + options.surfaceOffset;
    left.push([
      point.lng + (point.nx * leftWidth) / scale.x,
      point.lat + (point.ny * leftWidth) / scale.y,
      z,
    ]);
    right.push([
      point.lng - (point.nx * rightWidth) / scale.x,
      point.lat - (point.ny * rightWidth) / scale.y,
      z,
    ]);
  });
  const ring = [...left, ...right.reverse()].filter((position, index, list) =>
    index === 0
    || Math.abs(position[0] - list[index - 1][0]) > 1e-12
    || Math.abs(position[1] - list[index - 1][1]) > 1e-12);
  if (ring.length) ring.push([...ring[0]] as LngLatHeight);
  return ring;
};

const ringArea = (ring: LngLat[]) => {
  let area = 0;
  for (let i = 1; i < ring.length; i += 1) {
    area += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  }
  return Math.abs(area * 0.5);
};

const unionRibbons = (rings: LngLatHeight[][]): Polygon2D[] => {
  const features = rings
    .filter((ring) => ring.length >= 4)
    .map((ring) => polygon([closeRing(ring.map((point) => [point[0], point[1]] as LngLat))]));
  if (!features.length) return [];
  const merged = features.length === 1 ? features[0] : union(featureCollection(features));
  if (!merged) return [];
  const coordinates = merged.geometry.type === "Polygon"
    ? [merged.geometry.coordinates]
    : merged.geometry.coordinates;
  const maxArea = Math.max(...coordinates.map((poly) => ringArea(poly[0] as LngLat[])));
  // union 偶尔会留下数个浮点碎片；保留有实际面积的主体，避免多建无意义 Primitive。
  return coordinates
    .filter((poly) => ringArea(poly[0] as LngLat[]) >= maxArea * 1e-5)
    .map((poly) => poly.map((ring) => closeRing(ring as LngLat[])));
};

const heightAt = (point: LngLat, samples: CenterPoint[], fallback: number) => {
  let nearest = fallback;
  let best = Number.POSITIVE_INFINITY;
  samples.forEach((sample) => {
    const distance = distanceMeters(point, [sample.lng, sample.lat]);
    if (distance < best) {
      best = distance;
      nearest = sample.height;
    }
  });
  return nearest;
};

/**
 * 生成每条河独立的自适应水面：
 * 1) 采样左右地形横断面寻找两岸；2) 河口进入主河时截断并收尖；
 * 3) 同一水系内部做 union，消除支汊自身重叠，但仍保留独立流场纹理分辨率。
 */
export const buildTerrainAwareRiverMeshes = async (
  viewer: Cesium.Viewer,
  sources: RiverMeshSource[],
  customOptions: RiverTerrainMeshOptions = {},
): Promise<RiverMeshResult[]> => {
  const options = { ...DEFAULT_OPTIONS };
  Object.entries(customOptions).forEach(([key, value]) => {
    if (value !== undefined) (options as Record<string, unknown>)[key] = value;
  });
  const provider = options.terrainAdaptive
    ? await waitForTerrain(viewer, options.terrainWaitMs)
    : null;
  const occupiedMasks: Polygon2D[] = [];
  const results: RiverMeshResult[] = [];

  for (const source of sources) {
    const waterPolygons = extractPolygons(source.waterGeoJson, source.height);
    const config = resolveWidthConfig(source);
    const sourceLines = extractLines(source.centerlineGeoJson);
    const clippedLines = sourceLines.flatMap((rawLine) => clipLineOutsideMasks(rawLine, occupiedMasks));

    const ribbons: LngLatHeight[][] = [];
    const heightSamples: CenterPoint[] = [];
    const outputLines: LngLat[][] = [];
    const allWidths: number[] = [];
    let terrainSamples = 0;
    let bankHits = 0;

    for (const clipped of clippedLines) {
      if (clipped.points.length < 2) continue;
      const meshLine = densifyLine(clipped.points, options.meshSpacingMeters);
      const points = makeCenterPoints(meshLine, waterPolygons, source, config);
      if (provider) {
        try {
          const adapted = await adaptWidthsToTerrain(provider, points, config, options);
          terrainSamples += adapted.samples;
          bankHits += adapted.hits;
        } catch (error) {
          console.warn(`[riverWater] ${source.name} 地形横断面采样失败，使用预烘焙河宽`, error);
        }
      }
      allWidths.push(...points.flatMap((point) => [point.leftHalfWidth, point.rightHalfWidth]));
      heightSamples.push(...points);
      ribbons.push(buildRibbon(points, clipped, options, occupiedMasks));
      outputLines.push(clipped.points);
    }

    let merged: Polygon2D[] = [];
    try {
      merged = unionRibbons(ribbons);
    } catch (error) {
      console.warn(`[riverWater] ${source.name} 河面合并失败，退回独立带状面`, error);
      merged = ribbons.map((ring) => [closeRing(ring.map((point) => [point[0], point[1]] as LngLat))]);
    }

    const parts = merged.map((rings) => ({
      positions: rings[0].map((point) => [
        point[0],
        point[1],
        heightAt(point, heightSamples, source.height) + options.surfaceOffset,
      ] as LngLatHeight),
      holes: rings.slice(1).map((ring) => ring.map((point) => [
        point[0],
        point[1],
        heightAt(point, heightSamples, source.height) + options.surfaceOffset,
      ] as LngLatHeight)),
    }));

    parts.forEach((part) => {
      occupiedMasks.push([
        part.positions.map((point) => [point[0], point[1]] as LngLat),
        ...part.holes.map((ring) => ring.map((point) => [point[0], point[1]] as LngLat)),
      ]);
    });

    const widthSum = allWidths.reduce((sum, width) => sum + width, 0);
    results.push({
      source,
      parts,
      centerlineGeoJson: {
        type: "Feature",
        properties: { source: source.name, terrainAdaptive: !!provider },
        geometry: { type: "MultiLineString", coordinates: outputLines },
      },
      terrainAdjusted: !!provider && bankHits > 0,
      terrainSamples,
      bankHits,
      width: {
        min: allWidths.length ? Math.min(...allWidths) : 0,
        max: allWidths.length ? Math.max(...allWidths) : 0,
        average: allWidths.length ? widthSum / allWidths.length : 0,
      },
    });
  }
  return results;
};
