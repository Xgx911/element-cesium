/**
 * 源项目 @/libs/http/axios 的兼容实现。
 * 返回一个普通 axios 实例，baseURL 取自 globelvar（可用 VITE_API_BASE_PATH 覆盖）。
 */
import axios from 'axios'
import globelvar from './globelvar'

export const request = axios.create({
  baseURL: globelvar.baseURL,
  timeout: 15000
})

export default request
