import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { featureCollection, polygon } from "@turf/helpers";
import { union } from "@turf/union";
import {
  buildTerrainAwareRiverMeshes,
  type RiverMeshResult,
  type RiverMeshSource,
} from "../src/views/Function/cesiumWebgpu/riverTerrainMesh.ts";

type LngLat = [number, number];
type Rings = LngLat[][];

const scriptDir = dirname(fileURLToPath(import.meta.url));
const riverDir = resolve(scriptDir, "../public/river");
const readJson = async (path: string) => JSON.parse(await readFile(path, "utf8"));
const manifest = await readJson(resolve(riverDir, "mj_reaches.json"));

const sources: RiverMeshSource[] = await Promise.all(manifest.map(async (reach: any) => ({
  id: reach.id,
  river: reach.river,
  name: reach.name,
  height: reach.height,
  centerlineGeoJson: await readJson(resolve(riverDir, reach.centerline)),
  waterGeoJson: await readJson(resolve(riverDir, reach.water)),
  terrainWidth: reach.terrainWidth,
})));

const viewer = {
  isDestroyed: () => false,
  terrainProvider: undefined,
} as any;

const meshes = await buildTerrainAwareRiverMeshes(viewer, sources, {
  terrainAdaptive: false,
});

const toFeatures = (mesh: RiverMeshResult) => mesh.parts.map((part) => polygon([
  part.positions.map((point) => [point[0], point[1]] as LngLat),
  ...part.holes.map((ring) => ring.map((point) => [point[0], point[1]] as LngLat)),
]));

const mergeMesh = (mesh: RiverMeshResult) => {
  const features = toFeatures(mesh);
  if (!features.length) throw new Error(`${mesh.source.name} 没有生成河面`);
  return features.length === 1 ? features[0] : union(featureCollection(features));
};

const ringArea = (ring: LngLat[]) => {
  let area = 0;
  for (let index = 1; index < ring.length; index += 1) {
    area += ring[index - 1][0] * ring[index][1] - ring[index][0] * ring[index - 1][1];
  }
  return Math.abs(area * 0.5);
};

const geometryArea = (geometry: any) => {
  const polygons: Rings[] = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polygons.reduce((sum, rings) => sum + ringArea(rings[0])
    - rings.slice(1).reduce((holeSum, ring) => holeSum + ringArea(ring), 0), 0);
};

const merged = meshes.map(mergeMesh);
const individualArea = merged.map((feature) => geometryArea(feature.geometry));
const combined = union(featureCollection(merged));
if (!combined) throw new Error("两条河合并结果为空");
const overlapDegrees = Math.max(0, individualArea.reduce((sum, area) => sum + area, 0)
  - geometryArea(combined.geometry));
const metersPerDegreeSquared = 111_320 * Math.cos(26 * Math.PI / 180) * 110_540;

console.log(JSON.stringify({
  meshes: meshes.map((mesh) => ({
    name: mesh.source.name,
    parts: mesh.parts.length,
    centerlines: mesh.centerlineGeoJson.geometry.coordinates.length,
    halfWidthMeters: mesh.width,
  })),
  overlapSquareMeters: overlapDegrees * metersPerDegreeSquared,
}, null, 2));
