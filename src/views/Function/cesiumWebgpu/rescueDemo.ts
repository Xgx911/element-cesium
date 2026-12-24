/**
 * 应急救演练：消防车沿「自动吸附的最近道路」行驶到火点，抵达后喷水灭火。
 *
 * 寻路复用 sichuanNavigation.requestSichuanDrivingRoute —— 它内部会
 *   loadRoadGraph → findNearestRoadNode（吸附最近道路节点）→ A* 求路径，
 * 所以传任意起终点都能自动落到最近的道路上，这正是需求里说的"自动寻找最近的道路"。
 *
 * 资源：public/2che.glb（消防车）、public/fire.png（火焰粒子）
 */
import * as Cesium from "cesium";
import {
  requestSichuanDrivingRoute,
  type SichuanNavigationPoint,
} from "./sichuanNavigation";

const projectUrl = () => (window as any)?.globelvar?.projectUrl ?? "";

/** 消防站（成都段本部） */
const DEFAULT_START: SichuanNavigationPoint = {
  lng: 104.11370539179,
  lat: 30.693725136424,
  name: "消防站",
};

/** 火点：与既有应急路线统一下车点保持一致 */
const DEFAULT_END: SichuanNavigationPoint = {
  lng: 104.12577667063908,
  lat: 30.696676752498945,
  name: "火点",
};

const CAR_ID = "rescue-demo-car";
/** 距火点多远停车（米）—— 车停在这里喷水，不再继续往前开 */
const STOP_DISTANCE = 50;
/** 水柱仰角（度）：抛物线越高，落点越接近火点 */
const SPRAY_ELEVATION_DEG = 48;
/** 车模型的前向与 Cesium 默认 +X 的夹角，横着走就调这个 */
const MODEL_YAW_OFFSET_DEG = -90;

export interface RescueDemoOptions {
  start?: SichuanNavigationPoint;
  end?: SichuanNavigationPoint;
  /** 车速 m/s，默认 26 */
  speed?: number;
  /** 抵达后持续喷水秒数，默认 10 */
  spraySeconds?: number;
  onStatus?: (text: string) => void;
}

interface RescueHandle {
  destroy: () => void;
}

let active: RescueHandle | null = null;

export const isRescueDemoActive = (): boolean => !!active;

/** 关闭救援演练，清理所有实体 / 粒子 / 监听 */
export function stopRescueDemo(): void {
  active?.destroy();
  active = null;
}

/**
 * 开启救援演练。
 * 同一时刻只允许一个实例，重复调用会先清理旧的。
 */
export async function startRescueDemo(
  viewer: Cesium.Viewer,
  options: RescueDemoOptions = {},
): Promise<void> {
  if (!viewer || viewer.isDestroyed()) return;

  stopRescueDemo();

  const {
    start = DEFAULT_START,
    end = DEFAULT_END,
    speed = 26,
    spraySeconds = 20,
    onStatus,
  } = options;

  onStatus?.("正在计算路线…");

  // 1) 自动吸附最近道路并求路径
  const route = await requestSichuanDrivingRoute({ start, end });
  if (!route?.coordinates || route.coordinates.length < 2) {
    onStatus?.("未找到可用道路");
    return;
  }

  if (viewer.isDestroyed()) return;

  const scene = viewer.scene;
  const cleanup: Array<() => void> = [];
  let disposed = false;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cleanup.forEach((fn) => {
      try {
        fn();
      } catch (error) {
        console.warn("[救援演示] 清理失败", error);
      }
    });
    active = null;
  };

  // 2) 采样地形高度，让车贴着路面走
  const positions = await buildGroundPositions(viewer, route.coordinates);
  if (viewer.isDestroyed()) return;

  // 火点固定在路线末端；车身只开到距火点 STOP_DISTANCE 处停下喷水。
  // 路线本身比停车距离还短时按 60% 截断，否则车会停在火点上、弹道退化成 0 距离
  const firePos = positions[positions.length - 1];
  let routeLength = 0;
  for (let i = 1; i < positions.length; i++) {
    routeLength += Cesium.Cartesian3.distance(positions[i - 1], positions[i]);
  }
  const stopDistance = Math.min(STOP_DISTANCE, routeLength * 0.6);
  const carPositions = truncateAtDistance(positions, stopDistance);

  // 3) 车：沿路线的采样位置 + 朝向跟随速度方向
  const carPosition = new Cesium.SampledPositionProperty();
  // 用宿主时钟做基准：项目里光照时间会把 clock 设成固定日期，
  // 若用 JulianDate.now() 采样会与时钟差好几天，车根本不会出现
  const startTime = Cesium.JulianDate.clone(viewer.clock.currentTime);
  const totalDistance = route.distance || 1;

  let elapsed = 0;
  carPosition.addSample(startTime, carPositions[0]);
  for (let i = 1; i < carPositions.length; i++) {
    const d = Cesium.Cartesian3.distance(carPositions[i - 1], carPositions[i]);
    // 至少 0.1s，避免密集点产生 0 时长采样导致插值抖动
    elapsed += Math.max(d / speed, 0.1);
    carPosition.addSample(
      Cesium.JulianDate.addSeconds(startTime, elapsed, new Cesium.JulianDate()),
      carPositions[i],
    );
  }
  carPosition.setInterpolationOptions({
    interpolationDegree: 1,
    interpolationAlgorithm: Cesium.LinearApproximation,
  });
  carPosition.forwardExtrapolationType = Cesium.ExtrapolationType.HOLD;

  const arriveAt = Cesium.JulianDate.addSeconds(
    startTime,
    elapsed,
    new Cesium.JulianDate(),
  );

  // Cesium 的车头默认是 +X；模型实际朝向不是 +X 时，用这个偏航把它掰正
  const velocityOrientation = new Cesium.VelocityOrientationProperty(carPosition);
  const yawOffset = Cesium.Quaternion.fromAxisAngle(
    Cesium.Cartesian3.UNIT_Z,
    Cesium.Math.toRadians(MODEL_YAW_OFFSET_DEG),
    new Cesium.Quaternion(),
  );

  let lastOrientation: Cesium.Quaternion | undefined;

  const car = viewer.entities.add({
    id: CAR_ID,
    position: carPosition,
    orientation: new Cesium.CallbackProperty((time) => {
      const q = velocityOrientation.getValue(time, new Cesium.Quaternion());
      // 停车后速度为 0，VelocityOrientationProperty 会返回 undefined，
      // 这时沿用最后一次的朝向，否则车会在原地乱转
      if (q) {
        lastOrientation = Cesium.Quaternion.multiply(q, yawOffset, new Cesium.Quaternion());
      }
      return lastOrientation;
    }, false),
    model: {
      uri: `${projectUrl()}/2che.glb`,
      minimumPixelSize: 48,
      maximumScale: 120,
      scale: 2,
      shadows: Cesium.ShadowMode.ENABLED,
    },
  });
  cleanup.push(() => viewer.entities.remove(car));

  // 4) 火：粒子（尺寸压小，只烧一点点）
  const fire = scene.primitives.add(createFireParticle(firePos));
  cleanup.push(() => scene.primitives.remove(fire));

  // 5) 水：**提前建好、默认隐藏**
  // 不能在 onTick 里新建图元 —— 那时正处在渲染循环中，
  // 动态创建实体/粒子会触发管线重建 + 着色器编译，实测会把主线程卡死。
  let spraying = false;
  let extinguished = false;
  let arriveRealTime = 0;

  const stopPos = carPositions[carPositions.length - 1];
  let jet: { destroy: () => void; setShow: (v: boolean) => void } | null = null;
  let splash: Cesium.ParticleSystem | null = null;
  try {
    jet = createJet(viewer, stopPos, firePos);
    splash = scene.primitives.add(createSplash(firePos));
    splash.show = false;
    cleanup.push(() => {
      jet?.destroy();
      if (splash) scene.primitives.remove(splash);
    });
  } catch (error) {
    // 水柱搭不出来也要让车照常开到火点，只是没有水
    console.error("[救援演示] 水柱初始化失败", error);
  }

  const startSpray = () => {
    spraying = true;
    jet?.setShow(true);
    if (splash) splash.show = true;
    onStatus?.("已到位，开始喷水灭火");
  };

  // 6) 每帧推进：判断距离、开关喷水、对准火点、延时灭火
  const removeTick = viewer.clock.onTick.addEventListener((clock) => {
    if (disposed) return;
    try {

    const carPos =
      car.position?.getValue(clock.currentTime) ??
      carPosition.getValue(clock.currentTime);
    if (!carPos) return;

    // 车停稳后才开始喷水（不再边开边喷）
    if (!spraying && !extinguished && !Cesium.JulianDate.lessThan(clock.currentTime, arriveAt)) {
      startSpray();
    }

    if (!extinguished && Cesium.JulianDate.greaterThan(clock.currentTime, arriveAt)) {
      if (!arriveRealTime) {
        arriveRealTime = Date.now();
        onStatus?.("灭火中…");
      }
      if (Date.now() - arriveRealTime > spraySeconds * 1000) {
        extinguished = true;
        // 火灭：先隐藏，销毁留给 cleanup（在渲染帧里销毁图元同样会卡）
        fire.show = false;
        if (splash) splash.show = false;
        jet?.setShow(false);
        onStatus?.("火已扑灭");
      }
    }
    } catch (error) {
      // 任何一帧的异常都不能冒到 Cesium 的时钟回调外面
      console.error("[救援演示] 每帧回调异常", error);
    }
  });
  cleanup.push(() => removeTick());

  // 时钟必须走起来，否则采样位置不会推进
  const prevAnimate = viewer.clock.shouldAnimate;
  viewer.clock.shouldAnimate = true;
  cleanup.push(() => {
    viewer.clock.shouldAnimate = prevAnimate;
  });

  active = { destroy: dispose };

  // 让相机跟到车队（首次开启时帮助用户定位，不锁死）
  try {
    viewer.camera.flyToBoundingSphere(
      new Cesium.BoundingSphere(
        Cesium.BoundingSphere.fromPoints(carPositions).center,
        Math.max(totalDistance * 0.45, 400),
      ),
      { duration: 1.6, offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-38)) },
    );
  } catch {
    /* 相机动画失败不影响主流程 */
  }

  onStatus?.("消防车已出发");
}

/* ==================================================================
 * 内部工具
 * ================================================================== */

/** 把经纬度路线采样成带地形高度的世界坐标 */
async function buildGroundPositions(
  viewer: Cesium.Viewer,
  coords: Array<{ lng: number; lat: number }>,
): Promise<Cesium.Cartesian3[]> {
  const cartographics = coords.map((c) =>
    Cesium.Cartographic.fromDegrees(c.lng, c.lat),
  );

  let sampled: Cesium.Cartographic[] | null = null;
  try {
    sampled = await Cesium.sampleTerrainMostDetailed(
      viewer.terrainProvider,
      cartographics,
    );
  } catch (error) {
    console.warn("[救援演示] 地形采样失败，退回 globe.getHeight", error);
  }

  const globe = viewer.scene.globe;
  return cartographics.map((carto, i) => {
    const h = sampled?.[i]?.height ?? globe.getHeight(carto) ?? 0;
    return Cesium.Cartesian3.fromRadians(
      carto.longitude,
      carto.latitude,
      h + 2, // 车底抬高 2m，避免与路面 z-fighting
    );
  });
}

/** 火焰粒子（向上锥形，橙黄 → 暗红） */
function createFireParticle(position: Cesium.Cartesian3): Cesium.ParticleSystem {
  return new Cesium.ParticleSystem({
    image: `${projectUrl()}/fire.png`,
    startColor: Cesium.Color.fromCssColorString("#FFD25A").withAlpha(0.95),
    endColor: Cesium.Color.fromCssColorString("#B32000").withAlpha(0),
    startScale: 0.6,
    endScale: 3.0,
    minimumParticleLife: 0.6,
    maximumParticleLife: 1.2,
    minimumSpeed: 1.5,
    maximumSpeed: 3.5,
    imageSize: new Cesium.Cartesian2(15, 15),
    emissionRate: 40,
    sizeInMeters: true,
    loop: true,
    lifetime: 3600,
    emitter: new Cesium.ConeEmitter(Cesium.Math.toRadians(16)),
    modelMatrix: Cesium.Matrix4.fromTranslation(position),
    blendOption: Cesium.BlendOption.ADDITIVE,
  });
}

/**
 * 计算水柱抛物线。
 *
 * ⚠️ 关键：水平方向必须在**当地 ENU 坐标系**里算。
 * 直接在 ECEF 里把 Z 分量清零当水平是错的 —— 地球表面在 30°N 处的"上"
 * 不是 Z 轴，这样算出来的方向会偏出去几十度，水就喷到旁边了。
 */
function computeJet(
  nozzle: Cesium.Cartesian3,
  target: Cesium.Cartesian3,
): {
  points: Cesium.Cartesian3[];
  flightTime: number;
  speed: number;
  origin: Cesium.Cartesian3;
  launch: Cesium.Cartesian3;
} {
  const G = 9.8;
  const theta = Cesium.Math.toRadians(SPRAY_ELEVATION_DEG);

  // 喷口：车顶正上方 4m
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(nozzle);
  const m = Cesium.Matrix4.toArray(enu, new Array(16) as number[]);
  const east = new Cesium.Cartesian3(m[0], m[1], m[2]);
  const north = new Cesium.Cartesian3(m[4], m[5], m[6]);
  const up = new Cesium.Cartesian3(m[8], m[9], m[10]);

  const origin = Cesium.Cartesian3.clone(nozzle, new Cesium.Cartesian3());
  Cesium.Cartesian3.add(
    origin,
    Cesium.Cartesian3.multiplyByScalar(up, 4, new Cesium.Cartesian3()),
    origin,
  );

  const delta = Cesium.Cartesian3.subtract(target, origin, new Cesium.Cartesian3());
  const dEast = Cesium.Cartesian3.dot(delta, east);
  const dNorth = Cesium.Cartesian3.dot(delta, north);
  const dUp = Cesium.Cartesian3.dot(delta, up);
  const dHorizontal = Math.hypot(dEast, dNorth);

  if (dHorizontal < 1) {
    return {
      points: [origin, target],
      flightTime: 0.1,
      speed: 0,
      origin,
      launch: Cesium.Cartesian3.UNIT_Z,
    };
  }

  // 给定初速的水平射程（含高差）
  const rangeOf = (v: number): number => {
    const vx = v * Math.cos(theta);
    const vy = v * Math.sin(theta);
    // 低速 + 目标更低时根号内可能为负，钳到 0 交给二分继续收敛
    return (vx / G) * (vy + Math.sqrt(Math.max(vy * vy + 2 * G * dUp, 0)));
  };

  // 二分求初速，让射程刚好等于水平距离
  let lo = 1;
  let hi = 260;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (rangeOf(mid) < dHorizontal) lo = mid;
    else hi = mid;
  }
  const speed = (lo + hi) / 2;

  const vy = speed * Math.sin(theta);
  const vx = speed * Math.cos(theta);
  const flightTime =
    (vy + Math.sqrt(Math.max(vy * vy - 2 * G * dUp, 0))) / G;

  const uE = dEast / dHorizontal;
  const uN = dNorth / dHorizontal;

  const segments = 36;
  const points: Cesium.Cartesian3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = (flightTime * i) / segments;
    const p = Cesium.Cartesian3.clone(origin, new Cesium.Cartesian3());
    Cesium.Cartesian3.add(
      p,
      Cesium.Cartesian3.multiplyByScalar(east, vx * uE * t, new Cesium.Cartesian3()),
      p,
    );
    Cesium.Cartesian3.add(
      p,
      Cesium.Cartesian3.multiplyByScalar(north, vx * uN * t, new Cesium.Cartesian3()),
      p,
    );
    Cesium.Cartesian3.add(
      p,
      Cesium.Cartesian3.multiplyByScalar(up, vy * t - 0.5 * G * t * t, new Cesium.Cartesian3()),
      p,
    );
    points.push(p);
  }

  // 发射方向单位向量（ENU 合成后就是 ECEF 向量）
  const launch = Cesium.Cartesian3.add(
    Cesium.Cartesian3.multiplyByScalar(east, Math.cos(theta) * uE, new Cesium.Cartesian3()),
    Cesium.Cartesian3.multiplyByScalar(north, Math.cos(theta) * uN, new Cesium.Cartesian3()),
    new Cesium.Cartesian3(),
  );
  Cesium.Cartesian3.add(
    launch,
    Cesium.Cartesian3.multiplyByScalar(up, Math.sin(theta), new Cesium.Cartesian3()),
    launch,
  );
  Cesium.Cartesian3.normalize(launch, launch);

  return { points, flightTime, speed, origin, launch };
}

/**
 * 水柱 = 粒子流 + 一根很细的白芯。
 *
 * 之前用「多层折线」画弧线，无论怎么加粗都是均匀宽度的平滑带子，
 * 看起来像激光/管子，不像水。真实水柱的特征是**颗粒 + 运动**，
 * 所以主体改用粒子系统：发射方向就是弹道方向，初速等于弹道初速，
 * 粒子寿命接近飞行时间 —— 粒子沿抛物线飞、落地即灭，天然就是水柱。
 *
 * 所有 shader 都是项目里已用过的（粒子、折线），不会触发 webgpu-compat 的翻译卡顿。
 */
function createJet(
  viewer: Cesium.Viewer,
  from: Cesium.Cartesian3,
  to: Cesium.Cartesian3,
): { destroy: () => void; setShow: (visible: boolean) => void } {
  const { points, flightTime, speed, origin, launch } = computeJet(from, to);
  const scene = viewer.scene;
  const disposables: Array<() => void> = [];

  // 局部 +Z → 弹道方向
  const dot = Cesium.Math.clamp(Cesium.Cartesian3.dot(Cesium.Cartesian3.UNIT_Z, launch), -1, 1);
  let quat: Cesium.Quaternion;
  if (dot > 0.999999) {
    quat = Cesium.Quaternion.IDENTITY;
  } else if (dot < -0.999999) {
    quat = Cesium.Quaternion.fromAxisAngle(Cesium.Cartesian3.UNIT_X, Math.PI);
  } else {
    const axis = Cesium.Cartesian3.normalize(
      Cesium.Cartesian3.cross(Cesium.Cartesian3.UNIT_Z, launch, new Cesium.Cartesian3()),
      new Cesium.Cartesian3(),
    );
    quat = Cesium.Quaternion.fromAxisAngle(axis, Math.acos(dot));
  }

  // 当地"下"方向作为重力
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(origin);
  const m = Cesium.Matrix4.toArray(enu, new Array(16) as number[]);
  const up = new Cesium.Cartesian3(m[8], m[9], m[10]);
  // ⚠️ Cesium 的 ParticleSystem **没有 gravity 参数**（传了会被静默忽略，
  // 表现就是水柱一条直线飞上天）。重力只能在 updateCallback 里自己往速度上累加。
  const gravity = Cesium.Cartesian3.multiplyByScalar(up, -9.8, new Cesium.Cartesian3());
  const gravityDelta = new Cesium.Cartesian3();
  // 落水效果
  const jet = scene.primitives.add(
    new Cesium.ParticleSystem({
      image: createDropletDataUri(),
      startColor: Cesium.Color.fromCssColorString("#F2FBFF").withAlpha(1),
      endColor: Cesium.Color.fromCssColorString("#9FD6FF").withAlpha(0.8),
      // 喷口细、末端散：出生 1.1m，消亡 2.6m
      startScale: 0.6,
      endScale: 1.3,
      imageSize: new Cesium.Cartesian2(2.3, 2.3),
      emissionRate: 500,
      // 粒子寿命贴着飞行时间：到火点就消失，不会飘过头
      minimumParticleLife: Math.max(flightTime * 0.55, 0.4),
      maximumParticleLife: Math.max(flightTime * 0.95, 0.6),
      // 初速就取弹道初速，锥角 2.5° 让水柱末端自然变宽
      minimumSpeed: speed * 0.96,
      maximumSpeed: speed * 1.04,
      // 锥角略放大：水柱更饱满，不是一根细线
      emitter: new Cesium.ConeEmitter(Cesium.Math.toRadians(5)),
      modelMatrix: Cesium.Matrix4.fromTranslationQuaternionRotationScale(
        origin,
        quat,
        Cesium.Cartesian3.ONE,
        new Cesium.Matrix4(),
      ),
      updateCallback: (particle, dt) => {
        Cesium.Cartesian3.multiplyByScalar(gravity, dt, gravityDelta);
        Cesium.Cartesian3.add(particle.velocity, gravityDelta, particle.velocity);
        return true;
      },
      sizeInMeters: true,
      loop: true,
      lifetime: 3600,
      blendOption: Cesium.BlendOption.ALPHA_BLEND,
      show: false,
    }),
  );
  disposables.push(() => scene.primitives.remove(jet));

  // 细白芯：只给水柱一个视觉骨架，宽度很小，不会变成"光束"
  const core = viewer.entities.add({
    show: false,
    polyline: {
      positions: points,
      width: 1.6,
      material: Cesium.Color.fromCssColorString("#EAF9FF").withAlpha(0.45),
    },
  });
  disposables.push(() => viewer.entities.remove(core));

  return {
    destroy: () => {
      disposables.forEach((fn) => fn());
    },
    setShow: (visible: boolean) => {
      jet.show = visible;
      core.show = visible;
    },
  };
}

/**
 * 落点水花：砸在火点上的一小簇水滴。
 * 重力方向用当地"下"，否则高纬度会斜着喷。
 */
function createSplash(position: Cesium.Cartesian3): Cesium.ParticleSystem {
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(position);
  const m = Cesium.Matrix4.toArray(enu, new Array(16) as number[]);
  const up = new Cesium.Cartesian3(m[8], m[9], m[10]);
  const gravity = Cesium.Cartesian3.multiplyByScalar(up, -9.8, new Cesium.Cartesian3());
  const delta = new Cesium.Cartesian3();

  return new Cesium.ParticleSystem({
    image: createDropletDataUri(),
    startColor: Cesium.Color.fromCssColorString("#DFF3FF").withAlpha(0.95),
    endColor: Cesium.Color.fromCssColorString("#9AD4FF").withAlpha(0),
    startScale: 0.4,
    endScale: 2.0,
    minimumParticleLife: 0.35,
    maximumParticleLife: 0.85,
    minimumSpeed: 5,
    maximumSpeed: 11,
    imageSize: new Cesium.Cartesian2(1.6, 1.6),
    emissionRate: 180,
    sizeInMeters: true,
    loop: true,
    lifetime: 3600,
    emitter: new Cesium.ConeEmitter(Cesium.Math.toRadians(62)),
    modelMatrix: Cesium.Matrix4.fromTranslation(position),
    updateCallback: (particle, dt) => {
      Cesium.Cartesian3.multiplyByScalar(gravity, dt, delta);
      Cesium.Cartesian3.add(particle.velocity, delta, particle.velocity);
      return true;
    },
    blendOption: Cesium.BlendOption.ALPHA_BLEND,
  });
}

/** 从末端往回截断，让车停在距火点 distance 米处 */
function truncateAtDistance(
  positions: Cesium.Cartesian3[],
  distance: number,
): Cesium.Cartesian3[] {
  if (positions.length < 3) return positions;

  let acc = 0;
  let cut = positions.length - 1;
  for (let i = positions.length - 1; i > 0; i--) {
    acc += Cesium.Cartesian3.distance(positions[i], positions[i - 1]);
    if (acc >= distance) {
      cut = i;
      break;
    }
  }
  return positions.slice(0, Math.max(2, cut));
}

/** 生成一个水滴贴图（避免额外引入资源文件） */
function createDropletDataUri(): string {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255,255,255,0.95)");
  gradient.addColorStop(0.45, "rgba(214,240,255,0.55)");
  gradient.addColorStop(1, "rgba(190,225,255,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL();
}
