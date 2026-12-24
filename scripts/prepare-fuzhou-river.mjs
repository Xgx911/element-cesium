/**
 * 河道水面生成：中心线 → 变宽度水面多边形 + 逐顶点高程
 *
 * 数据源
 *   public/fzwater.geojson                闽江 / 乌龙江 中心线（OSM）
 *   public/river/bailongjiang.geojson     福州白龙江（内河）
 *   public/river/grwl_widths.json         GRWL 实测河宽（scripts/grwl-to-json.mjs 生成）
 *   public/hlj/*.geojson                  黑龙江（可选）
 *
 * 输出
 *   public/river/mj_reaches.json          段清单
 *   public/river/reach_<i>_water.geojson  水面（Polygon，坐标带 z）
 *   public/river/reach_<i>_centerline.geojson
 *
 * 用法: node scripts/prepare-fuzhou-river.mjs
 */
import fs from 'node:fs'
import { multiLineString, featureCollection } from '@turf/helpers'
import { union } from '@turf/union'

const SRC = 'public/fzwater.geojson'
const OUT_DIR = 'public/river'

// ---------- 高程 / 宽度基准 ----------
const LNG_MOUTH = 119.69
const LNG_SOURCE = 118.15
const HEIGHT_MOUTH = 4
const HEIGHT_SOURCE = 70
const HALF_WIDTH_MOUTH = 1000
const HALF_WIDTH_SOURCE = 200

// ---------- 生成参数 ----------
const STEP_M = 200
const MAX_SIDE_POINTS = 520 // 单侧点数上限，环点约为它的 2 倍
const MIN_CHAIN_KM = 4
const EXTEND_M = 450 // 首尾延长，把封口边埋进相邻段
const GRWL_PATH = 'public/river/grwl_widths.json'
const STATION = { lng: 119.3905, lat: 25.986 }

// ---------- 水系配置 ----------
const SYSTEMS = [
  {
    name: '闽江水系',
    members: ['闽江', '乌龙江'],
    sources: [{ path: SRC, bbox: { west: 117.5, south: 25.0, east: 120.5, north: 27.5 } }],
    maxChains: 3,
    unionGroups: true, // 多段用几何并集焊成一个面，内部不留边界
    height: 'byLng',
    widthScale: 1.12,
    // 运行时会用本地 DEM 横断面寻找两岸；这里是防止无效地形把宽度拉到极端的安全范围。
    terrainWidth: { minHalfWidth: 35, maxHalfWidth: 1400, bankRise: 2.5 },
  },
  {
    name: '白龙江',
    members: ['白龙江'],
    sources: [
      { path: 'public/river/bailongjiang.geojson', bbox: { west: 118.5, south: 25.5, east: 120.0, north: 26.5 } },
    ],
    maxChains: 1,
    height: 25,
    endRamp: { meters: 600, from: 5.28 }, // 末端降到江面（+5cm 防共面闪烁）
    useGrwl: false, // 这条内河不在 GRWL 里，借用大江宽度会失真
    taperEnds: false,
    widthScale: 0.45,
    terrainWidth: { minHalfWidth: 10, maxHalfWidth: 180, bankRise: 1.5 },
  },
  { name: '黑龙江', members: ['黑龙江'], maxChains: 4, height: 0, widthScale: 0.6, src: 'public/hlj/' },
]

const dropped = {}

/* ==================================================================
 * 数据读取
 * ================================================================== */
function loadSource(fileOrDir) {
  const paths = Array.isArray(fileOrDir) ? fileOrDir : [fileOrDir]
  const files = []
  for (const p of paths) {
    if (!fs.existsSync(p)) continue
    if (fs.statSync(p).isDirectory()) {
      for (const name of fs.readdirSync(p)) {
        if (name.toLowerCase().endsWith('.geojson')) files.push(`${p.replace(/\\$/, '')}/${name}`)
      }
    } else {
      files.push(p)
    }
  }
  if (!files.length) return null

  const features = []
  for (const f of files) {
    try {
      const json = JSON.parse(fs.readFileSync(f, 'utf8'))
      const list = json.type === 'FeatureCollection' ? json.features : [json]
      for (const ft of list ?? []) if (ft?.geometry) features.push(ft)
    } catch (error) {
      console.warn(`[忽略] ${f} 解析失败: ${error.message}`)
    }
  }
  return features.length ? { type: 'FeatureCollection', features, _files: files.length } : null
}

function loadSources(list) {
  const features = []
  let files = 0
  for (const item of list) {
    const src = loadSource(item.path)
    if (!src) continue
    files += src._files ?? 1
    const b = item.bbox
    for (const f of src.features) {
      if (!b) {
        features.push(f)
        continue
      }
      const coords = f.geometry?.coordinates
      const inside = Array.isArray(coords)
        ? coords.some((c) => c[0] >= b.west && c[0] <= b.east && c[1] >= b.south && c[1] <= b.north)
        : false
      if (inside) features.push(f)
    }
  }
  return features.length ? { type: 'FeatureCollection', features, _files: files } : null
}

/* ==================================================================
 * GRWL 实测河宽
 * ================================================================== */
let GRWL = null
if (fs.existsSync(GRWL_PATH)) {
  try {
    GRWL = JSON.parse(fs.readFileSync(GRWL_PATH, 'utf8')).features ?? null
    if (GRWL) console.log(`GRWL: 载入 ${GRWL.length} 段实测河宽`)
  } catch (error) {
    console.warn(`GRWL 读取失败，退回插值宽度: ${error.message}`)
  }
}

/**
 * 每个中心线点匹配一段 GRWL 宽度。
 * 用「点到折线」的距离（GRWL 顶点稀疏），且相近距离内取**最宽**的那段 ——
 * 主河与支流常并行几百米，取最近的会把 1km 的闽江认成 190m 的支流。
 */
function grwlWidthsAlong(coords) {
  if (!GRWL || !GRWL.length) return null

  const lat0 = coords.reduce((a, p) => a + p[1], 0) / coords.length
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const my = 110540

  const segDist = (px, py, a, b) => {
    const ax = (a[0] - px) * mx
    const ay = (a[1] - py) * my
    const bx = (b[0] - px) * mx
    const by = (b[1] - py) * my
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    const t = len2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)) : 0
    return Math.hypot(ax + dx * t, ay + dy * t)
  }

  const out = coords.map(([lng, lat]) => {
    let nearest = Infinity
    let nearestWidth = null
    let wide = null

    for (const seg of GRWL) {
      const pts = seg.points
      if (!pts || pts.length < 2) continue
      let d = Infinity
      for (let i = 1; i < pts.length; i++) {
        const dd = segDist(lng, lat, pts[i - 1], pts[i])
        if (dd < d) d = dd
      }
      if (d < nearest) {
        nearest = d
        nearestWidth = seg.width
      }
      if (d <= 800 && seg.width > (wide ?? 0)) wide = seg.width
    }

    if (wide != null) return wide
    return nearest <= 2000 ? nearestWidth : null
  })

  if (out.every((v) => v == null)) return null

  for (let i = 0; i < out.length; i++) {
    if (out[i] != null) continue
    const prev = out.slice(0, i).reverse().find((v) => v != null)
    const next = out.slice(i + 1).find((v) => v != null)
    out[i] = prev ?? next ?? null
  }

  const win = 8
  return out.map((_, i) => {
    let sum = 0
    let n = 0
    for (let k = Math.max(0, i - win); k <= Math.min(out.length - 1, i + win); k++) {
      if (out[k] != null) {
        sum += out[k]
        n++
      }
    }
    return n ? sum / n : null
  })
}

/* ==================================================================
 * 几何工具
 * ================================================================== */
const samePoint = (a, b, eps = 1e-7) => Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps

function chainSegments(segments) {
  const pool = segments.map((c) => c.slice())
  const chains = []
  while (pool.length) {
    let chain = pool.shift()
    let extended = true
    while (extended) {
      extended = false
      for (let i = 0; i < pool.length; i++) {
        const seg = pool[i]
        const head = chain[0]
        const tail = chain[chain.length - 1]
        if (samePoint(tail, seg[0])) chain = chain.concat(seg.slice(1))
        else if (samePoint(tail, seg[seg.length - 1])) chain = chain.concat(seg.slice(0, -1).reverse())
        else if (samePoint(head, seg[seg.length - 1])) chain = seg.slice(0, -1).concat(chain)
        else if (samePoint(head, seg[0])) chain = seg.slice(1).reverse().concat(chain)
        else continue
        pool.splice(i, 1)
        extended = true
        break
      }
    }
    chains.push(chain)
  }
  return chains
}

function chaikin(coords, iterations = 3) {
  let pts = coords
  for (let it = 0; it < iterations; it++) {
    if (pts.length < 3) break
    const out = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i]
      const q = pts[i + 1]
      out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25])
      out.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75])
    }
    out.push(pts[pts.length - 1])
    pts = out
  }
  return pts
}

function thin(coords, minDist = 150) {
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const my = 110540
  const out = [coords[0]]
  let last = coords[0]
  for (let i = 1; i < coords.length - 1; i++) {
    const dx = (coords[i][0] - last[0]) * mx
    const dy = (coords[i][1] - last[1]) * my
    if (Math.hypot(dx, dy) >= minDist) {
      out.push(coords[i])
      last = coords[i]
    }
  }
  out.push(coords[coords.length - 1])
  return out
}

function lengthMetersOf(coords) {
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  let sum = 0
  for (let i = 1; i < coords.length; i++) {
    sum += Math.hypot((coords[i][0] - coords[i - 1][0]) * mx, (coords[i][1] - coords[i - 1][1]) * 110540)
  }
  return sum
}

function densify(coords) {
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const my = 110540
  const step = Math.max(STEP_M, lengthMetersOf(coords) / MAX_SIDE_POINTS)

  const out = [coords[0]]
  for (let i = 1; i < coords.length; i++) {
    const [x1, y1] = coords[i - 1]
    const [x2, y2] = coords[i]
    const n = Math.max(1, Math.ceil(Math.hypot((x2 - x1) * mx, (y2 - y1) * my) / step))
    for (let k = 1; k <= n; k++) {
      const t = k / n
      out.push([Number((x1 + (x2 - x1) * t).toFixed(6)), Number((y1 + (y2 - y1) * t).toFixed(6))])
    }
  }
  return out
}

function extendEnds(coords, meters) {
  // 0 或负数直接返回：否则首尾会插重复点，法线变零向量，端头塌成尖刺
  if (meters <= 0) return coords
  if (coords.length < 2) return coords
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const my = 110540
  const toXY = ([lng, lat]) => [lng * mx, lat * my]
  const toLL = ([x, y]) => [Number((x / mx).toFixed(6)), Number((y / my).toFixed(6))]

  const pts = coords.map(toXY)
  const [ax, ay] = pts[0]
  const [bx, by] = pts[1]
  const l1 = Math.hypot(bx - ax, by - ay) || 1
  const start = [ax - ((bx - ax) / l1) * meters, ay - ((by - ay) / l1) * meters]

  const [cx, cy] = pts[pts.length - 2]
  const [dx, dy] = pts[pts.length - 1]
  const l2 = Math.hypot(dx - cx, dy - cy) || 1
  const end = [dx + ((dx - cx) / l2) * meters, dy + ((dy - cy) / l2) * meters]

  return [toLL(start), ...coords, toLL(end)]
}

function mergeChains(chains, maxBridgeM = 8000) {
  const R = 6371000
  const rad = Math.PI / 180
  const d = (a, b) => {
    const dy = (b[1] - a[1]) * rad
    const dx = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad)
    return Math.hypot(dx, dy) * R
  }

  const pool = chains.map((c) => c.slice())
  const groups = []
  while (pool.length) {
    let cur = pool.shift()
    let extended = true
    while (extended) {
      extended = false
      const tail = cur[cur.length - 1]
      let bi = -1
      let bd = Infinity
      let rev = false
      pool.forEach((c, i) => {
        const d1 = d(tail, c[0])
        if (d1 < bd) {
          bd = d1
          bi = i
          rev = false
        }
        const d2 = d(tail, c[c.length - 1])
        if (d2 < bd) {
          bd = d2
          bi = i
          rev = true
        }
      })
      if (bi >= 0 && bd <= maxBridgeM) {
        const seg = rev ? pool[bi].slice().reverse() : pool[bi]
        cur = cur.concat(seg)
        pool.splice(bi, 1)
        extended = true
      }
    }
    groups.push(cur)
  }
  return groups
}

/** 沿中心线做变宽度带状多边形，逐顶点写 z */
function ribbon(coords, widthScale, halfWidthAt, zAt, widthFactor) {
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length
  const mx = 111320 * Math.cos((lat0 * Math.PI) / 180)
  const my = 110540
  const pts = coords.map(([lng, lat]) => [lng * mx, lat * my])

  const cum = [0]
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  }
  const total = cum[cum.length - 1] || 1

  const left = []
  const right = []
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(pts.length - 1, i + 1)]
    let tx = next[0] - prev[0]
    let ty = next[1] - prev[1]
    const len = Math.hypot(tx, ty) || 1
    tx /= len
    ty /= len
    const nx = -ty
    const ny = tx

    // 转角限宽：急弯处收窄，避免内侧折叠自交
    const [px, py] = pts[Math.max(0, i - 1)]
    const [qx, qy] = pts[Math.min(pts.length - 1, i + 1)]
    let ax = pts[i][0] - px
    let ay = pts[i][1] - py
    let bx = qx - pts[i][0]
    let by = qy - pts[i][1]
    const la = Math.hypot(ax, ay) || 1
    const lb = Math.hypot(bx, by) || 1
    ax /= la
    ay /= la
    bx /= lb
    by /= lb
    const cosTurn = Math.max(-1, Math.min(1, ax * bx + ay * by))
    const bend = Math.sqrt(Math.max(0, (1 - cosTurn) / 2))
    const miterScale = Math.min(1, Math.max(0.5, bend * 2.2))

    const endsFactor = widthFactor ? widthFactor(cum[i] / total) : 1
    const halfW = halfWidthAt(cum[i] / total, coords[i][0], i) * widthScale * miterScale * endsFactor

    left.push([pts[i][0] + nx * halfW, pts[i][1] + ny * halfW, i])
    right.push([pts[i][0] - nx * halfW, pts[i][1] - ny * halfW, i])
  }

  const ringXY = left.concat(right.reverse())
  ringXY.push(ringXY[0])

  return {
    ring: ringXY.map(([x, y, vi]) => {
      const lng = Number((x / mx).toFixed(6))
      const lat = Number((y / my).toFixed(6))
      return [lng, lat, Number(zAt(vi ?? 0, cum[Math.min(vi ?? 0, cum.length - 1)]).toFixed(2))]
    }),
    lengthMeters: total,
  }
}

/* ==================================================================
 * 主流程
 * ================================================================== */
fs.mkdirSync(OUT_DIR, { recursive: true })
const reaches = []

for (const system of SYSTEMS) {
  const source = system.sources ? loadSources(system.sources) : loadSource(system.src ?? SRC)
  if (!source) {
    console.warn(`[跳过] ${system.name}: 缺少数据源`)
    continue
  }

  const inBox = (coord) => {
    const b = system.bbox
    if (!b) return true
    return coord[0] >= b.west && coord[0] <= b.east && coord[1] >= b.south && coord[1] <= b.north
  }

  const lines = []
  for (const f of source.features) {
    if (system.members && !system.members.includes(f.properties?.name)) continue
    const coords = f.geometry?.coordinates
    if (!Array.isArray(coords) || coords.length < 2) continue
    if (system.bbox && !coords.some(inBox)) continue
    lines.push(coords)
  }
  if (!lines.length) {
    console.warn(`[跳过] ${system.name}: 数据里没有`)
    continue
  }

  const chains = chainSegments(lines).sort((a, b) => b.length - a.length)
  const picked = chains.slice(0, system.maxChains)
  if (chains.length > picked.length) dropped[`${system.name}分汊/短链`] = chains.length - picked.length

  // union 模式下各链独立成面再并集；否则先串成连续组
  const groups = system.unionGroups
    ? picked.map((c) => thin(c))
    : mergeChains(picked.map((c) => thin(c)))

  // 被更长的组包住的重复支汊丢掉
  const bboxOf = (g) => {
    const lngs = g.map((p) => p[0])
    const lats = g.map((p) => p[1])
    return {
      west: Math.min(...lngs),
      east: Math.max(...lngs),
      south: Math.min(...lats),
      north: Math.max(...lats),
    }
  }
  const inside = (p, b) => p[0] >= b.west && p[0] <= b.east && p[1] >= b.south && p[1] <= b.north
  const keep = []
  for (const g of [...groups].sort((a, b) => b.length - a.length)) {
    const covered = keep.some((k) => {
      const b = bboxOf(k)
      return g.filter((p) => inside(p, b)).length / g.length > 0.6
    })
    if (covered) {
      dropped[`${system.name}重复支汊`] = (dropped[`${system.name}重复支汊`] || 0) + 1
      continue
    }
    keep.push(g)
  }

  const widthScale = system.widthScale ?? 1
  const baseHalfWidth = (lng) => {
    const tp = Math.min(1, Math.max(0, (lng - LNG_SOURCE) / (LNG_MOUTH - LNG_SOURCE)))
    return HALF_WIDTH_SOURCE + (HALF_WIDTH_MOUTH - HALF_WIDTH_SOURCE) * Math.pow(tp, 0.6)
  }
  const sysHeightAt = (lng) => {
    if (typeof system.height === 'number') return system.height
    if (system.height && Array.isArray(system.height.lng)) {
      const [l0, l1] = system.height.lng
      const [h0, h1] = system.height.h
      const t = Math.min(1, Math.max(0, (lng - l0) / (l1 - l0)))
      return h0 + (h1 - h0) * t
    }
    const tp = Math.min(1, Math.max(0, (lng - LNG_SOURCE) / (LNG_MOUTH - LNG_SOURCE)))
    return HEIGHT_MOUTH + (HEIGHT_SOURCE - HEIGHT_MOUTH) * Math.pow(1 - tp, 2.2)
  }

  const parts = []

  for (const group of keep) {
    const smooth = densify(thin(chaikin(group, 3), Math.max(STEP_M, lengthMetersOf(group) / MAX_SIDE_POINTS)))
    if (smooth.length < 3) continue

    const extended = extendEnds(smooth, EXTEND_M)
    const totalLen = lengthMetersOf(extended)
    const cumAt = []
    let acc = 0
    cumAt.push(0)
    for (let i = 1; i < extended.length; i++) {
      acc += Math.hypot(
        (extended[i][0] - extended[i - 1][0]) * 111320 * Math.cos((extended[i][1] * Math.PI) / 180),
        (extended[i][1] - extended[i - 1][1]) * 110540,
      )
      cumAt.push(acc)
    }

    const zAt = (i, cum) => {
      const lng = extended[Math.min(Math.max(i, 0), extended.length - 1)][0]
      const h = sysHeightAt(lng)
      const ramp = system.endRamp
      if (!ramp) return h
      const m = ramp.meters
      if (cum < m) return ramp.from + (h - ramp.from) * (cum / m)
      if (totalLen - cum < m) return ramp.from + (h - ramp.from) * ((totalLen - cum) / m)
      return h
    }

    const measured = system.useGrwl === false ? null : grwlWidthsAlong(extended)
    const useMeasured = !!measured
    const localScale = useMeasured ? 1 : widthScale

    const endTaper =
      system.endRamp && system.taperEnds !== false
        ? (u) => {
            const m = system.endRamp.meters
            const done = u * totalLen
            return Math.min(1, done / m, (totalLen - done) / m)
          }
        : undefined

    const { ring, lengthMeters } = ribbon(
      extended,
      localScale,
      (_u, lng, idx) => {
        if (useMeasured && measured[idx] != null) return measured[idx] / 2
        return baseHalfWidth(lng)
      },
      zAt,
      endTaper,
    )

    const km = lengthMeters / 1000
    if (km < MIN_CHAIN_KM) {
      dropped[`${system.name}碎段`] = (dropped[`${system.name}碎段`] || 0) + 1
      continue
    }

    let focus = smooth[0]
    let bestD = Infinity
    for (const pt of smooth) {
      const d = Math.hypot(
        (pt[0] - STATION.lng) * 111320 * Math.cos((STATION.lat * Math.PI) / 180),
        (pt[1] - STATION.lat) * 110540,
      )
      if (d < bestD) {
        bestD = d
        focus = pt
      }
    }

    parts.push({ smooth, extended, ring, km, focus, midLng: smooth[Math.floor(smooth.length / 2)][0] })
  }

  if (!parts.length) continue

  // ===== 并集：多段焊成一个面，内部没有边界 =====
  if (system.unionGroups && parts.length > 1) {
    const feats = parts.map((p) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [p.ring.map((c) => [c[0], c[1]])] },
    }))
    let merged = null
    try {
      merged = union(featureCollection(feats))
    } catch (error) {
      console.warn(`[${system.name}] union 失败，退回分段: ${error.message}`)
    }

    if (merged) {
      const polys = merged.geometry.type === 'Polygon' ? [merged.geometry.coordinates] : merged.geometry.coordinates
      const areaOf = (r) => {
        let a = 0
        for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
        return Math.abs(a / 2)
      }
      polys.sort((a, b) => areaOf(b[0]) - areaOf(a[0]))
      const rings = polys[0].map((ring) =>
        ring.map(([lng, lat]) => [lng, lat, Number(sysHeightAt(lng).toFixed(2))]),
      )
      const outer = rings[0]
      const lngs = outer.map((p) => p[0])
      const lats = outer.map((p) => p[1])
      const focus = parts[0].focus
      reaches.push({
        river: system.name,
        focus: [focus[0], focus[1]],
        center: [outer[Math.floor(outer.length / 2)][0], outer[Math.floor(outer.length / 2)][1]],
        // 保留各条支汊的 MultiLine 拓扑，不能 flatMap 后用直线把不相邻河段桥接起来。
        rawChain: parts.map((p) => p.smooth),
        ring: outer,
        rings,
        km: parts.reduce((a, p) => a + p.km, 0),
        height: Number(sysHeightAt(focus[0]).toFixed(1)),
        midLng: focus[0],
        shorePx: 2,
        terrainWidth: system.terrainWidth,
        bbox: {
          west: Math.min(...lngs),
          east: Math.max(...lngs),
          south: Math.min(...lats),
          north: Math.max(...lats),
        },
      })
      console.log(`${system.name}: union 合并 ${parts.length} 段 → 1 块（${outer.length} 环点）`)
      continue
    }
  }

  for (const p of parts) {
    const lngs = p.ring.map((c) => c[0])
    const lats = p.ring.map((c) => c[1])
    reaches.push({
      river: system.name,
      focus: [p.focus[0], p.focus[1]],
      center: [p.smooth[Math.floor(p.smooth.length / 2)][0], p.smooth[Math.floor(p.smooth.length / 2)][1]],
      rawChain: p.extended,
      ring: p.ring,
      km: p.km,
      height: Number(sysHeightAt(p.midLng).toFixed(1)),
      midLng: p.midLng,
      shorePx: 2,
      terrainWidth: system.terrainWidth,
      bbox: {
        west: Math.min(...lngs),
        east: Math.max(...lngs),
        south: Math.min(...lats),
        north: Math.max(...lats),
      },
    })
  }
}

/* ==================================================================
 * 输出
 * ================================================================== */
const manifest = []
reaches.forEach((r, i) => {
  const chainLines = Array.isArray(r.rawChain?.[0]?.[0]) ? r.rawChain : [r.rawChain].filter((x) => x?.length)
  fs.writeFileSync(
    `${OUT_DIR}/reach_${i}_centerline.geojson`,
    JSON.stringify(multiLineString(chainLines, { source: `OSM ${r.river}` })),
  )
  fs.writeFileSync(
    `${OUT_DIR}/reach_${i}_water.geojson`,
    JSON.stringify({
      type: 'Feature',
      properties: { source: `OSM ${r.river}`, lengthKm: Number(r.km.toFixed(1)), height: r.height },
      geometry: { type: 'Polygon', coordinates: r.rings ?? [r.ring] },
    }),
  )
  manifest.push({
    id: i,
    river: r.river,
    name: `${r.river}-${i + 1}`,
    centerline: `reach_${i}_centerline.geojson`,
    water: `reach_${i}_water.geojson`,
    height: r.height,
    center: r.center,
    focus: r.focus,
    shorePx: r.shorePx,
    terrainWidth: r.terrainWidth,
    lengthKm: Number(r.km.toFixed(1)),
    bbox: r.bbox,
    points: r.ring.length,
  })
})

fs.writeFileSync(`${OUT_DIR}/mj_reaches.json`, JSON.stringify(manifest, null, 2))

console.log('河段数:', manifest.length)
for (const m of manifest) {
  console.log(
    `  ${m.name}: ${m.lengthKm}km, 水位 ${m.height}m, ${m.points} 环点, ${m.bbox.west.toFixed(2)}~${m.bbox.east.toFixed(2)}E`,
  )
}
console.log('丢弃:', Object.entries(dropped).map(([k, v]) => `${k}×${v}`).join(', ') || '无')
