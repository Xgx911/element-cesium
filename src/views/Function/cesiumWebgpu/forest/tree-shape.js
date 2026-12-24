/**
 * tree-shape.js — 树木几何体生成（纯数据，不含任何 Cesium 依赖）
 *
 * 从本工程 three.js 版 `src/mixed-grove.js` 的 `makeDeciduous` 移植并重写：
 *   · 树干：沿微弯折线扫掠的圆柱管道，根部膨大、向上收细，一定插进树冠里；
 *   · 主枝：从树干中上部伸向树冠簇，保证"干—冠"是连着的，不会出现悬空菱形；
 *   · 各档使用同一树形骨架，按距离调整枝条及双面叶簇数量。
 * 坐标：局部 ENU（x 东、y 北、z 天顶），底面 z=0，整体高度归一化为 1，
 * 水平方向按自然冠幅记录在返回值 width 里，实例化时再按冠幅/树高缩放。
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

/** 三角网格累加器。 */
export class MeshBuf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, u = 0, v = 0) {
    const l = Math.hypot(nx, ny, nz) || 1;
    this.p.push(x, y, z);
    this.n.push(nx / l, ny / l, nz / l);
    this.uv.push(u, v);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
}

/**
 * @param {number} seed  决定这棵树的随机形态
 * @param {'cone'|'broad'|'shrub'} form
 * @param {0|1|2} detail 0 最省 / 1 中等 / 2 带叶卡
 * @returns {{bark: MeshBuf, leaf: MeshBuf, width: number}}
 */
export function buildTreeParts(seed, form, detail) {
  const rnd = mulberry32(seed);
  const bark = new MeshBuf();
  const leaf = new MeshBuf();

  const H = 12;                                   // 建模用相对高度
  const isCone = form === 'cone';
  const isShrub = form === 'shrub';

  // 冠层尺寸：对照原工程（H≈16 时冠半径≈5~6、树干半径≈0.3）换算成 H 的比例
  const crownR = H * (isCone ? 0.24 : isShrub ? 0.30 : 0.30);
  const crownY = H * (isCone ? 0.50 : isShrub ? 0.22 : 0.60);
  // 树干顶端必须伸进冠层，否则会出现"棍子顶上飘一个球"
  const trunkTop = isCone ? H * 0.96 : crownY - crownR * 0.12;
  const r0 = H * (isShrub ? 0.026 : 0.017);

  // ---------------------------------------------------------------- 管道
  const tube = (buf, pts, radii, seg) => {
    const n = pts.length;
    const rings = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      // 竖直枝干使用固定参考轴，避免弯折时截面扭转。
      let rx = tz, ry = 0, rz = -tx;
      if (Math.hypot(rx, ry) < 1e-4) { rx = 1; ry = 0; rz = 0; }
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; ry /= rl; rz /= rl;
      const bx = ty * rz - tz * ry, by = tz * rx - tx * rz, bz = tx * ry - ty * rx;
      const ring = [];
      for (let j = 0; j <= seg; j++) {
        const ang = (j / seg) * Math.PI * 2;
        const cs = Math.cos(ang), sn = Math.sin(ang);
        const nx = rx * cs + bx * sn, ny = ry * cs + by * sn, nz = rz * cs + bz * sn;
        ring.push(buf.vert(pts[i][0] + nx * radii[i], pts[i][1] + ny * radii[i], pts[i][2] + nz * radii[i], nx, ny, nz));
      }
      rings.push(ring);
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const a = rings[i][j], b = rings[i][j + 1], c = rings[i + 1][j], d = rings[i + 1][j + 1];
        buf.tri(a, b, c); buf.tri(b, d, c);
      }
    }
  };

  // Cesium 关闭背面剔除，一张叶卡只需两个三角形。
  const card = (cx, cy, cz, size, nx, ny, nz) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    let ax = -ny, ay = nx, az = 0;
    if (Math.hypot(ax, ay) < 1e-4) { ax = 1; ay = 0; az = 0; }
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    const bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax;
    const h = size * 0.5;
    const pts = [
      [cx - ax * h - bx * h, cy - ay * h - by * h, cz - az * h - bz * h, 0, 0],
      [cx + ax * h - bx * h, cy + ay * h - by * h, cz + az * h - bz * h, 1, 0],
      [cx + ax * h + bx * h, cy + ay * h + by * h, cz + az * h + bz * h, 1, 1],
      [cx - ax * h + bx * h, cy - ay * h + by * h, cz - az * h + bz * h, 0, 1],
    ];
    const ids = pts.map(([x,y,z,u,v]) => leaf.vert(x,y,z,nx,ny,nz,u,v));
    leaf.tri(ids[0], ids[1], ids[2]);
    leaf.tri(ids[0], ids[2], ids[3]);
  };

  // ---------------------------------------------------------------- 树干
  const NS = detail >= 2 ? 6 : detail === 1 ? 4 : 3;
  const leanX = (rnd() - 0.5) * 0.09, leanY = (rnd() - 0.5) * 0.09;
  const trunkPts = [], trunkRadii = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    const z = t * trunkTop;
    trunkPts.push([
      leanX * z + Math.sin(t * 3 + seed) * 0.07,
      leanY * z + Math.cos(t * 2.5 + seed) * 0.06,
      z,
    ]);
    // 根部膨大 + 向上收细
    trunkRadii.push(r0 * (1 - 0.85 * t) * (1 + 0.5 * Math.exp(-Math.max(0, z) * 1.5)));
  }
  tube(bark, trunkPts, trunkRadii, detail >= 2 ? 7 : detail === 1 ? 5 : 4);

  const axis = z => {
    const u = Math.min(NS, z / trunkTop * NS);
    const i = Math.min(NS - 1, Math.floor(u));
    return trunkPts[i].map((x,j) => x + (trunkPts[i+1][j]-x)*(u-i));
  };
  const offset = ([x,y,z],a,r,h) => [x+r*Math.cos(a),y+r*Math.sin(a),z+h];
  // 独立随机序列保证加密叶簇时主枝的位置不变。
  const rand = mulberry32(seed ^ 0x23ac);
  const spray = (center, radius, count, scale) => {
    const phase = rand() * 6.28;
    for (let j=0;j<count;j++) {
      const a = phase + j * 2.39996;
      const dz = 1 - 2 * (j + 0.5) / count;
      const d = radius * (0.36 + 0.48 * rand());
      const point = offset(center,a,d*Math.sqrt(1-dz*dz),dz*d*0.84);
      card(...point,radius*scale*(0.9+rand()*0.24),Math.cos(a),Math.sin(a),dz*1.6+0.32);
    }
  };
  if (isCone) {
    for (let k=0;k<8;k++) {
      const t=k/7, z=H*(0.27+0.68*t);
      const r=crownR*(1.06-0.88*t)*(0.9+0.2*rnd());
      const base=axis(z);
      const arms=[4,6,8][detail];
      for(let j=0;j<arms;j++) {
        const a=k*2.4+j*2*Math.PI/arms+rand()*0.28;
        const length=r*(0.78+rand()*0.28);
        const tip=offset(base,a,length,length*(t*0.38-0.18+rand()*0.18));
        if(detail===2) tube(bark,[base,tip],[r0*(0.27-0.17*t),0.012],3);
        const size=length*0.86+0.52;
        card(...offset(base,a,length*0.54,(tip[2]-z)*0.6),size,
          Math.cos(a),Math.sin(a),0.65+rand()*1.5);
        if(detail) card(...tip,size*0.68,-Math.sin(a),Math.cos(a),rand());
        if(detail===2) card(...offset(base,a,length*0.28,0.22),size*0.75,
          Math.cos(a+1),Math.sin(a+1),0.18);
      }
    }
  } else {
    const count = isShrub ? 6 : 7;
    for(let i=0;i<count;i++) {
      const t=i/(count-1), a=i*2.39996+rnd()*0.55;
      const start=axis(trunkTop*((isShrub?0.06:0.42)+t*0.5));
      const len=crownR*(0.69+0.38*rnd())*(1-0.38*t);
      const tip=offset(start,a,len,crownY-start[2]+crownR*(t*0.93-0.33+0.35*rnd()));
      const mid=offset(start,a+0.28,len*0.46,(tip[2]-start[2])*0.55);
      const radius=crownR*(0.48+0.16*rnd());
      if(detail) tube(bark,[start,mid,tip],[r0*(0.52-0.24*t),r0*0.25,r0*0.07],detail+2);
      if(detail===2) {
        for(const sign of [-1,1]) {
          const fork=offset(mid,a+sign*0.83,len*0.59,(tip[2]-mid[2])*0.75);
          tube(bark,[mid,fork],[r0*0.2,r0*0.036],3);
          spray(fork,radius*0.63,7,1.37);
        }
      }
      spray(tip,radius,[4,10,18][detail],[1.92,1.48,1.12][detail]);
    }
    spray(axis(trunkTop),crownR*0.76,[6,12,20][detail],1.45);
  }

  // ---- 归一化：底面 z=0（树干基部不动），树高 1
  let maxZ = -Infinity, minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const buf of [bark, leaf]) {
    for (let i = 0; i < buf.p.length; i += 3) {
      const x = buf.p[i], y = buf.p[i + 1], z = buf.p[i + 2];
      if (z > maxZ) maxZ = z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  const s = 1 / (maxZ || 1);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  for (const buf of [bark, leaf]) {
    for (let i = 0; i < buf.p.length; i += 3) {
      buf.p[i] = (buf.p[i] - cx) * s;
      buf.p[i + 1] = (buf.p[i + 1] - cy) * s;
      // 冠层底部偶尔会略微低于地面，压到 z=0，避免树"扎"进地里
      buf.p[i + 2] = Math.max(0, buf.p[i + 2] * s);
    }
  }
  return { bark, leaf, width: Math.max(maxX - minX, maxY - minY) * s };
}
