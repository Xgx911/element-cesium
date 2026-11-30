<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from "vue";
import { setRiverGuiHost, isRiverGuiOpen } from "./riverWater";

/**
 * lil-gui 的挂载点。
 * 单独做成组件，是为了拿到"内容真正被渲染出来"的时机 ——
 * el-collapse-item 的内容是懒渲染的，父组件 onMounted 时 ref 还是 null，
 * 在这里 onMounted 才能保证 DOM 已存在。
 */
const host = ref<HTMLElement | null>(null);
const ready = ref(false);
const tip = ref("水面加载中…");
let timer = 0;

onMounted(() => {
  setRiverGuiHost(host.value);

  // 轮询等待面板挂上来（水面烘焙要几秒），顺便把创建错误带出来，
  // 否则只有一句"加载中"，出错了也看不出来
  timer = window.setInterval(() => {
    if (isRiverGuiOpen()) {
      ready.value = true;
      window.clearInterval(timer);
      return;
    }
    const guiErr = (window as any).__riverGuiError;
    if (guiErr) {
      tip.value = `控制面板创建失败：${guiErr?.message ?? guiErr}`;
      return;
    }
    const err = (window as any).__riverError;
    if (err) {
      tip.value = `水面创建失败：${err?.message ?? err}`;
    }
  }, 400);

  window.setTimeout(() => window.clearInterval(timer), 30000);
});

onBeforeUnmount(() => {
  window.clearInterval(timer);
  setRiverGuiHost(null);
});
</script>

<template>
  <div class="river-gui-wrap">
    <div ref="host" class="river-gui-host"></div>
    <p v-if="!ready" class="river-gui-tip">{{ tip }}</p>
  </div>
</template>

<style scoped>
.river-gui-host {
  width: 100%;
  min-height: 40px;
}

.river-gui-host :deep(.lil-gui) {
  width: 100%;
  --background-color: transparent;
  --widget-color: #1e2a42;
  --hover-color: #26344f;
  --focus-color: #2c3d5c;
  --number-color: #8ab4ff;
  --string-color: #7ee0a8;
  font-size: 11px;
  border-radius: 0;
}

/* 折叠面板已经提供了标题，隐藏 lil-gui 自带的标题栏 */
.river-gui-host :deep(.lil-gui > .title) {
  display: none;
}

.river-gui-host :deep(.lil-gui .children) {
  border-left: none;
}

.river-gui-host :deep(.lil-gui .controller) {
  padding: 0 2px;
}

.river-gui-host :deep(.lil-gui .controller .name) {
  color: #9fb0cc;
}

.river-gui-host :deep(.lil-gui .controller:hover) {
  background: rgba(80, 140, 255, 0.12);
}

.river-gui-tip {
  margin: 6px 0 0;
  font-size: 11px;
  color: #9fb0cc;
  line-height: 1.5;
  word-break: break-all;
}
</style>
