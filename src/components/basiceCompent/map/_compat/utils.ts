/**
 * 源项目 @/libs/utils 的兼容实现。
 *
 * 说明：源项目里 require / require2 / requirePath / getImgUrlByType / getUgerading
 * 都依赖它自己的 src/assets/images 图片库，这些图片没有一起搬过来，这里统一返回
 * 1x1 透明 PNG，保证 Cesium 的 billboard / label 不会因为空 URL 抛错。
 * 需要真实图标时，把对应函数改成 import 具体图片即可。
 */
import { throttle as lodashThrottle, debounce as lodashDebounce } from 'lodash-es'

export const throttle = lodashThrottle
export const debounce = lodashDebounce

/** 1x1 透明 PNG，占位用 */
const EMPTY_IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

function readCookie(key: string): string {
  if (typeof document === 'undefined') return ''
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${key}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : ''
}

export const getCookiesValueByKey = (key: string): string => readCookie(key)

export const clearCookie = (): void => {
  if (typeof document === 'undefined') return
  document.cookie.split(';').forEach((item) => {
    const name = item.split('=')[0].trim()
    if (!name) return
    document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`
  })
  try {
    sessionStorage.clear()
  } catch {
    /* 忽略隐私模式下的异常 */
  }
}

export const setTagNavListInLocalstorage = (list: unknown): void => {
  try {
    localStorage.setItem('aitotagNaveList', JSON.stringify(list))
  } catch {
    /* 忽略配额异常 */
  }
}

/** 占位图：源项目的图片资源未随代码迁移 */
export const require = (_imgPath: string): string => EMPTY_IMAGE
export const require2 = (_imgPath: string): string => EMPTY_IMAGE
export const requirePath = (_imgPath: string): string => EMPTY_IMAGE
export const getImgUrlByType = (_idType: unknown): string => EMPTY_IMAGE
export const getUgerading = (_type1: unknown, _status: unknown): string => EMPTY_IMAGE

/**
 * 源项目用它加载高德 JSAPI。本项目未安装/初始化高德，返回全局 AMap（若页面已自行引入），
 * 否则返回 null，由调用方处理。
 */
export const MapLoader = (): Promise<any> => {
  const amap = (globalThis as any).AMap
  if (!amap) {
    console.warn('[compat] MapLoader: 未检测到全局 AMap，高德相关功能不可用')
  }
  return Promise.resolve(amap ?? null)
}
