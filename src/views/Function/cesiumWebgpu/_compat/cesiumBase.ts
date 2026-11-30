/**
 * Cesium 的资源基准路径（Workers / Assets / Widgets / BetterSkyAssets 都靠它解析）。
 *
 * Cesium 内部用 buildModuleUrl() 拼路径，优先读 window.CESIUM_BASE_URL。
 * vite-plugin-cesium 在 dev 下并不注入这个全局，WebGPU fork 的预构建产物又拿不到
 * define 替换，于是运行时会去猜，猜错就是一片 404（云天空的 exr/bin 资源最典型）。
 *
 * 必须在任何 Cesium 资源加载前执行，所以作为 src/main.ts 的第一个 import。
 */
const base = import.meta.env.BASE_URL || '/'
const normalized = base.endsWith('/') ? base : `${base}/`

;(globalThis as any).CESIUM_BASE_URL = `${normalized}cesium/`
