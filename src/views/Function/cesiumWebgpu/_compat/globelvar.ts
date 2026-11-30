/**
 * 源项目把环境配置挂在全局对象 `globelvar` 上，业务代码里直接写 `globelvar.xxx`。
 * 这里用 Vite 环境变量兜底，并写回 globalThis，保证裸标识符能解析到。
 *
 * 需要在应用启动时被 import 一次（已在 src/main.ts 引入）。
 */
const env = import.meta.env as Record<string, any>

export const globelvar = {
  /** 业务服务地址，源项目里用于拼接接口/静态资源 */
  projectUrl: env.VITE_PROJECT_URL ?? '',
  projectName: env.VITE_PROJECT_NAME ?? '',
  /** 网关地址 */
  baseURL: env.VITE_API_BASE_PATH ?? '/api',
  /** 图片资源前缀 */
  IMAGE_PATH: env.VITE_IMAGE_PATH ?? '',
  /** 是否调试模式（控制帧率显示等） */
  isDebug: import.meta.env.DEV
}

// 让业务代码里的裸 `globelvar` 可用
;(globalThis as any).globelvar = globelvar

export default globelvar
