<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import mpegtsjs from "mpegts.js";
import type { BuildingLayerVideoPopupState } from "./useBuildingLayerVideoPopup";

const props = defineProps<{
  state: BuildingLayerVideoPopupState;
}>();

defineEmits<{
  (event: "close"): void;
  (event: "popup-enter"): void;
  (event: "popup-leave"): void;
}>();

let videoPlayer: any = null;
const videoElementRef = ref<HTMLVideoElement | null>(null);

const clearPlayer = () => {
  // 切换视频、关闭弹窗、组件卸载时都要释放 mpegts 和原生 video 资源。
  if (videoPlayer) {
    try {
      videoPlayer.pause();
      videoPlayer.unload();
      videoPlayer.detachMediaElement();
      videoPlayer.destroy();
    } catch (error) {
      console.error("Failed to destroy building layer video player", error);
    }
    videoPlayer = null;
  }

  const videoElement = videoElementRef.value;
  if (videoElement) {
    videoElement.pause();
    videoElement.removeAttribute("src");
    videoElement.load();
  }
};

const initPlayer = async () => {
  await nextTick();

  const videoUrl = props.state.videoUrl;
  const videoElement = videoElementRef.value;
  clearPlayer();
  if (!videoElement || !videoUrl) return;

  videoElement.muted = true;
  videoElement.autoplay = true;
  videoElement.playsInline = true;

  // flv 或 ws/wss 实时流交给 mpegts.js；普通 mp4 直接用原生 video src 播放。
  if (/\.flv(?:$|\?)|^ws:|^wss:/i.test(videoUrl)) {
    videoPlayer = mpegtsjs.createPlayer({
      type: "flv",
      url: videoUrl,
      isLive: true,
      cors: true,
      withCredentials: false,
      hasVideo: true,
      hasAudio: false,
    }, {
      enableStashBuffer: false,
      liveBufferLatencyChasing: true,
      autoCleanupSourceBuffer: true,
    });
    videoPlayer.attachMediaElement(videoElement);
    videoPlayer.load();
    videoElement.play().catch(() => undefined);
    return;
  }

  videoElement.src = videoUrl;
  videoElement.play().catch(() => undefined);
};

watch(
  () => [props.state.visible, props.state.videoUrl] as const,
  ([visible, videoUrl]) => {
    // 弹窗隐藏或没有视频地址时停止播放，避免后台继续占用解码资源。
    if (!visible || !videoUrl) {
      clearPlayer();
      return;
    }
    initPlayer();
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  clearPlayer();
});
</script>

<template>
  <div class="building-layer-video-overlay">
    <Transition name="building-layer-video-line-fade">
      <div
        v-show="state.visible && state.lineVisible"
        class="building-layer-video-line"
        :style="state.lineStyle"
      ></div>
    </Transition>
    <Transition name="building-layer-video-popup-slide">
      <div
        v-show="state.visible"
        class="building-layer-video-popup"
        :style="state.popupStyle"
        @mouseenter="$emit('popup-enter')"
        @mouseleave="$emit('popup-leave')"
      >
        <button class="building-layer-video-close" type="button" @click.stop="$emit('close')">×</button>
        <div class="building-layer-video-body">
          <video
            v-if="state.videoUrl"
            ref="videoElementRef"
            class="building-layer-video-player"
            autoplay
            playsinline
            controls
          ></video>
          <div v-else class="building-layer-video-empty">
            {{ state.message }}
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.building-layer-video-overlay {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
}

.building-layer-video-popup {
  position: absolute;
  box-sizing: border-box;
  width: 320px;
  height: 216px;
  background: #000000;
  pointer-events: auto;
  transform-origin: 0 100%;
  will-change: transform, opacity;
}

.building-layer-video-close {
  z-index: 1;
  border: 0;
  padding: 0;
  background: transparent;
  color: #ffffff;
  font-size: 20px;
  line-height: 24px;
  cursor: pointer;
  
  float: right;
  padding-right: 4px;
}

.building-layer-video-body {
  /* position: absolute; */
  /* left: 0; */
  /* right: 0; */
  /* bottom: 0; */
  width: 320px;
  height: 180px;
}

.building-layer-video-player,
.building-layer-video-empty {
  width: 100%;
  height: 100%;
}

.building-layer-video-player {
  display: block;
  object-fit: cover;
}

.building-layer-video-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 14px;
}

.building-layer-video-line {
  position: absolute;
  height: 1px;
  background: #ffffff;
  transform-origin: 0 0;
}

/* 参考 Ant 系弹层动效：进入更顺滑、离开更快，保留从左下角展开的方向感。 */
.building-layer-video-popup-slide-enter-active {
  transition:
    opacity 220ms cubic-bezier(0.08, 0.82, 0.17, 1),
    transform 220ms cubic-bezier(0.08, 0.82, 0.17, 1);
}

.building-layer-video-popup-slide-leave-active {
  transition:
    opacity 160ms cubic-bezier(0.6, 0.04, 0.98, 0.34),
    transform 160ms cubic-bezier(0.6, 0.04, 0.98, 0.34);
}

.building-layer-video-popup-slide-enter-from {
  opacity: 0;
  transform: translate3d(
    var(--building-layer-video-popup-enter-x, 0),
    var(--building-layer-video-popup-enter-y, 0),
    0
  ) scale(0.2);
}

.building-layer-video-popup-slide-leave-to {
  opacity: 0;
  transform: translate3d(
    var(--building-layer-video-popup-enter-x, 0),
    var(--building-layer-video-popup-enter-y, 0),
    0
  ) scale(0.2);
}

.building-layer-video-popup-slide-enter-to,
.building-layer-video-popup-slide-leave-from {
  opacity: 1;
  transform: translate3d(0, 0, 0) scale(1);
}

.building-layer-video-line-fade-enter-active {
  transition: opacity 120ms ease 100ms;
}

.building-layer-video-line-fade-leave-active {
  transition: opacity 100ms ease;
}

.building-layer-video-line-fade-enter-from,
.building-layer-video-line-fade-leave-to {
  opacity: 0;
}
</style>
