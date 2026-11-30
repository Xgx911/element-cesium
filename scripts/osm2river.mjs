#!/usr/bin/env node
/**
 * 把 Overpass 导出的 OSM JSON 转成 cesium_river 需要的两个 GeoJSON。
 *
 * 用法：
 *   node scripts/osm2river.mjs <overpass导出.json> <输出目录>
 *
 * 产出：
 *   centerline.geojson  —— MultiLineString（河道中心线，取 waterway=river 的 way / relation 成员）
 *   water.geojson       —— Polygon（单个最大水面，取 natural=water 的闭合 way）
 *
 * 原因：cesium_river 只认 geometry.coordinates[0]（单个面、无洞），
 * 而 Overpass 给的是 OSM JSON，且面/线混在一起，必须拆。
 */
import fs from 'node:fs'
import path from 'node:path'

const [, , input, outDir = 'river-out'] = process.argv
if (!input) {
  console.error('用法: node scripts/osm2river.mjs <overpass.json> [输出目录]')
  process.exit(1)
}

const data = JSON.parse(fs.readFileSync(input, 'utf8'))
const elements = data.elements ?? []

const isClosed = (g) =>
  g.length > 3 &&
  g[0].lat === g[g.length - 1].lat &&
  g[0].lon === g[g.length - 1].lon

const lines = []
const rings = []

for (const el of elements) {
  const geom = el.geometry
  if (!geom || geom.length < 2) continue
  const coords = geom.map((p) => [p.lon, p.lat])

  const t = el.tags ?? {}
  const isRiverLine = t.waterway === 'river' || t.waterway === 'stream' || t.waterway === 'canal'
  const isWaterArea = t.natural === 'water'

  if (isWaterArea && isClosed(coords)) {
    rings.push({ coords, area: ringArea(coords) })
  } else if (isRiverLine) {
    lines.push(coords)
  } else if (!isWaterArea && !isRiverLine) {
    // relation 的成员 way 自身可能没有标签，只要闭合就当地块候选，开放就当线
    if (isClosed(coords)) rings.push({ coords, area: ringArea(coords) })
    else lines.push(coords)
  }
}

/** 球面近似面积（只用于挑最大的面，不求精确） */
function ringArea(coords) {
  let s = 0
  for (let i = 0; i < coords.length - 1; i++) {
    const [x1, y1] = coords[i]
    const [x2, y2] = coords[i + 1]
    s += (x2 - x1) * (y2 + y1)
  }
  return Math.abs(s / 2)
}

if (!lines.length) console.warn('⚠️  没有找到河道线（waterway=river）')
if (!rings.length) console.warn('⚠️  没有找到闭合水面（natural=water）')

fs.mkdirSync(outDir, { recursive: true })

if (lines.length) {
  fs.writeFileSync(
    path.join(outDir, 'centerline.geojson'),
    JSON.stringify({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines } }],
    }),
  )
}

if (rings.length) {
  rings.sort((a, b) => b.area - a.area)
  const biggest = rings[0]
  fs.writeFileSync(
    path.join(outDir, 'water.geojson'),
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { area: biggest.area }, geometry: { type: 'Polygon', coordinates: [biggest.coords] } },
      ],
    }),
  )
  console.log(`水面候选 ${rings.length} 个，已取最大的一个（相对面积 ${biggest.area.toFixed(6)}）`)
  console.log('  想要别的河段：把 water.geojson 里的 coordinates 换成 rings[i].coords')
}

console.log(`线 ${lines.length} 条已写入 ${outDir}/centerline.geojson`)
