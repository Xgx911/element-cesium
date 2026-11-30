
import * as Cesium from 'cesium'

export type CesiumClickType =
  | 'device'
  | 'gate'
  | 'zhoujie'
  | 'emergency'
  | 'bubble'

export interface CesiumClickPayload {
  type: CesiumClickType
  id?: string
  data?: any
  picked?: any
  event?: Cesium.ScreenSpaceEventHandler.PositionedEvent
}

type ClickListener = (payload: CesiumClickPayload) => void

const listeners = new Set<ClickListener>()

// 各个页面触发同一个公共事件
export const emitCesiumClick = (payload: CesiumClickPayload) => {
  listeners.forEach((listener) => {
    listener(payload)
  })
}

// 统一接收事件，返回取消监听的方法
export const onCesiumClick = (listener: ClickListener) => {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}
