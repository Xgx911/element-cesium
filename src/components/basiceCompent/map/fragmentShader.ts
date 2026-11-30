import * as Cesium from "cesium";

// ==========================================
// 1. 全局常驻变量与零 GC 缓冲池（防止响应式污染与卡顿）
// ==========================================
let cachedFogStage = null;
let preRenderListener = null;
let restoreTimeout = null;
let animationStartTime = 0;

// 数学计算专用 Scratch 变量
const scratchNormal = new Cesium.Cartesian3();
const scratchUp = new Cesium.Cartesian3();
const scratchRight = new Cesium.Cartesian3();
const scratchTargetPos = new Cesium.Cartesian3();

// ==========================================
// 2. 核心：创建“四周浓、中间淡”的全屏雾化 Shader
// ==========================================
const initFogShader = (viewer) => {
  if (cachedFogStage) {
    cachedFogStage.enabled = true;
    return;
  }

  cachedFogStage = new Cesium.PostProcessStage({
    name: "czm_vignette_fog",
    fragmentShader: `
      uniform sampler2D colorTexture;
      in vec2 v_textureCoordinates;
      uniform float fogProgress; // 动画控制的总浓重度 (0.0 到 1.0)

      void main() {
          vec2 uv = v_textureCoordinates;
          vec4 originalColor = texture(colorTexture, uv);

          // 计算当前像素点距离屏幕中心的距离 (0.5, 0.5)
          float distFromCenter = distance(uv, vec2(0.5, 0.5));

          // 【核心算法：四周浓，中间淡】
          // 内部半径 0.15 保持完全清晰，向外到 0.65 边缘变得极浓
          float edgeDensity = smoothstep(0.01, 0.65, distFromCenter);

          // 增加一点柔和的非线性幂次，让中心扩散更自然 
          edgeDensity = pow(edgeDensity, 0.7); 

          // 最终雾气浓度 = 屏幕边缘权重 * 动画进行进度
          float finalFogFactor = edgeDensity * fogProgress * 0.85; 
          finalFogFactor = clamp(finalFogFactor, 0.0, 0.95);

          // 电影级雾气颜色（带有一点点天蓝色调的白雾）
          vec3 fogColor = vec3(0.88, 0.92, 0.96);

          out_FragColor = mix(originalColor, vec4(fogColor, 1.0), finalFogFactor);
      }
    `,
    uniforms: {
      fogProgress: 0.0,
    },
  });

  viewer.scene.postProcessStages.add(cachedFogStage);
};

// ==========================================
// 3. 核心高频动态渲染监听器
// ==========================================
const startFogAnimation = (viewer: Cesium.Viewer, duration: number) => {
  animationStartTime = performance.now();

  // 严格使用纯函数，防止触发 Cesium 内部的 Expected listener to be typeof function 报错
  const internalListener = () => {
    if (!cachedFogStage || !cachedFogStage.enabled) return;

    const elapsed = (performance.now() - animationStartTime) / 1000.0;
    const progress = Math.min(elapsed / duration, 1.0);

    // 穿云动画曲线：前半段下潜时雾气快速变浓，穿过去（快接近模型）时迅速变淡
    // 正弦曲线：0 -> 1 -> 0
    const currentAlpha = Math.sin(progress * Math.PI);

    // 映射动态 uniform
    cachedFogStage.uniforms.fogProgress = currentAlpha;
  };

  preRenderListener = internalListener;
  viewer.scene.preRender.addEventListener(preRenderListener);
};

// 清理机制
const cleanFogEffects = (viewer: Cesium.Viewer) => {
  if (preRenderListener && typeof preRenderListener === "function") {
    viewer.scene.preRender.removeEventListener(preRenderListener);
    preRenderListener = null;
  }
  if (cachedFogStage) {
    cachedFogStage.enabled = false;
  }
  if (restoreTimeout) {
    clearTimeout(restoreTimeout);
    restoreTimeout = null;
  }
};

// ==========================================
// 4. 主导出方法：点击标签触发下潜平视
// ==========================================
export const flyToModelWithClouds = (viewer: Cesium.Viewer, targetCartesian: Cesium.Cartesian3) => {
  return new Promise((resolve, reject) => {
    if (!viewer || !targetCartesian) {
      reject(new Error('没有引入地图组件，请重试！'));
      return
    }

    // 强力重置上一次未完成的特效
    cleanFogEffects(viewer);

    // 初始化并开启 Shader 载入
    initFogShader(viewer);

    // ========================================================
    // 数学矩阵预计算（消灭多段动画切换间的 CPU 尖峰卡顿）
    // ========================================================
    const targetFrame = Cesium.Transforms.eastNorthUpToFixedFrame(targetCartesian);

    // 最终平视参数配置
    const desiredRange = 300.0; // 距离模型多少米停下
    const desiredHeading = Cesium.Math.toRadians(140); // 观测朝向角
    const desiredPitch = Cesium.Math.toRadians(-15);  // 微微俯视的平视视角 (-10度)

    // 计算平视终点的相机空间坐标
    const cosPitch = Math.cos(desiredPitch);
    const localX = desiredRange * cosPitch * Math.sin(desiredHeading);
    const localY = desiredRange * cosPitch * Math.cos(desiredHeading);
    const localZ = -desiredRange * Math.sin(desiredPitch);

    const stage2Position = Cesium.Matrix4.multiplyByPoint(
      targetFrame,
      new Cesium.Cartesian3(localX, localY, localZ),
      new Cesium.Cartesian3()
    );

    // 计算第二阶段平视的精确方向向量
    Cesium.Cartesian3.subtract(targetCartesian, stage2Position, scratchNormal);
    const direction = Cesium.Cartesian3.normalize(scratchNormal, new Cesium.Cartesian3());
    const localUp = Cesium.Matrix4.multiplyByPointAsVector(targetFrame, Cesium.Cartesian3.UNIT_Z, new Cesium.Cartesian3());
    const right = Cesium.Cartesian3.cross(direction, localUp, scratchRight);
    const up = Cesium.Cartesian3.cross(right, direction, scratchUp);

    // 第一阶段下潜中转点（处于目标正上方高空，准备向下俯冲冲刺）
    const carto = Cesium.Cartographic.fromCartesian(targetCartesian);
    const stage1Position = Cesium.Cartesian3.fromRadians(
      carto.longitude,
      carto.latitude,
      carto.height + 600 // 在模型上方 600 米处作为“云层交界处”
    );

    const currentHeading = viewer.camera.heading;
    const stage1Duration = 2.5; // 第一阶段下潜 2.5 秒

    // 启动雾气联动动画
    startFogAnimation(viewer, stage1Duration);

    // 执行第一阶段：垂直高速下潜穿云
    viewer.camera.flyTo({
      destination: stage1Position,
      duration: stage1Duration,
      maximumHeight: carto.height + 2000,
      orientation: {
        heading: currentHeading,
        pitch: Cesium.Math.toRadians(-85), // 接近 90 度垂直俯视下潜
        roll: 0,
      },
      easingFunction: Cesium.EasingFunction.QUADRATIC_IN_OUT, // 结尾带冲刺速度，完美衔接下一阶段
      complete: () => {
        // 第一阶段完成，此时云雾在最浓处并开始自适应变淡，立刻无缝切入第二阶段
        if (preRenderListener) {
          // 让当前阶段的动画平滑播放完残余的淡出部分，不再开辟新动画
        }

        // 执行第二阶段：镜头拉平，平视务实锁模
        viewer.camera.flyTo({
          destination: stage2Position,
          duration: 2,
          orientation: { direction, up },
          easingFunction: Cesium.EasingFunction.CUBIC_OUT, // 柔和减速落位
          complete: () => {
            resolve(true);
            // 整体飞行完全结束，相机静止后，彻底关闭后处理释放显卡算力
            restoreTimeout = window.setTimeout(() => {
              cleanFogEffects(viewer);
            }, 300);
          }
        });
      },
    });
  });
};

