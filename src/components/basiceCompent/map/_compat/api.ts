/**
 * 源项目业务接口的占位实现。
 *
 * 这些接口指向原系统的后端（设备点位、周界信息等），本项目没有对应服务，
 * 统一返回空数据，避免页面初始化时因 404 白屏。
 *
 * 接真实后端时：把这里的实现换成项目自己的 @/api 方法，或直接改回源路径。
 */
const emptyResult = () => {
  console.warn('[compat] 业务接口未接入，返回空数据')
  return { code: 0, data: [], rows: [], total: 0 }
}

export const getDataByData = async (_options?: any): Promise<any> => emptyResult()
export const queryDevicePointList = async (_options?: any): Promise<any> => emptyResult()
export const queryZhouJieInfoList = async (_options?: any): Promise<any> => emptyResult()
