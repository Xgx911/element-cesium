// Cesium 资源基准路径，必须最先执行（云天空 exr/bin、Workers 都依赖它）
import '@/views/Function/cesiumWebgpu/_compat/cesiumBase'
import 'vue/jsx'

// 引入windi css
import '@/plugins/unocss'

// 迁移过来的地图模块依赖全局 globelvar，必须在其它模块之前初始化
import '@/views/Function/cesiumWebgpu/_compat/globelvar'

// 导入全局的svg图标
import '@/plugins/svgIcon'

// 初始化多语言
import { setupI18n } from '@/plugins/vueI18n'

// 引入状态管理
import { setupStore } from '@/store'

// 全局组件
import { setupGlobCom } from '@/components'

// 引入element-plus
import { setupElementPlus } from '@/plugins/elementPlus'

// 引入全局样式
import '@/styles/index.less'

// 引入动画
import '@/plugins/animate.css'

// 路由
import { setupRouter } from './router'

// 权限
import { setupPermission } from './directives'

import { createApp } from 'vue'

import App from './App.vue'

import './permission'

import 'cesium/Build/Cesium/Widgets/widgets.css';


// 创建实例
const setupAll = async () => {
  const app = createApp(App)

  await setupI18n(app)

  setupStore(app)

  setupGlobCom(app)

  setupElementPlus(app)

  setupRouter(app)

  setupPermission(app)

  app.mount('#app')
}

setupAll()
