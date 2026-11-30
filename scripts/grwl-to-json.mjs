/**
 * GRWL（Global River Widths from Landsat）→ 项目用 JSON 河宽表
 *
 * 输入：GRWL_summaryStats_V01.01 解压后的 .shp/.dbf
 * 输出：public/river/grwl_widths.json
 *   [ { id, width, widthMean, lakeflag, lengthKm, points: [[lng,lat],...] } ]
 *
 * 用法: node scripts/grwl-to-json.mjs <shp 路径> [bbox]
 *   bbox 形如 118.5,25.5,120.5,27.5（默认福州范围）
 */
import fs from 'node:fs'
import path from 'node:path'
import * as shapefile from 'shapefile'

const shpPath = process.argv[2]
const bboxArg = process.argv[3] ?? '118.5,25.5,120.5,27.5'
const [west, south, east, north] = bboxArg.split(',').map(Number)

if (!shpPath || !fs.existsSync(shpPath)) {
  console.error('用法: node scripts/grwl-to-json.mjs <GRWL_summaryStats.shp> [w,s,e,n]')
  process.exit(1)
}

const OUT = path.join(process.cwd(), 'public', 'river', 'grwl_widths.json')

const source = await shapefile.open(shpPath, shpPath.replace(/\.shp$/i, '.dbf'))

const features = []
let scanned = 0

while (true) {
  const { done, value } = await source.read()
  if (done) break
  scanned++

  const geom = value.geometry
  if (!geom) continue
  const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates
  if (!Array.isArray(lines) || !lines.length) continue

  // 只留与目标范围相交的段
  let hit = false
  for (const line of lines) {
    for (const [lng, lat] of line) {
      if (lng >= west && lng <= east && lat >= south && lat <= north) {
        hit = true
        break
      }
    }
    if (hit) break
  }
  if (!hit) continue

  const p = value.properties ?? {}
  // width_med 是主流测量值；GRWL 里 width_m=1 表示无效值
  const widthMed = Number(p.width_med ?? p.width_m ?? 0)
  const widthMean = Number(p.width_mean ?? widthMed)
  const width = widthMed > 1 ? widthMed : widthMean
  if (!(width > 0)) continue

  features.push({
    id: p.segmentId ?? p.segmentID ?? features.length,
    width: Number(width.toFixed(1)),
    widthMean: Number(widthMean.toFixed(1)),
    widthMax: Number((p.width_max ?? width).toFixed(1)),
    lakeflag: Number(p.lakeflag ?? 0),
    lengthKm: Number((p.Shape_Leng ?? 0).toFixed(2)),
    points: lines.flat().map(([lng, lat]) => [Number(lng.toFixed(5)), Number(lat.toFixed(5))]),
  })
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(
  OUT,
  JSON.stringify({ bbox: { west, south, east, north }, count: features.length, features }, null, 0),
)

const widths = features.map((f) => f.width).sort((a, b) => a - b)
const q = (p) => widths[Math.floor((widths.length - 1) * p)] ?? 0

console.log(`扫描 ${scanned} 个要素，命中 ${features.length} 段`)
if (features.length) {
  console.log(
    `宽度 中位 ${q(0.5)}m | 最小 ${widths[0]}m | 最大 ${widths[widths.length - 1]}m | P90 ${q(0.9)}m`,
  )
}
console.log(`输出: ${OUT}`)
