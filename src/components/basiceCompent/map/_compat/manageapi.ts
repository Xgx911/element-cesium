/**
 * 源项目 @/api/manageapi 的占位实现（人员/巡逻 GPS）。
 * 无后端时返回空列表，调用方需要自行判空。
 */
const emptyResult = () => {
  console.warn('[compat] 人员/巡逻接口未接入，返回空数据')
  return { code: 0, data: [], rows: [], total: 0 }
}

export const getuserGpslist = async (_options?: any): Promise<any> => emptyResult()
export const getpatrolperson = async (_options?: any): Promise<any> => emptyResult()
