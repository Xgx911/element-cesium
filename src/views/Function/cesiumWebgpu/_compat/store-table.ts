/**
 * 源项目 @/store/table 的兼容实现。
 * 地图模块只读取 patrolTime（巡逻时间范围），这里给一个同形状的空状态。
 */
const useTableCounter = () => ({
  $state: {
    patrolTime: {} as Record<string, any>
  }
})

export default useTableCounter
