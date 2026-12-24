/**
 * foliage.js — 叶片贴图与叶材质（移植自本工程 three.js 版 `src/mixed-grove.js`）
 *
 * 原工程近景树的观感来自两件事：
 *   1. `makeLeafTexture()` 用 canvas 画一簇 78 张叶片（含叶脉高光），带 alpha 镂空；
 *   2. 叶材质用 alphaTest 0.45 把非叶片像素直接 discard，再靠 alpha-to-coverage 抗锯齿。
 *
 * 这里把同一张图搬过来，并换成 Cesium 的自定义 Material：
 *   `czm_getMaterial` 里采样贴图，alpha 低于 cutoff 就 discard，颜色 = 贴图 × tint。
 * 贴图本身画成中性亮度，具体树种颜色由 tint 决定，方便一个图集服务多个树种。
 */

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

/**
 * 一簇叶片。底色偏中性（接近灰绿），实际颜色交给材质 tint。
 * @param {number} seed  不同 seed 得到不同叶簇，用来做树形变体
 * @param {number} size  纹理边长
 */
export function makeLeafTexture(seed = 11, size = 256, form = "broad") {
  const S = size;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext('2d');
  const rnd = mulberry32(seed);
  g.lineCap = 'round';

  // 细枝：几根从中心伸出的深色短线，让叶簇有骨架感
  for (let i = 0; i < 7; i++) {
    const a = rnd() * TAU;
    g.strokeStyle = 'rgba(96,84,62,1)';
    g.lineWidth = Math.max(1, S / 160);
    g.beginPath();
    g.moveTo(S / 2 + (rnd() - 0.5) * S * 0.08, S / 2 + (rnd() - 0.5) * S * 0.08);
    g.lineTo(S / 2 + Math.cos(a) * S * 0.37, S / 2 + Math.sin(a) * S * 0.37);
    g.stroke();
  }

  // 叶片，位置按 sqrt 分布（中心密、外缘疏）
  const k = S / 256;
  for (let i = 0; i < (form === "cone" ? 330 : 148); i++) {
    const a = rnd() * TAU;
    const r = Math.sqrt(rnd()) * S * 0.36;
    const x = S / 2 + Math.cos(a) * r;
    const y = S / 2 + Math.sin(a) * r;
    const len = (17 + rnd() * 16) * k;
    const wid = len * (form === "cone" ? 0.15 : 0.46 + rnd() * 0.14);
    const rot = a + (rnd() - 0.5) * 1.3;
    // 亮度在 0.42~0.86 之间浮动，tint 再乘上去；保留一点点色相差异
    const lum = 0.51 + rnd() * 0.43;
    const hueShift = (rnd() - 0.5) * 0.16;

    g.save();
    g.translate(x, y);
    g.rotate(rot);

    // 叶身
    g.fillStyle = `rgba(${Math.round(255 * lum * (1 - hueShift))},${Math.round(255 * lum)},${Math.round(255 * lum * 0.82)},1)`;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.45, -wid, len, 0);
    g.quadraticCurveTo(len * 0.45, wid, 0, 0);
    g.fill();

    // 上半叶高光
    g.fillStyle = `rgba(${Math.round(255 * Math.min(1, lum + 0.22) * (1 - hueShift))},${Math.round(255 * Math.min(1, lum + 0.22))},${Math.round(255 * Math.min(1, lum + 0.22) * 0.82)},0.5)`;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.45, -wid * 0.9, len, 0);
    g.quadraticCurveTo(len * 0.45, -wid * 0.1, 0, 0);
    g.fill();

    // 叶脉
    g.strokeStyle = `rgba(${Math.round(255 * Math.min(1, lum + 0.3))},${Math.round(255 * Math.min(1, lum + 0.3))},${Math.round(255 * Math.min(1, lum + 0.3) * 0.8)},0.55)`;
    g.lineWidth = Math.max(0.6, k * 0.8);
    g.beginPath();
    g.moveTo(1, 0);
    g.lineTo(len * 0.9, 0);
    g.stroke();
    g.restore();
  }

  // canvas 的 alpha 边缘是抗锯齿的，直接交给 alphaTest 会留下黑边，
  // 这里把半透明像素的 RGB 拉向叶色，避免边缘发黑。
  const img = g.getImageData(0, 0, S, S);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) {
      d[i] = 120; d[i + 1] = 140; d[i + 2] = 100;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

/**
 * 叶材质：贴图 alpha 低于 cutoff 的像素直接丢弃，颜色 = 贴图 × tint。
 *
 * 注意：Cesium 1.121 的 Material 对 sampler2D uniform 只认 URL/Resource/dataURI，
 * 直接塞 Cesium.Texture 会在构造阶段炸（读 undefined 的 indexOf）。
 * 所以这里把 canvas 转成 dataURI 再交给材质，Cesium 会自己异步加载。
 *
 * @param {object} C       Cesium 命名空间
 * @param {HTMLCanvasElement} canvas
 * @param {object} tint    Cesium.Color
 * @param {number} cutoff  alphaTest 阈值
 */
export function foliageMaterial(C, canvas, tint, cutoff = 0.42) {
  return new C.Material({
    fabric: {
      type: 'Foliage',
      uniforms: {
        image: canvas.toDataURL('image/png'),
        tint: new C.Cartesian3(tint.red, tint.green, tint.blue),
        cutoff,
      },
      source: `
        uniform sampler2D image;
        uniform vec3 tint;
        uniform float cutoff;
        czm_material czm_getMaterial(czm_materialInput materialInput) {
          czm_material material = czm_getDefaultMaterial(materialInput);
          vec4 texel = texture(image, materialInput.st);
          float footprint = max(length(dFdx(materialInput.st)),length(dFdy(materialInput.st))) * 256.0;
          if (texel.a < mix(cutoff,0.14,smoothstep(1.0,14.0,footprint))) {
            discard;
          }
          vec3 leaf = texel.rgb * tint;
          material.diffuse = leaf * 0.83;
          material.emission = leaf * 0.28;
          material.alpha = 1.0;
          return material;
        }
      `,
    },
    translucent: false,
  });
}
