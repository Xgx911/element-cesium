import * as Cesium from "cesium";

// ========================================
// 电影级下潜镜头（目标锁定版）
// ========================================

interface FlyDiveOptions {

  viewer: Cesium.Viewer;

  // 起点
  start: Cesium.Cartesian3;

  // 终点（目标）
  end: Cesium.Cartesian3;

  // 时间
  duration?: number;

  // 目标点
  lookAt?: Cesium.Cartesian3;

  // 起始 pitch
  startPitch?: number;

  // 结束 pitch
  endPitch?: number;
}

let fogStage: Cesium.PostProcessStage | null = null;

let renderHandler: (() => void) | null = null;

const createFogStage = (viewer: Cesium.Viewer) => {
  if (fogStage) return;

  fogStage = new Cesium.PostProcessStage({
    name: "cinematic_fog",

    fragmentShader: `
    
    uniform sampler2D colorTexture;
    uniform sampler2D depthTexture;

    in vec2 v_textureCoordinates;

    uniform float fogFactor;
    uniform float time;

    // ====================================
    // Noise
    // ====================================

    float random(vec2 st) {
        return fract(
            sin(dot(st.xy,
            vec2(12.9898,78.233)))
            * 43758.5453123
        );
    }

    void main() {

        vec2 uv = v_textureCoordinates;

        vec4 color = texture(
            colorTexture,
            uv
        );

        float depth = czm_readDepth(
            depthTexture,
            uv
        );

        // ====================================
        // 基础深度雾
        // ====================================

        float fog = depth * fogFactor;

        // ====================================
        // 边缘云层
        // ====================================

        float edge =
            smoothstep(0.0, 0.45, uv.x) *
            smoothstep(0.0, 0.45, uv.y) *
            smoothstep(0.0, 0.45, 1.0 - uv.x) *
            smoothstep(0.0, 0.45, 1.0 - uv.y);

        edge = 1.0 - edge;

        fog += edge * 0.35;

        // ====================================
        // 动态 Noise
        // ====================================

        float noise = random(
            uv * 10.0 + time * 0.05
        );

        fog += noise * 0.05;

        // ====================================
        // 限制
        // ====================================

        fog = clamp(fog, 0.0, 0.72);

        // ====================================
        // 蓝灰电影雾
        // ====================================

        vec3 fogColor = vec3(
            0.82,
            0.87,
            0.93
        );

        // ====================================
        // 最终混合
        // ====================================

        out_FragColor = mix(
            color,
            vec4(fogColor, 1.0),
            fog
        );
    }
    `,

    uniforms: {
      fogFactor: 0.0,
      time: 0.0,
    },
  });

  viewer.scene.postProcessStages.add(fogStage);
};

// ============================================
// 删除雾效
// ============================================

const removeFogStage = (viewer: Cesium.Viewer) => {
  if (!fogStage) return;

  viewer.scene.postProcessStages.remove(fogStage);

  fogStage = null;
};


const smoothstep = (t: number) => {
  return t * t * (3.0 - 2.0 * t);
};

// ========================================
// 主方法
// ========================================

export const flyDiveCinematic = (
  options: FlyDiveOptions
) => {
  return new Promise((resolve, reject) => {
    const {
      viewer,
      start,
      end,

      duration = 4,

      lookAt = end,

      // startPitch =
      // Cesium.Math.toRadians(-88),

      // endPitch =
      // Cesium.Math.toRadians(-12),
    } = options;

    if (renderHandler) {
      viewer.scene.preRender.removeEventListener(
        renderHandler
      );

      renderHandler = null;
    }

    // ========================================
    // 创建雾效
    // ========================================

    createFogStage(viewer);


    // ====================================
    // 清除旧动画
    // ====================================

    viewer.camera.lookAtTransform(
      Cesium.Matrix4.IDENTITY
    );

    // ====================================
    // 中间 spline 点
    // ====================================

    const middle =
      Cesium.Cartesian3.lerp(
        start,
        end,
        0.5,
        new Cesium.Cartesian3()
      );

    // 抬高中间点
    const cartographic =
      Cesium.Cartographic.fromCartesian(
        middle
      );

    cartographic.height += 3000;

    const middlePoint =
      Cesium.Cartesian3.fromRadians(
        cartographic.longitude,
        cartographic.latitude,
        cartographic.height
      );

    // ====================================
    // spline
    // ====================================

    const spline =
      new Cesium.CatmullRomSpline({

        times: [0, 0.5, 1],

        points: [
          start,
          middlePoint,
          end
        ]
      });

    // ====================================
    // 时间
    // ====================================

    const startTime =
      performance.now();
    let lastPosition = start;
    let isFinished = false;

    const finish = () => {
      if (isFinished) return;
      isFinished = true;
      resolve();
    };

    // ====================================
    // 更新
    // ====================================

    const update = () => {

      const now = performance.now();

      let t =
        (now - startTime) /
        (duration * 1000);

      t = Cesium.Math.clamp(t, 0, 1);

      // ==================================
      // easing
      // ==================================

      const eased =
        smoothstep(t);

      // ==================================
      // spline position
      // ==================================

      const position =
        spline.evaluate(eased);

      if (!Cesium.defined(position)) {
        return;
      }

      // ==================================
      // 自动抬头
      // ==================================

      // const currentPitch =
      //   Cesium.Math.lerp(
      //     startPitch,
      //     endPitch,
      //     eased
      //   );

      // ==================================
      // 朝向目标
      // ==================================

      // const direction =
      //   Cesium.Cartesian3.subtract(
      //     lookAt,
      //     position,
      //     new Cesium.Cartesian3()
      //   );
      // console.log('一直在输出', direction)


      // const length =
      //   Cesium.Cartesian3.magnitude(
      //     direction
      //   );

      // if (length < 0.0001) {
      //   return;
      // }

      // Cesium.Cartesian3.normalize(
      //   direction,
      //   direction
      // );
      const target = Cesium.Cartesian3.clone(lookAt);

      const carto = Cesium.Cartographic.fromCartesian(target);

      // 往地下偏
      carto.height -= 25;

      const newLookAt = Cesium.Cartesian3.fromRadians(
        carto.longitude,
        carto.latitude,
        carto.height
      );

      const direction = Cesium.Cartesian3.subtract(
        newLookAt,
        position,
        new Cesium.Cartesian3()
      );

      Cesium.Cartesian3.normalize(direction, direction);


      // ==================================
      // heading/pitch
      // ==================================

      // const headingPitch =
      //   Cesium.HeadingPitchRoll.fromQuaternion(

      //     Cesium.Transforms.headingPitchRollQuaternion(
      //       position,

      //       new Cesium.HeadingPitchRoll(
      //         0,
      //         currentPitch,
      //         0
      //       )
      //     )
      //   );

      // ==================================
      // 相机设置
      // ==================================

      viewer.camera.setView({
        destination: position,
        orientation: {
          direction,
          up: Cesium.Cartesian3.UNIT_Z
        }
      });
      // ==================================
      // 飞行结束
      // ==================================
      let fogValue = 0;

      if (t < 0.5) {

        fogValue =
          Cesium.Math.lerp(
            0,
            0.28,
            t * 2
          );

      } else {

        fogValue =
          Cesium.Math.lerp(
            0.28,
            0,
            (t - 0.5) * 2
          );
      }
      const height =
        viewer.camera.positionCartographic
          .height;

      const heightFactor =
        Cesium.Math.clamp(
          height / 2500,
          0.2,
          1.0
        );

      fogValue *= heightFactor;

      if (fogStage) {

        fogStage.uniforms.fogFactor =
          fogValue;

        fogStage.uniforms.time =
          performance.now() * 0.001;
      }

      if (t >= 1) {

        viewer.scene.preRender.removeEventListener(
          update
        );

        viewer.camera.lookAtTransform(
          Cesium.Matrix4.IDENTITY
        );
        fadeFog(viewer, finish);
        return
      }
      lastPosition = position;
    };


    const fadeFog = (
      viewer: Cesium.Viewer,
      onFinished?: () => void
    ) => {

      let alpha =
        fogStage?.uniforms.fogFactor || 0;

      const fade = () => {

        alpha = Cesium.Math.lerp(
          alpha,
          0,
          0.08
        );

        if (fogStage) {
          fogStage.uniforms.fogFactor =
            alpha;
        }

        if (alpha < 0.01) {

          removeFogStage(viewer);

          viewer.scene.fog.density =
            0.0008;

          onFinished?.();
          return;
        }

        requestAnimationFrame(fade);
      };

      fade();
    };

    // ====================================
    // 注册
    // ====================================

    viewer.scene.preRender.addEventListener(
      update
    );
  })
};