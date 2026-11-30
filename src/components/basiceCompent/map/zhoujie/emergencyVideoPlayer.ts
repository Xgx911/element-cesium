
import mpegtsjs from "mpegts.js";
import html2canvas from "html2canvas";

export function createEmergencyVideoPlayer(container, options = {}) {
    const {
        videoUrl = "",
        videoId = `emergency-video-${Date.now()}`,
        hasAudio = false,
        hasVideo = true,
        maxRetryCount = 5,
        onError,
    } = options;

    let player = null;
    let destroyed = false;
    let retrying = false;
    let playerCreating = false;
    let retryCount = 0;
    let notSpeedCount = 0;
    let generation = 0;
    let retryTimer = null;
    let restartTimer = null;
    let diagnosticTimer = null;

    const wrapper = document.createElement("div");
    wrapper.className = "emergency-video-wrapper";

    Object.assign(wrapper.style, {
        width: "100%",
        height: "100%",
        position: "relative",
        background: "#000",
        overflow: "hidden",
    });

    const video = document.createElement("video");
    video.id = videoId;
    video.className = "emergency-video";
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.controls = false;

    Object.assign(video.style, {
        width: "100%",
        height: "100%",
        objectFit: "contain",
        background: "#000",
    });

    const screenshot = document.createElement("img");
    screenshot.alt = "";
    screenshot.className = "emergency-video-screenshot";
    screenshot.hidden = true;

    Object.assign(screenshot.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        objectFit: "contain",
        zIndex: "9",
    });

    wrapper.append(video, screenshot);
    container.replaceChildren(wrapper);

    function clearTimer(name) {
        if (name === "retry" && retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
        }

        if (name === "restart" && restartTimer) {
            clearTimeout(restartTimer);
            restartTimer = null;
        }

        if (name === "diagnostic" && diagnosticTimer) {
            clearInterval(diagnosticTimer);
            diagnosticTimer = null;
        }
    }

    function clearTimers() {
        clearTimer("retry");
        clearTimer("restart");
        clearTimer("diagnostic");
    }

    function destroyPlayer() {
        const oldPlayer = player;
        player = null;

        notSpeedCount = 0;

        if (!oldPlayer) return;

        try {
            oldPlayer.pause();
        } catch (_) { }

        try {
            oldPlayer.unload();
        } catch (_) { }

        try {
            oldPlayer.detachMediaElement();
        } catch (_) { }

        try {
            oldPlayer.destroy();
        } catch (error) {
            console.warn("销毁播放器失败：", error);
        }
    }

    function startDiagnostics(currentPlayer, currentGeneration) {
        clearTimer("diagnostic");

        diagnosticTimer = setInterval(() => {
            if (
                destroyed ||
                player !== currentPlayer ||
                generation !== currentGeneration
            ) {
                clearTimer("diagnostic");
                return;
            }

            // 连续约 20 次统计无速度时，尝试重建播放器
            // statisticsInfoReportInterval 为 1000ms
            if (video.paused) return;

            const bufferedEnd = video.buffered.length
                ? video.buffered.end(video.buffered.length - 1)
                : 0;

            const bufferAhead = Math.max(0, bufferedEnd - video.currentTime);

            if (bufferAhead < 0.1) {
                notSpeedCount++;
            } else {
                notSpeedCount = 0;
            }

            if (notSpeedCount >= 20) {
                notSpeedCount = 0;
                retryPlay(currentGeneration);
            }
        }, 1000);
    }

    function retryPlay(currentGeneration = generation) {
        if (
            destroyed ||
            retrying ||
            currentGeneration !== generation
        ) {
            return;
        }

        if (retryCount >= maxRetryCount) {
            console.warn(`视频重试达到 ${maxRetryCount} 次，停止自动重试`);
            onError?.(new Error("视频重试次数已达上限"));
            return;
        }

        retrying = true;
        retryCount++;

        const delay = retryCount === 1 ? 2000 : 3000;

        clearTimer("retry");

        retryTimer = setTimeout(() => {
            retryTimer = null;

            if (destroyed || currentGeneration !== generation) {
                retrying = false;
                return;
            }

            destroyPlayer();
            clearTimer("diagnostic");

            restartTimer = setTimeout(() => {
                restartTimer = null;

                if (destroyed || currentGeneration !== generation) {
                    retrying = false;
                    return;
                }

                retrying = false;
                initVideo(currentGeneration);
            }, 300);
        }, delay);
    }

    function initVideo(currentGeneration = generation) {
        if (
            destroyed ||
            !videoUrl ||
            currentGeneration !== generation ||
            player ||
            playerCreating
        ) {
            return;
        }

        if (!mpegtsjs.isSupported()) {
            onError?.(new Error("当前浏览器不支持 mpegts.js"));
            return;
        }

        playerCreating = true;

        try {
            const flvPlayer = mpegtsjs.createPlayer(
                {
                    type: 'flv',
                    url: videoUrl,
                    isLive: true,
                    cors: true,
                    withCredentials: false,
                    hasVideo,
                    hasAudio,
                    nativeMP4H264Playback: true,
                },
                {
                    enableWorker: false,
                    liveBufferLatencyChasing: true,
                    liveBufferLatencyMaxLatency: 1.5,
                    liveBufferLatencyMinRemain: 0.5,
                    liveSync: false,
                    enableStashBuffer: false,
                    stashInitialSize: 128,
                    autoCleanupSourceBuffer: true,
                    autoCleanupMaxBackwardDuration: 10,
                    autoCleanupMinBackwardDuration: 3,

                    statisticsInfoReportInterval: 1000
                }
            );

            if (destroyed || currentGeneration !== generation) {
                flvPlayer.destroy();
                return;
            }

            flvPlayer.attachMediaElement(video);
            player = flvPlayer;

            flvPlayer.on(mpegtsjs.Events.ERROR, (type, detail, info) => {
                if (
                    destroyed ||
                    player !== flvPlayer ||
                    currentGeneration !== generation
                ) {
                    return;
                }

                console.warn("视频播放错误：", type, detail, info);
                retryPlay(currentGeneration);
            });

            flvPlayer.on(mpegtsjs.Events.STATISTICS_INFO, (info) => {
                if (
                    destroyed ||
                    player !== flvPlayer ||
                    currentGeneration !== generation
                ) {
                    return;
                }

                if (info.speed === 0) {
                    notSpeedCount++;
                    if (notSpeedCount >= 20) {
                        notSpeedCount = 0;
                        retryPlay(currentGeneration);
                    }
                    return;
                }

                retryCount = 0;
                notSpeedCount = 0;
            });

            startDiagnostics(flvPlayer, currentGeneration);

            flvPlayer.load();

            flvPlayer.play().catch((error) => {
                if (!destroyed) {
                    console.warn("视频播放启动失败：", error);
                }
            });
        } catch (error) {
            console.error("初始化视频失败：", error);
            onError?.(error);
        } finally {
            playerCreating = false;
        }
    }

    async function refresh() {
        if (destroyed || !videoUrl) return;

        const currentGeneration = ++generation;

        clearTimers();
        retrying = false;
        retryCount = 0;

        destroyPlayer();

        await new Promise((resolve) => setTimeout(resolve, 300));

        if (destroyed || currentGeneration !== generation) return;

        initVideo(currentGeneration);
    }

    async function play(url) {
        if (destroyed) return;

        if (url && url !== videoUrl) {
            throw new Error("切换视频地址请重新创建播放器实例");
        }

        screenshot.hidden = true;
        video.style.display = "block";

        if (player) {
            try {
                await player.play();
            } catch (error) {
                console.warn("恢复播放失败：", error);
            }
        } else {
            await refresh();
        }
    }

    async function pause() {
        if (!player || destroyed) return;

        try {
            const canvas = await html2canvas(wrapper);
            screenshot.src = canvas.toDataURL("image/png");
            screenshot.hidden = false;
            video.style.display = "none";
        } catch (error) {
            console.warn("视频截图失败：", error);
        }

        try {
            player?.pause();
        } catch (error) {
            console.warn("暂停视频失败：", error);
        }
    }

    function setSpeed(speed) {
        const value = Number(speed);
        if (!Number.isFinite(value) || value <= 0) return;

        video.playbackRate = value;
    }

    function fullscreenSwich() {
        const target = screenshot.hidden ? video : screenshot;

        if (document.fullscreenElement) {
            document.exitFullscreen?.();
            return;
        }

        target.requestFullscreen?.().catch((error) => {
            console.warn("全屏失败：", error);
        });
    }

    function destroy() {
        if (destroyed) return;

        destroyed = true;
        generation++;

        clearTimers();
        retrying = false;
        playerCreating = false;

        destroyPlayer();

        video.pause();
        video.removeAttribute("src");

        try {
            video.load();
        } catch (_) { }

        screenshot.removeAttribute("src");
        wrapper.remove();
    }

    wrapper.addEventListener("dblclick", fullscreenSwich);

    initVideo();

    return {
        wrapper,
        video,
        play,
        pause,
        refresh,
        setSpeed,
        destroy,
        fullscreenSwich,
    };
}
