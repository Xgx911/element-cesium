/**
 * 生成 docs/河道水面数据清单.md
 * 从 public/river/mj_reaches.json 读实际数据，避免手写数字对不上。
 */
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const RIVER_DIR = path.join(ROOT, 'public', 'river')
const MANIFEST = path.join(RIVER_DIR, 'mj_reaches.json')

const reaches = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
const kb = (file) => {
  try {
    return (fs.statSync(path.join(RIVER_DIR, file)).size / 1024).toFixed(1) + ' KB'
  } catch {
    return '缺失'
  }
}

const now = new Date()
const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

const grouped = {}
for (const r of reaches) (grouped[r.river] ||= []).push(r)

const summary = Object.entries(grouped)
  .map(([k, v]) => `${k} ${v.length}`)
  .join(' / ')
const totalKm = reaches.reduce((s, r) => s + r.lengthKm, 0).toFixed(1)

const L = []
L.push('# 河道水面数据文件清单', '')
L.push('| 项 | 值 |', '|---|---|')
L.push(`| 生成时间 | ${stamp} |`)
L.push(`| 河段总数 | ${reaches.length} 段（${summary}） |`)
L.push(`| 总长度 | ${totalKm} km |`)
L.push('| 数据目录 | `public/river/` |')
L.push('| 浏览器路径 | `/river/reach_N_water.geojson`（public 映射站点根） |')
L.push('| 生成脚本 | `node scripts/prepare-fuzhou-river.mjs` |')
L.push('| 原始数据 | `public/fzwater.geojson`（OSM 导出） |', '')

L.push('## 一、段清单', '')
L.push('| 序号 | 河段 | 河流 | 长度 | 水位 | 经度范围 | 纬度范围 | 水面文件 | 中心线文件 |')
L.push('|---|---|---|---|---|---|---|---|---|')
for (const r of reaches) {
  L.push(
    `| ${r.id} | ${r.name} | ${r.river} | ${r.lengthKm} km | ${r.height} m | ${r.bbox.west.toFixed(3)}~${r.bbox.east.toFixed(3)} | ${r.bbox.south.toFixed(3)}~${r.bbox.north.toFixed(3)} | ${r.water} | ${r.centerline} |`,
  )
}
L.push('')

L.push('## 二、文件明细（含体积）', '')
for (const [river, list] of Object.entries(grouped)) {
  L.push(`### ${river}（${list.length} 段）`, '')
  L.push('| 河段 | 文件 | 体积 |', '|---|---|---|')
  for (const r of list) {
    L.push(`| ${r.name} | ${r.water} | ${kb(r.water)} |`)
    L.push(`| ${r.name} | ${r.centerline} | ${kb(r.centerline)} |`)
  }
  L.push('')
}
L.push(`| 清单 | mj_reaches.json | ${kb('mj_reaches.json')} |`, '')

L.push('## 三、完整绝对路径', '')
L.push('```text')
L.push(path.join(RIVER_DIR, 'mj_reaches.json'))
for (const r of reaches) {
  L.push(path.join(RIVER_DIR, r.water))
  L.push(path.join(RIVER_DIR, r.centerline))
}
L.push('```', '')

L.push('## 四、文件用途', '')
L.push(
  '- **mj_reaches.json**：段清单。前端只读这个文件，按其中 `water` / `centerline` 字段去找数据，不硬编码文件名；加段、改文件名都不用动代码。',
)
L.push('- **reach_N_water.geojson**：单个 Polygon，水面范围（按河宽生成，无内环）。')
L.push('- **reach_N_centerline.geojson**：MultiLineString，河道中心线，决定水流方向。', '')

L.push('## 五、在 Cesium 中执行', '')
L.push('页面加载后自动执行，链路如下：', '')
L.push('```')
L.push('cesium.vue mapInit')
L.push('  └─ showRiverWater(viewer)                      // riverWater.ts')
L.push('       ├─ fetch /river/mj_reaches.json           // 读清单')
L.push('       ├─ 逐段 fetch water + centerline')
L.push('       ├─ new RiverWater(viewer, positions, centerline, height, params)')
L.push('       │    ├─ 烘焙 flowmap + SDF（canvas 纹理）')
L.push('       │    └─ Primitive + 自定义 GLSL Appearance 渲染')
L.push('       ├─ openRiverGui()                          // 挂到右侧折叠面板')
L.push('       └─ flyToRiver(\'闽江\')                      // 飞到河段中点 180m')
L.push('```', '')
L.push('手动控制（浏览器控制台）：', '')
L.push('```js')
L.push('__fuzhouWater.flyToRiver()          // 飞闽江（180m 高）')
L.push('__fuzhouWater.hideRiver()           // 移除全部河段')
L.push('__fuzhouWater.showRiver()           // 重新创建（读最新清单）')
L.push('```', '')
L.push('> 前提：`cesium.vue` 里 `CESIUM_RENDERER` 必须是 `\'webgl\'` 或 `\'webgpu-compat\'`。')
L.push('> 河道用的是自定义 GLSL Appearance，`webgpu` 后端不解析，会创建成功但无画面。', '')

L.push('## 六、关键参数', '')
L.push('| 参数 | 值 | 说明 |', '|---|---|---|')
L.push('| 河宽（闽江） | 260~1500 m | 上游半宽 130、入海口半宽 750，按里程插值 |')
L.push('| 河宽（白龙江） | 闽江 × 0.35 | 上游实际只有几十米宽 |')
L.push('| 水位（闽江） | 4~70 m | 按经度插值，入海口 4m、最上游 70m |')
L.push('| 水位（乌龙江） | 7 m 固定 | 河口段水位稳定 |')
L.push('| 水位（白龙江） | 0 m | 无 DEM，贴椭球面 |')
L.push('| 中心线加密 | 200 m | 原始 way 顶点间距约 1km，不加密水面有棱角 |')
L.push('| 拐角平滑 | Chaikin × 2 | 消除 OSM 折线硬拐角 |', '')

L.push('## 七、重新生成', '')
L.push('```bash', 'node scripts/prepare-fuzhou-river.mjs', '```', '')
L.push('脚本顶部可调（`scripts/prepare-fuzhou-river.mjs`）：', '')
L.push('```js')
L.push('const FAMILIES = [')
L.push("  { name: '闽江',   maxChains: 2, height: 'byLng' },")
L.push("  { name: '乌龙江', maxChains: 1, height: 7 },")
L.push("  { name: '白龙江', maxChains: 6, height: 0 },")
L.push("  { name: '黑龙江', maxChains: 4, height: 0, src: 'public/hlj/' },")
L.push(']')
L.push('```', '')
L.push("- `maxChains`：保留几条链（按链长排序），用来砍分汊")
L.push("- `height`：`'byLng'` 按经度插值；写数字则为固定水位")
L.push('- `src`：单文件 / 文件数组 / 目录（目录会合并其中所有 `*.geojson`）', '')

L.push('## 八、黑龙江接入', '')
L.push('1. Overpass 分段导出（避免超时），建议按纬度切：`(47.0,121.0,49.5,128.0)`、`(49.5,126.0,53.5,135.5)`')
L.push('2. 所有 `*.geojson` 放进 `public/hlj/`')
L.push('3. 重跑生成脚本，日志会打印「黑龙江: 合并了 N 个文件」，段号接着排（reach_9、reach_10…）')
L.push('4. 目录为空时打印 `[跳过] 黑龙江`，不影响其它河流', '')

const outPath = path.join(ROOT, 'docs', '河道水面数据清单.md')
fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, L.join('\n'), 'utf8')
console.log('已生成:', outPath, '(', (fs.statSync(outPath).size / 1024).toFixed(1), 'KB )')
