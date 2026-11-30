var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
/*! BetterSky for Cesium 1.1.1. Copyright (c) 2026 sean kong (iamthek@qq.com). SPDX-License-Identifier: Apache-2.0. See LICENSE, NOTICE and THIRD_PARTY_NOTICES.md. */
/*!
 * Contains modified CesiumJS PostProcessStage code (Apache-2.0).
 * Copyright 2011-2026 CesiumJS Contributors.
 * Local changes: RenderPass, custom vertex shaders, uniform buffers and time slicing.
 * See THIRD_PARTY_NOTICES.md for the original attribution and license.
 */
var _a;
import { BoundingRectangle as e, BufferUsage as t, Cartesian2 as n, Cartesian3 as r, Cartesian4 as i, Cartographic as a, Check as o, ClearCommand as s, Color as c, ComponentDatatype as l, CullFace as u, DeveloperError as d, DrawCommand as f, Ellipsoid as p, Framebuffer as m, Geometry as h, GeometryAttribute as g, JulianDate as _, Math as v, Matrix3 as y, Matrix4 as b, MipmapHint as ee, PassState as x, PerspectiveFrustum as te, PixelDatatype as S, PixelFormat as C, PostProcessStageComposite as w, PostProcessStageSampleMode as T, PrimitiveType as E, RenderState as ne, Resource as re, Sampler as D, SceneMode as ie, ShaderProgram as ae, ShaderSource as oe, Simon1994PlanetaryPositions as se, Texture as O, TextureMagnificationFilter as ce, TextureMinificationFilter as k, TextureWrap as A, Transforms as le, VertexArray as ue, WebGLConstants as j, buildModuleUrl as de, combine as fe, createGuid as pe, defined as M, destroyObject as me } from "cesium";
import { Box3 as he, ByteType as ge, Data3DTexture as _e, DataTexture as N, DataTextureLoader as ve, DataUtils as ye, FloatType as be, HalfFloatType as xe, IntType as Se, LinearFilter as P, LinearSRGBColorSpace as Ce, Loader as F, Matrix4 as I, NearestFilter as we, NoColorSpace as Te, Object3D as L, RGBAFormat as Ee, RedFormat as De, RepeatWrapping as Oe, ShortType as ke, UnsignedByteType as Ae, UnsignedIntType as je, UnsignedShortType as Me, Vector2 as Ne, Vector3 as Pe } from "three";
function Fe(e3) {
  return e3._gl;
}
function Ie(e3) {
  return e3._textureFilterAnisotropic;
}
function Le(e3) {
  return e3.context.uniformState._cameraPosition;
}
function Re(e3) {
  return e3.postProcessStages._logDepthOptimization;
}
function ze(e3) {
  return e3._index;
}
function Be(e3) {
  let t2 = e3.view?.oit;
  if (!e3._environmentState?.useOIT || !t2) return;
  let n2 = e3.view.globeDepth?.colorFramebufferManager?.getColorTexture(0), r2 = t2._translucentMRTSupport ? t2._accumulationTexture : t2._revealageTexture;
  return n2 && r2 ? {
    color: n2,
    transmittance: r2,
    alphaChannel: !!t2._translucentMRTSupport
  } : void 0;
}
function Ve(e3) {
  if (!e3.useDepthPicking) return [];
  let t2 = e3.view, n2 = t2?.frustumCommandsList ?? [];
  return n2.some((e4, n3) => !t2.pickDepths?.[n3]?.framebuffer) ? [] : n2.map((n3, r2) => ({
    texture: t2.pickDepths[r2].framebuffer.getColorTexture(0),
    near: n3.near * (r2 === 0 ? 1 : e3.opaqueFrustumNearOffset),
    far: n3.far
  }));
}
function He(e3, t2, n2) {
  n2 != null && Array.isArray(e3._stages) && (e3._stages[n2] = e3._stages.pop(), t2._index = n2);
}
function Ue(e3) {
  e3._bind();
}
function R(e3) {
  e3._unBind();
}
function We(e3) {
  return e3 === S.HALF_FLOAT ? j.HALF_FLOAT : e3;
}
var Ge = /* @__PURE__ */ new WeakMap();
function Ke(e3, t2) {
  let n2 = Fe(t2);
  Ge.has(n2) || Ge.set(n2, new Proxy(n2, { get(e4, t3) {
    if (t3 === "getActiveUniform") return (t4, n4) => {
      let r2 = e4.getActiveUniform(t4, n4);
      return r2 && r2.type === e4.SAMPLER_2D_ARRAY ? {
        name: r2.name,
        size: r2.size,
        type: e4.SAMPLER_2D
      } : r2;
    };
    let n3 = Reflect.get(e4, t3, e4);
    return typeof n3 == "function" ? n3.bind(e4) : n3;
  } })), e3._gl = Ge.get(n2);
}
function qe(e3) {
  if (e3._betterSkyCallbacksInstalled) return;
  let t2 = e3._bind;
  e3._bind = function() {
    t2.call(this);
    let e4 = this._getActiveColorAttachments();
    this.onBindEvent && this.onBindEvent(e4), this.onDrawEvent && this.onDrawEvent(e4);
  }, e3._betterSkyCallbacksInstalled = true;
}
var Je = "\n\nuniform bool betterSkyLinearDepth;\n\nbool betterSkyHasDepth(float depth) {\n    return betterSkyLinearDepth ? depth > 0.0 : depth < 1.0;\n}\n\nvec4 betterSkyEyePosition(vec2 uv, float depth) {\n    if (!betterSkyLinearDepth) {\n        return czm_windowToEyeCoordinates(uv * czm_viewport.zw + czm_viewport.xy, depth);\n    }\n    vec3 ray = (czm_inverseProjection * vec4(uv * 2.0 - 1.0, 1.0, 1.0)).xyz;\n    return vec4(ray * (-depth / ray.z), 1.0);\n}\n", Ye = class {
  constructor(e3) {
    this.scene = e3, this.linear = false, this._nearFar = new n();
  }
  prepare(t2, n2) {
    let r2 = this.scene;
    if (r2.frameState?.useLogDepth ?? r2.logarithmicDepthBuffer) return this.linear = false, this._texture && this._releaseTarget(), this._frame = void 0, n2;
    let i2 = Ve(r2);
    if (this.linear = i2.length > 1, !this.linear) return n2;
    let { width: a2, height: o2 } = n2, l2 = r2.frameState.frameNumber;
    if (this._frame === l2 && this._texture?.width === a2 && this._texture?.height === o2) return this._texture;
    (this._texture?.width !== a2 || this._texture?.height !== o2) && (this._releaseTarget(), this._texture = new O({
      context: t2,
      width: a2,
      height: o2,
      pixelFormat: C.RED,
      pixelDatatype: S.FLOAT,
      flipY: false,
      sampler: new D({
        minificationFilter: k.NEAREST,
        magnificationFilter: ce.NEAREST
      })
    }), this._passState = new x(t2), this._passState.viewport = new e(0, 0, a2, o2), this._passState.framebuffer = new m({
      context: t2,
      colorTextures: [this._texture],
      destroyAttachments: false
    })), this._command || (this._command = t2.createViewportQuadCommand("\n                uniform sampler2D packedDepth;\n                uniform vec2 frustumNearFar;\n                in vec2 v_textureCoordinates;\n                void main() {\n                    float d = czm_unpackDepth(texture(packedDepth, v_textureCoordinates));\n                    if (d <= 0.0 || d >= 1.0) discard;\n                    float near = frustumNearFar.x;\n                    float far = frustumNearFar.y;\n                    out_FragColor = vec4(near * far / (far - d * (far - near)), 0.0, 0.0, 1.0);\n                }", {
      renderState: ne.fromCache({
        depthTest: { enabled: false },
        depthMask: false
      }),
      uniformMap: {
        packedDepth: () => this._source,
        frustumNearFar: () => this._nearFar
      }
    })), new s({ color: c.TRANSPARENT }).execute(t2, this._passState);
    for (let e3 = i2.length - 1; e3 >= 0; e3--) {
      let n3 = i2[e3];
      this._source = n3.texture, this._nearFar.x = n3.near, this._nearFar.y = n3.far, this._command.execute(t2, this._passState);
    }
    return this._frame = l2, this._texture;
  }
  _releaseTarget() {
    this._passState?.framebuffer?.destroy(), this._texture?.destroy(), this._passState = void 0, this._texture = void 0, this._frame = void 0;
  }
  destroy() {
    this._releaseTarget(), this._command?.shaderProgram?.destroy(), this._command = void 0;
  }
}, z = class extends n {
  set(e3, t2) {
    return this.x = e3, this.y = t2, this;
  }
  copy(e3) {
    return this.set(e3.x, e3.y);
  }
}, B = class extends r {
  set(e3, t2, n2) {
    return this.x = e3, this.y = t2, this.z = n2, this;
  }
  copy(e3) {
    return this.set(e3.x, e3.y, e3.z);
  }
  toArray() {
    return [
      this.x,
      this.y,
      this.z
    ];
  }
  applyMatrix4(e3) {
    let { x: t2, y: n2, z: r2 } = this, i2 = 1 / (e3[3] * t2 + e3[7] * n2 + e3[11] * r2 + e3[15]);
    return this.set((e3[0] * t2 + e3[4] * n2 + e3[8] * r2 + e3[12]) * i2, (e3[1] * t2 + e3[5] * n2 + e3[9] * r2 + e3[13]) * i2, (e3[2] * t2 + e3[6] * n2 + e3[10] * r2 + e3[14]) * i2);
  }
}, V = class extends i {
  set(e3, t2, n2, r2) {
    return this.x = e3, this.y = t2, this.z = n2, this.w = r2, this;
  }
  copy(e3) {
    return this.set(e3.x, e3.y, e3.z, e3.w);
  }
  toArray() {
    return [
      this.x,
      this.y,
      this.z,
      this.w
    ];
  }
}, H = class extends b {
  copy(e3) {
    return b.clone(e3, this);
  }
}, Xe = class {
  constructor({ onError: e3 } = {}) {
    this._entries = /* @__PURE__ */ new Map(), this._listeners = /* @__PURE__ */ new Set(), this._disposed = false, this._onError = e3, this._ready = Promise.resolve();
  }
  add({ id: e3, url: t2, required: n2 = true, load: r2 }) {
    !this._disposed && !this._entries.has(e3) && this._entries.set(e3, {
      id: e3,
      url: t2,
      required: n2,
      load: r2,
      status: "idle"
    });
  }
  get status() {
    return this.getState().status;
  }
  get errors() {
    return this.getState().errors;
  }
  get ready() {
    return this._ready;
  }
  get success() {
    return this._ready.then(() => {
      if (this._disposed) throw Object.assign(/* @__PURE__ */ Error("[BetterSky] Asset manager is disposed."), { name: "AbortError" });
    });
  }
  _outcome(e3, t2 = e3?.status ?? "idle") {
    let n2 = t2 === "error" ? [Object.freeze({
      id: e3.id,
      url: e3.url,
      required: e3.required,
      error: e3.error
    })] : [];
    return Object.freeze({
      status: t2,
      errors: Object.freeze(n2)
    });
  }
  _snapshot(e3) {
    let t2 = e3.map((e4) => e4.status), n2 = t2.includes("disposed") ? "disposed" : t2.includes("loading") ? "loading" : t2.includes("error") ? "error" : t2.length === 0 || t2.includes("idle") ? "idle" : "ready";
    return Object.freeze({
      status: n2,
      errors: Object.freeze(e3.flatMap((e4) => e4.errors))
    });
  }
  getState(e3 = [...this._entries.keys()]) {
    return this._disposed ? this._outcome(void 0, "disposed") : this._snapshot(e3.map((e4) => this._outcome(this._entries.get(e4))));
  }
  capture(e3, { start: t2 = false, retry: n2 = false } = {}) {
    if (this._disposed) return Promise.reject(Object.assign(/* @__PURE__ */ Error("[BetterSky] Asset manager is disposed."), { name: "AbortError" }));
    let r2 = /* @__PURE__ */ new Set();
    if (t2) for (let t3 of e3) (this._entries.get(t3)?.status ?? "idle") === "idle" && r2.add(t3);
    if (n2) for (let t3 of e3) {
      let e4 = this._entries.get(t3)?.status ?? "idle";
      (e4 === "idle" || e4 === "error") && r2.add(t3);
    }
    r2.size && this.start(r2);
    let i2 = e3.map((e4) => {
      let t3 = this._entries.get(e4);
      return t3?.status === "loading" ? t3.done : this._outcome(t3);
    });
    return Promise.all(i2).then((e4) => this._snapshot(e4));
  }
  subscribe(e3) {
    return this._disposed ? () => {
    } : (this._listeners.add(e3), () => this._listeners.delete(e3));
  }
  _notify() {
    let e3 = this.getState();
    for (let t2 of this._listeners) try {
      t2(e3);
    } catch (e4) {
      console.error(e4);
    }
  }
  start(e3 = [...this._entries.keys()]) {
    if (this._disposed) return Promise.resolve();
    for (let t2 of e3) {
      let e4 = this._entries.get(t2);
      if (!e4 || e4.status === "ready" || e4.status === "loading") continue;
      e4.status = "loading", e4.error = void 0, e4.done = new Promise((t3, n3) => {
        e4.resolve = t3, e4.reject = n3;
      });
      let n2;
      try {
        n2 = e4.load();
      } catch (e5) {
        n2 = Promise.reject(e5);
      }
      Promise.resolve(n2).then(() => this._finish(e4, true), (t3) => this._finish(e4, false, t3)), e4.done.catch(() => {
      });
    }
    return this._ready = Promise.all([...this._entries.values()].filter((e4) => e4.required && e4.status === "loading").map((e4) => e4.done)).then(() => void 0), this._notify(), this._ready;
  }
  _finish(e3, t2, n2) {
    if (!(this._disposed || e3.status !== "loading")) {
      if (e3.status = t2 ? "ready" : "error", e3.error = n2, e3.resolve(this._outcome(e3)), e3.resolve = void 0, e3.reject = void 0, !t2 && this._onError) try {
        this._onError(Object.freeze({
          id: e3.id,
          url: e3.url,
          required: e3.required,
          error: n2
        }));
      } catch (e4) {
        console.error(e4);
      }
      this._notify();
    }
  }
  retry() {
    let e3 = [...this._entries.values()].filter((e4) => e4.status === "error").map((e4) => e4.id);
    return this.start(e3), Promise.all(e3.map((e4) => this._entries.get(e4).done)).then(() => void 0);
  }
  dispose() {
    if (!this._disposed) {
      this._disposed = true;
      for (let e3 of this._entries.values()) e3.resolve?.(this._outcome(e3, "disposed")), e3.resolve = void 0, e3.reject = void 0;
      this._notify(), this._listeners.clear(), this._ready = Promise.resolve();
    }
  }
}, Ze = /* @__PURE__ */ new Map(), Qe = 6e4;
function $e(e3) {
  let t2 = globalThis.document?.baseURI ?? globalThis.location?.href;
  return t2 ? new URL(e3, t2).href : String(e3);
}
function et(e3, t2) {
  let n2 = $e(e3);
  Ze.get(n2)?.buffer === t2 && Ze.delete(n2);
}
function tt(e3, t2, { requestHeader: n2, withCredentials: r2 = false } = {}) {
  let i2 = $e(e3), a2 = Ze.get(i2);
  return a2 || (a2 = { listeners: /* @__PURE__ */ new Set() }, Ze.set(i2, a2), a2.promise = (async () => {
    let e4;
    try {
      let t3 = new AbortController(), o2 = () => {
        clearTimeout(e4), e4 = setTimeout(() => t3.abort(/* @__PURE__ */ Error(`Asset download timed out after ${Qe} ms without progress.`)), Qe);
      };
      o2();
      let s2 = await fetch(i2, {
        headers: n2,
        credentials: r2 ? "include" : "same-origin",
        signal: t3.signal
      });
      if (!s2.ok) throw Error(`HTTP ${s2.status} ${s2.statusText}`);
      o2();
      let c2;
      if (s2.body?.getReader) {
        let e5 = s2.body.getReader(), t4 = [], n3 = Number(s2.headers.get("Content-Length")) || 0, r3 = 0;
        try {
          for (; ; ) {
            let { done: i4, value: s3 } = await e5.read();
            if (i4) break;
            s3.byteLength > 0 && o2(), t4.push(s3), r3 += s3.byteLength;
            for (let e6 of a2.listeners) try {
              e6({
                lengthComputable: n3 > 0,
                loaded: r3,
                total: n3
              });
            } catch (e7) {
              console.error(e7);
            }
          }
        } finally {
          e5.releaseLock();
        }
        let i3 = new Uint8Array(r3), l2 = 0;
        for (let e6 of t4) i3.set(e6, l2), l2 += e6.byteLength;
        c2 = i3.buffer;
      } else c2 = await s2.arrayBuffer();
      return a2.buffer = c2, c2;
    } catch (e5) {
      throw Ze.get(i2) === a2 && Ze.delete(i2), Error(`[BetterSky] Failed to download asset: ${i2}`, { cause: e5 });
    } finally {
      clearTimeout(e4), a2.listeners.clear();
    }
  })()), t2 && !a2.buffer && a2.listeners.add(t2), a2.promise;
}
var nt = class {
  constructor({ restore: e3 = "always" } = {}) {
    if (e3 !== "always" && e3 !== "if-unchanged") throw TypeError("Unknown scene restore policy");
    this._restorePolicy = e3, this._entries = [];
  }
  write(e3, t2, n2) {
    if (!e3) return;
    let r2 = this._entries.find((n3) => n3.target === e3 && n3.key === t2);
    r2 || (r2 = {
      target: e3,
      key: t2,
      original: e3[t2],
      written: n2
    }, this._entries.push(r2)), r2.written = n2, e3[t2] = n2;
  }
  restore() {
    let e3 = this._entries;
    this._entries = [];
    let t2 = [];
    for (let { target: n2, key: r2, original: i2, written: a2 } of e3) try {
      (this._restorePolicy === "always" || n2[r2] === a2) && (n2[r2] = i2);
    } catch (e4) {
      t2.push(e4);
    }
    if (t2.length) throw AggregateError(t2, "Failed to restore scene settings");
  }
};
function rt(e3, t2 = "Resource cleanup failed") {
  let n2 = [];
  for (let t3 of e3) try {
    t3();
  } catch (e4) {
    n2.push(e4);
  }
  if (n2.length) throw AggregateError(n2, t2);
}
var U = (e3, t2) => e3 ?? t2;
U.EMPTY_OBJECT = Object.freeze({});
var W = class {
  constructor(e3 = {}) {
    let t2 = e3.context, n2 = e3.width, i2 = e3.height, a2 = e3.depth, o2 = e3.source, s2 = U(e3.useTexStorage, false), c2 = U(e3.preMultiplyAlpha, false), l2 = U(e3.flipY, false), u2 = U(e3.levels, 1), d2 = U(e3.unpackAlignment, 4), f2 = U(e3.pixelFormat, C.RGBA), p2 = U(e3.pixelDatatype, S.UNSIGNED_BYTE), m2 = f2;
    if (p2 === S.FLOAT) switch (f2) {
      case C.RGBA:
        m2 = j.RGBA32F;
        break;
      case C.RGB:
        m2 = j.R11F_G11F_B10F;
        break;
      case C.RG:
        m2 = j.RG32F;
        break;
      case C.RED:
        m2 = j.R32F;
        break;
      case C.R11F_G11F_B10F:
        m2 = j.R11F_G11F_B10F;
    }
    else if (p2 === S.HALF_FLOAT) switch (f2) {
      case C.RGBA:
        m2 = j.RGBA16F;
        break;
      case C.RGB:
        m2 = j.RGB16F;
        break;
      case C.RG:
        m2 = j.RG16F;
        break;
      case C.RED:
        m2 = j.R16F;
    }
    else if (p2 === S.UNSIGNED_BYTE) switch (f2) {
      case C.RED:
        m2 = j.R8;
        break;
      case C.RG:
        m2 = j.RG8;
        break;
      case C.RGBA:
        m2 = j.RGBA8;
    }
    else if (p2 === S.UNSIGNED_SHORT) switch (f2) {
      case C.RED_INTEGER:
        m2 = j.R16UI;
        break;
      case C.RG_INTEGER:
        m2 = j.RG16UI;
        break;
      case C.RGB_INTEGER:
        m2 = j.RGB16UI;
        break;
      case C.RGBA_INTEGER:
        m2 = j.RGBA16UI;
    }
    let h2 = true, g2 = Fe(t2), _2 = We(p2), v2 = U(e3.textureType, g2.TEXTURE_3D), y2 = g2.createTexture();
    if (g2.activeTexture(g2.TEXTURE0), g2.bindTexture(v2, y2), s2 && g2.texStorage3D(v2, u2, m2, n2, i2, a2), M(o2)) {
      if (M(o2.arrayBufferView)) {
        let e4 = o2.arrayBufferView;
        g2.pixelStorei(g2.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false), g2.pixelStorei(g2.UNPACK_FLIP_Y_WEBGL, false), l2 && (e4 = C.flipY(e4, f2, p2, n2, i2)), g2.pixelStorei(g2.UNPACK_ALIGNMENT, d2), s2 ? g2.texSubImage3D(v2, 0, 0, 0, 0, n2, i2, a2, f2, _2, e4) : g2.texImage3D(v2, 0, m2, n2, i2, a2, 0, f2, _2, e4);
      } else M(o2.framebuffer) ? (o2.framebuffer !== t2.defaultFramebuffer && Ue(o2.framebuffer), g2.copyTexImage2D(v2, 0, m2, o2.xOffset, o2.yOffset, n2, i2, 0), o2.framebuffer !== t2.defaultFramebuffer && R(o2.framebuffer)) : (g2.pixelStorei(g2.UNPACK_PREMULTIPLY_ALPHA_WEBGL, c2), g2.pixelStorei(g2.UNPACK_FLIP_Y_WEBGL, l2), s2 ? g2.texSubImage3D(v2, 0, 0, 0, 0, n2, i2, a2, f2, _2, o2.width ? o2.data : o2) : g2.texImage3D(v2, 0, m2, n2, i2, a2, 0, f2, _2, o2.width ? o2.data : o2));
    } else s2 || g2.texImage3D(v2, 0, m2, n2, i2, a2, 0, f2, _2, null), h2 = false;
    g2.bindTexture(v2, null), this._id = pe(), this._context = t2, this._sizeInBytes = it(f2, p2, n2, i2, a2), this._textureFilterAnisotropic = Ie(t2), this._textureTarget = v2, this._texture = y2, this._pixelFormat = f2, this._pixelDatatype = p2, this._internalFormat = m2, this._width = n2, this._height = i2, this._depth = a2, this._dimensions = new r(n2, i2, a2), this._hasMipmap = false, this._flipY = l2, this._levels = u2, this._preMultiplyAlpha = c2, this._initialized = h2, this._sampler = void 0, this.sampler = M(e3.sampler) ? e3.sampler : new D();
  }
};
function it(e3, t2, n2, r2, i2) {
  return n2 * r2 * i2 * C.componentsLength(e3) * S.sizeInBytes(t2);
}
W.create = function(e3) {
  return new W(e3);
}, Object.defineProperties(W.prototype, {
  id: { get: function() {
    return this._id;
  } },
  sampler: {
    get: function() {
      return this._sampler;
    },
    set: function(e3) {
      let t2 = e3.minificationFilter, n2 = e3.magnificationFilter, r2 = Fe(this._context), i2 = this._textureTarget;
      r2.activeTexture(r2.TEXTURE0), r2.bindTexture(i2, this._texture), r2.texParameteri(i2, r2.TEXTURE_MIN_FILTER, t2), r2.texParameteri(i2, r2.TEXTURE_MAG_FILTER, n2), r2.texParameteri(i2, r2.TEXTURE_WRAP_S, e3.wrapS), r2.texParameteri(i2, r2.TEXTURE_WRAP_T, e3.wrapT), r2.texParameteri(i2, r2.TEXTURE_WRAP_R, e3.wrapR), M(this._textureFilterAnisotropic) && r2.texParameteri(i2, this._textureFilterAnisotropic.TEXTURE_MAX_ANISOTROPY_EXT, e3.maximumAnisotropy), r2.bindTexture(i2, null), this._sampler = e3;
    }
  },
  pixelFormat: { get: function() {
    return this._pixelFormat;
  } },
  pixelDatatype: { get: function() {
    return this._pixelDatatype;
  } },
  dimensions: { get: function() {
    return this._dimensions;
  } },
  width: { get: function() {
    return this._width;
  } },
  height: { get: function() {
    return this._height;
  } },
  depth: { get: function() {
    return this._depth;
  } },
  sizeInBytes: { get: function() {
    return this._hasMipmap ? Math.floor(4 * this._sizeInBytes / 3) : this._sizeInBytes;
  } },
  _target: { get: function() {
    return this._textureTarget;
  } }
}), W.prototype.isDestroyed = function() {
  return false;
}, W.prototype.destroy = function() {
  return Fe(this._context).deleteTexture(this._texture), me(this);
}, W.prototype.fromFramebuffer = function(e3 = {}) {
  let t2 = e3.context, n2 = Fe(t2), r2 = U(e3.pixelFormat, C.RGB), i2 = U(e3.xOffset, 0), a2 = U(e3.yOffset, 0), o2 = U(e3.width, n2.drawingBufferWidth), s2 = U(e3.height, n2.drawingBufferHeight), c2 = U(e3.depth, 128), l2 = e3.framebuffer;
  return new W({
    context: t2,
    width: o2,
    height: s2,
    pixelFormat: r2,
    source: {
      framebuffer: M(l2) ? l2 : t2.defaultFramebuffer,
      xOffset: i2,
      yOffset: a2,
      width: o2,
      height: s2,
      depth: c2
    }
  });
}, W.prototype.generateMipmap = function(e3) {
  e3 = U(e3, ee.DONT_CARE), this._hasMipmap = true;
  let t2 = Fe(this._context), n2 = this._textureTarget;
  t2.hint(t2.GENERATE_MIPMAP_HINT, e3), t2.activeTexture(t2.TEXTURE0), t2.bindTexture(n2, this._texture), t2.generateMipmap(n2), t2.bindTexture(n2, null);
}, W.prototype.copyFrom = function(e3) {
  let t2 = U(e3.xOffset, 0), n2 = U(e3.yOffset, 0), r2 = U(e3.zOffset, 0);
  if (C.isDepthFormat(this._pixelFormat)) throw new d("Cannot call copyFrom when the texture pixel format is DEPTH_COMPONENT or DEPTH_STENCIL.");
  if (C.isCompressedFormat(this._pixelFormat)) throw new d("Cannot call copyFrom with a compressed texture pixel format.");
  let i2 = e3.source, a2 = this._context, o2 = Fe(a2), s2 = this._textureTarget;
  o2.activeTexture(o2.TEXTURE0), o2.bindTexture(s2, this._texture);
  let c2 = U(i2.width, this._width), l2 = U(i2.height, this._height), u2 = U(i2.depth, this._depth), f2 = i2.arrayBufferView, p2 = this._pixelFormat, m2 = this._pixelDatatype, h2 = We(m2), g2 = this._preMultiplyAlpha, _2 = this._flipY, v2 = U(e3.skipColorSpaceConversion, false), y2 = 4;
  M(f2) && (y2 = C.alignmentInBytes(p2, m2, c2)), o2.pixelStorei(o2.UNPACK_ALIGNMENT, y2), v2 ? o2.pixelStorei(o2.UNPACK_COLORSPACE_CONVERSION_WEBGL, o2.NONE) : o2.pixelStorei(o2.UNPACK_COLORSPACE_CONVERSION_WEBGL, o2.BROWSER_DEFAULT_WEBGL), M(f2) ? (o2.pixelStorei(o2.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false), o2.pixelStorei(o2.UNPACK_FLIP_Y_WEBGL, false), _2 && (f2 = C.flipY(f2, p2, m2, c2, l2))) : (o2.pixelStorei(o2.UNPACK_PREMULTIPLY_ALPHA_WEBGL, g2), o2.pixelStorei(o2.UNPACK_FLIP_Y_WEBGL, _2)), o2.texSubImage3D(s2, 0, t2, n2, r2, c2, l2, u2, p2, h2, M(f2) ? f2 : i2), this._initialized = true, o2.bindTexture(s2, null);
};
var at = '\n#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\nin vec2 v_textureCoordinates;\nuniform sampler2D depthTexture;\nuniform sampler2D colorTexture;\nuniform sampler2D sceneCoverageTexture;\nuniform sampler2D sceneTransmittanceTexture;\nuniform bool sceneHasOit;\nuniform bool sceneOitMrt;\nlayout(location = 1) out vec4 out_sceneBase;\nuniform sampler2D positionTexture;\nuniform vec2 resolution;\nuniform float cameraNear;\nuniform vec3 globeNormal;\nuniform float cameraHeight;\nuniform float aerialPerspectiveStrength;\nuniform float cloudVisibility;\nuniform vec4 u_customDarkParam;\n#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n    #define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\nfloat viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {\n    return ( viewZ + near ) / ( near - far );\n}\nfloat orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {\n    return depth * ( near - far ) - near;\n}\nfloat viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {\n    return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );\n}\nfloat perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {\n    return ( near * far ) / ( ( far - near ) * depth - far );\n}\nfloat getViewZ(const in float depth) {\n\n    float near = czm_currentFrustum.x;\n    float far = czm_currentFrustum.y;\n    return ( near * far ) / ( ( far - near ) * depth - far );\n}\nprecision highp sampler2DArray;\n\nfloat reverseLogDepth(const float depth, const float near, const float far) {\n  #ifdef USE_LOGDEPTHBUF\n  float d = pow(2.0, depth * log2(far + 1.0)) - 1.0;\n  float a = far / (far - near);\n  float b = far * near / (near - far);\n  return a + b / d;\n  #else // USE_LOGDEPTHBUF\n  return depth;\n  #endif // USE_LOGDEPTHBUF\n}\n\nfloat linearizeDepth(const float depth, const float near, const float far) {\n  float ndc = depth * 2.0 - 1.0;\n  return 2.0 * near * far / (far + near - ndc * (far - near));\n}\n\n#if !defined(saturate)\n#define saturate(a) clamp(a, 0.0, 1.0)\n#endif // !defined(saturate)\nvec3 hash32(vec2 p) {\n    vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));\n    p3 += dot(p3, p3.yxz+33.33);\n    return fract((p3.xxy+p3.yzz)*p3.zyx);\n}\nfloat remap(const float x, const float min1, const float max1, const float min2, const float max2) {\n  return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\n\nvec2 remap(const vec2 x, const vec2 min1, const vec2 max1, const vec2 min2, const vec2 max2) {\n  return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\n\nvec3 remap(const vec3 x, const vec3 min1, const vec3 max1, const vec3 min2, const vec3 max2) {\n  return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\n\nvec4 remap(const vec4 x, const vec4 min1, const vec4 max1, const vec4 min2, const vec4 max2) {\n  return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\n\nfloat remapClamped(\n  const float x,\n  const float min1,\n  const float max1,\n  const float min2,\n  const float max2\n) {\n  return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\n\nvec2 remapClamped(\n  const vec2 x,\n  const vec2 min1,\n  const vec2 max1,\n  const vec2 min2,\n  const vec2 max2\n) {\n  return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\n\nvec3 remapClamped(\n  const vec3 x,\n  const vec3 min1,\n  const vec3 max1,\n  const vec3 min2,\n  const vec3 max2\n) {\n  return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\n\nvec4 remapClamped(\n  const vec4 x,\n  const vec4 min1,\n  const vec4 max1,\n  const vec4 min2,\n  const vec4 max2\n) {\n  return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\n\nfloat remap(const float x, const float min1, const float max1) {\n  return (x - min1) / (max1 - min1);\n}\n\nvec2 remap(const vec2 x, const vec2 min1, const vec2 max1) {\n  return (x - min1) / (max1 - min1);\n}\n\nvec3 remap(const vec3 x, const vec3 min1, const vec3 max1) {\n  return (x - min1) / (max1 - min1);\n}\n\nvec4 remap(const vec4 x, const vec4 min1, const vec4 max1) {\n  return (x - min1) / (max1 - min1);\n}\n\nfloat remapClamped(const float x, const float min1, const float max1) {\n  return saturate((x - min1) / (max1 - min1));\n}\n\nvec2 remapClamped(const vec2 x, const vec2 min1, const vec2 max1) {\n  return saturate((x - min1) / (max1 - min1));\n}\n\nvec3 remapClamped(const vec3 x, const vec3 min1, const vec3 max1) {\n  return saturate((x - min1) / (max1 - min1));\n}\n\nvec4 remapClamped(const vec4 x, const vec4 min1, const vec4 max1) {\n  return saturate((x - min1) / (max1 - min1));\n}\n\nvec2 signNotZero(vec2 v) {\n  return vec2(v.x >= 0.0 ? 1.0 : -1.0, v.y >= 0.0 ? 1.0 : -1.0);\n}\n\nvec2 packNormalToVec2(vec3 v) {\n  vec2 p = v.xy * (1.0 / (abs(v.x) + abs(v.y) + abs(v.z)));\n  return v.z <= 0.0\n    ? (1.0 - abs(p.yx)) * signNotZero(p)\n    : p;\n}\n\nvec3 unpackVec2ToNormal(vec2 e) {\n  vec3 v = vec3(e.xy, 1.0 - abs(e.x) - abs(e.y));\n  if (v.z < 0.0) {\n    v.xy = (1.0 - abs(v.yx)) * signNotZero(v.xy);\n  }\n  return normalize(v);\n}\n vec4 clipToEye(vec2 uv, float depth) {\n    vec2 xy = vec2((uv.x * 2.0 - 1.0), ((1.0 - uv.y) * 2.0 - 1.0));\n    vec4 posEC = czm_inverseProjection * vec4(xy, depth, 1.0);\n    posEC = posEC / posEC.w;\n    return posEC;\n}\nvec3 screenToView(\n  const vec2 uv,\n  const float depth,\n  const float viewZ,\n  const mat4 projectionMatrix,\n  const mat4 inverseProjectionMatrix\n) {\n  vec4 clip = vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);\n  float clipW = projectionMatrix[2][3] * viewZ + projectionMatrix[3][3];\n  clip *= clipW;\n  return (inverseProjectionMatrix * clip).xyz;\n}\n\n#ifdef HAS_SHADOW\nfloat raySphereFirstIntersection(\n  const vec3 origin,\n  const vec3 direction,\n  const vec3 center,\n  const float radius\n) {\n  vec3 a = origin - center;\n  float b = 2.0 * dot(direction, a);\n  float c = dot(a, a) - radius * radius;\n  float discriminant = b * b - 4.0 * c;\n  return discriminant < 0.0\n    ? -1.0\n    : (-b - sqrt(discriminant)) * 0.5;\n}\n\nfloat raySphereFirstIntersection(const vec3 origin, const vec3 direction, const float radius) {\n  return raySphereFirstIntersection(origin, direction, vec3(0.0), radius);\n}\n\nvec4 raySphereFirstIntersection(\n  const vec3 origin,\n  const vec3 direction,\n  const vec3 center,\n  const vec4 radius\n) {\n  vec3 a = origin - center;\n  float b = 2.0 * dot(direction, a);\n  vec4 c = dot(a, a) - radius * radius;\n  vec4 discriminant = b * b - 4.0 * c;\n  vec4 mask = step(discriminant, vec4(0.0));\n  return mix((-b - sqrt(max(vec4(0.0), discriminant))) * 0.5, vec4(-1.0), mask);\n}\n\nvec4 raySphereFirstIntersection(const vec3 origin, const vec3 direction, const vec4 radius) {\n  return raySphereFirstIntersection(origin, direction, vec3(0.0), radius);\n}\n\nfloat raySphereSecondIntersection(\n  const vec3 origin,\n  const vec3 direction,\n  const vec3 center,\n  const float radius\n) {\n  vec3 a = origin - center;\n  float b = 2.0 * dot(direction, a);\n  float c = dot(a, a) - radius * radius;\n  float discriminant = b * b - 4.0 * c;\n  return discriminant < 0.0\n    ? -1.0\n    : (-b + sqrt(discriminant)) * 0.5;\n}\n\nfloat raySphereSecondIntersection(const vec3 origin, const vec3 direction, const float radius) {\n  return raySphereSecondIntersection(origin, direction, vec3(0.0), radius);\n}\n\nvec4 raySphereSecondIntersection(\n  const vec3 origin,\n  const vec3 direction,\n  const vec3 center,\n  const vec4 radius\n) {\n  vec3 a = origin - center;\n  float b = 2.0 * dot(direction, a);\n  vec4 c = dot(a, a) - radius * radius;\n  vec4 discriminant = b * b - 4.0 * c;\n  vec4 mask = step(discriminant, vec4(0.0));\n  return mix((-b + sqrt(max(vec4(0.0), discriminant))) * 0.5, vec4(-1.0), mask);\n}\n\nvec4 raySphereSecondIntersection(const vec3 origin, const vec3 direction, const vec4 radius) {\n  return raySphereSecondIntersection(origin, direction, vec3(0.0), radius);\n}\n\nvoid raySphereIntersections(\n  const vec3 origin,\n  const vec3 direction,\n  const vec3 center,\n  const float radius,\n  out float intersection1,\n  out float intersection2\n) {\n  vec3 a = origin - center;\n  float b = 2.0 * dot(direction, a);\n  float c = dot(a, a) - radius * radius;\n  float discriminant = b * b - 4.0 * c;\n  if (discriminant < 0.0) {\n    intersection1 = -1.0;\n    intersection2 = -1.0;\n    return;\n  } else {\n    float Q = sqrt(discriminant);\n    intersection1 = (-b - Q) * 0.5;\n    intersection2 = (-b + Q) * 0.5;\n  }\n}\n\nvoid raySphereIntersections(\n  const vec3 origin,\n  const vec3 direction,\n  const float radius,\n  out float intersection1,\n  out float intersection2\n) {\n  raySphereIntersections(origin, direction, vec3(0.0), radius, intersection1, intersection2);\n}\n\nvoid raySphereIntersections(\n  const vec3 origin,\n  const vec3 direction,\n  const vec3 center,\n  const vec4 radius,\n  out vec4 intersection1,\n  out vec4 intersection2\n) {\n  vec3 a = origin - center;\n  float b = 2.0 * dot(direction, a);\n  vec4 c = dot(a, a) - radius * radius;\n  vec4 discriminant = b * b - 4.0 * c;\n  vec4 mask = step(discriminant, vec4(0.0));\n  vec4 Q = sqrt(max(vec4(0.0), discriminant));\n  intersection1 = mix((-b - Q) * 0.5, vec4(-1.0), mask);\n  intersection2 = mix((-b + Q) * 0.5, vec4(-1.0), mask);\n}\n\nvoid raySphereIntersections(\n  const vec3 origin,\n  const vec3 direction,\n  const vec4 radius,\n  out vec4 intersection1,\n  out vec4 intersection2\n) {\n  raySphereIntersections(origin, direction, vec3(0.0), radius, intersection1, intersection2);\n}\n\n#ifndef SHADOW_CASCADE_COUNT\n#error "SHADOW_CASCADE_COUNT macro must be defined."\n#endif // SHADOW_CASCADE_COUNT\n\nint getCascadeIndex(\n  const mat4 viewMatrix,\n  const vec3 worldPosition,\n  const vec2 intervals[SHADOW_CASCADE_COUNT],\n  const float near,\n  const float far\n) {\n  vec4 viewPosition = viewMatrix * vec4(worldPosition, 1.0);\n  float depth = viewZToOrthographicDepth(viewPosition.z, near, far);\n  vec2 interval;\n  \n    #if 0 < SHADOW_CASCADE_COUNT\n    interval = intervals[0];\n    if (depth >= interval.x && depth < interval.y) {\n      return 0;\n    }\n    #endif // 0 < SHADOW_CASCADE_COUNT\n  \n    #if 1 < SHADOW_CASCADE_COUNT\n    interval = intervals[1];\n    if (depth >= interval.x && depth < interval.y) {\n      return 1;\n    }\n    #endif // 1 < SHADOW_CASCADE_COUNT\n  \n    #if 2 < SHADOW_CASCADE_COUNT\n    interval = intervals[2];\n    if (depth >= interval.x && depth < interval.y) {\n      return 2;\n    }\n    #endif // 2 < SHADOW_CASCADE_COUNT\n  \n    #if 3 < SHADOW_CASCADE_COUNT\n    interval = intervals[3];\n    if (depth >= interval.x && depth < interval.y) {\n      return 3;\n    }\n    #endif // 3 < SHADOW_CASCADE_COUNT\n  \n  return SHADOW_CASCADE_COUNT - 1;\n}\n\nvec3 getCascadeBlend(\n  const mat4 viewMatrix,\n  const vec3 worldPosition,\n  const vec2 intervals[SHADOW_CASCADE_COUNT],\n  const float near,\n  const float far\n) {\n  vec4 viewPosition = viewMatrix * vec4(worldPosition, 1.0);\n  float depth = viewZToOrthographicDepth(viewPosition.z, near, far);\n\n  vec2 interval;\n  float intervalCenter;\n  float closestEdge;\n  float margin;\n  int nextIndex = -1;\n  int prevIndex = -1;\n  float alpha = 0.0;\n\n  \n    #if 0 < SHADOW_CASCADE_COUNT\n    interval = intervals[0];\n    intervalCenter = (interval.x + interval.y) * 0.5;\n    closestEdge = depth < intervalCenter ? interval.x : interval.y;\n    margin = max(closestEdge * closestEdge * 0.5, 1e-6);\n    interval += margin * vec2(-0.5, 0.5);\n\n    #if 0 < SHADOW_CASCADE_COUNT - 1\n    if (depth >= interval.x && depth < interval.y) {\n      prevIndex = nextIndex;\n      nextIndex = 0;\n      alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n    }\n    #else // 0 < SHADOW_CASCADE_COUNT - 1\n\n    if (depth >= interval.x) {\n      prevIndex = nextIndex;\n      nextIndex = 0;\n      alpha = saturate((depth - interval.x) / margin);\n    }\n    #endif // 0 < SHADOW_CASCADE_COUNT - 1\n    #endif // 0 < SHADOW_CASCADE_COUNT\n  \n    #if 1 < SHADOW_CASCADE_COUNT\n    interval = intervals[1];\n    intervalCenter = (interval.x + interval.y) * 0.5;\n    closestEdge = depth < intervalCenter ? interval.x : interval.y;\n    margin = max(closestEdge * closestEdge * 0.5, 1e-6);\n    interval += margin * vec2(-0.5, 0.5);\n\n    #if 1 < SHADOW_CASCADE_COUNT - 1\n    if (depth >= interval.x && depth < interval.y) {\n      prevIndex = nextIndex;\n      nextIndex = 1;\n      alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n    }\n    #else // 1 < SHADOW_CASCADE_COUNT - 1\n\n    if (depth >= interval.x) {\n      prevIndex = nextIndex;\n      nextIndex = 1;\n      alpha = saturate((depth - interval.x) / margin);\n    }\n    #endif // 1 < SHADOW_CASCADE_COUNT - 1\n    #endif // 1 < SHADOW_CASCADE_COUNT\n  \n    #if 2 < SHADOW_CASCADE_COUNT\n    interval = intervals[2];\n    intervalCenter = (interval.x + interval.y) * 0.5;\n    closestEdge = depth < intervalCenter ? interval.x : interval.y;\n    margin = max(closestEdge * closestEdge * 0.5, 1e-6);\n    interval += margin * vec2(-0.5, 0.5);\n\n    #if 2 < SHADOW_CASCADE_COUNT - 1\n    if (depth >= interval.x && depth < interval.y) {\n      prevIndex = nextIndex;\n      nextIndex = 2;\n      alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n    }\n    #else // 2 < SHADOW_CASCADE_COUNT - 1\n\n    if (depth >= interval.x) {\n      prevIndex = nextIndex;\n      nextIndex = 2;\n      alpha = saturate((depth - interval.x) / margin);\n    }\n    #endif // 2 < SHADOW_CASCADE_COUNT - 1\n    #endif // 2 < SHADOW_CASCADE_COUNT\n  \n    #if 3 < SHADOW_CASCADE_COUNT\n    interval = intervals[3];\n    intervalCenter = (interval.x + interval.y) * 0.5;\n    closestEdge = depth < intervalCenter ? interval.x : interval.y;\n    margin = max(closestEdge * closestEdge * 0.5, 1e-6);\n    interval += margin * vec2(-0.5, 0.5);\n\n    #if 3 < SHADOW_CASCADE_COUNT - 1\n    if (depth >= interval.x && depth < interval.y) {\n      prevIndex = nextIndex;\n      nextIndex = 3;\n      alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n    }\n    #else // 3 < SHADOW_CASCADE_COUNT - 1\n\n    if (depth >= interval.x) {\n      prevIndex = nextIndex;\n      nextIndex = 3;\n      alpha = saturate((depth - interval.x) / margin);\n    }\n    #endif // 3 < SHADOW_CASCADE_COUNT - 1\n    #endif // 3 < SHADOW_CASCADE_COUNT\n  \n\n  return vec3(float(nextIndex), float(prevIndex), alpha);\n}\n\nfloat interleavedGradientNoise(const vec2 coord) {\n  const vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);\n  return fract(magic.z * fract(dot(coord, magic.xy)));\n}\n\nvec2 vogelDisk(const int index, const int sampleCount, const float phi) {\n  const float goldenAngle = 2.39996322972865332;\n  float r = sqrt(float(index) + 0.5) / sqrt(float(sampleCount));\n  float theta = float(index) * goldenAngle + phi;\n  return r * vec2(cos(theta), sin(theta));\n}\n\n#endif // HAS_SHADOW\nuniform vec3 u_solar_irradiance;\nuniform float u_sun_angular_radius;\nuniform float u_bottom_radius;\nuniform float u_top_radius;\nuniform vec3 u_rayleigh_scattering;\nuniform vec3 u_mie_scattering;\nuniform float u_mie_phase_function_g;\nuniform float u_mu_s_min;\nuniform float u_max_rayleigh_shadow_length;\n\nuniform sampler2D u_transmittance_texture;\nuniform sampler3D u_scattering_texture;\nuniform sampler3D u_single_mie_scattering_texture;\nuniform sampler2D u_irradiance_texture;\n\n/**\n * Copyright (c) 2017 Eric Bruneton\n * All rights reserved.\n *\n * Redistribution and use in source and binary forms, with or without\n * modification, are permitted provided that the following conditions\n * are met:\n * 1. Redistributions of source code must retain the above copyright\n *    notice, this list of conditions and the following disclaimer.\n * 2. Redistributions in binary form must reproduce the above copyright\n *    notice, this list of conditions and the following disclaimer in the\n *    documentation and/or other materials provided with the distribution.\n * 3. Neither the name of the copyright holders nor the names of its\n *    contributors may be used to endorse or promote products derived from\n *    this software without specific prior written permission.\n *\n * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\n * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\n * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE\n * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE\n * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR\n * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF\n * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS\n * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN\n * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)\n * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF\n * THE POSSIBILITY OF SUCH DAMAGE.\n *\n * Precomputed Atmospheric Scattering\n * Copyright (c) 2008 INRIA\n * All rights reserved.\n *\n * Redistribution and use in source and binary forms, with or without\n * modification, are permitted provided that the following conditions\n * are met:\n * 1. Redistributions of source code must retain the above copyright\n *    notice, this list of conditions and the following disclaimer.\n * 2. Redistributions in binary form must reproduce the above copyright\n *    notice, this list of conditions and the following disclaimer in the\n *    documentation and/or other materials provided with the distribution.\n * 3. Neither the name of the copyright holders nor the names of its\n *    contributors may be used to endorse or promote products derived from\n *    this software without specific prior written permission.\n *\n * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\n * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\n * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE\n * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE\n * LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR\n * CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF\n * SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS\n * INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN\n * CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)\n * ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF\n * THE POSSIBILITY OF SUCH DAMAGE.\n */\n\nfloat ClampCosine(float mu) {\n  return clamp(mu, float(-1.0), float(1.0));\n}\n\nfloat ClampDistance(float d) {\n  return max(d, 0.0);\n}\n\nfloat ClampRadius(float r) {\n  return clamp(r, u_bottom_radius, u_top_radius);\n}\n\nfloat SafeSqrt(float a) {\n  return sqrt(max(a, 0.0));\n}\n\nfloat DistanceToTopAtmosphereBoundary(float r, float mu) {\n  float discriminant = r * r * (mu * mu - 1.0) + u_top_radius * u_top_radius;\n  return ClampDistance(-r * mu + SafeSqrt(discriminant));\n}\n\nfloat DistanceToBottomAtmosphereBoundary(const float r, const float mu) {\n  float discriminant = r * r * (mu * mu - 1.0) + u_bottom_radius * u_bottom_radius;\n  return ClampDistance(-r * mu - SafeSqrt(discriminant));\n}\nbool RayIntersectsGround(float r, float mu) {\n  return mu < 0.0 && r * r * (mu * mu - 1.0) + u_bottom_radius * u_bottom_radius >= 0.0;\n}\n\nfloat GetTextureCoordFromUnitRange(float x, int texture_size) {\n  return 0.5 / float(texture_size) + x * (1.0 - 1.0 / float(texture_size));\n}\n\nvec2 GetTransmittanceTextureUvFromRMu(float r, float mu) {\n  float H = sqrt(u_top_radius * u_top_radius - u_bottom_radius * u_bottom_radius);\n  float rho = SafeSqrt(r * r - u_bottom_radius * u_bottom_radius);\n  float d = DistanceToTopAtmosphereBoundary(r, mu);\n  float d_min = u_top_radius - r;\n  float d_max = rho + H;\n  float x_mu = (d - d_min) / (d_max - d_min);\n  float x_r = rho / H;\n  return vec2(\n    GetTextureCoordFromUnitRange(x_mu, TRANSMITTANCE_TEXTURE_WIDTH),\n    GetTextureCoordFromUnitRange(x_r, TRANSMITTANCE_TEXTURE_HEIGHT)\n  );\n}\n\nvec3 GetTransmittanceToTopAtmosphereBoundary(\n  const sampler2D u_transmittance_texture,\n  float r,\n  float mu\n) {\n  vec2 uv = GetTransmittanceTextureUvFromRMu(r, mu);\n  return vec3(texture(u_transmittance_texture, uv));\n}\n\nvec3 GetTransmittance(\n  const sampler2D u_transmittance_texture,\n  float r,\n  float mu,\n  float d,\n  bool ray_r_mu_intersects_ground\n) {\n  float r_d = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n  float mu_d = ClampCosine((r * mu + d) / r_d);\n  if (ray_r_mu_intersects_ground) {\n    return min(\n      GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r_d, -mu_d) /\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, -mu),\n      vec3(1.0)\n    );\n  } else {\n    return min(\n      GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu) /\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r_d, mu_d),\n      vec3(1.0)\n    );\n  }\n}\n\nvec3 GetTransmittanceToSun(const sampler2D u_transmittance_texture, float r, float mu_s) {\n  float sin_theta_h = u_bottom_radius / r;\n  float cos_theta_h = -sqrt(max(1.0 - sin_theta_h * sin_theta_h, 0.0));\n  return GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu_s) *\n  smoothstep(\n    -sin_theta_h * u_sun_angular_radius,\n    sin_theta_h * u_sun_angular_radius,\n    mu_s - cos_theta_h\n  );\n}\n\nfloat RayleighPhaseFunction(float nu) {\n  float k = 3.0 / (16.0 * PI);\n  return k * (1.0 + nu * nu);\n}\n\nfloat MiePhaseFunction(float g, float nu) {\n  float k = 3.0 / (8.0 * PI) * (1.0 - g * g) / (2.0 + g * g);\n  return k * (1.0 + nu * nu) / pow(1.0 + g * g - 2.0 * g * nu, 1.5);\n}\n\nvec4 GetScatteringTextureUvwzFromRMuMuSNu(\n  float r,\n  float mu,\n  float mu_s,\n  float nu,\n  bool ray_r_mu_intersects_ground\n) {\n  float H = sqrt(u_top_radius * u_top_radius - u_bottom_radius * u_bottom_radius);\n  float rho = SafeSqrt(r * r - u_bottom_radius * u_bottom_radius);\n  float u_r = GetTextureCoordFromUnitRange(rho / H, SCATTERING_TEXTURE_R_SIZE);\n  float r_mu = r * mu;\n  float discriminant = r_mu * r_mu - r * r + u_bottom_radius * u_bottom_radius;\n  float u_mu;\n  if (ray_r_mu_intersects_ground) {\n    float d = -r_mu - SafeSqrt(discriminant);\n    float d_min = r - u_bottom_radius;\n    float d_max = rho;\n    u_mu =\n      0.5 -\n      0.5 *\n        GetTextureCoordFromUnitRange(\n          d_max == d_min\n            ? 0.0\n            : (d - d_min) / (d_max - d_min),\n          SCATTERING_TEXTURE_MU_SIZE / 2\n        );\n  } else {\n    float d = -r_mu + SafeSqrt(discriminant + H * H);\n    float d_min = u_top_radius - r;\n    float d_max = rho + H;\n    u_mu =\n      0.5 +\n      0.5 *\n        GetTextureCoordFromUnitRange((d - d_min) / (d_max - d_min), SCATTERING_TEXTURE_MU_SIZE / 2);\n  }\n  float d = DistanceToTopAtmosphereBoundary(u_bottom_radius, mu_s);\n  float d_min = u_top_radius - u_bottom_radius;\n  float d_max = H;\n  float a = (d - d_min) / (d_max - d_min);\n  float D = DistanceToTopAtmosphereBoundary(u_bottom_radius, u_mu_s_min);\n  float A = (D - d_min) / (d_max - d_min);\n  float u_mu_s = GetTextureCoordFromUnitRange(\n    max(1.0 - a / A, 0.0) / (1.0 + a),\n    SCATTERING_TEXTURE_MU_S_SIZE\n  );\n  float u_nu = (nu + 1.0) / 2.0;\n  return vec4(u_nu, u_mu_s, u_mu, u_r);\n}\n\nvec2 GetIrradianceTextureUvFromRMuS(float r, float mu_s) {\n  float x_r = (r - u_bottom_radius) / (u_top_radius - u_bottom_radius);\n  float x_mu_s = mu_s * 0.5 + 0.5;\n  return vec2(\n    GetTextureCoordFromUnitRange(x_mu_s, IRRADIANCE_TEXTURE_WIDTH),\n    GetTextureCoordFromUnitRange(x_r, IRRADIANCE_TEXTURE_HEIGHT)\n  );\n}\n\nvec3 GetIrradiance(const sampler2D u_irradiance_texture, float r, float mu_s) {\n  vec2 uv = GetIrradianceTextureUvFromRMuS(r, mu_s);\n  return vec3(texture(u_irradiance_texture, uv));\n}\n\nvec3 GetExtrapolatedSingleMieScattering(const vec4 scattering) {\n  if (scattering.r <= 0.0) {\n    return vec3(0.0);\n  }\n  return scattering.rgb *\n  scattering.a /\n  scattering.r *\n  (u_rayleigh_scattering.r / u_mie_scattering.r) *\n  (u_mie_scattering / u_rayleigh_scattering);\n}\n\nvec3 GetCombinedScattering(\n  const sampler3D u_scattering_texture,\n  const sampler3D u_single_mie_scattering_texture,\n  float r,\n  float mu,\n  float mu_s,\n  float nu,\n  bool ray_r_mu_intersects_ground,\n  out vec3 single_mie_scattering\n) {\n  vec4 uvwz = GetScatteringTextureUvwzFromRMuMuSNu(r, mu, mu_s, nu, ray_r_mu_intersects_ground);\n  float tex_coord_x = uvwz.x * float(SCATTERING_TEXTURE_NU_SIZE - 1);\n  float tex_x = floor(tex_coord_x);\n  float lerp = tex_coord_x - tex_x;\n  vec3 uvw0 = vec3((tex_x + uvwz.y) / float(SCATTERING_TEXTURE_NU_SIZE), uvwz.z, uvwz.w);\n  vec3 uvw1 = vec3((tex_x + 1.0 + uvwz.y) / float(SCATTERING_TEXTURE_NU_SIZE), uvwz.z, uvwz.w);\n  vec4 combined_scattering =\n    texture(u_scattering_texture, uvw0) * (1.0 - lerp) + texture(u_scattering_texture, uvw1) * lerp;\n  vec3 scattering = vec3(combined_scattering);\n  single_mie_scattering = GetExtrapolatedSingleMieScattering(combined_scattering);\n  return scattering;\n}\n\nvec3 GetSkyRadiance(\n  const sampler2D u_transmittance_texture,\n  const sampler3D u_scattering_texture,\n  const sampler3D u_single_mie_scattering_texture,\n  vec3 camera,\n  const vec3 view_ray,\n  float shadow_length,\n  const vec3 sun_direction,\n  out vec3 transmittance\n) {\n  float r = length(camera);\n  float rmu = dot(camera, view_ray);\n  float distance_to_top_atmosphere_boundary =\n    -rmu - SafeSqrt(rmu * rmu - r * r + u_top_radius * u_top_radius);\n  if (distance_to_top_atmosphere_boundary > 0.0) {\n    camera = camera + view_ray * distance_to_top_atmosphere_boundary;\n    r = u_top_radius;\n    rmu += distance_to_top_atmosphere_boundary;\n  } else if (r > u_top_radius) {\n    transmittance = vec3(1.0);\n    return vec3(0.0);\n  }\n  float mu = rmu / r;\n  float mu_s = dot(camera, sun_direction) / r;\n  float nu = dot(view_ray, sun_direction);\n  bool ray_r_mu_intersects_ground = RayIntersectsGround(r, mu);\n  transmittance = ray_r_mu_intersects_ground\n    ? vec3(0.0)\n    : GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu);\n  vec3 single_mie_scattering;\n  vec3 scattering;\n\n  if (shadow_length == 0.0) {\n    scattering = GetCombinedScattering(\n      u_scattering_texture,\n      u_single_mie_scattering_texture,\n      r,\n      mu,\n      mu_s,\n      nu,\n      ray_r_mu_intersects_ground,\n      single_mie_scattering\n    );\n  } else {\n\n    float rayleigh_shadow_length = min(shadow_length, u_max_rayleigh_shadow_length);\n    float d = rayleigh_shadow_length;\n\n    float r_p = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n    float mu_p = (r * mu + d) / r_p;\n    float mu_s_p = (r * mu_s + d * nu) / r_p;\n    scattering = GetCombinedScattering(\n      u_scattering_texture,\n      u_single_mie_scattering_texture,\n      r_p,\n      mu_p,\n      mu_s_p,\n      nu,\n      ray_r_mu_intersects_ground,\n      single_mie_scattering\n    );\n\n    vec3 rayleigh_transmittance = GetTransmittance(\n      u_transmittance_texture,\n      r,\n      mu,\n      rayleigh_shadow_length,\n      ray_r_mu_intersects_ground\n    );\n\n    d = shadow_length;\n    r_p = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n    mu_p = (r * mu + d) / r_p;\n    mu_s_p = (r * mu_s + d * nu) / r_p;\n    GetCombinedScattering(\n      u_scattering_texture,\n      u_single_mie_scattering_texture,\n      r_p,\n      mu_p,\n      mu_s_p,\n      nu,\n      ray_r_mu_intersects_ground,\n      single_mie_scattering\n    );\n    vec3 mie_transmittance = GetTransmittance(\n\n      u_transmittance_texture,\n      r,\n      mu,\n      shadow_length,\n      ray_r_mu_intersects_ground\n    );\n\n    scattering = scattering * rayleigh_transmittance;\n    single_mie_scattering = single_mie_scattering * mie_transmittance;\n  }\n  return scattering * RayleighPhaseFunction(nu) +\n  single_mie_scattering * MiePhaseFunction(u_mie_phase_function_g, nu);\n}\n\nvec3 GetSkyRadianceToPoint(\n  const sampler2D u_transmittance_texture,\n  const sampler3D u_scattering_texture,\n  const sampler3D u_single_mie_scattering_texture,\n  vec3 camera,\n  const vec3 point,\n  float shadow_length,\n  const vec3 sun_direction,\n  out vec3 transmittance\n) {\n  vec3 view_ray = normalize(point - camera);\n  float r = length(camera);\n  float rmu = dot(camera, view_ray);\n  float distance_to_top_atmosphere_boundary =\n    -rmu - sqrt(rmu * rmu - r * r + u_top_radius * u_top_radius);\n  if (distance_to_top_atmosphere_boundary > 0.0) {\n    camera = camera + view_ray * distance_to_top_atmosphere_boundary;\n    r = u_top_radius;\n    rmu += distance_to_top_atmosphere_boundary;\n  }\n  float mu = rmu / r;\n  float mu_s = dot(camera, sun_direction) / r;\n  float nu = dot(view_ray, sun_direction);\n  float d = length(point - camera);\n  bool ray_r_mu_intersects_ground = RayIntersectsGround(r, mu);\n\n  if (!ray_r_mu_intersects_ground) {\n    float mu_horiz = -SafeSqrt(1.0 - u_bottom_radius / r * (u_bottom_radius / r));\n    mu = max(mu, mu_horiz + 0.004);\n  }\n\n  transmittance = GetTransmittance(u_transmittance_texture, r, mu, d, ray_r_mu_intersects_ground);\n  vec3 single_mie_scattering;\n  vec3 scattering = GetCombinedScattering(\n    u_scattering_texture,\n    u_single_mie_scattering_texture,\n    r,\n    mu,\n    mu_s,\n    nu,\n    ray_r_mu_intersects_ground,\n    single_mie_scattering\n  );\n  d = max(d - shadow_length, 0.0);\n  float r_p = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n  float mu_p = (r * mu + d) / r_p;\n  float mu_s_p = (r * mu_s + d * nu) / r_p;\n  vec3 single_mie_scattering_p;\n  vec3 scattering_p = GetCombinedScattering(\n    u_scattering_texture,\n    u_single_mie_scattering_texture,\n    r_p,\n    mu_p,\n    mu_s_p,\n    nu,\n    ray_r_mu_intersects_ground,\n    single_mie_scattering_p\n  );\n  vec3 shadow_transmittance = transmittance;\n  if (shadow_length > 0.0) {\n    shadow_transmittance = GetTransmittance(\n      u_transmittance_texture,\n      r,\n      mu,\n      d,\n      ray_r_mu_intersects_ground\n    );\n  }\n  scattering = scattering - shadow_transmittance * scattering_p;\n  single_mie_scattering = single_mie_scattering - shadow_transmittance * single_mie_scattering_p;\n  single_mie_scattering = GetExtrapolatedSingleMieScattering(\n    vec4(scattering, single_mie_scattering.r)\n  );\n  single_mie_scattering = single_mie_scattering * smoothstep(float(0.0), float(0.01), mu_s);\n  return scattering * RayleighPhaseFunction(nu) +\n  single_mie_scattering * MiePhaseFunction(u_mie_phase_function_g, nu);\n}\n\nvec3 GetSunAndSkyIrradiance(\n  const sampler2D u_transmittance_texture,\n  const sampler2D u_irradiance_texture,\n  const vec3 point,\n  const vec3 sun_direction,\n  out vec3 sky_irradiance\n) {\n  float r = length(point);\n  float mu_s = dot(point, sun_direction) / r;\n  sky_irradiance = GetIrradiance(u_irradiance_texture, r, mu_s);\n  return u_solar_irradiance * GetTransmittanceToSun(u_transmittance_texture, r, mu_s);\n}\n\nvec3 GetSunAndSkyIrradiance(\n  const sampler2D u_transmittance_texture,\n  const sampler2D u_irradiance_texture,\n  const vec3 point,\n  const vec3 normal,\n  const vec3 sun_direction,\n  out vec3 sky_irradiance\n) {\n  float r = length(point);\n  float mu_s = dot(point, sun_direction) / r;\n  sky_irradiance =\n    GetIrradiance(u_irradiance_texture, r, mu_s) * (1.0 + dot(normal, point) / r) * 0.5;\n\n  #ifdef SUNLIGHT_CULL\n    vec3 sun_irradiance = u_solar_irradiance * GetTransmittanceToSun(u_transmittance_texture, r, mu_s);\n  #else\n    vec3 sun_irradiance = u_solar_irradiance * GetTransmittanceToSun(u_transmittance_texture, r, mu_s) * max(dot(normal, sun_direction), 0.0);\n  #endif\n  #ifdef DARKLIGHT\n    return max(sun_irradiance, u_solar_irradiance* u_customDarkParam.y) ;\n  #else \n    return sun_irradiance;\n  #endif\n}\n\nvec3 GetSolarRadiance() {\n  vec3 radiance = u_solar_irradiance / (PI * u_sun_angular_radius * u_sun_angular_radius);\n  #ifdef PHOTOMETRIC\n  radiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  #endif // PHOTOMETRIC\n  return radiance;\n}\n\nvec3 GetSkyRadiance(\n  vec3 camera,\n  vec3 view_ray,\n  float shadow_length,\n  vec3 sun_direction,\n  out vec3 transmittance\n) {\n  vec3 radiance = GetSkyRadiance(\n    u_transmittance_texture,\n    u_scattering_texture,\n    u_single_mie_scattering_texture,\n    camera,\n    view_ray,\n    shadow_length,\n    sun_direction,\n    transmittance\n  );\n\n  #ifdef DARKLIGHT\n     radiance = mix(radiance * u_customDarkParam.x, radiance, step(-0.09, dot(normalize(camera), sun_direction)));\n  #endif\n  #ifdef PHOTOMETRIC\n  radiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  #endif // PHOTOMETRIC\n  return radiance;\n}\n\nvec3 GetSkyRadianceToPoint(\n  vec3 camera,\n  vec3 point,\n  float shadow_length,\n  vec3 sun_direction,\n  out vec3 transmittance\n) {\n  vec3 inscatter = GetSkyRadianceToPoint(\n    u_transmittance_texture,\n    u_scattering_texture,\n    u_single_mie_scattering_texture,\n    camera,\n    point,\n    shadow_length,\n    sun_direction,\n    transmittance\n  );\n  #ifdef PHOTOMETRIC\n  inscatter *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  #endif // PHOTOMETRIC\n  return inscatter;\n}\n\nvec3 GetSunAndSkyIrradiance(vec3 point, vec3 sun_direction, out vec3 sky_irradiance) {\n  vec3 sun_irradiance = GetSunAndSkyIrradiance(\n    u_transmittance_texture,\n    u_irradiance_texture,\n    point,\n    sun_direction,\n    sky_irradiance\n  );\n  #ifdef PHOTOMETRIC\n  sun_irradiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  sky_irradiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  #endif // PHOTOMETRIC\n  return sun_irradiance;\n}\n\nvec3 GetSunAndSkyIrradiance(vec3 point, vec3 normal, vec3 sun_direction, out vec3 sky_irradiance) {\n  vec3 sun_irradiance = GetSunAndSkyIrradiance(\n    u_transmittance_texture,\n    u_irradiance_texture,\n    point,\n    normal,\n    sun_direction,\n    sky_irradiance\n  );\n  #ifdef PHOTOMETRIC\n  sun_irradiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  sky_irradiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  #endif // PHOTOMETRIC\n  return sun_irradiance;\n}\n\nvec3 getLunarRadiance(const float moonAngularRadius) {\n\n  vec3 radiance = u_solar_irradiance * 0.000002 / (PI * moonAngularRadius * moonAngularRadius);\n  #ifdef PHOTOMETRIC\n  radiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n  #endif // PHOTOMETRIC\n  return radiance;\n}\n\nfloat intersectSphere(const vec3 ray, const vec3 point, const float radius) {\n  vec3 P = -point;\n  float PoR = dot(P, ray);\n  float D = dot(P, P) - radius * radius;\n  return -PoR - sqrt(PoR * PoR - D);\n}\n\nfloat orenNayarDiffuse(const vec3 L, const vec3 V, const vec3 N) {\n  float NoL = dot(N, L);\n  float NoV = dot(N, V);\n  float s = dot(L, V) - NoL * NoV;\n  float t = mix(1.0, max(NoL, NoV), step(0.0, s));\n  return max(0.0, NoL) * (0.62406015 + 0.41284404 * s / t);\n}\n\nvec3 getSkyRadiance(\n  const vec3 cameraPosition,\n  const vec3 rayDirection,\n  float shadowLength,\n  const vec3 sunDirection,\n  const vec3 moonDirection,\n  const float moonAngularRadius,\n  const float lunarRadianceScale\n) {\n  vec3 transmittance;\n  vec3 radiance = GetSkyRadiance(\n    cameraPosition,\n    rayDirection,\n    shadowLength,\n    sunDirection,\n    transmittance\n  );\n\n  #ifdef PERSPECTIVE_CAMERA\n\n  #if defined(SUN) || defined(MOON)\n  vec3 ddx = dFdx(rayDirection);\n  vec3 ddy = dFdy(rayDirection);\n  float fragmentAngle = length(ddx + ddy) / length(rayDirection);\n  #endif // defined(SUN) || defined(MOON)\n\n  #ifdef SUN\n\n  float viewDotSun = clamp(dot(rayDirection, sunDirection), -1.0, 1.0);\n  float sunEdgeWidth = max(fwidth(viewDotSun), 1e-7);\n  float solarVisibility = smoothstep(\n    cos(u_sun_angular_radius) - sunEdgeWidth,\n    cos(u_sun_angular_radius) + sunEdgeWidth,\n    viewDotSun\n  );\n  radiance += transmittance * GetSolarRadiance() * solarVisibility;\n  #endif // SUN\n\n  #ifdef MOON\n  float intersection = intersectSphere(rayDirection, moonDirection, moonAngularRadius);\n  if (intersection > 0.0) {\n    vec3 normal = normalize(moonDirection - rayDirection * intersection);\n    float diffuse = orenNayarDiffuse(-sunDirection, rayDirection, normal);\n    float viewDotMoon = dot(rayDirection, moonDirection);\n    float angle = acos(clamp(viewDotMoon, -1.0, 1.0));\n    float antialias = smoothstep(moonAngularRadius, moonAngularRadius - fragmentAngle, angle);\n    radiance +=\n      transmittance *\n      getLunarRadiance(moonAngularRadius) *\n      lunarRadianceScale *\n      diffuse *\n      antialias;\n  }\n  #endif // MOON\n\n  #endif // PERSPECTIVE_CAMERA\n\n  return radiance;\n}\n\nuniform sampler2D normalBuffer;\n\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\nuniform mat4 inverseProjectionMatrix;\nuniform mat4 inverseViewMatrix;\nuniform float bottomRadius;\nuniform vec3 ellipsoidCenter;\nuniform mat4 inverseEllipsoidMatrix;\nuniform vec3 sunDirection;\nvec3 moonDirection;\nuniform float moonAngularRadius;\nuniform float lunarRadianceScale;\nuniform float irradianceScale;\nuniform float idealSphereAlpha;\n\n#ifdef HAS_OVERLAY\nuniform sampler2D overlayBuffer;\n#endif // HAS_OVERLAY\n\n#ifdef HAS_SHADOW\nuniform sampler2DArray shadowBuffer;\nuniform vec2 shadowIntervals[SHADOW_CASCADE_COUNT];\nuniform mat4 shadowMatrices[SHADOW_CASCADE_COUNT];\nuniform mat4 inverseShadowMatrices[SHADOW_CASCADE_COUNT];\nuniform float shadowFar;\nuniform float shadowTopHeight;\nuniform float shadowRadius;\nuniform sampler3D stbnTexture;\nuniform int frame;\n#endif // HAS_SHADOW\n\n#ifdef HAS_SHADOW_LENGTH\nuniform sampler2D shadowLengthBuffer;\n#endif // HAS_SHADOW_LENGTH\n\nin vec3 vCameraPosition;\nin vec3 vRayDirection;\nin vec3 vEllipsoidCenter;\nin vec3 vGeometryEllipsoidCenter;\nin vec3 vEllipsoidRadiiSquared;\n\nvec3 readNormal(const vec2 uv) {\n  #ifdef OCT_ENCODED_NORMAL\n    return unpackVec2ToNormal(texture(normalBuffer, uv).xy);\n  #else // OCT_ENCODED_NORMAL\n    return 2.0 * texture(normalBuffer, uv).xyz - 1.0;\n  #endif // OCT_ENCODED_NORMAL\n}\n\nvoid correctGeometricError(inout vec3 positionECEF, inout vec3 normalECEF) {\n\n  vec3 sphereNormal = normalize(positionECEF / vEllipsoidRadiiSquared);\n  vec3 spherePosition = u_bottom_radius * sphereNormal;\n  normalECEF = mix(normalECEF, sphereNormal, idealSphereAlpha);\n\n  positionECEF = mix(positionECEF, spherePosition, idealSphereAlpha);\n}\n\n#if defined(SUN_IRRADIANCE) || defined(SKY_IRRADIANCE)\n\nvec3 getSunSkyIrradiance(\n  const vec3 positionECEF,\n  const vec3 normal,\n  const vec3 inputColor,\n  const float sunTransmittance\n) {\n\n  vec3 albedo = inputColor * irradianceScale * RECIPROCAL_PI;\n  vec3 skyIrradiance;\n  vec3 sunIrradiance = GetSunAndSkyIrradiance(positionECEF, normal, sunDirection, skyIrradiance);\n\n  #ifdef HAS_SHADOW\n  sunIrradiance *= sunTransmittance;\n  #endif // HAS_SHADOW\n\n  #if defined(SUN_IRRADIANCE) && defined(SKY_IRRADIANCE)\n  return albedo * (sunIrradiance + skyIrradiance);\n  #elif defined(SUN_IRRADIANCE)\n  return albedo * sunIrradiance;\n  #elif defined(SKY_IRRADIANCE)\n  return albedo * skyIrradiance;\n  #endif // defined(SUN_IRRADIANCE) && defined(SKY_IRRADIANCE)\n}\n\n#endif // defined(SUN_IRRADIANCE) || defined(SKY_IRRADIANCE)\n\n#if defined(TRANSMITTANCE) || defined(INSCATTER)\n\nvoid applyTransmittanceInscatter(const vec3 positionECEF, float shadowLength, inout vec3 sceneColor, out vec3 radiance) {\n  radiance = vec3(0.0);\n  vec3 transmittance;\n  vec3 inscatter = GetSkyRadianceToPoint(\n    vCameraPosition - vGeometryEllipsoidCenter,\n    positionECEF,\n    shadowLength,\n    sunDirection,\n    transmittance\n  );\n  #ifdef TRANSMITTANCE\n  sceneColor *= mix(vec3(1.0), transmittance, aerialPerspectiveStrength);\n  #endif // TRANSMITTANCE\n  #ifdef INSCATTER\n  radiance = inscatter * aerialPerspectiveStrength;\n  #endif // INSCATTER\n}\n\n#endif // defined(TRANSMITTANCE) || defined(INSCATTER)\n\n#ifdef HAS_SHADOW\n\nfloat getSTBN() {\n  ivec3 size = textureSize(stbnTexture, 0);\n  vec3 scale = 1.0 / vec3(size);\n  return texture(stbnTexture, vec3(gl_FragCoord.xy, float(frame % size.z)) * scale).r;\n}\n\nvec2 getShadowUv(const vec3 worldPosition, const int cascadeIndex) {\n  vec4 clip = shadowMatrices[cascadeIndex] * vec4(worldPosition, 1.0);\n  clip /= clip.w;\n  return clip.xy * 0.5 + 0.5;\n}\n\nfloat getDistanceToShadowTop(const vec3 positionECEF) {\n\n  return raySphereSecondIntersection(\n    positionECEF / METER_TO_LENGTH_UNIT, // TODO: Make units consistent\n    sunDirection,\n    vec3(0.0),\n    bottomRadius + shadowTopHeight\n  );\n}\n\nfloat readShadowOpticalDepth(const vec2 uv, const float distanceToTop, const int cascadeIndex) {\n\n  vec4 shadow = texture(shadowBuffer, vec3(uv, float(cascadeIndex)));\n\n  return min(shadow.b, shadow.g * max(0.0, distanceToTop - shadow.r));\n}\n\nfloat sampleShadowOpticalDepthPCF(\n  const vec3 worldPosition,\n  const float distanceToTop,\n  const float radius,\n  const int cascadeIndex\n) {\n  vec2 uv = getShadowUv(worldPosition, cascadeIndex);\n  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {\n    return 0.0;\n  }\n\n  vec2 texelSize = vec2(1.0) / vec2(textureSize(shadowBuffer, 0).xy);\n  float sum = 0.0;\n\n  vec2 offset;\n  \n    #if 0 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      0,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 0 < SHADOW_SAMPLE_COUNT\n  \n    #if 1 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      1,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 1 < SHADOW_SAMPLE_COUNT\n  \n    #if 2 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      2,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 2 < SHADOW_SAMPLE_COUNT\n  \n    #if 3 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      3,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 3 < SHADOW_SAMPLE_COUNT\n  \n    #if 4 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      4,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 4 < SHADOW_SAMPLE_COUNT\n  \n    #if 5 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      5,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 5 < SHADOW_SAMPLE_COUNT\n  \n    #if 6 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      6,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 6 < SHADOW_SAMPLE_COUNT\n  \n    #if 7 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      7,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 7 < SHADOW_SAMPLE_COUNT\n  \n    #if 8 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      8,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 8 < SHADOW_SAMPLE_COUNT\n  \n    #if 9 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      9,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 9 < SHADOW_SAMPLE_COUNT\n  \n    #if 10 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      10,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 10 < SHADOW_SAMPLE_COUNT\n  \n    #if 11 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      11,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 11 < SHADOW_SAMPLE_COUNT\n  \n    #if 12 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      12,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 12 < SHADOW_SAMPLE_COUNT\n  \n    #if 13 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      13,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 13 < SHADOW_SAMPLE_COUNT\n  \n    #if 14 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      14,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 14 < SHADOW_SAMPLE_COUNT\n  \n    #if 15 < SHADOW_SAMPLE_COUNT\n    offset = vogelDisk(\n      15,\n      SHADOW_SAMPLE_COUNT,\n      0.0\n    );\n    sum += exp(-max(readShadowOpticalDepth(uv + offset * radius * texelSize, distanceToTop, cascadeIndex), 0.0));\n    #endif // 15 < SHADOW_SAMPLE_COUNT\n  \n\n  return -log(max(sum / float(SHADOW_SAMPLE_COUNT), 1e-6));\n}\n\nfloat sampleShadowOpticalDepth(\n  const vec3 worldPosition,\n  const vec3 positionECEF,\n  const float radius\n) {\n  float distanceToTop = getDistanceToShadowTop(positionECEF);\n  if (distanceToTop <= 0.0) {\n    return 0.0;\n  }\n\n  vec3 cascadeBlend = getCascadeBlend(\n    viewMatrix, worldPosition, shadowIntervals, cameraNear, shadowFar\n  );\n  int nextIndex = int(cascadeBlend.x);\n  int prevIndex = int(cascadeBlend.y);\n  float alpha = cascadeBlend.z;\n  float nextDepth = nextIndex >= 0 && alpha > 0.0\n    ? sampleShadowOpticalDepthPCF(worldPosition, distanceToTop, radius, nextIndex)\n    : 0.0;\n  if (alpha >= 1.0) return nextDepth;\n  float prevDepth = prevIndex >= 0\n    ? sampleShadowOpticalDepthPCF(worldPosition, distanceToTop, radius, prevIndex)\n    : 0.0;\n\n  return -log(max(mix(exp(-prevDepth), exp(-nextDepth), alpha), 1e-6));\n}\n\nfloat getShadowRadius(const vec3 worldPosition) {\n  vec4 clip = shadowMatrices[0] * vec4(worldPosition, 1.0);\n  clip /= clip.w;\n\n  vec2 shadowSize = vec2(textureSize(shadowBuffer, 0));\n  vec3 offset = vec3(2.0 / shadowSize, 0.0);\n  vec4 clipX = clip + offset.xzzz;\n  vec4 clipY = clip + offset.zyzz;\n\n  vec4 worldX = inverseShadowMatrices[0] * clipX;\n  vec4 worldY = inverseShadowMatrices[0] * clipY;\n\n  mat4 viewProjectionMatrix = projectionMatrix * viewMatrix;\n  vec4 projected = viewProjectionMatrix * vec4(worldPosition, 1.0);\n  vec4 projectedX = viewProjectionMatrix * worldX;\n  vec4 projectedY = viewProjectionMatrix * worldY;\n  projected /= projected.w;\n  projectedX /= projectedX.w;\n  projectedY /= projectedY.w;\n\n  vec2 center = (projected.xy * 0.5 + 0.5) * resolution;\n  vec2 offsetX = (projectedX.xy * 0.5 + 0.5) * resolution;\n  vec2 offsetY = (projectedY.xy * 0.5 + 0.5) * resolution;\n  float size = max(length(offsetX - center), length(offsetY - center));\n\n  return remapClamped(size, 10.0, 50.0, 1.5, max(1.5, shadowRadius));\n}\n\n#endif // HAS_SHADOW\n#ifdef ENABLE_SNOWEFFECT\n    uniform sampler2D snowCoverMaskMap;\n    uniform vec4 snowCoverParam;\n    float calcSnowCoverage(float snow_coverage,float max_snow_coverage,vec3 normalWC,float z_mask){\n        float normal_z=normalWC.z;\n        normal_z=clamp(normal_z*1.01,0.,1.);\n        float final_snow_coverage=clamp(snow_coverage,0.,max_snow_coverage);\n        final_snow_coverage=clamp(final_snow_coverage*normal_z,0.,1.);\n        return final_snow_coverage;\n    }\n    float calcSnowCoverageWithMaskTexture(float finalSnowCoverage,float heightValue,float snow_scatter_value,float snow_scatter_alpha,float tighten_value){\n        float scatter_value=mix(heightValue,snow_scatter_value,snow_scatter_alpha);\n        return clamp((tighten_value+1.)*finalSnowCoverage-tighten_value*scatter_value,0.,1.);\n    }\n    float calcSnowAlpha(vec3 normalWC,float snow_coverage,float z_mask){\n        return clamp((normalWC.z+z_mask)*5.,0.,1.)*snow_coverage;\n    }\n    vec3 calcFinalBaseColor(vec3 baseColor,vec3 snow_baseColor,float snowAlpha){\n        return mix(baseColor,snow_baseColor,snowAlpha);\n    }\n    vec3 renderSnowEffect(vec2 uv, in vec3 normalWC, in vec3 diffuse) {\n        uv = uv*snowCoverParam.z;\n        vec3 snowMaskValue = texture(snowCoverMaskMap, uv).rgb;\n        const float max_snow_coverage = 1.;\n        const float z_mask = 0.;\n        float snowCoverage = calcSnowCoverage(snowCoverParam.x, max_snow_coverage, normalWC, z_mask);\n        const float heightValue = .5;\n        float snow_scatter_value = snowMaskValue.g;\n        const float snow_scatter_alpha = .5;\n        snowCoverage = calcSnowCoverageWithMaskTexture(snowCoverage, heightValue, snow_scatter_value, snow_scatter_alpha, snowCoverParam.y);\n        float snow_alpha = calcSnowAlpha(normalWC, snowCoverage, z_mask);\n\n        return calcFinalBaseColor(diffuse, vec3(snowMaskValue.r), snow_alpha);\n    }\n#endif\n#ifdef ENABLE_THUNDERCLOUDS\nuniform vec4 weatherParam;\nuniform vec4 weatherParam2;\nconst vec3 innerLightColor = vec3(0.7, 0.4, 1.0) * 4.0;\nfloat hash1(float x){\n    return fract(sin(x*23.3)*13.13);\n}\nfloat hash11(float p) {\n    p = fract((p+1.0)*0.1031);\n    p *= p+33.33;\n    return fract(p*p*2.0);\n}\nvec3 hash31(float p)\n{\n   vec3 p3 = fract(vec3(p) * vec3(.1031, .1030, .0973));\n   p3 += dot(p3, p3.yzx + 33.33);\n   return fract((p3.xxy + p3.yzz) * p3.zyx); \n}\nvec4 innerLight;\nvec4 innerLightPositionAndIntensity() {\n    float scaledTime = float(frame) * 0.1;\n    float hashInput = floor(scaledTime) * 0.1;\n    \n    if (hash11(hashInput) < 0.8) return vec4(0.); // mask out most of the flashes\n        \n    vec3 hash = hash31(hashInput);\n    float theta = hash.x * 6.283;\n    float z = hash.y * 2. - 1.;\n    float sinPhi = sin(acos(z));\n    vec3 position = vec3(sinPhi * cos(theta), sinPhi * sin(theta), z) * (0.6 + hash.z * 0.2);\n    \n    float intensity = sin(fract(scaledTime) * 3.142);\n    \n    return vec4(position, intensity);\n}\n#endif\n\n/*__VOLUMETRIC_LIGHT_COMPOSITE__*/\n\nvoid SkyMain(in vec4 inputColor, const vec2 uv, out vec4 outputColor) {\n  outputColor = vec4(0.0);\n  float shadowLength = 0.0;\n  float depth = texture(depthTexture, v_textureCoordinates).r;\n\n  vec4 positionEC = betterSkyEyePosition(uv, depth);\n  vec3 eyePosition = positionEC.xyz / positionEC.w;\n\n  vec3 viewNormal;\n  #ifdef RECONSTRUCT_NORMAL\n    vec3 dx = dFdx(eyePosition);\n    vec3 dy = dFdy(eyePosition);\n    vec3 normal = cross(dx, dy);\n    viewNormal = normal / max(length(normal), 1e-10);\n  #else // RECONSTRUCT_NORMAL\n    viewNormal = texture(normalBuffer, uv).xyz;\n  #endif // RECONSTRUCT_NORMAL\n\n  #ifdef HAS_SHADOW_LENGTH\n    shadowLength = cloudVisibility > 0.0 ? texture(shadowLengthBuffer, uv).r * cloudVisibility : 0.0;\n  #endif // HAS_SHADOW_LENGTH\n  #ifdef HAS_GS_MASK\n    vec4 gsMask = texture(czm_gsMaskTexture, uv);\n    if (gsMask.a > 0.5) {\n        out_sceneBase = vec4(inputColor.rgb * irradianceScale, inputColor.a);\n        return;\n    }\n  #endif \n  #ifdef HAS_OVERLAY\n    vec4 overlay = cloudVisibility > 0.0 ? texture(overlayBuffer, uv) * cloudVisibility : vec4(0.0);\n  #endif // HAS_OVERLAY\n  moonDirection = normalize(czm_inverseViewRotation * czm_moonDirectionEC);\n  if (!betterSkyHasDepth(depth)) {\n\n    out_sceneBase = vec4(inputColor.rgb * irradianceScale, -inputColor.a);\n    #ifdef SKY\n        vec3 rayDirection = normalize(vRayDirection);\n        outputColor.rgb = getSkyRadiance(\n        vCameraPosition - vEllipsoidCenter,\n        rayDirection,\n        shadowLength,\n        sunDirection,\n        moonDirection,\n        moonAngularRadius,\n        lunarRadianceScale\n        );\n        outputColor.a = 1.0;\n    #else // SKY\n        out_sceneBase = inputColor;\n    #endif // SKY\n    #ifdef ENABLE_STARS\n        vec2 starCellF = gl_FragCoord.xy / 4.0;\n        uvec2 starCell = uvec2(floor(starCellF));\n        starCellF = fract(starCellF);\n        vec3 starHash = hash32(vec2(starCell));\n        vec3 stars = (1.0 - smoothstep(0.0, 0.1, length(starCellF - starHash.xy))) * vec3(pow(starHash.z, 10.0)) * 5e-3;\n        float sunElevation = dot(normalize(vCameraPosition - vEllipsoidCenter), sunDirection);\n        float starVisibility = 1.0 - smoothstep(-0.12, 0.02, sunElevation);\n        outputColor.rgb += stars * 2.0 * starVisibility;\n    #endif\n    #ifdef HAS_OVERLAY\n        float baseTransmittance;\n        vec3 overColor = compositeVolumetricLight(uv, outputColor.rgb, overlay, baseTransmittance);\n        outputColor.rgb = mix(overColor, outputColor.rgb, step(500000.0, cameraHeight));\n    #endif // HAS_OVERLAY\n    return;\n  }\n\n  vec4 worldCoordinate = inverseViewMatrix * positionEC;\n  vec3 worldPosition = worldCoordinate.xyz / worldCoordinate.w;\n  vec3 worldNormal = (czm_inverseViewRotation * viewNormal);\n\n  mat3 rotation = mat3(inverseEllipsoidMatrix);\n  vec3 positionECEF = rotation * worldPosition * METER_TO_LENGTH_UNIT - vGeometryEllipsoidCenter;\n  vec3 normalECEF = rotation * worldNormal;\n  #ifdef ENABLE_SNOWEFFECT\n\n    vec3 snowNormal = vec3(0.0, 0.0, dot(normalize(worldNormal), normalize(globeNormal)));\n    inputColor.rgb = renderSnowEffect(worldPosition.xz, snowNormal, inputColor.rgb);\n  #endif\n  #ifdef ENABLE_THUNDERCLOUDS\n      innerLight = innerLightPositionAndIntensity();\n      float time =  float(frame) * 0.1;\n      vec2 resolution = czm_viewport.zw;\n      vec2 uv2=(gl_FragCoord.xy*2.-resolution.xy)/min(resolution.x,resolution.y);\n      vec3 c=vec3(.5,.5,.5);\n      float a=0.;\n      float si=sin(a),co=cos(a);\n      uv2*=mat2(co,-si,si,co);\n      uv2*=length(uv2+vec2(0,-10.))*weatherParam.z+1.;\n      float v=1.-sin(hash1(floor(uv2.x*100.))*2.);\n      float b=clamp(abs(sin(weatherParam.w*time*v+uv2.y*(5./(2.+v))))-.95,0.,1.)*20.;\n      c*=v*b;\n      c*=(innerLight.w * 0.3 + 0.1) * weatherParam2.x;\n      inputColor.rgb+=c;\n  #endif\n\n  #ifdef CORRECT_GEOMETRIC_ERROR\n    correctGeometricError(positionECEF, normalECEF);\n  #endif // CORRECT_GEOMETRIC_ERROR\n\n  #ifdef HAS_SHADOW\n    float radius = getShadowRadius(worldPosition);\n    float opticalDepth = cloudVisibility > 0.0 ? sampleShadowOpticalDepth(worldPosition, positionECEF, radius) * cloudVisibility : 0.0;\n\n    float sunTransmittance = mix(0.3, 1.0, exp(-max(opticalDepth, 0.0)));\n  #else // HAS_SHADOW\n    float sunTransmittance = 1.0;\n  #endif // HAS_SHADOW\n\n  vec3 sceneColor = inputColor.rgb * irradianceScale * sunTransmittance;\n  vec3 radiance = vec3(0.0);\n  #ifdef ENABLE_THUNDERCLOUDS\n    if (innerLight.w > 0.0001) { sceneColor *= innerLightColor; }\n  #endif\n\n  #if defined(TRANSMITTANCE) || defined(INSCATTER)\n    applyTransmittanceInscatter(positionECEF, shadowLength, sceneColor, radiance);\n  #endif // defined(TRANSMITTANCE) || defined(INSCATTER)\n\n  outputColor = vec4(radiance, 0.0);\n  out_sceneBase = vec4(sceneColor, inputColor.a);\n\n  #ifdef HAS_OVERLAY\n   float baseTransmittance;\n   vec3 overColor = compositeVolumetricLight(uv, outputColor.rgb, overlay, baseTransmittance);\n   outputColor.rgb = mix(overColor, outputColor.rgb, step(500000.0, cameraHeight));\n   outputColor.a = overlay.a * (1.0 - step(500000.0, cameraHeight));\n   out_sceneBase.rgb *= mix(baseTransmittance, 1.0, step(500000.0, cameraHeight));\n  #endif // HAS_OVERLAY\n}\n\nvec4 blend23(const in vec4 x, const in vec4 y, const in float opacity) {\n    return mix(x, y, opacity);\n}\n    \n\nvoid CloudMain(const vec4 inputColor, const vec2 uv, out vec4 outputColor) {\n    outputColor = inputColor;    \n\n}\nvoid main() {\n    vec2 uv = v_textureCoordinates;\n    vec4 color0 = texture(colorTexture, uv);\n\n    color0.a = texture(sceneCoverageTexture, uv).a;\n    if (sceneHasOit) {\n        vec4 oit = texture(sceneTransmittanceTexture, uv);\n        float transmittance = sceneOitMrt ? oit.a : oit.r;\n        color0.a = 1.0 - (1.0 - color0.a) * clamp(transmittance, 0.0, 1.0);\n    }\n    color0.a = clamp(color0.a, 0.0, 1.0);\n\n    color0.rgb = pow(max(color0.rgb / max(color0.a, 1e-6), vec3(0.0)), vec3(czm_gamma)) * color0.a;\n    out_sceneBase = vec4(0.0, 0.0, 0.0, color0.a);\n    vec4 color1 = vec4(0.0);\n\n    CloudMain(color0, uv, color1);\n    color0 = blend23(color0, color1, 1.0);\n    color0.a = clamp(color0.a, 0.0, 1.0);\n\n    SkyMain(color0, uv, color1);\n    color0 = blend23(color0, color1, 1.0);\n    color0.a = clamp(color0.a, 0.0, 1.0);\n    out_FragColor = color0;\n    #ifdef ENCODE_OUTPUT\n        out_FragColor = linearToOutputTexel( out_FragColor );\n    #endif\n    #ifdef DITHERING\n        out_FragColor.rgb = dithering( out_FragColor.rgb );\n    #endif\n}\n', ot = "\n    #version 300 es \n    precision highp float;\n    precision highp int;\n    precision highp sampler2D;\n    precision highp samplerCube;\n    precision highp sampler3D;\n    precision highp sampler2DArray;\n    precision highp sampler2DShadow;\n    precision highp samplerCubeShadow;\n    precision highp sampler2DArrayShadow;\n    precision highp isampler2D;\n    precision highp isampler3D;\n    precision highp isamplerCube;\n    precision highp isampler2DArray;\n    precision highp usampler2D;\n    precision highp usampler3D;\n    precision highp usamplerCube;\n    precision highp usampler2DArray;\n    in vec3 position;\n    out vec2 v_textureCoordinates;\n    uniform mat4 inverseViewMatrix;\n    uniform mat4 inverseProjectionMatrix;\n    uniform vec3 cameraPosition;\n    uniform vec3 ellipsoidCenter;\n    uniform mat4 inverseEllipsoidMatrix;\n    uniform vec3 altitudeCorrection;\n    uniform vec3 ellipsoidRadii;\n    uniform float idealSphereAlpha;\n    \n    out vec3 vCameraPosition;\n    out vec3 vRayDirection;\n    out vec3 vEllipsoidCenter;\n    out vec3 vGeometryEllipsoidCenter;\n    out vec3 vEllipsoidRadiiSquared;\n    \n    void getCameraRay(out vec3 origin, out vec3 direction) {\n        bool isPerspective = inverseProjectionMatrix[2][3] != 0.0; // 4th entry in the 3rd column\n        if (isPerspective) {\n\n            vec4 viewPosition = inverseProjectionMatrix * vec4(position, 1.0);\n            vec4 worldDirection = inverseViewMatrix * vec4(viewPosition.xyz, 0.0);\n            origin = cameraPosition;\n            direction = worldDirection.xyz;\n        } else {\n\n            vec4 nearPoint = inverseProjectionMatrix * vec4(position.xy, -1.0, 1.0);\n            vec4 farPoint = inverseProjectionMatrix * vec4(position.xy, -0.9, 1.0);\n            nearPoint /= nearPoint.w;\n            farPoint /= farPoint.w;\n        \n\n            vec4 worldDirection = inverseViewMatrix * vec4(farPoint.xyz - nearPoint.xyz, 0.0);\n            vec4 worldOrigin = inverseViewMatrix * nearPoint;\n        \n\n            direction = worldDirection.xyz;\n            origin = worldOrigin.xyz;\n        }\n    }\n    \n    void main() {\n        vec3 direction, origin;\n        getCameraRay(origin, direction);\n        \n        mat3 rotation = mat3(inverseEllipsoidMatrix);\n        vCameraPosition = rotation * origin.xyz * METER_TO_LENGTH_UNIT;\n        vRayDirection = rotation * direction.xyz;\n        \n        vEllipsoidCenter = (ellipsoidCenter + altitudeCorrection) * METER_TO_LENGTH_UNIT;\n        #ifdef CORRECT_GEOMETRIC_ERROR\n\n            vGeometryEllipsoidCenter =\n                (ellipsoidCenter + mix(altitudeCorrection, vec3(0.0), idealSphereAlpha)) * METER_TO_LENGTH_UNIT;\n        #else\n            vGeometryEllipsoidCenter = vEllipsoidCenter;\n        #endif // CORRECT_GEOMETRIC_ERROR\n        \n        vec3 radii = ellipsoidRadii * METER_TO_LENGTH_UNIT;\n        vEllipsoidRadiiSquared = radii * radii;\n\n        gl_Position = vec4(position.xy, 1.0, 1.0);\n        v_textureCoordinates = position.xy*0.5+0.5;\n    }\n  ", st = at, ct = ot;
function lt(e3, t2, n2) {
  let r2 = e3.getUint16(t2, n2), i2 = (r2 & 32768) >> 15, a2 = (r2 & 31744) >> 10, o2 = r2 & 1023;
  return a2 === 0 ? (i2 ? -1 : 1) * 2 ** -14 * (o2 / 1024) : a2 === 31 ? o2 ? NaN : (i2 ? -1 : 1) * Infinity : (i2 ? -1 : 1) * 2 ** (a2 - 15) * (1 + o2 / 1024);
}
var ut = class extends Uint16Array {
}, dt;
function ft() {
  if (dt != null) return dt;
  let e3 = new Uint32Array([268435456]);
  return dt = new Uint8Array(e3.buffer)[0] === 0, dt;
}
function pt(e3, t2, n2, r2 = true) {
  if (r2 === ft()) return new t2(e3);
  let i2 = new DataView(e3);
  i2.getFloat16 = function(e4, t3) {
    return lt(this, e4, t3);
  };
  let a2 = new t2(i2.byteLength / t2.BYTES_PER_ELEMENT);
  for (let e4 = 0, o2 = 0; e4 < a2.length; ++e4, o2 += t2.BYTES_PER_ELEMENT) a2[e4] = i2[n2](o2, r2);
  return a2;
}
var mt = (e3) => new Uint8Array(e3), ht = (e3, t2) => pt(e3, ut, "getFloat16", t2), gt = class extends F {
  load(e3, t2, n2, r2) {
    e3 = this.manager.resolveURL((this.path || "") + (e3 || "")), this.manager.itemStart(e3);
    let i2 = (t3) => {
      r2 == null ? console.error(t3) : r2(t3), this.manager.itemError(e3);
    };
    tt(e3, n2, this).then((n3) => {
      try {
        t2?.(n3);
      } catch (t3) {
        et(e3, n3), i2(t3);
      }
    }, i2).finally(() => this.manager.itemEnd(e3)).catch((e4) => console.error(e4));
  }
}, _t = class extends F {
  parseTypedArray(e3) {
    throw Error("parseTypedArray must be implemented by subclass");
  }
  load(e3, t2, n2, r2) {
    let i2 = new gt(this.manager);
    i2.setRequestHeader(this.requestHeader), i2.setPath(this.path), i2.setWithCredentials(this.withCredentials), i2.load(e3, (n3) => {
      try {
        t2(this.parseTypedArray(n3));
      } catch (t3) {
        et(this.manager.resolveURL((this.path || "") + e3), n3), r2 == null ? console.error(t3) : r2(t3), this.manager.itemError(e3);
      }
    }, n2, r2);
  }
};
function vt(e3) {
  return class extends _t {
    parseTypedArray(t2) {
      return e3(t2);
    }
  };
}
function yt(e3, t2 = "Invariant failed") {
  if (!e3) throw Error(t2);
}
function bt(e3) {
  let t2 = e3 instanceof Int8Array ? ge : e3 instanceof Uint8Array || e3 instanceof Uint8ClampedArray ? Ae : e3 instanceof Int16Array ? ke : e3 instanceof Uint16Array ? Me : e3 instanceof Int32Array ? Se : e3 instanceof Uint32Array ? je : e3 instanceof Float16Array ? xe : e3 instanceof Float32Array || e3 instanceof Float64Array ? be : null;
  return yt(t2 != null, "Could not determine texture data type."), t2;
}
var xt = {
  format: Ee,
  minFilter: P,
  magFilter: P
}, St = class extends F {
  constructor() {
    super(), this.parameters = {};
  }
  load(e3, t2, n2, r2) {
    let i2 = new this.Texture(), a2 = new this.TypedArrayLoader(this.manager);
    a2.setRequestHeader(this.requestHeader), a2.setPath(this.path), a2.setWithCredentials(this.withCredentials), a2.load(e3, (e4) => {
      i2.image.data = e4 instanceof Float16Array ? new Uint16Array(e4.buffer) : e4;
      let { width: n3, height: r3, depth: a3, ...o2 } = this.parameters;
      n3 != null && (i2.image.width = n3), r3 != null && (i2.image.height = r3), "depth" in i2.image && a3 != null && (i2.image.depth = a3), i2.type = bt(e4), Object.assign(i2, o2), i2.needsUpdate = true, t2(i2);
    }, n2, r2);
  }
};
function Ct(e3, t2, n2) {
  return class extends St {
    constructor(r2) {
      super(r2), this.Texture = e3, this.TypedArrayLoader = vt(t2), this.parameters = {
        ...xt,
        ...n2
      };
    }
  };
}
function wt(e3, t2) {
  return Ct(_e, e3, t2);
}
function Tt(e3, t2) {
  return Ct(N, e3, t2);
}
function Et(e3, t2) {
  return new (wt(e3, t2))();
}
function Dt(e3, t2) {
  return new (Tt(e3, t2))();
}
var Ot = "\n#version 300 es\n#define LOG_DEPTH\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME ShadowMaterial\n#define SHADOW 1\n#define TEMPORAL_PASS 0\n#define TEMPORAL_JITTER 0\n#define LOCAL_WEATHER_CHANNELS rgba\n#define CASCADE_COUNT 3\n#define SHAPE_DETAIL 1\n#define TURBULENCE 1\n#define FRAMEBUFFER_PRECISION_HIGH 1\nprecision highp float;\nuniform vec3 ellipsoidCenter;\nuniform vec3 altitudeCorrection;\nin vec3 position;\nout vec2 vUv;\nout vec3 vEllipsoidCenter;\nvoid main() {\n    vUv = position.xy * 0.5 + 0.5;\n    vEllipsoidCenter = ellipsoidCenter + altitudeCorrection;\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", kt = "\n#version 300 es\n#define LOG_DEPTH\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME ShadowMaterial\n#define SHADOW 1\n#define TEMPORAL_PASS 1\n#define TEMPORAL_JITTER 0\n#define LOCAL_WEATHER_CHANNELS rgba\n#define CASCADE_COUNT 3\n#define SHAPE_DETAIL 1\n#define TURBULENCE 1\n#define FRAMEBUFFER_PRECISION_HIGH 1\nprecision highp float;\nprecision highp sampler3D;\n#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n    #define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nfloat pow2( const in float x ) {\n    return x*x;\n}\nvec3 pow2( const in vec3 x ) {\n    return x*x;\n}\nfloat pow3( const in float x ) {\n    return x*x*x;\n}\nfloat pow4( const in float x ) {\n    float x2 = x*x;\n    return x2*x2;\n}\nfloat max3( const in vec3 v ) {\n    return max( max( v.x, v.y ), v.z );\n}\nfloat average( const in vec3 v ) {\n    return dot( v, vec3( 0.3333333 ) );\n}\nhighp float rand( const in vec2 uv ) {\n    const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n    highp float dt = dot( uv.xy, vec2( a, b ) ), sn = mod( dt, PI );\n    return fract( sin( sn ) * c );\n}\n#ifdef HIGH_PRECISION\n    float precisionSafeLength( vec3 v ) {\n        return length( v );\n    }\n#else\n    float precisionSafeLength( vec3 v ) {\n        float maxComponent = max3( abs( v ) );\n        return length( v / maxComponent ) * maxComponent;\n    }\n#endif\nstruct IncidentLight {\n    vec3 color;\n    vec3 direction;\n    bool visible;\n};\nstruct ReflectedLight {\n    vec3 directDiffuse;\n    vec3 directSpecular;\n    vec3 indirectDiffuse;\n    vec3 indirectSpecular;\n};\n#ifdef USE_ALPHAHASH\n    in vec3 vPosition;\n#endif\nvec3 transformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );\n}\nvec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );\n}\nmat3 transposeMat3( const in mat3 m ) {\n    mat3 tmp;\n    tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );\n    tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );\n    tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );\n    return tmp;\n}\nbool isPerspectiveMatrix( mat4 m ) {\n    return m[ 2 ][ 3 ] == - 1.0;\n}\nvec2 equirectUv( in vec3 dir ) {\n    float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;\n    float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;\n    return vec2( u, v );\n}\nvec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n    return RECIPROCAL_PI * diffuseColor;\n}\nvec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\nfloat F_Schlick( const in float f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\n\n#if !defined(saturate)\n    #define saturate(a) clamp(a, 0.0, 1.0)\n#endif // !defined(saturate)\n\nfloat remap(const float x, const float min1, const float max1, const float min2, const float max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nvec2 remap(const vec2 x, const vec2 min1, const vec2 max1, const vec2 min2, const vec2 max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nvec3 remap(const vec3 x, const vec3 min1, const vec3 max1, const vec3 min2, const vec3 max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nvec4 remap(const vec4 x, const vec4 min1, const vec4 max1, const vec4 min2, const vec4 max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nfloat remapClamped(\nconst float x, const float min1, const float max1, const float min2, const float max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\nvec2 remapClamped(\nconst vec2 x, const vec2 min1, const vec2 max1, const vec2 min2, const vec2 max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\nvec3 remapClamped(\nconst vec3 x, const vec3 min1, const vec3 max1, const vec3 min2, const vec3 max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\nvec4 remapClamped(\nconst vec4 x, const vec4 min1, const vec4 max1, const vec4 min2, const vec4 max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\n\nfloat remap(const float x, const float min1, const float max1) {\n    return (x - min1) / (max1 - min1);\n}\nvec2 remap(const vec2 x, const vec2 min1, const vec2 max1) {\n    return (x - min1) / (max1 - min1);\n}\nvec3 remap(const vec3 x, const vec3 min1, const vec3 max1) {\n    return (x - min1) / (max1 - min1);\n}\nvec4 remap(const vec4 x, const vec4 min1, const vec4 max1) {\n    return (x - min1) / (max1 - min1);\n}\nfloat remapClamped(const float x, const float min1, const float max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\nvec2 remapClamped(const vec2 x, const vec2 min1, const vec2 max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\nvec3 remapClamped(const vec3 x, const vec3 min1, const vec3 max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\nvec4 remapClamped(const vec4 x, const vec4 min1, const vec4 max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\nfloat raySphereFirstIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const float radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    float c = dot(a, a) - radius * radius;\n    float discriminant = b * b - 4.0 * c;\n    return discriminant < 0.0\n    ? -1.0\n    : (-b - sqrt(discriminant)) * 0.5;\n}\nfloat raySphereFirstIntersection(const vec3 origin, const vec3 direction, const float radius) {\n    return raySphereFirstIntersection(origin, direction, vec3(0.0), radius);\n}\nvec4 raySphereFirstIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const vec4 radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    vec4 c = dot(a, a) - radius * radius;\n    vec4 discriminant = b * b - 4.0 * c;\n    vec4 mask = step(discriminant, vec4(0.0));\n    return mix((-b - sqrt(max(vec4(0.0), discriminant))) * 0.5, vec4(-1.0), mask);\n}\nvec4 raySphereFirstIntersection(const vec3 origin, const vec3 direction, const vec4 radius) {\n    return raySphereFirstIntersection(origin, direction, vec3(0.0), radius);\n}\nfloat raySphereSecondIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const float radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    float c = dot(a, a) - radius * radius;\n    float discriminant = b * b - 4.0 * c;\n    return discriminant < 0.0\n    ? -1.0\n    : (-b + sqrt(discriminant)) * 0.5;\n}\nfloat raySphereSecondIntersection(const vec3 origin, const vec3 direction, const float radius) {\n    return raySphereSecondIntersection(origin, direction, vec3(0.0), radius);\n}\nvec4 raySphereSecondIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const vec4 radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    vec4 c = dot(a, a) - radius * radius;\n    vec4 discriminant = b * b - 4.0 * c;\n    vec4 mask = step(discriminant, vec4(0.0));\n    return mix((-b + sqrt(max(vec4(0.0), discriminant))) * 0.5, vec4(-1.0), mask);\n}\nvec4 raySphereSecondIntersection(const vec3 origin, const vec3 direction, const vec4 radius) {\n    return raySphereSecondIntersection(origin, direction, vec3(0.0), radius);\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const vec3 center, const float radius, out float intersection1, out float intersection2\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    float c = dot(a, a) - radius * radius;\n    float discriminant = b * b - 4.0 * c;\n    if (discriminant < 0.0) {\n        intersection1 = -1.0;\n        intersection2 = -1.0;\n        return;\n    }\n    else {\n        float Q = sqrt(discriminant);\n        intersection1 = (-b - Q) * 0.5;\n        intersection2 = (-b + Q) * 0.5;\n    }\n\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const float radius, out float intersection1, out float intersection2\n) {\n    raySphereIntersections(origin, direction, vec3(0.0), radius, intersection1, intersection2);\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const vec3 center, const vec4 radius, out vec4 intersection1, out vec4 intersection2\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    vec4 c = dot(a, a) - radius * radius;\n    vec4 discriminant = b * b - 4.0 * c;\n    vec4 mask = step(discriminant, vec4(0.0));\n    vec4 Q = sqrt(max(vec4(0.0), discriminant));\n    intersection1 = mix((-b - Q) * 0.5, vec4(-1.0), mask);\n    intersection2 = mix((-b + Q) * 0.5, vec4(-1.0), mask);\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const vec4 radius, out vec4 intersection1, out vec4 intersection2\n) {\n    raySphereIntersections(origin, direction, vec3(0.0), radius, intersection1, intersection2);\n}\nstruct GroundIrradiance {\n    vec3 sun;\n    vec3 sky;\n};\nstruct CloudsIrradiance {\n    vec3 minSun;\n    vec3 minSky;\n    vec3 maxSun;\n    vec3 maxSky;\n};\nstruct DensityProfile {\n    vec4 expTerms;\n    vec4 exponents;\n    vec4 linearTerms;\n    vec4 constantTerms;\n};\nuniform vec2 resolution;\nuniform int frame;\nuniform sampler3D stbnTexture;\n\nuniform float bottomRadius;\nuniform mat4 ellipsoidMatrix;\nuniform mat4 inverseEllipsoidMatrix;\nuniform vec3 sunDirection;\n\nuniform float scatteringCoefficient;\nuniform float absorptionCoefficient;\nuniform vec3 albedo;\n\nuniform float minDensity;\nuniform float minExtinction;\nuniform float minTransmittance;\n\nuniform sampler2D localWeatherTexture;\nuniform vec2 localWeatherRepeat;\nuniform vec2 localWeatherOffset;\nuniform float coverage;\nuniform sampler3D shapeTexture;\nuniform vec3 shapeRepeat;\nuniform vec3 shapeOffset;\n#ifdef SHAPE_DETAIL\n    uniform sampler3D shapeDetailTexture;\n    uniform vec3 shapeDetailRepeat;\n    uniform vec3 shapeDetailOffset;\n#endif // SHAPE_DETAIL\n\n#ifdef TURBULENCE\n    uniform sampler2D turbulenceTexture;\n    uniform vec2 turbulenceRepeat;\n    uniform float turbulenceDisplacement;\n#endif // TURBULENCE\n\n#ifdef HAZE\n    uniform float hazeDensityScale;\n    uniform float hazeExponent;\n#endif // HAZE\n\nuniform vec4 minLayerHeights;\nuniform vec4 maxLayerHeights;\nuniform vec3 minIntervalHeights;\nuniform vec3 maxIntervalHeights;\nuniform vec4 densityScales;\nuniform vec4 shapeAmounts;\nuniform vec4 shapeDetailAmounts;\nuniform vec4 weatherExponents;\nuniform vec4 shapeAlteringBiases;\nuniform vec4 coverageFilterWidths;\nuniform float minHeight;\nuniform float maxHeight;\nuniform float shadowTopHeight;\nuniform float shadowBottomHeight;\nuniform vec4 shadowLayerMask;\nuniform DensityProfile densityProfile;\n\nvoid getIcosahedralVertices(const vec3 direction, out vec3 v1, out vec3 v2, out vec3 v3) {\n\n    const float a = 0.85065080835204; // phi / sqrt(2 + phi)\n    \n    const float b = 0.5257311121191336; // 1 / sqrt(2 + phi)\n    \n    \n\n    const float kT = 0.6180339887498948; // 1 / phi\n    \n    const float kT2 = 0.38196601125010515; // 1 / phi^2\n    \n    vec3 absD = abs(direction);\n    float selector1 = dot(absD, vec3(1.0, kT2, -kT));\n    float selector2 = dot(absD, vec3(-kT, 1.0, kT2));\n    float selector3 = dot(absD, vec3(kT2, -kT, 1.0));\n    v1 = selector1 > 0.0 ? vec3(a, b, 0.0) : vec3(-b, 0.0, a);\n    v2 = selector2 > 0.0 ? vec3(0.0, a, b) : vec3(a, -b, 0.0);\n    v3 = selector3 > 0.0 ? vec3(b, 0.0, a) : vec3(0.0, a, -b);\n    vec3 octantSign = sign(direction);\n    v1 *= octantSign;\n    v2 *= octantSign;\n    v3 *= octantSign;\n}\nvoid swapIfBigger(inout vec4 a, inout vec4 b) {\n    if (a.w > b.w) {\n        vec4 t = a;\n        a = b;\n        b = t;\n    }\n\n}\nvoid sortVertices(inout vec3 a, inout vec3 b, inout vec3 c) {\n    const vec3 base = vec3(0.5, 0.5, 1.0);\n    vec4 aw = vec4(a, dot(a, base));\n    vec4 bw = vec4(b, dot(b, base));\n    vec4 cw = vec4(c, dot(c, base));\n    swapIfBigger(aw, bw);\n    swapIfBigger(bw, cw);\n    swapIfBigger(aw, bw);\n    a = aw.xyz;\n    b = bw.xyz;\n    c = cw.xyz;\n}\nvec3 getPentagonalWeights(const vec3 direction, const vec3 v1, const vec3 v2, const vec3 v3) {\n    float d1 = dot(v1, direction);\n    float d2 = dot(v2, direction);\n    float d3 = dot(v3, direction);\n    vec3 w = exp(vec3(d1, d2, d3) * 40.0);\n    return w / (w.x + w.y + w.z);\n}\nvec3 getStructureNormal(\nconst vec3 direction, const float jitter, out vec3 a, out vec3 b, out vec3 c, out vec3 weights\n) {\n    getIcosahedralVertices(direction, a, b, c);\n    sortVertices(a, b, c);\n    weights = getPentagonalWeights(direction, a, b, c);\n    return jitter < weights.x\n    ? a\n    : jitter < weights.x + weights.y\n    ? b\n    : c;\n}\nvec3 getStructureNormal(const vec3 direction, const float jitter) {\n    vec3 a, b, c, weights;\n    return getStructureNormal(direction, jitter, a, b, c, weights);\n}\n\nvoid intersectStructuredPlanes(\nconst vec3 normal, const vec3 rayOrigin, const vec3 rayDirection, const float samplePeriod, out float stepOffset, out float stepSize\n) {\n    float NoD = dot(rayDirection, normal);\n    stepSize = samplePeriod / abs(NoD);\n    \n\n    \n    stepOffset = -mod(dot(rayOrigin, normal), samplePeriod) / NoD;\n    \n\n    \n\n    if (stepOffset < 0.0) {\n        stepOffset += stepSize;\n    }\n\n}\nfloat getSTBN() {\n    ivec3 size = textureSize(stbnTexture, 0);\n    vec3 scale = 1.0 / vec3(size);\n    return texture(stbnTexture, vec3(gl_FragCoord.xy, float(frame % size.z)) * scale).r;\n}\n\nvec2 getSphericalUv(const vec3 position) {\n    vec2 st = normalize(position.yx);\n    float phi = atan(st.x, st.y);\n    float theta = asin(normalize(position).z);\n    return vec2(phi * RECIPROCAL_PI2 + 0.5, theta * RECIPROCAL_PI + 0.5);\n}\nvec2 getCubeSphereUv(const vec3 position) {\n\n    \n    vec3 n = normalize(position);\n    vec3 f = abs(n);\n    vec3 c = n / max(f.x, max(f.y, f.z));\n    vec2 m;\n    if (all(greaterThan(f.yy, f.xz))) {\n        m = c.y > 0.0 ? vec2(-n.x, n.z) : n.xz;\n    }\n    else if (all(greaterThan(f.xx, f.yz))) {\n        m = c.x > 0.0 ? n.yz : vec2(-n.y, n.z);\n    }\n    else {\n        m = c.z > 0.0 ? n.xy : vec2(n.x, -n.y);\n    }\n    vec2 m2 = m * m;\n    float q = dot(m2.xy, vec2(-2.0, 2.0)) - 3.0;\n    float q2 = q * q;\n    vec2 uv;\n    uv.x = sqrt(1.5 + m2.x - m2.y - 0.5 * sqrt(-24.0 * m2.x + q2)) * (m.x > 0.0 ? 1.0 : -1.0);\n    uv.y = sqrt(6.0 / (3.0 - uv.x * uv.x)) * m.y;\n    return uv * 0.5 + 0.5;\n}\nvec2 getGlobeUv(const vec3 position) {\n    return getCubeSphereUv(position);\n}\nfloat getMipLevel(const vec2 uv) {\n    const float mipLevelScale = 0.1;\n    vec2 coord = uv * resolution;\n    vec2 ddx = dFdx(coord);\n    vec2 ddy = dFdy(coord);\n    float deltaMaxSqr = max(dot(ddx, ddx), dot(ddy, ddy)) * mipLevelScale;\n    return max(0.0, 0.5 * log2(max(1.0, deltaMaxSqr)));\n}\nbool insideLayerIntervals(const float height) {\n    bvec3 gt = greaterThan(vec3(height), minIntervalHeights);\n    bvec3 lt = lessThan(vec3(height), maxIntervalHeights);\n    return any(bvec3(gt.x && lt.x, gt.y && lt.y, gt.z && lt.z));\n}\n/*__CLOUD_LAYER_DENSITY__*/\nstruct WeatherSample {\n    vec4 heightFraction; // Normalized height of each layer\n    \n    vec4 density;\n};\nvec4 shapeAlteringFunction(const vec4 heightFraction, const vec4 bias) {\n\n    vec4 biased = pow(heightFraction, bias);\n    vec4 x = clamp(biased * 2.0 - 1.0, -1.0, 1.0);\n    return 1.0 - x * x;\n}\nWeatherSample sampleWeather(const vec2 uv, const float height, const float mipLevel) {\n    WeatherSample weather;\n    weather.heightFraction = remapClamped(vec4(height), minLayerHeights, maxLayerHeights);\n    vec4 localWeather = pow(\n    textureLod(\n    localWeatherTexture, uv * localWeatherRepeat + localWeatherOffset, mipLevel\n    ).LOCAL_WEATHER_CHANNELS, weatherExponents\n    );\n    #ifdef SHADOW\n        localWeather *= shadowLayerMask;\n    #endif // SHADOW\n    \n    vec4 heightScale = shapeAlteringFunction(weather.heightFraction, cloudHeightBias(shapeAlteringBiases));\n    \n\n    \n\n    vec4 factor = 1.0 - coverage * heightScale;\n    weather.density = remapClamped(\n    mix(localWeather, vec4(1.0), coverageFilterWidths), factor, factor + coverageFilterWidths\n    );\n    return weather;\n}\nvec4 getLayerDensity(const vec4 heightFraction) {\n\n    return densityProfile.expTerms * exp(densityProfile.exponents * heightFraction) +\n    densityProfile.linearTerms * heightFraction +\n    densityProfile.constantTerms;\n}\nstruct MediaSample {\n    float density;\n    vec4 weight;\n    float scattering;\n    float extinction;\n};\n\nfloat shadowTexelsPerPixel;\nMediaSample sampleMedia(\nconst WeatherSample weather, const vec3 position, const vec2 uv, const float mipLevel, const float jitter, inout ivec3 sampleCount\n) {\n    vec4 density = weather.density;\n    \n\n    \n    vec3 surfaceNormal = normalize(position);\n    float localWeatherSpeed = length(localWeatherOffset);\n    vec3 evolution = -surfaceNormal * localWeatherSpeed * 2e4;\n    vec3 turbulence = vec3(0.0);\n    #ifdef TURBULENCE\n        vec2 turbulenceUv = uv * localWeatherRepeat * turbulenceRepeat;\n        turbulence = turbulenceDisplacement *\n        (texture(turbulenceTexture, turbulenceUv).rgb * 2.0 - 1.0) *\n        dot(density, remapClamped(weather.heightFraction, vec4(0.3), vec4(0.0)));\n    #endif // TURBULENCE\n    \n    vec3 shapePosition = (position + evolution + turbulence) * shapeRepeat + shapeOffset;\n    int shapeSamples;\n    vec4 shape = sampleCloudLayerShape(shapePosition, density, log2(max(1.0, shadowTexelsPerPixel)), shapeSamples);\n    density = remapClamped(density, (vec4(1.0) - shape) * shapeAmounts, vec4(1.0));\n    #ifdef DEBUG_SHOW_SAMPLE_COUNT\n        sampleCount.y += shapeSamples;\n    #endif // DEBUG_SHOW_SAMPLE_COUNT\n    \n    #ifdef SHAPE_DETAIL\n\n        float detailFootprint = shadowTexelsPerPixel *\n            (shapeDetailRepeat.x / max(shapeRepeat.x, 1e-7)) *\n            (float(textureSize(shapeDetailTexture, 0).x) / float(textureSize(shapeTexture, 0).x));\n        float detailWeight = (1.0 - smoothstep(0.0, 1.5, mipLevel)) *\n            (1.0 - smoothstep(0.5, 2.0, detailFootprint));\n        if (detailWeight > 0.0) {\n            vec3 detailPosition = (position + turbulence) * shapeDetailRepeat + shapeDetailOffset;\n            float detailLod = cloudLodRange.y > cloudLodRange.x ? log2(max(1.0, detailFootprint)) : 0.0;\n            float detail = textureLod(shapeDetailTexture, detailPosition, detailLod).r;\n\n            \n            vec4 modifier = mix(\n            vec4(pow(detail, 6.0)), vec4(1.0 - detail), remapClamped(weather.heightFraction, vec4(0.2), vec4(0.4))\n            );\n            modifier = mix(vec4(0.0), modifier, shapeDetailAmounts);\n            vec4 detailedDensity = remapClamped(density * 2.0, vec4(modifier * 0.5), vec4(1.0));\n            density = mix(density, detailedDensity, detailWeight);\n            #ifdef DEBUG_SHOW_SAMPLE_COUNT\n                ++sampleCount.z;\n            #endif // DEBUG_SHOW_SAMPLE_COUNT\n        }\n    #endif // SHAPE_DETAIL\n\n    density = saturate(density * densityScales * getLayerDensity(weather.heightFraction));\n    MediaSample media;\n    float densitySum = density.x + density.y + density.z + density.w;\n    media.density = densitySum;\n    media.weight = density / max(densitySum, 1e-7);\n    media.scattering = densitySum * scatteringCoefficient;\n    media.extinction = densitySum * absorptionCoefficient + media.scattering;\n    return media;\n}\nMediaSample sampleMedia(\nconst WeatherSample weather, const vec3 position, const vec2 uv, const float mipLevel, const float jitter\n) {\n    ivec3 sampleCount = ivec3(0);\n    return sampleMedia(weather, position, uv, mipLevel, jitter, sampleCount);\n}\nuniform mat4 inverseShadowMatrices[CASCADE_COUNT];\nuniform mat4 reprojectionMatrices[CASCADE_COUNT];\n\nuniform int maxIterationCount;\nuniform float minStepSize;\nuniform float maxStepSize;\nuniform float opticalDepthTailScale;\nin vec2 vUv;\nin vec3 vEllipsoidCenter;\nlayout(location = 0) out vec4 outputColor[CASCADE_COUNT];\n\n#if CASCADE_COUNT == 1\n    layout(location = 1) out vec3 outputDepthVelocity[CASCADE_COUNT];\n    #elif CASCADE_COUNT == 2\n    layout(location = 2) out vec3 outputDepthVelocity[CASCADE_COUNT];\n    #elif CASCADE_COUNT == 3\n    layout(location = 3) out vec3 outputDepthVelocity[CASCADE_COUNT];\n    #elif CASCADE_COUNT == 4\n    layout(location = 4) out vec3 outputDepthVelocity[CASCADE_COUNT];\n#endif // CASCADE_COUNT\n\nvec4 marchClouds(\nconst vec3 rayOrigin, const vec3 rayDirection, const float maxRayDistance, const float jitter, const float mipLevel\n) {\n\n    vec3 normal = getStructureNormal(rayDirection, jitter);\n    float rayDistance;\n    float stepSize;\n    intersectStructuredPlanes(\n    normal, rayOrigin, rayDirection, clamp(maxRayDistance / float(maxIterationCount), minStepSize, maxStepSize), rayDistance, stepSize\n    );\n    #if TEMPORAL_JITTER\n        rayDistance -= stepSize * jitter;\n    #endif // TEMPORAL_JITTER\n    \n    float extinctionSum = 0.0;\n    float maxOpticalDepth = 0.0;\n    float maxOpticalDepthTail = 0.0;\n    float transmittanceIntegral = 1.0;\n    float weightedDistanceSum = 0.0;\n    float transmittanceSum = 0.0;\n    int sampleCount = 0;\n    for (int i = 0; i < maxIterationCount; ++i) {\n        if (rayDistance > maxRayDistance) {\n            break; // Termination\n        }\n        vec3 position = rayDistance * rayDirection + rayOrigin;\n        float height = length(position) - bottomRadius;\n        #if !defined(DEBUG_MARCH_INTERVALS)\n            if (insideLayerIntervals(height)) {\n                rayDistance += stepSize;\n                continue;\n            }\n        #endif // !defined(DEBUG_MARCH_INTERVALS)\n\n        vec2 uv = getGlobeUv(position);\n        WeatherSample weather = sampleWeather(uv, height, mipLevel);\n        if (any(greaterThan(weather.density, vec4(minDensity)))) {\n\n            MediaSample media = sampleMedia(weather, position, uv, mipLevel, jitter);\n            if (media.extinction > minExtinction) {\n                extinctionSum += media.extinction;\n                maxOpticalDepth += media.extinction * stepSize;\n                transmittanceIntegral *= exp(-media.extinction * stepSize);\n                weightedDistanceSum += rayDistance * transmittanceIntegral;\n                transmittanceSum += transmittanceIntegral;\n                ++sampleCount;\n            }\n\n        }\n        if (transmittanceIntegral <= minTransmittance) {\n\n            maxOpticalDepthTail = min(\n            opticalDepthTailScale * stepSize * exp(float(1 - sampleCount)), stepSize * 0.5 // Excessive optical depth only introduces aliasing.\n            );\n            break; // Early termination\n        }\n        rayDistance += stepSize;\n    }\n    if (sampleCount == 0) {\n        return vec4(maxRayDistance, 0.0, 0.0, 0.0);\n    }\n    float frontDepth = min(weightedDistanceSum / transmittanceSum, maxRayDistance);\n    float meanExtinction = extinctionSum / float(sampleCount);\n    return vec4(frontDepth, meanExtinction, maxOpticalDepth, maxOpticalDepthTail);\n}\nvoid getRayNearFar(\nconst vec3 sunPosition, const vec3 rayDirection, out float rayNear, out float rayFar\n) {\n    vec4 firstIntersections = raySphereFirstIntersection(\n    sunPosition, rayDirection, vec3(0.0), bottomRadius + vec4(shadowTopHeight, shadowBottomHeight, 0.0, 0.0)\n    );\n    rayNear = max(0.0, firstIntersections.x);\n    rayFar = firstIntersections.y;\n    if (rayFar < 0.0) {\n        rayFar = 1e6;\n    }\n\n}\nvoid cascade(\nconst int cascadeIndex, const float mipLevel, out vec4 outputColor, out vec3 outputDepthVelocity\n) {\n    vec2 clip = vUv * 2.0 - 1.0;\n    vec4 point = inverseShadowMatrices[cascadeIndex] * vec4(clip.xy, -1.0, 1.0);\n    point /= point.w;\n    vec3 sunPosition = mat3(inverseEllipsoidMatrix) * point.xyz - vEllipsoidCenter;\n    \n\n    \n\n    vec3 rayDirection = normalize(-sunDirection);\n    float rayNear;\n    float rayFar;\n    getRayNearFar(sunPosition, rayDirection, rayNear, rayFar);\n    vec3 rayOrigin = rayNear * rayDirection + sunPosition;\n\n    vec3 shapeDx = dFdx(rayOrigin * shapeRepeat);\n    vec3 shapeDy = dFdy(rayOrigin * shapeRepeat);\n    shadowTexelsPerPixel = max(length(shapeDx), length(shapeDy)) * float(textureSize(shapeTexture, 0).x);\n\n    float stbn = 0.5;\n    vec4 color = marchClouds(rayOrigin, rayDirection, rayFar - rayNear, stbn, mipLevel);\n    outputColor = color;\n    \n\n    \n    #ifdef TEMPORAL_PASS\n        vec3 frontPosition = color.x * rayDirection + rayOrigin;\n        vec3 frontPositionWorld = mat3(ellipsoidMatrix) * (frontPosition + vEllipsoidCenter);\n        vec4 prevClip = reprojectionMatrices[cascadeIndex] * vec4(frontPositionWorld, 1.0);\n        prevClip /= prevClip.w;\n        vec2 prevUv = prevClip.xy * 0.5 + 0.5;\n        vec2 velocity = (vUv - prevUv) * resolution;\n        outputDepthVelocity = vec3(color.x, velocity);\n    #else // TEMPORAL_PASS\n        outputDepthVelocity = vec3(0.0);\n    #endif // TEMPORAL_PASS\n}\n\nconst float mipLevels[4] = float[4](0.0, 0.5, 1.0, 2.0);\nvoid main() {\n    #if 0 < CASCADE_COUNT\n        cascade(0, mipLevels[0], outputColor[0], outputDepthVelocity[0]);\n    #endif // 0 < CASCADE_COUNT\n    \n    #if 1 < CASCADE_COUNT\n        cascade(1, mipLevels[1], outputColor[1], outputDepthVelocity[1]);\n    #endif // 1 < CASCADE_COUNT\n    \n    #if 2 < CASCADE_COUNT\n        cascade(2, mipLevels[2], outputColor[2], outputDepthVelocity[2]);\n    #endif // 2 < CASCADE_COUNT\n    \n    #if 3 < CASCADE_COUNT\n        cascade(3, mipLevels[3], outputColor[3], outputDepthVelocity[3]);\n    #endif // 3 < CASCADE_COUNT\n}\n", At = "\n#version 300 es\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME ShadowResolveMaterial\n#define CASCADE_COUNT 3\n#define FRAMEBUFFER_PRECISION_HIGH 1\nprecision highp float;\nlayout(location = 0) in vec3 position;\nout vec2 vUv;\nvoid main() {\n    vUv = position.xy * 0.5 + 0.5;\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", jt = "\n#version 300 es\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME ShadowResolveMaterial\n#define CASCADE_COUNT 3\n#define FRAMEBUFFER_PRECISION_HIGH 1\nprecision highp float;\nprecision highp sampler2DArray;\n#define VARIANCE_9_SAMPLES (1)\n#define VARIANCE_SAMPLER_ARRAY (1)\n\n#ifdef VARIANCE_9_SAMPLES\n    #define VARIANCE_OFFSET_COUNT (8)\n    const ivec2 varianceOffsets[8] = ivec2[8](\n    ivec2(-1, -1), ivec2(-1, 1), ivec2(1, -1), ivec2(1, 1), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1), ivec2(-1, 0)\n    );\n#else // VARIANCE_9_SAMPLES\n    #define VARIANCE_OFFSET_COUNT (4)\n    const ivec2 varianceOffsets[4] = ivec2[4](ivec2(1, 0), ivec2(0, -1), ivec2(0, 1), ivec2(-1, 0));\n#endif // VARIANCE_9_SAMPLES\n\nvec4 clipAABB(const vec4 current, const vec4 history, const vec4 minColor, const vec4 maxColor) {\n    vec3 pClip = 0.5 * (maxColor.rgb + minColor.rgb);\n    vec3 eClip = 0.5 * (maxColor.rgb - minColor.rgb) + 1e-7;\n    vec4 vClip = history - vec4(pClip, current.a);\n    vec3 vUnit = vClip.xyz / eClip;\n    vec3 aUnit = abs(vUnit);\n    float maUnit = max(aUnit.x, max(aUnit.y, aUnit.z));\n    if (maUnit > 1.0) {\n        return vec4(pClip, current.a) + vClip / maUnit;\n    }\n    return history;\n}\n#ifdef VARIANCE_SAMPLER_ARRAY\n    #define VARIANCE_SAMPLER sampler2DArray\n    #define VARIANCE_SAMPLER_COORD ivec3\n#else // VARIANCE_SAMPLER_ARRAY\n    #define VARIANCE_SAMPLER sampler2D\n    #define VARIANCE_SAMPLER_COORD ivec2\n#endif // VARIANCE_SAMPLER_ARRAY\n\nvec4 varianceClipping(\nconst VARIANCE_SAMPLER inputBuffer, const VARIANCE_SAMPLER_COORD coord, const vec4 current, const vec4 history, const float gamma\n) {\n    vec4 moment1 = current;\n    vec4 moment2 = current * current;\n    vec4 neighbor;\n    #if 0 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[0]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 0 < VARIANCE_OFFSET_COUNT\n    \n    #if 1 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[1]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 1 < VARIANCE_OFFSET_COUNT\n    \n    #if 2 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[2]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 2 < VARIANCE_OFFSET_COUNT\n    \n    #if 3 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[3]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 3 < VARIANCE_OFFSET_COUNT\n    \n    #if 4 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[4]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 4 < VARIANCE_OFFSET_COUNT\n    \n    #if 5 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[5]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 5 < VARIANCE_OFFSET_COUNT\n    \n    #if 6 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[6]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 6 < VARIANCE_OFFSET_COUNT\n    \n    #if 7 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[7]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 7 < VARIANCE_OFFSET_COUNT\n    \n    \n    const float N = float(VARIANCE_OFFSET_COUNT + 1);\n    vec4 mean = moment1 / N;\n    vec4 varianceGamma = sqrt(max(moment2 / N - mean * mean, 0.0)) * gamma;\n    vec4 minColor = mean - varianceGamma;\n    vec4 maxColor = mean + varianceGamma;\n    return clipAABB(clamp(mean, minColor, maxColor), history, minColor, maxColor);\n}\nvec4 varianceClipping(\nconst VARIANCE_SAMPLER inputBuffer, const VARIANCE_SAMPLER_COORD coord, const vec4 current, const vec4 history\n) {\n    return varianceClipping(inputBuffer, coord, current, history, 1.0);\n}\nvec4 varianceClipping(\nconst sampler2D inputBuffer, const vec2 coord, const vec4 current, const vec4 history, const float gamma\n) {\n    vec4 moment1 = current;\n    vec4 moment2 = current * current;\n    vec4 neighbor;\n    #if 0 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[0]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 0 < VARIANCE_OFFSET_COUNT\n    \n    #if 1 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[1]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 1 < VARIANCE_OFFSET_COUNT\n    \n    #if 2 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[2]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 2 < VARIANCE_OFFSET_COUNT\n    \n    #if 3 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[3]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 3 < VARIANCE_OFFSET_COUNT\n    \n    #if 4 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[4]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 4 < VARIANCE_OFFSET_COUNT\n    \n    #if 5 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[5]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 5 < VARIANCE_OFFSET_COUNT\n    \n    #if 6 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[6]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 6 < VARIANCE_OFFSET_COUNT\n    \n    #if 7 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[7]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 7 < VARIANCE_OFFSET_COUNT\n    \n    \n    const float N = float(VARIANCE_OFFSET_COUNT + 1);\n    vec4 mean = moment1 / N;\n    vec4 varianceGamma = sqrt(max(moment2 / N - mean * mean, 0.0)) * gamma;\n    vec4 minColor = mean - varianceGamma;\n    vec4 maxColor = mean + varianceGamma;\n    return clipAABB(clamp(mean, minColor, maxColor), history, minColor, maxColor);\n}\nvec4 varianceClipping(\nconst sampler2D inputBuffer, const vec2 coord, const vec4 current, const vec4 history\n) {\n    return varianceClipping(inputBuffer, coord, current, history, 1.0);\n}\nuniform sampler2DArray inputBuffer;\nuniform sampler2DArray historyBuffer;\nuniform vec2 texelSize;\nuniform float varianceGamma;\nuniform float temporalAlpha;\nuniform bool historyValid;\nin vec2 vUv;\nlayout(location = 0) out vec4 outputColor[CASCADE_COUNT];\nconst ivec2 neighborOffsets[9] = ivec2[9](\nivec2(-1, -1), ivec2(-1, 0), ivec2(-1, 1), ivec2(0, -1), ivec2(0, 0), ivec2(0, 1), ivec2(1, -1), ivec2(1, 0), ivec2(1, 1)\n);\nvec4 getClosestFragment(const ivec3 coord) {\n    vec4 result = vec4(1e7, 0.0, 0.0, 0.0);\n    vec4 neighbor;\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[0]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[1]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[2]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[3]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[4]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[5]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[6]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[7]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    neighbor = texelFetchOffset(\n    inputBuffer, coord + ivec3(0, 0, CASCADE_COUNT), 0, neighborOffsets[8]\n    );\n    if (neighbor.r < result.r) {\n        result = neighbor;\n    }\n    return result;\n}\nvoid cascade(const int cascadeIndex, out vec4 outputColor) {\n    ivec3 coord = ivec3(gl_FragCoord.xy, cascadeIndex);\n    vec4 current = texelFetch(inputBuffer, coord, 0);\n    if (!historyValid) {\n        outputColor = current;\n        return;\n    }\n    vec4 depthVelocity = getClosestFragment(coord);\n    vec2 velocity = depthVelocity.gb * texelSize;\n    vec2 prevUv = vUv - velocity;\n    if (prevUv.x < 0.0 || prevUv.x > 1.0 || prevUv.y < 0.0 || prevUv.y > 1.0) {\n        outputColor = current;\n        return; // Rejection\n    }\n    vec4 history = texture(historyBuffer, vec3(prevUv, float(cascadeIndex)));\n    vec4 clippedHistory = varianceClipping(inputBuffer, coord, current, history, varianceGamma);\n    outputColor = mix(clippedHistory, current, temporalAlpha);\n}\nvoid main() {\n    #if 0 < CASCADE_COUNT\n        cascade(0, outputColor[0]);\n    #endif // 0 < CASCADE_COUNT\n    \n    #if 1 < CASCADE_COUNT\n        cascade(1, outputColor[1]);\n    #endif // 1 < CASCADE_COUNT\n    \n    #if 2 < CASCADE_COUNT\n        cascade(2, outputColor[2]);\n    #endif // 2 < CASCADE_COUNT\n    \n    #if 3 < CASCADE_COUNT\n        cascade(3, outputColor[3]);\n    #endif // 3 < CASCADE_COUNT\n}\n", Mt = "in vec4 position;\nin vec2 textureCoordinates;\nout vec2 v_textureCoordinates;\nvoid main() {\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n    v_textureCoordinates = position.xy*0.5+0.5;\n}", Nt = "#define CZM_SELECTED_FEATURE \nuniform sampler2D czm_idTexture; \nuniform sampler2D czm_selectedIdTexture; \nuniform float czm_selectedIdTextureStep; \nin vec2 v_textureCoordinates; \nbool czm_selected(vec2 offset) \n{ \n    bool selected = false;\n    vec4 id = texture(czm_idTexture, v_textureCoordinates + offset); \n    for (int i = 0; i < __SELECTED_ID_TEXTURE_WIDTH__; ++i) \n    { \n        vec4 selectedId = texture(czm_selectedIdTexture, vec2((float(i) + 0.5) * czm_selectedIdTextureStep, 0.5)); \n        if (all(equal(id, selectedId))) \n        { \n            return true; \n        } \n    } \n    return false; \n} \n\nbool czm_selected() \n{ \n    return czm_selected(vec2(0.0)); \n} \n\n", G = (e3, t2) => e3 ?? t2;
G.EMPTY_OBJECT = Object.freeze({});
var Pt = Mt;
function K(t2) {
  t2 = G(t2, G.EMPTY_OBJECT);
  let n2 = t2.fragmentShader, r2 = t2.vertexShader, i2 = t2.uniformBuffer, a2 = G(t2.textureScale, 1), s2 = G(t2.pixelFormat, C.RGBA);
  if (o.typeOf.string("options.fragmentShader", n2), o.typeOf.number.greaterThan("options.textureScale", a2, 0), o.typeOf.number.lessThanOrEquals("options.textureScale", a2, 1), !C.isColorFormat(s2)) throw new d("options.pixelFormat must be a color format.");
  this._fragmentShader = n2, this._vertexShader = r2, this._uniformBuffer = i2, this._uniforms = t2.uniforms, this._textureScale = a2, this._forcePowerOfTwo = G(t2.forcePowerOfTwo, false), this._sampleMode = G(t2.sampleMode, T.NEAREST), this._pixelFormat = s2, this._pixelDatatype = G(t2.pixelDatatype, S.UNSIGNED_BYTE), this._clearColor = G(t2.clearColor, c.BLACK), this._timeSlicingEnabled = G(t2.timeSlicingEnabled, false), this._uniformMap = void 0, this._command = void 0, this._colorTexture = void 0, this._depthTexture = void 0, this._idTexture = void 0, this._actualUniforms = {}, this._dirtyUniforms = [], this._texturesToRelease = [], this._texturesToCreate = [], this._texturePromise = void 0;
  let l2 = new x();
  l2.scissorTest = {
    enabled: true,
    rectangle: M(t2.scissorRectangle) ? e.clone(t2.scissorRectangle) : new e()
  }, this._passState = l2, this._ready = false;
  let u2 = t2.name;
  M(u2) || (u2 = pe()), this._name = u2, this._logDepthChanged = void 0, this._useLogDepth = void 0, this._selectedIdTexture = void 0, this._selected = void 0, this._selectedShadow = void 0, this._parentSelected = void 0, this._parentSelectedShadow = void 0, this._combinedSelected = void 0, this._combinedSelectedShadow = void 0, this._selectedLength = 0, this._parentSelectedLength = 0, this._selectedDirty = true, this._textureCache = void 0, this._index = void 0, this.enabled = true, this._enabled = true;
}
Object.defineProperties(K.prototype, {
  ready: { get: function() {
    return this._ready;
  } },
  name: { get: function() {
    return this._name;
  } },
  fragmentShader: { get: function() {
    return this._fragmentShader;
  } },
  uniforms: { get: function() {
    return this._uniforms;
  } },
  textureScale: { get: function() {
    return this._textureScale;
  } },
  forcePowerOfTwo: { get: function() {
    return this._forcePowerOfTwo;
  } },
  sampleMode: { get: function() {
    return this._sampleMode;
  } },
  pixelFormat: { get: function() {
    return this._pixelFormat;
  } },
  pixelDatatype: { get: function() {
    return this._pixelDatatype;
  } },
  clearColor: { get: function() {
    return this._clearColor;
  } },
  scissorRectangle: { get: function() {
    return this._passState.scissorTest.rectangle;
  } },
  outputTexture: { get: function() {
    if (M(this._textureCache)) {
      let e3 = this._textureCache.getFramebuffer(this._name);
      if (M(e3)) return e3.getColorTexture(0);
    }
  } },
  selected: {
    get: function() {
      return this._selected;
    },
    set: function(e3) {
      this._selected = e3;
    }
  },
  parentSelected: {
    get: function() {
      return this._parentSelected;
    },
    set: function(e3) {
      this._parentSelected = e3;
    }
  }
});
var Ft = /uniform\s+sampler2D\s+depthTexture/g;
K.prototype._isSupported = function(e3) {
  return !Ft.test(this._fragmentShader) || e3.depthTexture;
};
function It(e3, t2, n2) {
  let r2 = t2[n2];
  return (typeof r2 == "string" || r2 instanceof HTMLCanvasElement || r2 instanceof HTMLImageElement || r2 instanceof HTMLVideoElement || r2 instanceof ImageData) && e3._dirtyUniforms.push(n2), {
    get: function() {
      return t2[n2];
    },
    set: function(r3) {
      let i2 = t2[n2];
      t2[n2] = r3;
      let a2 = e3._actualUniforms, o2 = a2[n2];
      M(o2) && o2 !== i2 && o2 instanceof O && !M(e3._textureCache.getStageByName(n2)) && (e3._texturesToRelease.push(o2), delete a2[n2], delete a2[`${n2}Dimensions`]), i2 instanceof O && e3._texturesToRelease.push(i2), typeof r3 == "string" || r3 instanceof HTMLCanvasElement || r3 instanceof HTMLImageElement || r3 instanceof HTMLVideoElement || r3 instanceof ImageData ? e3._dirtyUniforms.push(n2) : a2[n2] = r3;
    }
  };
}
function Lt(e3, t2) {
  return function() {
    let n2 = e3._actualUniforms[t2];
    return typeof n2 == "function" ? n2() : n2;
  };
}
function Rt(e3, t2) {
  return function() {
    let n2 = e3[t2]();
    if (M(n2)) return n2.dimensions;
  };
}
function zt(e3) {
  if (M(e3._uniformMap)) return;
  let t2 = {}, n2 = {}, r2 = e3._uniforms, i2 = e3._actualUniforms;
  for (let a2 in r2) if (r2.hasOwnProperty(a2)) {
    typeof r2[a2] == "function" ? (t2[a2] = r2[a2], n2[a2] = r2[a2]) : (t2[a2] = Lt(e3, a2), n2[a2] = It(e3, r2, a2)), i2[a2] = r2[a2];
    let o2 = t2[a2]();
    (typeof o2 == "string" || o2 instanceof O || o2 instanceof HTMLImageElement || o2 instanceof HTMLCanvasElement || o2 instanceof HTMLVideoElement) && (t2[`${a2}Dimensions`] = Rt(t2, a2));
  }
  e3._uniforms = {}, Object.defineProperties(e3._uniforms, n2), e3._uniformMap = fe(t2, {
    colorTexture: function() {
      return e3._colorTexture;
    },
    colorTextureDimensions: function() {
      return e3._colorTexture.dimensions;
    },
    depthTexture: function() {
      return e3._depthTexture;
    },
    depthTextureDimensions: function() {
      return e3._depthTexture.dimensions;
    },
    czm_idTexture: function() {
      return e3._idTexture;
    },
    czm_selectedIdTexture: function() {
      return e3._selectedIdTexture;
    },
    czm_selectedIdTextureStep: function() {
      return 1 / e3._selectedIdTexture.width;
    }
  });
}
function Bt(e3, t2) {
  if (M(e3._command) && !e3._logDepthChanged && !e3._selectedDirty) return;
  let n2 = e3._fragmentShader;
  if (M(e3._selectedIdTexture)) {
    let t3 = e3._selectedIdTexture.width;
    n2 = n2.replace(/in\s+vec2\s+v_textureCoordinates;/g, ""), n2 = Nt.replace("__SELECTED_ID_TEXTURE_WIDTH__", () => t3) + n2;
  }
  let r2 = new oe({
    defines: [e3._useLogDepth ? "LOG_DEPTH" : ""],
    sources: [n2]
  }), i2 = G(e3._vertexShader, Pt);
  e3._command = t2.isViewportQuad ? t2.createViewportQuadCommand(r2, {
    uniformMap: e3._uniformMap,
    uniformBuffer: e3._uniformBuffer,
    owner: e3
  }) : t2.createViewportTriangleCommand(r2, i2, {
    uniformMap: e3._uniformMap,
    uniformBuffer: e3._uniformBuffer,
    owner: e3
  });
}
function Vt(e3) {
  let t2 = e3._sampleMode, n2, r2;
  t2 === T.LINEAR ? (n2 = k.LINEAR, r2 = ce.LINEAR) : (n2 = k.NEAREST, r2 = ce.NEAREST);
  let i2 = e3._sampler;
  (!M(i2) || i2.minificationFilter !== n2 || i2.magnificationFilter !== r2) && (e3._sampler = new D({
    wrapS: A.CLAMP_TO_EDGE,
    wrapT: A.CLAMP_TO_EDGE,
    minificationFilter: n2,
    magnificationFilter: r2
  }));
}
function Ht(e3, t2) {
  return function(n2) {
    e3._texturesToCreate.push({
      name: t2,
      source: n2
    });
  };
}
function Ut(e3, t2) {
  return function() {
    return e3._textureCache.getOutputTexture(t2);
  };
}
function Wt(e3, t2) {
  let n2, r2, i2, a2 = e3._texturesToRelease, o2 = a2.length;
  for (n2 = 0; n2 < o2; ++n2) r2 = a2[n2], r2 && (r2 = r2.destroy());
  a2.length = 0;
  let s2 = e3._texturesToCreate;
  for (o2 = s2.length, n2 = 0; n2 < o2; ++n2) {
    let r3 = s2[n2];
    i2 = r3.name;
    let a3 = r3.source;
    e3._actualUniforms[i2] = new O({
      context: t2,
      source: a3
    });
  }
  s2.length = 0;
  let c2 = e3._dirtyUniforms;
  if (c2.length === 0 && !M(e3._texturePromise)) {
    e3._ready = true;
    return;
  }
  if (c2.length === 0 || M(e3._texturePromise)) return;
  o2 = c2.length;
  let l2 = e3._uniforms, u2 = [];
  for (n2 = 0; n2 < o2; ++n2) {
    i2 = c2[n2];
    let t3 = l2[i2], r3 = e3._textureCache.getStageByName(t3);
    if (M(r3)) e3._actualUniforms[i2] = Ut(e3, t3);
    else if (typeof t3 == "string") {
      let n3 = new re({ url: t3 });
      u2.push(n3.fetchImage().then(Ht(e3, i2)));
    } else e3._texturesToCreate.push({
      name: i2,
      source: t3
    });
  }
  c2.length = 0, u2.length > 0 ? (e3._ready = false, e3._texturePromise = Promise.all(u2).then(function() {
    e3._ready = true, e3._texturePromise = void 0;
  })) : e3._ready = true;
}
function Gt(e3) {
  M(e3._command) && (e3._command.shaderProgram = e3._command.shaderProgram && e3._command.shaderProgram.destroy(), e3._command = void 0), e3._selectedIdTexture = e3._selectedIdTexture && e3._selectedIdTexture.destroy();
  let t2 = e3._textureCache;
  if (!M(t2)) return;
  let n2 = e3._uniforms, r2 = e3._actualUniforms;
  for (let i2 in r2) r2.hasOwnProperty(i2) && r2[i2] instanceof O && (M(t2.getStageByName(n2[i2])) || r2[i2].destroy(), e3._dirtyUniforms.push(i2));
}
function Kt(e3) {
  let t2 = M(e3._selected) ? e3._selected.length : 0, n2 = M(e3._parentSelected) ? e3._parentSelected : 0, r2 = e3._selected !== e3._selectedShadow || t2 !== e3._selectedLength;
  if (r2 = r2 || e3._parentSelected !== e3._parentSelectedShadow || n2 !== e3._parentSelectedLength, e3._combinedSelected = M(e3._selected) && M(e3._parentSelected) ? e3._selected.concat(e3._parentSelected) : M(e3._parentSelected) ? e3._parentSelected : e3._selected, !r2 && M(e3._combinedSelected)) {
    if (!M(e3._combinedSelectedShadow)) return true;
    t2 = e3._combinedSelected.length;
    for (let n3 = 0; n3 < t2; ++n3) if (e3._combinedSelected[n3] !== e3._combinedSelectedShadow[n3]) return true;
  }
  return r2;
}
function qt(e3, t2) {
  if (!e3._selectedDirty) return;
  e3._selectedIdTexture = e3._selectedIdTexture && e3._selectedIdTexture.destroy(), e3._selectedIdTexture = void 0;
  let n2 = e3._combinedSelected;
  if (!M(n2)) return;
  let r2, i2, a2 = 0, o2 = n2.length;
  for (r2 = 0; r2 < o2; ++r2) i2 = n2[r2], M(i2.pickIds) ? a2 += i2.pickIds.length : M(i2.pickId) && ++a2;
  if (o2 === 0 || a2 === 0) {
    let n3 = /* @__PURE__ */ new Uint8Array(4);
    n3[0] = 255, n3[1] = 255, n3[2] = 255, n3[3] = 255, e3._selectedIdTexture = new O({
      context: t2,
      pixelFormat: C.RGBA,
      pixelDatatype: S.UNSIGNED_BYTE,
      source: {
        arrayBufferView: n3,
        width: 1,
        height: 1
      },
      sampler: D.NEAREST
    });
    return;
  }
  let s2, l2 = 0, u2 = new Uint8Array(a2 * 4);
  for (r2 = 0; r2 < o2; ++r2) if (i2 = n2[r2], M(i2.pickIds)) {
    let e4 = i2.pickIds, t3 = e4.length;
    for (let n3 = 0; n3 < t3; ++n3) s2 = e4[n3].color, u2[l2] = c.floatToByte(s2.red), u2[l2 + 1] = c.floatToByte(s2.green), u2[l2 + 2] = c.floatToByte(s2.blue), u2[l2 + 3] = c.floatToByte(s2.alpha), l2 += 4;
  } else M(i2.pickId) && (s2 = i2.pickId.color, u2[l2] = c.floatToByte(s2.red), u2[l2 + 1] = c.floatToByte(s2.green), u2[l2 + 2] = c.floatToByte(s2.blue), u2[l2 + 3] = c.floatToByte(s2.alpha), l2 += 4);
  e3._selectedIdTexture = new O({
    context: t2,
    pixelFormat: C.RGBA,
    pixelDatatype: S.UNSIGNED_BYTE,
    source: {
      arrayBufferView: u2,
      width: a2,
      height: 1
    },
    sampler: D.NEAREST
  });
}
K.prototype.update = function(t2, n2) {
  if (this.enabled !== this._enabled && !this.enabled && Gt(this), this._enabled = this.enabled, !this._enabled || (this._logDepthChanged = n2 !== this._useLogDepth, this._useLogDepth = n2, this._selectedDirty = Kt(this), this._selectedShadow = this._selected, this._parentSelectedShadow = this._parentSelected, this._combinedSelectedShadow = this._combinedSelected, this._selectedLength = M(this._selected) ? this._selected.length : 0, this._parentSelectedLength = M(this._parentSelected) ? this._parentSelected.length : 0, qt(this, t2), zt(this), Wt(this, t2), Bt(this, t2), Vt(this), this._selectedDirty = false, !this._ready)) return;
  let r2 = this._textureCache.getFramebuffer(this._name);
  if (this._command.framebuffer = r2, !M(r2)) return;
  let i2 = r2.getColorTexture(0), a2;
  (i2.width !== t2.drawingBufferWidth || i2.height !== t2.drawingBufferHeight) && (a2 = this._renderState, (!M(a2) || i2.width !== a2.viewport.width || i2.height !== a2.viewport.height) && (this._renderState = ne.fromCache({ viewport: new e(0, 0, i2.width, i2.height) }))), this._command.renderState = a2;
}, K.prototype.execute = function(e3, t2, n2, r2) {
  if (!M(this._command) || !M(this._command.framebuffer) || !this._ready || !this._enabled) return;
  this._command.owner && this._command.owner.preExecute && this._command.owner.preExecute(this._command), this._colorTexture = t2, this._depthTexture = n2, this._idTexture = r2, D.equals(this._colorTexture.sampler, this._sampler) || (this._colorTexture.sampler = this._sampler);
  for (let e4 in this._actualUniforms) {
    let t3 = this._uniforms[e4];
    if (typeof t3 != "string" || !M(this._textureCache.getStageByName(t3))) continue;
    let n3 = this._textureCache.getOutputTexture(t3);
    M(n3) && !D.equals(n3.sampler, this._sampler) && (n3.sampler = this._sampler);
  }
  let i2 = this.scissorRectangle.width > 0 && this.scissorRectangle.height > 0 ? this._passState : void 0;
  M(i2) && (i2.context = e3), this._timeSlicingEnabled && e3._timeSlicingEnabled && e3._timeSlicingRenderState && (this._command.renderState = e3._timeSlicingRenderState), this._command.execute(e3, i2);
}, K.prototype.isDestroyed = function() {
  return false;
}, K.prototype.destroy = function() {
  return Gt(this), me(this);
};
var Jt = (e3, t2) => e3 ?? t2;
Jt.EMPTY_OBJECT = Object.freeze({});
var Yt = {
  position: 0,
  textureCoordinates: 1
};
function Xt(e3) {
  if (M(e3._betterSkyViewportVA)) return e3._betterSkyViewportVA;
  if (typeof e3.getViewportQuadVertexArray == "function") try {
    let t2 = e3.getViewportQuadVertexArray();
    if (M(t2)) return e3._betterSkyViewportVA = t2, t2;
  } catch {
  }
  let n2 = new h({
    attributes: {
      position: new g({
        componentDatatype: l.FLOAT,
        componentsPerAttribute: 2,
        values: new Float32Array([
          -1,
          -1,
          1,
          -1,
          1,
          1,
          -1,
          1
        ])
      }),
      textureCoordinates: new g({
        componentDatatype: l.FLOAT,
        componentsPerAttribute: 2,
        values: new Float32Array([
          0,
          0,
          1,
          0,
          1,
          1,
          0,
          1
        ])
      })
    },
    indices: new Uint16Array([
      0,
      1,
      2,
      0,
      2,
      3
    ]),
    primitiveType: E.TRIANGLES
  }), r2 = ue.fromGeometry({
    context: e3,
    geometry: n2,
    attributeLocations: Yt,
    bufferUsage: t.STATIC_DRAW,
    interleave: true
  });
  return r2.isViewportPipelineShared = true, e3._betterSkyViewportVA = r2, r2;
}
function Zt(e3, t2, n2, r2) {
  r2 = Jt(r2, Jt.EMPTY_OBJECT);
  let i2 = Jt(r2.attributeLocations, Yt), a2 = ae.fromCache({
    context: e3,
    vertexShaderSource: n2,
    fragmentShaderSource: t2,
    attributeLocations: i2
  });
  return Ke(a2, e3), new f({
    vertexArray: Xt(e3),
    primitiveType: Jt(r2.primitiveType, E.TRIANGLES),
    renderState: r2.renderState,
    shaderProgram: a2,
    uniformMap: r2.uniformMap,
    owner: r2.owner,
    framebuffer: r2.framebuffer,
    pass: r2.pass
  });
}
function Qt(e3) {
  if (!M(e3) || e3._betterSkyViewportInstalled) return;
  e3.isViewportQuad = false;
  let t2 = e3.createViewportQuadCommand;
  e3.createViewportQuadCommand = function(e4, n2, r2) {
    return M(r2) ? Zt(this, e4, r2, n2) : typeof t2 == "function" ? t2.call(this, e4, n2) : Zt(this, e4, Pt, n2);
  }, e3.createViewportTriangleCommand = function(e4, t3, n2) {
    return Zt(this, e4, Jt(t3, Pt), n2);
  }, e3._betterSkyViewportInstalled = true;
}
function $t(e3, t2 = "Invariant failed") {
  if (!e3) throw Error(t2);
}
var en = class e2 {
  constructor(e3, t2) {
    __publicField(this, "near", [
      new Pe(),
      new Pe(),
      new Pe(),
      new Pe()
    ]);
    __publicField(this, "far", [
      new Pe(),
      new Pe(),
      new Pe(),
      new Pe()
    ]);
    e3 !== void 0 && t2 !== void 0 && this.setFromCamera(e3, t2);
  }
  clone() {
    return new e2().copy(this);
  }
  copy(e3) {
    for (let t2 = 0; t2 < 4; ++t2) this.near[t2].copy(e3.near[t2]), this.far[t2].copy(e3.far[t2]);
    return this;
  }
  setFromCamera(e3, t2) {
    let n2 = e3.isOrthographicCamera === true, r2 = e3.projectionMatrixInverse;
    this.near[0].set(1, 1, -1), this.near[1].set(1, -1, -1), this.near[2].set(-1, -1, -1), this.near[3].set(-1, 1, -1);
    for (let e4 = 0; e4 < 4; ++e4) this.near[e4].applyMatrix4(r2);
    this.far[0].set(1, 1, 1), this.far[1].set(1, -1, 1), this.far[2].set(-1, -1, 1), this.far[3].set(-1, 1, 1);
    for (let e4 = 0; e4 < 4; ++e4) {
      let i2 = this.far[e4];
      i2.applyMatrix4(r2);
      let a2 = Math.abs(i2.z);
      n2 ? i2.z *= Math.min(t2 / a2, 1) : i2.multiplyScalar(Math.min(t2 / a2, 1));
    }
    return this;
  }
  split(t2, n2 = []) {
    for (let r2 = 0; r2 < t2.length; ++r2) {
      let i2 = n2[r2] ?? (n2[r2] = new e2());
      if (r2 === 0) for (let e3 = 0; e3 < 4; ++e3) i2.near[e3].copy(this.near[e3]);
      else for (let e3 = 0; e3 < 4; ++e3) i2.near[e3].lerpVectors(this.near[e3], this.far[e3], t2[r2 - 1]);
      if (r2 === t2.length - 1) for (let e3 = 0; e3 < 4; ++e3) i2.far[e3].copy(this.far[e3]);
      else for (let e3 = 0; e3 < 4; ++e3) i2.far[e3].lerpVectors(this.near[e3], this.far[e3], t2[r2]);
    }
    return n2.length = t2.length, n2;
  }
  applyMatrix4(e3) {
    for (let t2 = 0; t2 < 4; ++t2) this.near[t2].applyMatrix4(e3), this.far[t2].applyMatrix4(e3);
    return this;
  }
};
function tn(e3, t2, n2) {
  return e3 + (t2 - e3) * n2;
}
var nn = {
  uniform(e3, t2, n2, r2, i2 = []) {
    for (let r3 = 0; r3 < e3; ++r3) i2[r3] = (t2 + (n2 - t2) * (r3 + 1) / e3) / n2;
    return i2.length = e3, i2;
  },
  logarithmic(e3, t2, n2, r2, i2 = []) {
    for (let r3 = 0; r3 < e3; ++r3) i2[r3] = t2 * (n2 / t2) ** +((r3 + 1) / e3) / n2;
    return i2.length = e3, i2;
  },
  practical(e3, t2, n2, r2 = 0.5, i2 = []) {
    for (let a2 = 0; a2 < e3; ++a2) {
      let o2 = (t2 + (n2 - t2) * (a2 + 1) / e3) / n2, s2 = t2 * (n2 / t2) ** +((a2 + 1) / e3) / n2;
      i2[a2] = tn(o2, s2, r2);
    }
    return i2.length = e3, i2;
  }
};
function rn(e3, t2, n2, r2, i2, a2 = []) {
  return nn[e3](t2, n2, r2, i2, a2);
}
var an = /* @__PURE__ */ new Pe(), on = /* @__PURE__ */ new Pe(), sn = /* @__PURE__ */ new I(), cn = /* @__PURE__ */ new I(), ln = /* @__PURE__ */ new en(), un = /* @__PURE__ */ new he(), dn = {
  maxFar: null,
  farScale: 1,
  splitMode: "practical",
  splitLambda: 0.5,
  margin: 0,
  fade: true
}, fn = class {
  constructor(e3) {
    __publicField(this, "cascades", []);
    __publicField(this, "mapSize", new Ne());
    __publicField(this, "maxFar", null);
    __publicField(this, "farScale", 1);
    __publicField(this, "splitMode", "logarithmic");
    __publicField(this, "splitLambda", 0.5);
    __publicField(this, "margin", 0);
    __publicField(this, "fade", true);
    __publicField(this, "cameraFrustum", new en());
    __publicField(this, "frusta", []);
    __publicField(this, "splits", []);
    __publicField(this, "_far", 0);
    let { cascadeCount: t2, mapSize: n2, maxFar: r2, farScale: i2, splitMode: a2, splitLambda: o2, margin: s2, fade: c2 } = {
      ...dn,
      ...e3
    };
    this.cascadeCount = t2, this.mapSize.copy(n2), this.maxFar = r2, this.farScale = i2, this.splitMode = a2, this.splitLambda = o2, this.margin = s2, this.fade = c2;
  }
  get cascadeCount() {
    return this.cascades.length;
  }
  set cascadeCount(e3) {
    if (e3 !== this.cascades.length) {
      for (let t2 = 0; t2 < e3; ++t2) this.cascades[t2] || (this.cascades[t2] = {
        interval: new Ne(),
        matrix: new I(),
        inverseMatrix: new I(),
        projectionMatrix: new I(),
        inverseProjectionMatrix: new I(),
        viewMatrix: new I(),
        inverseViewMatrix: new I()
      });
      this.cascades.length = e3;
    }
  }
  get far() {
    return this._far;
  }
  updateIntervals(e3) {
    let t2 = this.cascadeCount, n2 = this.splits, r2 = this.far;
    rn(this.splitMode, t2, e3.near, r2, this.splitLambda, n2), this.cameraFrustum.setFromCamera(e3, r2), this.cameraFrustum.split(n2, this.frusta);
    let i2 = this.cascades;
    for (let e4 = 0; e4 < t2; ++e4) i2[e4].interval.set(n2[e4 - 1] ?? 0, n2[e4] ?? 0);
  }
  getFrustumRadius(e3, t2) {
    let n2 = t2.near, r2 = t2.far, i2 = Math.max(r2[0].distanceTo(r2[2]), r2[0].distanceTo(n2[2]));
    if (this.fade) {
      let t3 = e3.near, n3 = this.far, a2 = r2[0].z / (n3 - t3);
      i2 += 0.25 * a2 ** 2 * (n3 - t3);
    }
    return i2 * 0.5;
  }
  updateMatrices(e3, t2, n2 = 1) {
    let r2 = sn.lookAt(an.setScalar(0), on.copy(t2).multiplyScalar(-1), L.DEFAULT_UP), i2 = cn.multiplyMatrices(cn.copy(r2).invert(), e3.matrixWorld), a2 = this.frusta, o2 = this.cascades;
    $t(a2.length === o2.length);
    let s2 = this.margin, c2 = this.mapSize;
    for (let l2 = 0; l2 < a2.length; ++l2) {
      let u2 = a2[l2], d2 = o2[l2], f2 = this.getFrustumRadius(e3, a2[l2]), p2 = -f2, m2 = f2, h2 = f2, g2 = -f2;
      d2.projectionMatrix.makeOrthographic(p2, m2, h2, g2, -s2, f2 * 2 + s2);
      let { near: _2, far: v2 } = ln.copy(u2).applyMatrix4(i2), y2 = un.makeEmpty();
      for (let e4 = 0; e4 < 4; e4++) y2.expandByPoint(_2[e4]), y2.expandByPoint(v2[e4]);
      let b2 = y2.getCenter(an);
      b2.z = y2.max.z + s2;
      let ee2 = (m2 - p2) / c2.width, x2 = (h2 - g2) / c2.height;
      b2.x = Math.round(b2.x / ee2) * ee2, b2.y = Math.round(b2.y / x2) * x2, b2.applyMatrix4(r2);
      let te2 = on.copy(t2).multiplyScalar(n2).add(b2);
      d2.inverseViewMatrix.lookAt(b2, te2, L.DEFAULT_UP).setPosition(te2);
    }
  }
  update(e3, t2, n2) {
    this._far = this.maxFar == null ? e3.far * this.farScale : Math.min(this.maxFar, e3.far * this.farScale), this.updateIntervals(e3), this.updateMatrices(e3, t2, n2);
    let r2 = this.cascades, i2 = this.cascadeCount;
    for (let e4 = 0; e4 < i2; ++e4) {
      let { matrix: t3, inverseMatrix: n3, projectionMatrix: i3, inverseProjectionMatrix: a2, viewMatrix: o2, inverseViewMatrix: s2 } = r2[e4];
      a2.copy(i3).invert(), o2.copy(s2).invert(), t3.copy(i3).multiply(o2), n3.copy(s2).multiply(a2);
    }
  }
}, q = {
  resolutionScale: 1,
  lightShafts: true,
  shapeDetail: true,
  turbulence: true,
  haze: true,
  clouds: {
    multiScatteringOctaves: 8,
    accurateSunSkyIrradiance: true,
    accuratePhaseFunction: false,
    maxIterationCount: 2048,
    minStepSize: 50,
    maxStepSize: 300,
    maxRayDistance: 1e6,
    perspectiveStepScale: 1.004,
    minDensity: 1e-5,
    minExtinction: 1e-5,
    minTransmittance: 0.01,
    maxIterationCountToGround: 3,
    maxIterationCountToSun: 4,
    minSecondaryStepSize: 100,
    secondaryStepScale: 2,
    maxShadowLengthIterationCount: 500,
    minShadowLengthStepSize: 50,
    maxShadowLengthRayDistance: 2e5
  },
  shadow: {
    cascadeCount: 3,
    mapSize: /* @__PURE__ */ new Ne(512, 512),
    maxIterationCount: 50,
    minStepSize: 100,
    maxStepSize: 1e3,
    minDensity: 1e-5,
    minExtinction: 1e-5,
    minTransmittance: 1e-4
  }
}, pn = '\n#version 300 es\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME CloudsMaterial\n#define PI 3.141592653589793\n#define TRANSMITTANCE_TEXTURE_WIDTH 256\n#define TRANSMITTANCE_TEXTURE_HEIGHT 64\n#define SCATTERING_TEXTURE_R_SIZE 32\n#define SCATTERING_TEXTURE_MU_SIZE 128\n#define SCATTERING_TEXTURE_MU_S_SIZE 32\n#define SCATTERING_TEXTURE_NU_SIZE 8\n#define IRRADIANCE_TEXTURE_WIDTH 64\n#define IRRADIANCE_TEXTURE_HEIGHT 16\n#define METER_TO_LENGTH_UNIT 0.0010000\n#define SUN_SPECTRAL_RADIANCE_TO_LUMINANCE vec3(1.225627882677,0.872716095900,0.829309018764)\n#define SKY_SPECTRAL_RADIANCE_TO_LUMINANCE vec3(1.434369573713,0.889577441604,0.814781750602)\n#define PHOTOMETRIC 1\n#define LOCAL_WEATHER_CHANNELS rgba\n#define SHAPE_DETAIL 1\n#define TURBULENCE 1\n#define SHADOW_LENGTH 1\n#define HAZE 1\n#define MULTI_SCATTERING_OCTAVES 8\n#define ACCURATE_SUN_SKY_IRRADIANCE 1\n#define SHADOW_CASCADE_COUNT 3\n#define SHADOW_SAMPLE_COUNT 8\n#define SCATTER_ANISOTROPY_1 0.7000000\n#define SCATTER_ANISOTROPY_2 -0.2000000\n#define SCATTER_ANISOTROPY_MIX 0.5000000\n#define FRAMEBUFFER_PRECISION_HIGH 1\n#define DEPTH_PACKING 3200\n#define PERSPECTIVE_CAMERA 1\n#define POWDER 1\n#define GROUND_IRRADIANCE 1\nprecision highp float;\nprecision highp sampler3D;\nuniform vec3 u_solar_irradiance;\nuniform float u_sun_angular_radius;\nuniform float u_bottom_radius;\nuniform float u_top_radius;\nuniform vec3 u_rayleigh_scattering;\nuniform vec3 u_mie_scattering;\nuniform float u_mie_phase_function_g;\nuniform float u_mu_s_min;\nuniform sampler2D u_transmittance_texture;\nuniform sampler3D u_scattering_texture;\nuniform sampler3D u_single_mie_scattering_texture;\nuniform sampler2D u_irradiance_texture;\nuniform sampler2D depthTexture;\n\n/**\n* Copyright (c) 2017 Eric Bruneton\n* All rights reserved.\n*\n* Redistribution and use in source and binary forms, with or without\n* modification, are permitted provided that the following conditions\n* are met:\n* 1. Redistributions of source code must retain the above copyright\n*    notice, this list of conditions and the following disclaimer.\n* 2. Redistributions in binary form must reproduce the above copyright\n*    notice, this list of conditions and the following disclaimer in the\n*    documentation and/or other materials provided with the distribution.\n* 3. Neither the name of the copyright holders nor the names of its\n*    contributors may be used to endorse or promote products derived from\n*    this software without specific prior written permission.\n*\n* THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\n* AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\n* IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE\n* ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE\n* LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR\n* CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF\n* SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS\n* INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN\n* CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)\n* ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF\n* THE POSSIBILITY OF SUCH DAMAGE.\n*\n* Precomputed Atmospheric Scattering\n* Copyright (c) 2008 INRIA\n* All rights reserved.\n*\n* Redistribution and use in source and binary forms, with or without\n* modification, are permitted provided that the following conditions\n* are met:\n* 1. Redistributions of source code must retain the above copyright\n*    notice, this list of conditions and the following disclaimer.\n* 2. Redistributions in binary form must reproduce the above copyright\n*    notice, this list of conditions and the following disclaimer in the\n*    documentation and/or other materials provided with the distribution.\n* 3. Neither the name of the copyright holders nor the names of its\n*    contributors may be used to endorse or promote products derived from\n*    this software without specific prior written permission.\n*\n* THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\n* AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\n* IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE\n* ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE\n* LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR\n* CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF\n* SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS\n* INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN\n* CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)\n* ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF\n* THE POSSIBILITY OF SUCH DAMAGE.\n*/\n\nfloat ClampCosine(float mu) {\n    return clamp(mu, float(-1.0), float(1.0));\n}\nfloat ClampDistance(float d) {\n    return max(d, 0.0);\n}\nfloat ClampRadius(float r) {\n    return clamp(r, u_bottom_radius, u_top_radius);\n}\nfloat SafeSqrt(float a) {\n    return sqrt(max(a, 0.0));\n}\nfloat DistanceToTopAtmosphereBoundary(float r, float mu) {\n    float discriminant = r * r * (mu * mu - 1.0) + u_top_radius * u_top_radius;\n    return ClampDistance(-r * mu + SafeSqrt(discriminant));\n}\nbool RayIntersectsGround(float r, float mu) {\n    return mu < 0.0 && r * r * (mu * mu - 1.0) + u_bottom_radius * u_bottom_radius >= 0.0;\n}\nfloat GetTextureCoordFromUnitRange(float x, int texture_size) {\n    return 0.5 / float(texture_size) + x * (1.0 - 1.0 / float(texture_size));\n}\nvec2 GetTransmittanceTextureUvFromRMu(float r, float mu) {\n    float H = sqrt(u_top_radius * u_top_radius - u_bottom_radius * u_bottom_radius);\n    float rho = SafeSqrt(r * r - u_bottom_radius * u_bottom_radius);\n    float d = DistanceToTopAtmosphereBoundary(r, mu);\n    float d_min = u_top_radius - r;\n    float d_max = rho + H;\n    float x_mu = (d - d_min) / (d_max - d_min);\n    float x_r = rho / H;\n    return vec2(\n    GetTextureCoordFromUnitRange(x_mu, TRANSMITTANCE_TEXTURE_WIDTH), GetTextureCoordFromUnitRange(x_r, TRANSMITTANCE_TEXTURE_HEIGHT)\n    );\n}\nvec3 GetTransmittanceToTopAtmosphereBoundary(\nconst sampler2D u_transmittance_texture, float r, float mu\n) {\n    vec2 uv = GetTransmittanceTextureUvFromRMu(r, mu);\n    return vec3(texture(u_transmittance_texture, uv));\n}\nvec3 GetTransmittance(\nconst sampler2D u_transmittance_texture, float r, float mu, float d, bool ray_r_mu_intersects_ground\n) {\n    float r_d = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n    float mu_d = ClampCosine((r * mu + d) / r_d);\n    if (ray_r_mu_intersects_ground) {\n        return min(\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r_d, -mu_d) /\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, -mu), vec3(1.0)\n        );\n    }\n    else {\n        return min(\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu) /\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r_d, mu_d), vec3(1.0)\n        );\n    }\n\n}\nvec3 GetTransmittanceToSun(const sampler2D u_transmittance_texture, float r, float mu_s) {\n    float sin_theta_h = u_bottom_radius / r;\n    float cos_theta_h = -sqrt(max(1.0 - sin_theta_h * sin_theta_h, 0.0));\n    return GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu_s) *\n    smoothstep(\n    -sin_theta_h * u_sun_angular_radius, sin_theta_h * u_sun_angular_radius, mu_s - cos_theta_h\n    );\n}\nfloat RayleighPhaseFunction(float nu) {\n    float k = 3.0 / (16.0 * PI);\n    return k * (1.0 + nu * nu);\n}\nfloat MiePhaseFunction(float g, float nu) {\n    float k = 3.0 / (8.0 * PI) * (1.0 - g * g) / (2.0 + g * g);\n    return k * (1.0 + nu * nu) / pow(1.0 + g * g - 2.0 * g * nu, 1.5);\n}\nvec4 GetScatteringTextureUvwzFromRMuMuSNu(\nfloat r, float mu, float mu_s, float nu, bool ray_r_mu_intersects_ground\n) {\n    float H = sqrt(u_top_radius * u_top_radius - u_bottom_radius * u_bottom_radius);\n    float rho = SafeSqrt(r * r - u_bottom_radius * u_bottom_radius);\n    float u_r = GetTextureCoordFromUnitRange(rho / H, SCATTERING_TEXTURE_R_SIZE);\n    float r_mu = r * mu;\n    float discriminant = r_mu * r_mu - r * r + u_bottom_radius * u_bottom_radius;\n    float u_mu;\n    if (ray_r_mu_intersects_ground) {\n        float d = -r_mu - SafeSqrt(discriminant);\n        float d_min = r - u_bottom_radius;\n        float d_max = rho;\n        u_mu = 0.5 -\n        0.5 *\n        GetTextureCoordFromUnitRange(\n        d_max == d_min\n        ? 0.0\n        : (d - d_min) / (d_max - d_min), SCATTERING_TEXTURE_MU_SIZE / 2\n        );\n    }\n    else {\n        float d = -r_mu + SafeSqrt(discriminant + H * H);\n        float d_min = u_top_radius - r;\n        float d_max = rho + H;\n        u_mu = 0.5 +\n        0.5 *\n        GetTextureCoordFromUnitRange((d - d_min) / (d_max - d_min), SCATTERING_TEXTURE_MU_SIZE / 2);\n    }\n    float d = DistanceToTopAtmosphereBoundary(u_bottom_radius, mu_s);\n    float d_min = u_top_radius - u_bottom_radius;\n    float d_max = H;\n    float a = (d - d_min) / (d_max - d_min);\n    float D = DistanceToTopAtmosphereBoundary(u_bottom_radius, u_mu_s_min);\n    float A = (D - d_min) / (d_max - d_min);\n    float u_mu_s = GetTextureCoordFromUnitRange(\n    max(1.0 - a / A, 0.0) / (1.0 + a), SCATTERING_TEXTURE_MU_S_SIZE\n    );\n    float u_nu = (nu + 1.0) / 2.0;\n    return vec4(u_nu, u_mu_s, u_mu, u_r);\n}\nvec2 GetIrradianceTextureUvFromRMuS(float r, float mu_s) {\n    float x_r = (r - u_bottom_radius) / (u_top_radius - u_bottom_radius);\n    float x_mu_s = mu_s * 0.5 + 0.5;\n    return vec2(\n    GetTextureCoordFromUnitRange(x_mu_s, IRRADIANCE_TEXTURE_WIDTH), GetTextureCoordFromUnitRange(x_r, IRRADIANCE_TEXTURE_HEIGHT)\n    );\n}\nvec3 GetIrradiance(const sampler2D u_irradiance_texture, float r, float mu_s) {\n    vec2 uv = GetIrradianceTextureUvFromRMuS(r, mu_s);\n    return vec3(texture(u_irradiance_texture, uv));\n}\nvec3 GetExtrapolatedSingleMieScattering(const vec4 scattering) {\n    if (scattering.r <= 0.0) {\n        return vec3(0.0);\n    }\n    return scattering.rgb *\n    scattering.a /\n    scattering.r *\n    (u_rayleigh_scattering.r / u_mie_scattering.r) *\n    (u_mie_scattering / u_rayleigh_scattering);\n}\nvec3 GetCombinedScattering(\nconst sampler3D u_scattering_texture, const sampler3D u_single_mie_scattering_texture, float r, float mu, float mu_s, float nu, bool ray_r_mu_intersects_ground, out vec3 single_mie_scattering\n) {\n    vec4 uvwz = GetScatteringTextureUvwzFromRMuMuSNu(r, mu, mu_s, nu, ray_r_mu_intersects_ground);\n    float tex_coord_x = uvwz.x * float(SCATTERING_TEXTURE_NU_SIZE - 1);\n    float tex_x = floor(tex_coord_x);\n    float lerp = tex_coord_x - tex_x;\n    vec3 uvw0 = vec3((tex_x + uvwz.y) / float(SCATTERING_TEXTURE_NU_SIZE), uvwz.z, uvwz.w);\n    vec3 uvw1 = vec3((tex_x + 1.0 + uvwz.y) / float(SCATTERING_TEXTURE_NU_SIZE), uvwz.z, uvwz.w);\n    vec4 combined_scattering = texture(u_scattering_texture, uvw0) * (1.0 - lerp) + texture(u_scattering_texture, uvw1) * lerp;\n    vec3 scattering = vec3(combined_scattering);\n    single_mie_scattering = GetExtrapolatedSingleMieScattering(combined_scattering);\n    return scattering;\n}\nvec3 GetSkyRadiance(\nconst sampler2D u_transmittance_texture, const sampler3D u_scattering_texture, const sampler3D u_single_mie_scattering_texture, vec3 camera, const vec3 view_ray, float shadow_length, const vec3 sun_direction, out vec3 transmittance\n) {\n    float r = length(camera);\n    float rmu = dot(camera, view_ray);\n    float distance_to_top_atmosphere_boundary = -rmu - SafeSqrt(rmu * rmu - r * r + u_top_radius * u_top_radius);\n    if (distance_to_top_atmosphere_boundary > 0.0) {\n        camera = camera + view_ray * distance_to_top_atmosphere_boundary;\n        r = u_top_radius;\n        rmu += distance_to_top_atmosphere_boundary;\n    }\n    else if (r > u_top_radius) {\n        transmittance = vec3(1.0);\n        return vec3(0.0);\n    }\n    float mu = rmu / r;\n    float mu_s = dot(camera, sun_direction) / r;\n    float nu = dot(view_ray, sun_direction);\n    bool ray_r_mu_intersects_ground = RayIntersectsGround(r, mu);\n    transmittance = ray_r_mu_intersects_ground\n    ? vec3(0.0)\n    : GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu);\n    vec3 single_mie_scattering;\n    vec3 scattering;\n    if (shadow_length == 0.0) {\n        scattering = GetCombinedScattering(\n        u_scattering_texture, u_single_mie_scattering_texture, r, mu, mu_s, nu, ray_r_mu_intersects_ground, single_mie_scattering\n        );\n    }\n    else {\n        float d = shadow_length;\n        float r_p = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n        float mu_p = (r * mu + d) / r_p;\n        float mu_s_p = (r * mu_s + d * nu) / r_p;\n        scattering = GetCombinedScattering(\n        u_scattering_texture, u_single_mie_scattering_texture, r_p, mu_p, mu_s_p, nu, ray_r_mu_intersects_ground, single_mie_scattering\n        );\n        vec3 shadow_transmittance = GetTransmittance(\n        u_transmittance_texture, r, mu, shadow_length, ray_r_mu_intersects_ground\n        );\n        scattering = scattering * shadow_transmittance;\n        single_mie_scattering = single_mie_scattering * shadow_transmittance;\n    }\n    return scattering * RayleighPhaseFunction(nu) +\n    single_mie_scattering * MiePhaseFunction(u_mie_phase_function_g, nu);\n}\nvec3 GetSkyRadianceToPoint(\nconst sampler2D u_transmittance_texture, const sampler3D u_scattering_texture, const sampler3D u_single_mie_scattering_texture, vec3 camera, const vec3 point, float shadow_length, const vec3 sun_direction, out vec3 transmittance\n) {\n    vec3 view_ray = normalize(point - camera);\n    float r = length(camera);\n    float rmu = dot(camera, view_ray);\n    float distance_to_top_atmosphere_boundary = -rmu - sqrt(rmu * rmu - r * r + u_top_radius * u_top_radius);\n    if (distance_to_top_atmosphere_boundary > 0.0) {\n        camera = camera + view_ray * distance_to_top_atmosphere_boundary;\n        r = u_top_radius;\n        rmu += distance_to_top_atmosphere_boundary;\n    }\n    float mu = rmu / r;\n    float mu_s = dot(camera, sun_direction) / r;\n    float nu = dot(view_ray, sun_direction);\n    float d = length(point - camera);\n    bool ray_r_mu_intersects_ground = RayIntersectsGround(r, mu);\n    \n\n    \n\n    if (!ray_r_mu_intersects_ground) {\n        float mu_horiz = -SafeSqrt(1.0 - u_bottom_radius / r * (u_bottom_radius / r));\n        mu = max(mu, mu_horiz + 0.004);\n    }\n    transmittance = GetTransmittance(u_transmittance_texture, r, mu, d, ray_r_mu_intersects_ground);\n    vec3 single_mie_scattering;\n    vec3 scattering = GetCombinedScattering(\n    u_scattering_texture, u_single_mie_scattering_texture, r, mu, mu_s, nu, ray_r_mu_intersects_ground, single_mie_scattering\n    );\n    d = max(d - shadow_length, 0.0);\n    float r_p = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n    float mu_p = (r * mu + d) / r_p;\n    float mu_s_p = (r * mu_s + d * nu) / r_p;\n    vec3 single_mie_scattering_p;\n    vec3 scattering_p = GetCombinedScattering(\n    u_scattering_texture, u_single_mie_scattering_texture, r_p, mu_p, mu_s_p, nu, ray_r_mu_intersects_ground, single_mie_scattering_p\n    );\n    vec3 shadow_transmittance = transmittance;\n    if (shadow_length > 0.0) {\n        shadow_transmittance = GetTransmittance(\n        u_transmittance_texture, r, mu, d, ray_r_mu_intersects_ground\n        );\n    }\n    scattering = scattering - shadow_transmittance * scattering_p;\n    single_mie_scattering = single_mie_scattering - shadow_transmittance * single_mie_scattering_p;\n    single_mie_scattering = GetExtrapolatedSingleMieScattering(\n    vec4(scattering, single_mie_scattering.r)\n    );\n    single_mie_scattering = single_mie_scattering * smoothstep(float(0.0), float(0.01), mu_s);\n    return scattering * RayleighPhaseFunction(nu) +\n    single_mie_scattering * MiePhaseFunction(u_mie_phase_function_g, nu);\n}\nvec3 GetSunAndSkyIrradiance(\nconst sampler2D u_transmittance_texture, const sampler2D u_irradiance_texture, const vec3 point, const vec3 sun_direction, out vec3 sky_irradiance\n) {\n    float r = length(point);\n    float mu_s = dot(point, sun_direction) / r;\n\n    sky_irradiance = GetIrradiance(u_irradiance_texture, r, mu_s) * 2.0 * PI;\n    return u_solar_irradiance * GetTransmittanceToSun(u_transmittance_texture, r, mu_s);\n}\nvec3 GetSunAndSkyIrradiance(\nconst sampler2D u_transmittance_texture, const sampler2D u_irradiance_texture, const vec3 point, const vec3 normal, const vec3 sun_direction, out vec3 sky_irradiance\n) {\n    float r = length(point);\n    float mu_s = dot(point, sun_direction) / r;\n    sky_irradiance = GetIrradiance(u_irradiance_texture, r, mu_s) * (1.0 + dot(normal, point) / r) * 0.5;\n    return u_solar_irradiance *\n    GetTransmittanceToSun(u_transmittance_texture, r, mu_s) *\n    max(dot(normal, sun_direction), 0.0);\n}\nvec3 GetSolarRadiance() {\n    vec3 radiance = u_solar_irradiance / (PI * u_sun_angular_radius * u_sun_angular_radius);\n    #ifdef PHOTOMETRIC\n        radiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return radiance;\n}\nvec3 GetSkyRadiance(\nvec3 camera, vec3 view_ray, float shadow_length, vec3 sun_direction, out vec3 transmittance\n) {\n    vec3 radiance = GetSkyRadiance(\n    u_transmittance_texture, u_scattering_texture, u_single_mie_scattering_texture, camera, view_ray, shadow_length, sun_direction, transmittance\n    );\n    #ifdef PHOTOMETRIC\n        radiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return radiance;\n}\nvec3 GetSkyRadianceToPoint(\nvec3 camera, vec3 point, float shadow_length, vec3 sun_direction, out vec3 transmittance\n) {\n    vec3 inscatter = GetSkyRadianceToPoint(\n    u_transmittance_texture, u_scattering_texture, u_single_mie_scattering_texture, camera, point, shadow_length, sun_direction, transmittance\n    );\n    #ifdef PHOTOMETRIC\n        inscatter *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return inscatter;\n}\nvec3 GetSunAndSkyIrradiance(vec3 point, vec3 sun_direction, out vec3 sky_irradiance) {\n    vec3 sun_irradiance = GetSunAndSkyIrradiance(\n    u_transmittance_texture, u_irradiance_texture, point, sun_direction, sky_irradiance\n    );\n    #ifdef PHOTOMETRIC\n        sun_irradiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n        sky_irradiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return sun_irradiance;\n}\nvec3 GetSunAndSkyIrradiance(vec3 point, vec3 normal, vec3 sun_direction, out vec3 sky_irradiance) {\n    vec3 sun_irradiance = GetSunAndSkyIrradiance(\n    u_transmittance_texture, u_irradiance_texture, point, normal, sun_direction, sky_irradiance\n    );\n    #ifdef PHOTOMETRIC\n        sun_irradiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n        sky_irradiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return sun_irradiance;\n}\nstruct GroundIrradiance {\n    vec3 sun;\n    vec3 sky;\n};\nstruct CloudsIrradiance {\n    vec3 minSun;\n    vec3 minSky;\n    vec3 maxSun;\n    vec3 maxSky;\n};\nstruct DensityProfile {\n    vec4 expTerms;\n    vec4 exponents;\n    vec4 linearTerms;\n    vec4 constantTerms;\n};\nuniform mat4 inverseProjectionMatrix;\nuniform mat4 inverseViewMatrix;\nuniform vec2 targetUvScale;\nuniform vec3 cameraPosition;\nuniform vec3 ellipsoidCenter;\nuniform mat4 inverseEllipsoidMatrix;\nuniform vec3 altitudeCorrection;\n\nuniform float bottomRadius;\nuniform vec3 sunDirection;\n\nuniform float minHeight;\nuniform float maxHeight;\nlayout(location = 0) in vec3 position;\nout vec2 vUv;\nout vec3 vCameraPosition;\nout vec3 vCameraDirection; // Direction to the center of screen\n\nout vec3 vRayDirection; // Direction to the texel\n\nout vec3 vEllipsoidCenter;\nout GroundIrradiance vGroundIrradiance;\nout CloudsIrradiance vCloudsIrradiance;\nvoid sampleSunSkyIrradiance(const vec3 positionECEF) {\n    vGroundIrradiance.sun = GetSunAndSkyIrradiance(\n    positionECEF * METER_TO_LENGTH_UNIT, sunDirection, vGroundIrradiance.sky\n    );\n    vec3 surfaceNormal = normalize(positionECEF);\n    vec2 radii = (bottomRadius + vec2(minHeight, maxHeight)) * METER_TO_LENGTH_UNIT;\n    vCloudsIrradiance.minSun = GetSunAndSkyIrradiance(\n    surfaceNormal * radii.x, sunDirection, vCloudsIrradiance.minSky\n    );\n    vCloudsIrradiance.maxSun = GetSunAndSkyIrradiance(\n    surfaceNormal * radii.y, sunDirection, vCloudsIrradiance.maxSky\n    );\n}\nvoid main() {\n    vUv = position.xy * 0.5 + 0.5;\n    vec2 rayClip = vUv * targetUvScale * 2.0 - 1.0;\n    vec4 viewPosition = inverseProjectionMatrix * vec4(rayClip, position.z, 1.0);\n    vec4 worldDirection = inverseViewMatrix * vec4(viewPosition.xyz, 0.0);\n    mat3 rotation = mat3(inverseEllipsoidMatrix);\n    vCameraPosition = rotation * cameraPosition;\n    vCameraDirection = rotation * normalize((inverseViewMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz);\n    vRayDirection = rotation * worldDirection.xyz;\n    vEllipsoidCenter = ellipsoidCenter + altitudeCorrection;\n    sampleSunSkyIrradiance(vCameraPosition - vEllipsoidCenter);\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n', mn = "\nuniform vec4 cloudLayerTypes;\nuniform vec2 cloudLodRange;\nfloat cloudDistanceLod(const float distance) {\n    if (cloudLodRange.y <= cloudLodRange.x) return 0.0;\n    return smoothstep(cloudLodRange.x, cloudLodRange.y, distance);\n}\nvec4 cloudHeightBias(const vec4 bias) {\n    vec4 result = bias;\n    for (int i = 0; i < 3; ++i) {\n        int type = int(cloudLayerTypes[i]);\n        float scale = type == 1 ? 1.35 : (type == 2 ? 2.25 : (type == 3 ? 1.6 : 1.0));\n        if (type > 0) {\n            float value = clamp(bias[i] * scale, 0.01, 1.0);\n            if (i == 0) result.x = value;\n            else if (i == 1) result.y = value;\n            else result.z = value;\n        }\n    }\n    return result;\n}\nvec4 sampleCloudLayerShape(const vec3 position, const vec4 weatherDensity, const float lod, out int samples) {\n    samples = 0;\n    if (all(equal(cloudLayerTypes.xyz, vec3(0.0)))) {\n        samples = 1;\n        return vec4(textureLod(shapeTexture, position, lod).r);\n    }\n    vec4 result = vec4(1.0);\n    for (int i = 0; i < 3; ++i) {\n        if (weatherDensity[i] <= 0.0 || densityScales[i] <= 0.0) continue;\n        int type = int(cloudLayerTypes[i]);\n        vec3 coord = position;\n        float lodBias = 0.0;\n        if (type == 1) {\n            coord *= vec3(0.8, 0.8, 1.05);\n            lodBias = log2(1.05);\n        } else if (type == 2) {\n\n            float scale = length(vec2(1.5, 0.3));\n            coord = vec3(position.x * 1.5 - position.y * 0.3, position.y * 1.5 + position.x * 0.3, position.z * scale) + vec3(0.37, 0.11, 0.53);\n            lodBias = log2(scale);\n        } else if (type == 3) {\n            coord = vec3(position.x * 0.08 + position.y * 0.12, position.y * 2.5 - position.x * 0.4, position.z * 0.35) + vec3(0.19, 0.61, 0.43);\n            lodBias = log2(2.55);\n        }\n        float filteredLod = max(0.0, lod + lodBias);\n        float noise = textureLod(shapeTexture, coord, filteredLod).r;\n        if (type == 3) {\n            float ridge = 1.0 - abs(noise * 2.0 - 1.0);\n            float width = clamp(0.06 + lod * 0.02, 0.06, 0.2);\n            float fibre = smoothstep(0.68 - width, 0.68 + width, ridge);\n\n            noise = mix(noise, fibre, 0.75 * (1.0 - smoothstep(1.0, 5.0, filteredLod)));\n        }\n        if (i == 0) result.x = noise;\n        else if (i == 1) result.y = noise;\n        else result.z = noise;\n        ++samples;\n    }\n    return result;\n}\n", hn = '\n#version 300 es\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME CloudsMaterial\n#define PI 3.141592653589793\n#define TRANSMITTANCE_TEXTURE_WIDTH 256\n#define TRANSMITTANCE_TEXTURE_HEIGHT 64\n#define SCATTERING_TEXTURE_R_SIZE 32\n#define SCATTERING_TEXTURE_MU_SIZE 128\n#define SCATTERING_TEXTURE_MU_S_SIZE 32\n#define SCATTERING_TEXTURE_NU_SIZE 8\n#define IRRADIANCE_TEXTURE_WIDTH 64\n#define IRRADIANCE_TEXTURE_HEIGHT 16\n#define METER_TO_LENGTH_UNIT 0.0010000\n#define SUN_SPECTRAL_RADIANCE_TO_LUMINANCE vec3(1.225627882677,0.872716095900,0.829309018764)\n#define SKY_SPECTRAL_RADIANCE_TO_LUMINANCE vec3(1.434369573713,0.889577441604,0.814781750602)\n#define PHOTOMETRIC 1\n#define LOCAL_WEATHER_CHANNELS rgba\n#define SHAPE_DETAIL 1\n#define TURBULENCE 1\n#define SHADOW_LENGTH 1\n#define HAZE 1\n#define MULTI_SCATTERING_OCTAVES 8\n#define ACCURATE_SUN_SKY_IRRADIANCE 1\n#define SHADOW_CASCADE_COUNT 3\n#define SHADOW_SAMPLE_COUNT 8\n#define SCATTER_ANISOTROPY_1 0.7000000\n#define SCATTER_ANISOTROPY_2 -0.2000000\n#define SCATTER_ANISOTROPY_MIX 0.5000000\n#define FRAMEBUFFER_PRECISION_HIGH 1\n#define DEPTH_PACKING 3200\n#define PERSPECTIVE_CAMERA 1\n#define POWDER 1\n#define GROUND_IRRADIANCE 1\n\nprecision highp float;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\n#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n    #define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nfloat pow2( const in float x ) {\n    return x*x;\n}\nvec3 pow2( const in vec3 x ) {\n    return x*x;\n}\nfloat pow3( const in float x ) {\n    return x*x*x;\n}\nfloat pow4( const in float x ) {\n    float x2 = x*x;\n    return x2*x2;\n}\nfloat max3( const in vec3 v ) {\n    return max( max( v.x, v.y ), v.z );\n}\nfloat average( const in vec3 v ) {\n    return dot( v, vec3( 0.3333333 ) );\n}\nhighp float rand( const in vec2 uv ) {\n    const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n    highp float dt = dot( uv.xy, vec2( a, b ) ), sn = mod( dt, PI );\n    return fract( sin( sn ) * c );\n}\n#ifdef HIGH_PRECISION\n    float precisionSafeLength( vec3 v ) {\n        return length( v );\n    }\n#else\n    float precisionSafeLength( vec3 v ) {\n        float maxComponent = max3( abs( v ) );\n        return length( v / maxComponent ) * maxComponent;\n    }\n#endif\nstruct IncidentLight {\n    vec3 color;\n    vec3 direction;\n    bool visible;\n};\nstruct ReflectedLight {\n    vec3 directDiffuse;\n    vec3 directSpecular;\n    vec3 indirectDiffuse;\n    vec3 indirectSpecular;\n};\n#ifdef USE_ALPHAHASH\n    varying vec3 vPosition;\n#endif\nvec3 transformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );\n}\nvec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );\n}\nmat3 transposeMat3( const in mat3 m ) {\n    mat3 tmp;\n    tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );\n    tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );\n    tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );\n    return tmp;\n}\nbool isPerspectiveMatrix( mat4 m ) {\n    return m[ 2 ][ 3 ] == - 1.0;\n}\nvec2 equirectUv( in vec3 dir ) {\n    float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;\n    float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;\n    return vec2( u, v );\n}\nvec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n    return RECIPROCAL_PI * diffuseColor;\n}\nvec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\nfloat F_Schlick( const in float f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\n\nvec3 packNormalToRGB( const in vec3 normal ) {\n    return normalize( normal ) * 0.5 + 0.5;\n}\nvec3 unpackRGBToNormal( const in vec3 rgb ) {\n    return 2.0 * rgb.xyz - 1.0;\n}\nconst float PackUpscale = 256. / 255.;\nconst float UnpackDownscale = 255. / 256.;\nconst float ShiftRight8 = 1. / 256.;\nconst float Inv255 = 1. / 255.;\nconst vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );\nconst vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );\nconst vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );\nconst vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );\nvec4 packDepthToRGBA( const in float v ) {\n    if( v <= 0.0 )\n    return vec4( 0., 0., 0., 0. );\n    if( v >= 1.0 )\n    return vec4( 1., 1., 1., 1. );\n    float vuf;\n    float af = modf( v * PackFactors.a, vuf );\n    float bf = modf( vuf * ShiftRight8, vuf );\n    float gf = modf( vuf * ShiftRight8, vuf );\n    return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );\n}\nvec3 packDepthToRGB( const in float v ) {\n    if( v <= 0.0 )\n    return vec3( 0., 0., 0. );\n    if( v >= 1.0 )\n    return vec3( 1., 1., 1. );\n    float vuf;\n    float bf = modf( v * PackFactors.b, vuf );\n    float gf = modf( vuf * ShiftRight8, vuf );\n    return vec3( vuf * Inv255, gf * PackUpscale, bf );\n}\nvec2 packDepthToRG( const in float v ) {\n    if( v <= 0.0 )\n    return vec2( 0., 0. );\n    if( v >= 1.0 )\n    return vec2( 1., 1. );\n    float vuf;\n    float gf = modf( v * 256., vuf );\n    return vec2( vuf * Inv255, gf );\n}\nfloat unpackRGBAToDepth( const in vec4 v ) {\n    return dot( v, UnpackFactors4 );\n}\nfloat unpackRGBToDepth( const in vec3 v ) {\n    return dot( v, UnpackFactors3 );\n}\nfloat unpackRGToDepth( const in vec2 v ) {\n    return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;\n}\nvec4 pack2HalfToRGBA( const in vec2 v ) {\n    vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );\n    return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );\n}\nvec2 unpackRGBATo2Half( const in vec4 v ) {\n    return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );\n}\nfloat viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {\n    return ( viewZ + near ) / ( near - far );\n}\nfloat orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {\n    return depth * ( near - far ) - near;\n}\nfloat viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {\n    return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );\n}\nfloat perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {\n    return ( near * far ) / ( ( far - near ) * depth - far );\n}\n\nfloat reverseLogDepth(const float depth, const float near, const float far) {\n    #ifdef USE_LOGDEPTHBUF\n        float d = pow(2.0, depth * log2(far + 1.0)) - 1.0;\n        float a = far / (far - near);\n        float b = far * near / (near - far);\n        return a + b / d;\n    #else // USE_LOGDEPTHBUF\n        return depth;\n    #endif // USE_LOGDEPTHBUF\n}\nfloat linearizeDepth(const float depth, const float near, const float far) {\n    float ndc = depth * 2.0 - 1.0;\n    return 2.0 * near * far / (far + near - ndc * (far - near));\n}\n#if !defined(saturate)\n    #define saturate(a) clamp(a, 0.0, 1.0)\n#endif // !defined(saturate)\nfloat remap(const float x, const float min1, const float max1, const float min2, const float max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nvec2 remap(const vec2 x, const vec2 min1, const vec2 max1, const vec2 min2, const vec2 max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nvec3 remap(const vec3 x, const vec3 min1, const vec3 max1, const vec3 min2, const vec3 max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nvec4 remap(const vec4 x, const vec4 min1, const vec4 max1, const vec4 min2, const vec4 max2) {\n    return min2 + (x - min1) / (max1 - min1) * (max2 - min2);\n}\nfloat remapClamped(\nconst float x, const float min1, const float max1, const float min2, const float max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\nvec2 remapClamped(\nconst vec2 x, const vec2 min1, const vec2 max1, const vec2 min2, const vec2 max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\nvec3 remapClamped(\nconst vec3 x, const vec3 min1, const vec3 max1, const vec3 min2, const vec3 max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\nvec4 remapClamped(\nconst vec4 x, const vec4 min1, const vec4 max1, const vec4 min2, const vec4 max2\n) {\n    return clamp(min2 + (x - min1) / (max1 - min1) * (max2 - min2), min2, max2);\n}\n\nfloat remap(const float x, const float min1, const float max1) {\n    return (x - min1) / (max1 - min1);\n}\nvec2 remap(const vec2 x, const vec2 min1, const vec2 max1) {\n    return (x - min1) / (max1 - min1);\n}\nvec3 remap(const vec3 x, const vec3 min1, const vec3 max1) {\n    return (x - min1) / (max1 - min1);\n}\nvec4 remap(const vec4 x, const vec4 min1, const vec4 max1) {\n    return (x - min1) / (max1 - min1);\n}\nfloat remapClamped(const float x, const float min1, const float max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\nvec2 remapClamped(const vec2 x, const vec2 min1, const vec2 max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\nvec3 remapClamped(const vec3 x, const vec3 min1, const vec3 max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\nvec4 remapClamped(const vec4 x, const vec4 min1, const vec4 max1) {\n    return saturate((x - min1) / (max1 - min1));\n}\n\nvec3 turbo(const float x) {\n    float r = 0.1357 + x * (4.5974 - x * (42.3277 - x * (130.5887 - x * (150.5666 - x * 58.1375))));\n    float g = 0.0914 + x * (2.1856 + x * (4.8052 - x * (14.0195 - x * (4.2109 + x * 2.7747))));\n    float b = 0.1067 + x * (12.5925 - x * (60.1097 - x * (109.0745 - x * (88.5066 - x * 26.8183))));\n    return vec3(r, g, b);\n}\nfloat checker(const vec2 uv, const vec2 repeats) {\n    vec2 c = floor(repeats * uv);\n    float result = mod(c.x + c.y, 2.0);\n    return sign(result);\n}\nfloat checker(const vec2 uv, const float repeats) {\n    return checker(uv, vec2(repeats));\n}\nfloat raySphereFirstIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const float radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    float c = dot(a, a) - radius * radius;\n    float discriminant = b * b - 4.0 * c;\n    return discriminant < 0.0\n    ? -1.0\n    : (-b - sqrt(discriminant)) * 0.5;\n}\nfloat raySphereFirstIntersection(const vec3 origin, const vec3 direction, const float radius) {\n    return raySphereFirstIntersection(origin, direction, vec3(0.0), radius);\n}\nvec4 raySphereFirstIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const vec4 radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    vec4 c = dot(a, a) - radius * radius;\n    vec4 discriminant = b * b - 4.0 * c;\n    vec4 mask = step(discriminant, vec4(0.0));\n    return mix((-b - sqrt(max(vec4(0.0), discriminant))) * 0.5, vec4(-1.0), mask);\n}\nvec4 raySphereFirstIntersection(const vec3 origin, const vec3 direction, const vec4 radius) {\n    return raySphereFirstIntersection(origin, direction, vec3(0.0), radius);\n}\nfloat raySphereSecondIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const float radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    float c = dot(a, a) - radius * radius;\n    float discriminant = b * b - 4.0 * c;\n    return discriminant < 0.0\n    ? -1.0\n    : (-b + sqrt(discriminant)) * 0.5;\n}\nfloat raySphereSecondIntersection(const vec3 origin, const vec3 direction, const float radius) {\n    return raySphereSecondIntersection(origin, direction, vec3(0.0), radius);\n}\nvec4 raySphereSecondIntersection(\nconst vec3 origin, const vec3 direction, const vec3 center, const vec4 radius\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    vec4 c = dot(a, a) - radius * radius;\n    vec4 discriminant = b * b - 4.0 * c;\n    vec4 mask = step(discriminant, vec4(0.0));\n    return mix((-b + sqrt(max(vec4(0.0), discriminant))) * 0.5, vec4(-1.0), mask);\n}\nvec4 raySphereSecondIntersection(const vec3 origin, const vec3 direction, const vec4 radius) {\n    return raySphereSecondIntersection(origin, direction, vec3(0.0), radius);\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const vec3 center, const float radius, out float intersection1, out float intersection2\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    float c = dot(a, a) - radius * radius;\n    float discriminant = b * b - 4.0 * c;\n    if (discriminant < 0.0) {\n        intersection1 = -1.0;\n        intersection2 = -1.0;\n        return;\n    }\n    else {\n        float Q = sqrt(discriminant);\n        intersection1 = (-b - Q) * 0.5;\n        intersection2 = (-b + Q) * 0.5;\n    }\n\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const float radius, out float intersection1, out float intersection2\n) {\n    raySphereIntersections(origin, direction, vec3(0.0), radius, intersection1, intersection2);\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const vec3 center, const vec4 radius, out vec4 intersection1, out vec4 intersection2\n) {\n    vec3 a = origin - center;\n    float b = 2.0 * dot(direction, a);\n    vec4 c = dot(a, a) - radius * radius;\n    vec4 discriminant = b * b - 4.0 * c;\n    vec4 mask = step(discriminant, vec4(0.0));\n    vec4 Q = sqrt(max(vec4(0.0), discriminant));\n    intersection1 = mix((-b - Q) * 0.5, vec4(-1.0), mask);\n    intersection2 = mix((-b + Q) * 0.5, vec4(-1.0), mask);\n}\nvoid raySphereIntersections(\nconst vec3 origin, const vec3 direction, const vec4 radius, out vec4 intersection1, out vec4 intersection2\n) {\n    raySphereIntersections(origin, direction, vec3(0.0), radius, intersection1, intersection2);\n}\n\n#ifndef SHADOW_CASCADE_COUNT\n    #error "SHADOW_CASCADE_COUNT macro must be defined."\n#endif // SHADOW_CASCADE_COUNT\n\nint getCascadeIndex(\nconst mat4 viewMatrix, const vec3 worldPosition, const vec2 intervals[SHADOW_CASCADE_COUNT], const float near, const float far\n) {\n    vec4 viewPosition = viewMatrix * vec4(worldPosition, 1.0);\n    float depth = viewZToOrthographicDepth(viewPosition.z, near, far);\n    vec2 interval;\n    #if 0 < SHADOW_CASCADE_COUNT\n        interval = intervals[0];\n        if (depth >= interval.x && depth < interval.y) {\n            return 0;\n        }\n    #endif // 0 < SHADOW_CASCADE_COUNT\n    \n    #if 1 < SHADOW_CASCADE_COUNT\n        interval = intervals[1];\n        if (depth >= interval.x && depth < interval.y) {\n            return 1;\n        }\n    #endif // 1 < SHADOW_CASCADE_COUNT\n    \n    #if 2 < SHADOW_CASCADE_COUNT\n        interval = intervals[2];\n        if (depth >= interval.x && depth < interval.y) {\n            return 2;\n        }\n    #endif // 2 < SHADOW_CASCADE_COUNT\n    \n    #if 3 < SHADOW_CASCADE_COUNT\n        interval = intervals[3];\n        if (depth >= interval.x && depth < interval.y) {\n            return 3;\n        }\n    #endif // 3 < SHADOW_CASCADE_COUNT\n    return SHADOW_CASCADE_COUNT - 1;\n}\nint getFadedCascadeIndex(\nconst mat4 viewMatrix, const vec3 worldPosition, const vec2 intervals[SHADOW_CASCADE_COUNT], const float near, const float far, const float jitter\n) {\n    vec4 viewPosition = viewMatrix * vec4(worldPosition, 1.0);\n    float depth = viewZToOrthographicDepth(viewPosition.z, near, far);\n    vec2 interval;\n    float intervalCenter;\n    float closestEdge;\n    float margin;\n    int nextIndex = -1;\n    int prevIndex = -1;\n    float alpha;\n    #if 0 < SHADOW_CASCADE_COUNT\n        interval = intervals[0];\n        intervalCenter = (interval.x + interval.y) * 0.5;\n        closestEdge = depth < intervalCenter ? interval.x : interval.y;\n        margin = closestEdge * closestEdge * 0.5;\n        interval += margin * vec2(-0.5, 0.5);\n        #if 0 < SHADOW_CASCADE_COUNT - 1\n            if (depth >= interval.x && depth < interval.y) {\n                prevIndex = nextIndex;\n                nextIndex = 0;\n                alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n            }\n        #else // 0 < SHADOW_CASCADE_COUNT - 1\n\n            if (depth >= interval.x) {\n                prevIndex = nextIndex;\n                nextIndex = 0;\n                alpha = saturate((depth - interval.x) / margin);\n            }\n        #endif // 0 < SHADOW_CASCADE_COUNT - 1\n    #endif // 0 < SHADOW_CASCADE_COUNT\n    \n    #if 1 < SHADOW_CASCADE_COUNT\n        interval = intervals[1];\n        intervalCenter = (interval.x + interval.y) * 0.5;\n        closestEdge = depth < intervalCenter ? interval.x : interval.y;\n        margin = closestEdge * closestEdge * 0.5;\n        interval += margin * vec2(-0.5, 0.5);\n        #if 1 < SHADOW_CASCADE_COUNT - 1\n            if (depth >= interval.x && depth < interval.y) {\n                prevIndex = nextIndex;\n                nextIndex = 1;\n                alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n            }\n        #else // 1 < SHADOW_CASCADE_COUNT - 1\n\n            if (depth >= interval.x) {\n                prevIndex = nextIndex;\n                nextIndex = 1;\n                alpha = saturate((depth - interval.x) / margin);\n            }\n        #endif // 1 < SHADOW_CASCADE_COUNT - 1\n    #endif // 1 < SHADOW_CASCADE_COUNT\n    \n    #if 2 < SHADOW_CASCADE_COUNT\n        interval = intervals[2];\n        intervalCenter = (interval.x + interval.y) * 0.5;\n        closestEdge = depth < intervalCenter ? interval.x : interval.y;\n        margin = closestEdge * closestEdge * 0.5;\n        interval += margin * vec2(-0.5, 0.5);\n        #if 2 < SHADOW_CASCADE_COUNT - 1\n            if (depth >= interval.x && depth < interval.y) {\n                prevIndex = nextIndex;\n                nextIndex = 2;\n                alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n            }\n        #else // 2 < SHADOW_CASCADE_COUNT - 1\n\n            if (depth >= interval.x) {\n                prevIndex = nextIndex;\n                nextIndex = 2;\n                alpha = saturate((depth - interval.x) / margin);\n            }\n        #endif // 2 < SHADOW_CASCADE_COUNT - 1\n    #endif // 2 < SHADOW_CASCADE_COUNT\n    \n    #if 3 < SHADOW_CASCADE_COUNT\n        interval = intervals[3];\n        intervalCenter = (interval.x + interval.y) * 0.5;\n        closestEdge = depth < intervalCenter ? interval.x : interval.y;\n        margin = closestEdge * closestEdge * 0.5;\n        interval += margin * vec2(-0.5, 0.5);\n        #if 3 < SHADOW_CASCADE_COUNT - 1\n            if (depth >= interval.x && depth < interval.y) {\n                prevIndex = nextIndex;\n                nextIndex = 3;\n                alpha = saturate(min(depth - interval.x, interval.y - depth) / margin);\n            }\n        #else // 3 < SHADOW_CASCADE_COUNT - 1\n\n            if (depth >= interval.x) {\n                prevIndex = nextIndex;\n                nextIndex = 3;\n                alpha = saturate((depth - interval.x) / margin);\n            }\n        #endif // 3 < SHADOW_CASCADE_COUNT - 1\n    #endif // 3 < SHADOW_CASCADE_COUNT\n    return jitter <= alpha\n    ? nextIndex\n    : prevIndex;\n}\n\nfloat interleavedGradientNoise(const vec2 coord) {\n    const vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);\n    return fract(magic.z * fract(dot(coord, magic.xy)));\n}\n\nvec2 vogelDisk(const int index, const int sampleCount, const float phi) {\n    const float goldenAngle = 2.39996322972865332;\n    float r = sqrt(float(index) + 0.5) / sqrt(float(sampleCount));\n    float theta = float(index) * goldenAngle + phi;\n    return r * vec2(cos(theta), sin(theta));\n}\nuniform vec3 u_solar_irradiance;\nuniform float u_sun_angular_radius;\nuniform float u_bottom_radius;\nuniform float u_top_radius;\nuniform vec3 u_rayleigh_scattering;\nuniform vec3 u_mie_scattering;\nuniform float u_mie_phase_function_g;\nuniform float u_mu_s_min;\nuniform sampler2D u_transmittance_texture;\nuniform sampler3D u_scattering_texture;\nuniform sampler3D u_single_mie_scattering_texture;\nuniform sampler2D u_irradiance_texture;\n\n/**\n* Copyright (c) 2017 Eric Bruneton\n* All rights reserved.\n*\n* Redistribution and use in source and binary forms, with or without\n* modification, are permitted provided that the following conditions\n* are met:\n* 1. Redistributions of source code must retain the above copyright\n*    notice, this list of conditions and the following disclaimer.\n* 2. Redistributions in binary form must reproduce the above copyright\n*    notice, this list of conditions and the following disclaimer in the\n*    documentation and/or other materials provided with the distribution.\n* 3. Neither the name of the copyright holders nor the names of its\n*    contributors may be used to endorse or promote products derived from\n*    this software without specific prior written permission.\n*\n* THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\n* AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\n* IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE\n* ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE\n* LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR\n* CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF\n* SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS\n* INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN\n* CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)\n* ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF\n* THE POSSIBILITY OF SUCH DAMAGE.\n*\n* Precomputed Atmospheric Scattering\n* Copyright (c) 2008 INRIA\n* All rights reserved.\n*\n* Redistribution and use in source and binary forms, with or without\n* modification, are permitted provided that the following conditions\n* are met:\n* 1. Redistributions of source code must retain the above copyright\n*    notice, this list of conditions and the following disclaimer.\n* 2. Redistributions in binary form must reproduce the above copyright\n*    notice, this list of conditions and the following disclaimer in the\n*    documentation and/or other materials provided with the distribution.\n* 3. Neither the name of the copyright holders nor the names of its\n*    contributors may be used to endorse or promote products derived from\n*    this software without specific prior written permission.\n*\n* THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"\n* AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE\n* IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE\n* ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE\n* LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR\n* CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF\n* SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS\n* INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN\n* CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)\n* ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF\n* THE POSSIBILITY OF SUCH DAMAGE.\n*/\n\nfloat ClampCosine(float mu) {\n    return clamp(mu, float(-1.0), float(1.0));\n}\nfloat ClampDistance(float d) {\n    return max(d, 0.0);\n}\nfloat ClampRadius(float r) {\n    return clamp(r, u_bottom_radius, u_top_radius);\n}\nfloat SafeSqrt(float a) {\n    return sqrt(max(a, 0.0));\n}\nfloat DistanceToTopAtmosphereBoundary(float r, float mu) {\n    float discriminant = r * r * (mu * mu - 1.0) + u_top_radius * u_top_radius;\n    return ClampDistance(-r * mu + SafeSqrt(discriminant));\n}\nbool RayIntersectsGround(float r, float mu) {\n    return mu < 0.0 && r * r * (mu * mu - 1.0) + u_bottom_radius * u_bottom_radius >= 0.0;\n}\nfloat GetTextureCoordFromUnitRange(float x, int texture_size) {\n    return 0.5 / float(texture_size) + x * (1.0 - 1.0 / float(texture_size));\n}\nvec2 GetTransmittanceTextureUvFromRMu(float r, float mu) {\n    float H = sqrt(u_top_radius * u_top_radius - u_bottom_radius * u_bottom_radius);\n    float rho = SafeSqrt(r * r - u_bottom_radius * u_bottom_radius);\n    float d = DistanceToTopAtmosphereBoundary(r, mu);\n    float d_min = u_top_radius - r;\n    float d_max = rho + H;\n    float x_mu = (d - d_min) / (d_max - d_min);\n    float x_r = rho / H;\n    return vec2(\n    GetTextureCoordFromUnitRange(x_mu, TRANSMITTANCE_TEXTURE_WIDTH), GetTextureCoordFromUnitRange(x_r, TRANSMITTANCE_TEXTURE_HEIGHT)\n    );\n}\nvec3 GetTransmittanceToTopAtmosphereBoundary(\nconst sampler2D u_transmittance_texture, float r, float mu\n) {\n    vec2 uv = GetTransmittanceTextureUvFromRMu(r, mu);\n    return vec3(texture(u_transmittance_texture, uv));\n}\nvec3 GetTransmittance(\nconst sampler2D u_transmittance_texture, float r, float mu, float d, bool ray_r_mu_intersects_ground\n) {\n    float r_d = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n    float mu_d = ClampCosine((r * mu + d) / r_d);\n    if (ray_r_mu_intersects_ground) {\n        return min(\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r_d, -mu_d) /\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, -mu), vec3(1.0)\n        );\n    }\n    else {\n        return min(\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu) /\n        GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r_d, mu_d), vec3(1.0)\n        );\n    }\n\n}\nvec3 GetTransmittanceToSun(const sampler2D u_transmittance_texture, float r, float mu_s) {\n    float sin_theta_h = u_bottom_radius / r;\n    float cos_theta_h = -sqrt(max(1.0 - sin_theta_h * sin_theta_h, 0.0));\n    return GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu_s) *\n    smoothstep(\n    -sin_theta_h * u_sun_angular_radius, sin_theta_h * u_sun_angular_radius, mu_s - cos_theta_h\n    );\n}\nfloat RayleighPhaseFunction(float nu) {\n    float k = 3.0 / (16.0 * PI);\n    return k * (1.0 + nu * nu);\n}\nfloat MiePhaseFunction(float g, float nu) {\n    float k = 3.0 / (8.0 * PI) * (1.0 - g * g) / (2.0 + g * g);\n    return k * (1.0 + nu * nu) / pow(1.0 + g * g - 2.0 * g * nu, 1.5);\n}\nvec4 GetScatteringTextureUvwzFromRMuMuSNu(\nfloat r, float mu, float mu_s, float nu, bool ray_r_mu_intersects_ground\n) {\n    float H = sqrt(u_top_radius * u_top_radius - u_bottom_radius * u_bottom_radius);\n    float rho = SafeSqrt(r * r - u_bottom_radius * u_bottom_radius);\n    float u_r = GetTextureCoordFromUnitRange(rho / H, SCATTERING_TEXTURE_R_SIZE);\n    float r_mu = r * mu;\n    float discriminant = r_mu * r_mu - r * r + u_bottom_radius * u_bottom_radius;\n    float u_mu;\n    if (ray_r_mu_intersects_ground) {\n        float d = -r_mu - SafeSqrt(discriminant);\n        float d_min = r - u_bottom_radius;\n        float d_max = rho;\n        u_mu = 0.5 -\n        0.5 *\n        GetTextureCoordFromUnitRange(\n        d_max == d_min\n        ? 0.0\n        : (d - d_min) / (d_max - d_min), SCATTERING_TEXTURE_MU_SIZE / 2\n        );\n    }\n    else {\n        float d = -r_mu + SafeSqrt(discriminant + H * H);\n        float d_min = u_top_radius - r;\n        float d_max = rho + H;\n        u_mu = 0.5 +\n        0.5 *\n        GetTextureCoordFromUnitRange((d - d_min) / (d_max - d_min), SCATTERING_TEXTURE_MU_SIZE / 2);\n    }\n    float d = DistanceToTopAtmosphereBoundary(u_bottom_radius, mu_s);\n    float d_min = u_top_radius - u_bottom_radius;\n    float d_max = H;\n    float a = (d - d_min) / (d_max - d_min);\n    float D = DistanceToTopAtmosphereBoundary(u_bottom_radius, u_mu_s_min);\n    float A = (D - d_min) / (d_max - d_min);\n    float u_mu_s = GetTextureCoordFromUnitRange(\n    max(1.0 - a / A, 0.0) / (1.0 + a), SCATTERING_TEXTURE_MU_S_SIZE\n    );\n    float u_nu = (nu + 1.0) / 2.0;\n    return vec4(u_nu, u_mu_s, u_mu, u_r);\n}\nvec2 GetIrradianceTextureUvFromRMuS(float r, float mu_s) {\n    float x_r = (r - u_bottom_radius) / (u_top_radius - u_bottom_radius);\n    float x_mu_s = mu_s * 0.5 + 0.5;\n    return vec2(\n    GetTextureCoordFromUnitRange(x_mu_s, IRRADIANCE_TEXTURE_WIDTH), GetTextureCoordFromUnitRange(x_r, IRRADIANCE_TEXTURE_HEIGHT)\n    );\n}\nvec3 GetIrradiance(const sampler2D u_irradiance_texture, float r, float mu_s) {\n    vec2 uv = GetIrradianceTextureUvFromRMuS(r, mu_s);\n    return vec3(texture(u_irradiance_texture, uv));\n}\nvec3 GetExtrapolatedSingleMieScattering(const vec4 scattering) {\n    if (scattering.r <= 0.0) {\n        return vec3(0.0);\n    }\n    return scattering.rgb *\n    scattering.a /\n    scattering.r *\n    (u_rayleigh_scattering.r / u_mie_scattering.r) *\n    (u_mie_scattering / u_rayleigh_scattering);\n}\nvec3 GetCombinedScattering(\nconst sampler3D u_scattering_texture, const sampler3D u_single_mie_scattering_texture, float r, float mu, float mu_s, float nu, bool ray_r_mu_intersects_ground, out vec3 single_mie_scattering\n) {\n    vec4 uvwz = GetScatteringTextureUvwzFromRMuMuSNu(r, mu, mu_s, nu, ray_r_mu_intersects_ground);\n    float tex_coord_x = uvwz.x * float(SCATTERING_TEXTURE_NU_SIZE - 1);\n    float tex_x = floor(tex_coord_x);\n    float lerp = tex_coord_x - tex_x;\n    vec3 uvw0 = vec3((tex_x + uvwz.y) / float(SCATTERING_TEXTURE_NU_SIZE), uvwz.z, uvwz.w);\n    vec3 uvw1 = vec3((tex_x + 1.0 + uvwz.y) / float(SCATTERING_TEXTURE_NU_SIZE), uvwz.z, uvwz.w);\n    vec4 combined_scattering = texture(u_scattering_texture, uvw0) * (1.0 - lerp) + texture(u_scattering_texture, uvw1) * lerp;\n    vec3 scattering = vec3(combined_scattering);\n    single_mie_scattering = GetExtrapolatedSingleMieScattering(combined_scattering);\n    return scattering;\n}\nvec3 GetSkyRadiance(\nconst sampler2D u_transmittance_texture, const sampler3D u_scattering_texture, const sampler3D u_single_mie_scattering_texture, vec3 camera, const vec3 view_ray, float shadow_length, const vec3 sun_direction, out vec3 transmittance\n) {\n    float r = length(camera);\n    float rmu = dot(camera, view_ray);\n    float distance_to_top_atmosphere_boundary = -rmu - SafeSqrt(rmu * rmu - r * r + u_top_radius * u_top_radius);\n    if (distance_to_top_atmosphere_boundary > 0.0) {\n        camera = camera + view_ray * distance_to_top_atmosphere_boundary;\n        r = u_top_radius;\n        rmu += distance_to_top_atmosphere_boundary;\n    }\n    else if (r > u_top_radius) {\n        transmittance = vec3(1.0);\n        return vec3(0.0);\n    }\n    float mu = rmu / r;\n    float mu_s = dot(camera, sun_direction) / r;\n    float nu = dot(view_ray, sun_direction);\n    bool ray_r_mu_intersects_ground = RayIntersectsGround(r, mu);\n    transmittance = ray_r_mu_intersects_ground\n    ? vec3(0.0)\n    : GetTransmittanceToTopAtmosphereBoundary(u_transmittance_texture, r, mu);\n    vec3 single_mie_scattering;\n    vec3 scattering;\n    if (shadow_length == 0.0) {\n        scattering = GetCombinedScattering(\n        u_scattering_texture, u_single_mie_scattering_texture, r, mu, mu_s, nu, ray_r_mu_intersects_ground, single_mie_scattering\n        );\n    }\n    else {\n        float d = shadow_length;\n        float r_p = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n        float mu_p = (r * mu + d) / r_p;\n        float mu_s_p = (r * mu_s + d * nu) / r_p;\n        scattering = GetCombinedScattering(\n        u_scattering_texture, u_single_mie_scattering_texture, r_p, mu_p, mu_s_p, nu, ray_r_mu_intersects_ground, single_mie_scattering\n        );\n        vec3 shadow_transmittance = GetTransmittance(\n        u_transmittance_texture, r, mu, shadow_length, ray_r_mu_intersects_ground\n        );\n        scattering = scattering * shadow_transmittance;\n        single_mie_scattering = single_mie_scattering * shadow_transmittance;\n    }\n    return scattering * RayleighPhaseFunction(nu) +\n    single_mie_scattering * MiePhaseFunction(u_mie_phase_function_g, nu);\n}\nvec3 GetSkyRadianceToPoint(\nconst sampler2D u_transmittance_texture, const sampler3D u_scattering_texture, const sampler3D u_single_mie_scattering_texture, vec3 camera, const vec3 point, float shadow_length, const vec3 sun_direction, out vec3 transmittance\n) {\n    vec3 view_ray = normalize(point - camera);\n    float r = length(camera);\n    float rmu = dot(camera, view_ray);\n    float distance_to_top_atmosphere_boundary = -rmu - sqrt(rmu * rmu - r * r + u_top_radius * u_top_radius);\n    if (distance_to_top_atmosphere_boundary > 0.0) {\n        camera = camera + view_ray * distance_to_top_atmosphere_boundary;\n        r = u_top_radius;\n        rmu += distance_to_top_atmosphere_boundary;\n    }\n    float mu = rmu / r;\n    float mu_s = dot(camera, sun_direction) / r;\n    float nu = dot(view_ray, sun_direction);\n    float d = length(point - camera);\n    bool ray_r_mu_intersects_ground = RayIntersectsGround(r, mu);\n    \n\n    \n\n    if (!ray_r_mu_intersects_ground) {\n        float mu_horiz = -SafeSqrt(1.0 - u_bottom_radius / r * (u_bottom_radius / r));\n        mu = max(mu, mu_horiz + 0.004);\n    }\n    transmittance = GetTransmittance(u_transmittance_texture, r, mu, d, ray_r_mu_intersects_ground);\n    vec3 single_mie_scattering;\n    vec3 scattering = GetCombinedScattering(\n    u_scattering_texture, u_single_mie_scattering_texture, r, mu, mu_s, nu, ray_r_mu_intersects_ground, single_mie_scattering\n    );\n    d = max(d - shadow_length, 0.0);\n    float r_p = ClampRadius(sqrt(d * d + 2.0 * r * mu * d + r * r));\n    float mu_p = (r * mu + d) / r_p;\n    float mu_s_p = (r * mu_s + d * nu) / r_p;\n    vec3 single_mie_scattering_p;\n    vec3 scattering_p = GetCombinedScattering(\n    u_scattering_texture, u_single_mie_scattering_texture, r_p, mu_p, mu_s_p, nu, ray_r_mu_intersects_ground, single_mie_scattering_p\n    );\n    vec3 shadow_transmittance = transmittance;\n    if (shadow_length > 0.0) {\n        shadow_transmittance = GetTransmittance(\n        u_transmittance_texture, r, mu, d, ray_r_mu_intersects_ground\n        );\n    }\n    scattering = scattering - shadow_transmittance * scattering_p;\n    single_mie_scattering = single_mie_scattering - shadow_transmittance * single_mie_scattering_p;\n    single_mie_scattering = GetExtrapolatedSingleMieScattering(\n    vec4(scattering, single_mie_scattering.r)\n    );\n    single_mie_scattering = single_mie_scattering * smoothstep(float(0.0), float(0.01), mu_s);\n    return scattering * RayleighPhaseFunction(nu) +\n    single_mie_scattering * MiePhaseFunction(u_mie_phase_function_g, nu);\n}\nvec3 GetSunAndSkyIrradiance(\nconst sampler2D u_transmittance_texture, const sampler2D u_irradiance_texture, const vec3 point, const vec3 sun_direction, out vec3 sky_irradiance\n) {\n    float r = length(point);\n    float mu_s = dot(point, sun_direction) / r;\n\n    sky_irradiance = GetIrradiance(u_irradiance_texture, r, mu_s) * 2.0 * PI;\n    return u_solar_irradiance * GetTransmittanceToSun(u_transmittance_texture, r, mu_s);\n}\nvec3 GetSunAndSkyIrradiance(\nconst sampler2D u_transmittance_texture, const sampler2D u_irradiance_texture, const vec3 point, const vec3 normal, const vec3 sun_direction, out vec3 sky_irradiance\n) {\n    float r = length(point);\n    float mu_s = dot(point, sun_direction) / r;\n    sky_irradiance = GetIrradiance(u_irradiance_texture, r, mu_s) * (1.0 + dot(normal, point) / r) * 0.5;\n    return u_solar_irradiance *\n    GetTransmittanceToSun(u_transmittance_texture, r, mu_s) *\n    max(dot(normal, sun_direction), 0.0);\n}\nvec3 GetSolarRadiance() {\n    vec3 radiance = u_solar_irradiance / (PI * u_sun_angular_radius * u_sun_angular_radius);\n    #ifdef PHOTOMETRIC\n        radiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return radiance;\n}\nvec3 GetSkyRadiance(\nvec3 camera, vec3 view_ray, float shadow_length, vec3 sun_direction, out vec3 transmittance\n) {\n    vec3 radiance = GetSkyRadiance(\n    u_transmittance_texture, u_scattering_texture, u_single_mie_scattering_texture, camera, view_ray, shadow_length, sun_direction, transmittance\n    );\n    #ifdef PHOTOMETRIC\n        radiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return radiance;\n}\nvec3 GetSkyRadianceToPoint(\nvec3 camera, vec3 point, float shadow_length, vec3 sun_direction, out vec3 transmittance\n) {\n    vec3 inscatter = GetSkyRadianceToPoint(\n    u_transmittance_texture, u_scattering_texture, u_single_mie_scattering_texture, camera, point, shadow_length, sun_direction, transmittance\n    );\n    #ifdef PHOTOMETRIC\n        inscatter *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return inscatter;\n}\nvec3 GetSunAndSkyIrradiance(vec3 point, vec3 sun_direction, out vec3 sky_irradiance) {\n    vec3 sun_irradiance = GetSunAndSkyIrradiance(\n    u_transmittance_texture, u_irradiance_texture, point, sun_direction, sky_irradiance\n    );\n    #ifdef PHOTOMETRIC\n        sun_irradiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n        sky_irradiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return sun_irradiance;\n}\nvec3 GetSunAndSkyIrradiance(vec3 point, vec3 normal, vec3 sun_direction, out vec3 sky_irradiance) {\n    vec3 sun_irradiance = GetSunAndSkyIrradiance(\n    u_transmittance_texture, u_irradiance_texture, point, normal, sun_direction, sky_irradiance\n    );\n    #ifdef PHOTOMETRIC\n        sun_irradiance *= SUN_SPECTRAL_RADIANCE_TO_LUMINANCE;\n        sky_irradiance *= SKY_SPECTRAL_RADIANCE_TO_LUMINANCE;\n    #endif // PHOTOMETRIC\n    return sun_irradiance;\n}\nstruct GroundIrradiance {\n    vec3 sun;\n    vec3 sky;\n};\nstruct CloudsIrradiance {\n    vec3 minSun;\n    vec3 minSky;\n    vec3 maxSun;\n    vec3 maxSky;\n};\nstruct DensityProfile {\n    vec4 expTerms;\n    vec4 exponents;\n    vec4 linearTerms;\n    vec4 constantTerms;\n};\nuniform vec2 resolution;\nuniform int frame;\nuniform sampler3D stbnTexture;\n\nuniform float bottomRadius;\nuniform mat4 ellipsoidMatrix;\nuniform mat4 inverseEllipsoidMatrix;\nuniform vec3 sunDirection;\n\nuniform float scatteringCoefficient;\nuniform float absorptionCoefficient;\nuniform vec3 albedo;\n\nuniform float minDensity;\nuniform float minExtinction;\nuniform float minTransmittance;\n\nuniform sampler2D localWeatherTexture;\nuniform vec2 localWeatherRepeat;\nuniform vec2 localWeatherOffset;\nuniform float coverage;\nuniform sampler3D shapeTexture;\nuniform vec3 shapeRepeat;\nuniform vec3 shapeOffset;\n#ifdef SHAPE_DETAIL\n    uniform sampler3D shapeDetailTexture;\n    uniform vec3 shapeDetailRepeat;\n    uniform vec3 shapeDetailOffset;\n#endif // SHAPE_DETAIL\n\n#ifdef TURBULENCE\n    uniform sampler2D turbulenceTexture;\n    uniform vec2 turbulenceRepeat;\n    uniform float turbulenceDisplacement;\n#endif // TURBULENCE\n\n#ifdef HAZE\n    uniform float hazeDensityScale;\n    uniform bool hazeCloudAttached;\n    uniform float hazeGroundDensityScale;\n    uniform float hazeViewDistance;\n    uniform float hazeVolumeLength;\n    uniform float hazeDirectLightScale;\nuniform vec3 hazeSunColor;\n    uniform float hazeExponent;\n    uniform float hazeAnisotropy;\n    uniform int hazeSampleCount;\n    uniform int hazeShadowSampleCount;\n    uniform float hazeScatteringCoefficient;\n    uniform float hazeAbsorptionCoefficient;\n#endif // HAZE\n\nuniform vec4 minLayerHeights;\nuniform vec4 maxLayerHeights;\nuniform vec3 minIntervalHeights;\nuniform vec3 maxIntervalHeights;\nuniform vec4 densityScales;\nuniform vec4 shapeAmounts;\nuniform vec4 shapeDetailAmounts;\nuniform vec4 weatherExponents;\nuniform vec4 shapeAlteringBiases;\nuniform vec4 coverageFilterWidths;\nuniform float minHeight;\nuniform float maxHeight;\nuniform float shadowTopHeight;\nuniform float shadowBottomHeight;\nuniform vec4 shadowLayerMask;\nuniform DensityProfile densityProfile;\nfloat getSTBN() {\n    ivec3 size = textureSize(stbnTexture, 0);\n    vec3 scale = 1.0 / vec3(size);\n    return texture(stbnTexture, vec3(gl_FragCoord.xy, float(frame % size.z)) * scale).r;\n}\n\nvec2 getSphericalUv(const vec3 position) {\n    vec2 st = normalize(position.yx);\n    float phi = atan(st.x, st.y);\n    float theta = asin(normalize(position).z);\n    return vec2(phi * RECIPROCAL_PI2 + 0.5, theta * RECIPROCAL_PI + 0.5);\n}\nvec2 getCubeSphereUv(const vec3 position) {\n\n    \n    vec3 n = normalize(position);\n    vec3 f = abs(n);\n    vec3 c = n / max(f.x, max(f.y, f.z));\n    vec2 m;\n    if (all(greaterThan(f.yy, f.xz))) {\n        m = c.y > 0.0 ? vec2(-n.x, n.z) : n.xz;\n    }\n    else if (all(greaterThan(f.xx, f.yz))) {\n        m = c.x > 0.0 ? n.yz : vec2(-n.y, n.z);\n    }\n    else {\n        m = c.z > 0.0 ? n.xy : vec2(n.x, -n.y);\n    }\n    vec2 m2 = m * m;\n    float q = dot(m2.xy, vec2(-2.0, 2.0)) - 3.0;\n    float q2 = q * q;\n    vec2 uv;\n    uv.x = sqrt(1.5 + m2.x - m2.y - 0.5 * sqrt(-24.0 * m2.x + q2)) * (m.x > 0.0 ? 1.0 : -1.0);\n    uv.y = sqrt(6.0 / (3.0 - uv.x * uv.x)) * m.y;\n    return uv * 0.5 + 0.5;\n}\nvec2 getGlobeUv(const vec3 position) {\n    return getCubeSphereUv(position);\n}\nfloat getMipLevel(const vec2 uv) {\n    const float mipLevelScale = 0.1;\n    vec2 coord = uv * resolution;\n    vec2 ddx = dFdx(coord);\n    vec2 ddy = dFdy(coord);\n    float deltaMaxSqr = max(dot(ddx, ddx), dot(ddy, ddy)) * mipLevelScale;\n    return max(0.0, 0.5 * log2(max(1.0, deltaMaxSqr)));\n}\nbool insideLayerIntervals(const float height) {\n    bvec3 gt = greaterThan(vec3(height), minIntervalHeights);\n    bvec3 lt = lessThan(vec3(height), maxIntervalHeights);\n    return any(bvec3(gt.x && lt.x, gt.y && lt.y, gt.z && lt.z));\n}\n/*__CLOUD_LAYER_DENSITY__*/\nstruct WeatherSample {\n    vec4 heightFraction; // Normalized height of each layer\n    \n    vec4 density;\n};\nvec4 shapeAlteringFunction(const vec4 heightFraction, const vec4 bias) {\n\n    vec4 biased = pow(heightFraction, bias);\n    vec4 x = clamp(biased * 2.0 - 1.0, -1.0, 1.0);\n    return 1.0 - x * x;\n}\nWeatherSample sampleWeather(const vec2 uv, const float height, const float mipLevel) {\n    WeatherSample weather;\n    weather.heightFraction = remapClamped(vec4(height), minLayerHeights, maxLayerHeights);\n    vec4 localWeather = pow(\n    textureLod(\n    localWeatherTexture, uv * localWeatherRepeat + localWeatherOffset, mipLevel\n    ).LOCAL_WEATHER_CHANNELS, weatherExponents\n    );\n    #ifdef SHADOW\n        localWeather *= shadowLayerMask;\n    #endif // SHADOW\n    \n    vec4 heightScale = shapeAlteringFunction(weather.heightFraction, cloudHeightBias(shapeAlteringBiases));\n    \n\n    \n\n    vec4 factor = 1.0 - coverage * heightScale;\n    weather.density = remapClamped(\n    mix(localWeather, vec4(1.0), coverageFilterWidths), factor, factor + coverageFilterWidths\n    );\n    return weather;\n}\nvec4 getLayerDensity(const vec4 heightFraction) {\n\n    return densityProfile.expTerms * exp(densityProfile.exponents * heightFraction) +\n    densityProfile.linearTerms * heightFraction +\n    densityProfile.constantTerms;\n}\nstruct MediaSample {\n    float density;\n    vec4 weight;\n    float scattering;\n    float extinction;\n};\nin vec3 vCameraPosition;\nin vec3 vEllipsoidCenter;\nuniform float shapeTexelsPerMeterPerPixel;\nMediaSample sampleMedia(\nconst WeatherSample weather, const vec3 position, const vec2 uv, const float mipLevel, const float jitter, inout ivec3 sampleCount\n) {\n    vec4 density = weather.density;\n    \n\n    \n    vec3 surfaceNormal = normalize(position);\n    float localWeatherSpeed = length(localWeatherOffset);\n    vec3 evolution = -surfaceNormal * localWeatherSpeed * 2e4;\n    vec3 turbulence = vec3(0.0);\n    #ifdef TURBULENCE\n        vec2 turbulenceUv = uv * localWeatherRepeat * turbulenceRepeat;\n        turbulence = turbulenceDisplacement *\n        (texture(turbulenceTexture, turbulenceUv).rgb * 2.0 - 1.0) *\n        dot(density, remapClamped(weather.heightFraction, vec4(0.3), vec4(0.0)));\n    #endif // TURBULENCE\n    \n    vec3 shapePosition = (position + evolution + turbulence) * shapeRepeat + shapeOffset;\n    float cameraDistance = length(position - (vCameraPosition - vEllipsoidCenter));\n    float shapeLod = log2(max(1.0, cameraDistance * shapeTexelsPerMeterPerPixel));\n    int shapeSamples;\n    vec4 shape = sampleCloudLayerShape(shapePosition, density, shapeLod, shapeSamples);\n    density = remapClamped(density, (vec4(1.0) - shape) * shapeAmounts, vec4(1.0));\n    #ifdef DEBUG_SHOW_SAMPLE_COUNT\n        sampleCount.y += shapeSamples;\n    #endif // DEBUG_SHOW_SAMPLE_COUNT\n    \n    #ifdef SHAPE_DETAIL\n\n        float detailFootprint = cameraDistance * shapeTexelsPerMeterPerPixel *\n            (shapeDetailRepeat.x / max(shapeRepeat.x, 1e-7)) *\n            (float(textureSize(shapeDetailTexture, 0).x) / float(textureSize(shapeTexture, 0).x));\n        float detailWeight = (1.0 - smoothstep(0.0, 1.5, mipLevel)) *\n            (1.0 - smoothstep(0.5, 2.0, detailFootprint));\n        if (detailWeight > 0.0) {\n            vec3 detailPosition = (position + turbulence) * shapeDetailRepeat + shapeDetailOffset;\n            float detailLod = cloudLodRange.y > cloudLodRange.x ? log2(max(1.0, detailFootprint)) : 0.0;\n            float detail = textureLod(shapeDetailTexture, detailPosition, detailLod).r;\n\n            \n            vec4 modifier = mix(\n            vec4(pow(detail, 6.0)), vec4(1.0 - detail), remapClamped(weather.heightFraction, vec4(0.2), vec4(0.4))\n            );\n            modifier = mix(vec4(0.0), modifier, shapeDetailAmounts);\n            vec4 detailedDensity = remapClamped(density * 2.0, vec4(modifier * 0.5), vec4(1.0));\n            density = mix(density, detailedDensity, detailWeight);\n            #ifdef DEBUG_SHOW_SAMPLE_COUNT\n                ++sampleCount.z;\n            #endif // DEBUG_SHOW_SAMPLE_COUNT\n        }\n    #endif // SHAPE_DETAIL\n\n    density = saturate(density * densityScales * getLayerDensity(weather.heightFraction));\n    MediaSample media;\n    float densitySum = density.x + density.y + density.z + density.w;\n    media.density = densitySum;\n    media.weight = density / max(densitySum, 1e-7);\n    media.scattering = densitySum * scatteringCoefficient;\n    media.extinction = densitySum * absorptionCoefficient + media.scattering;\n    return media;\n}\nMediaSample sampleMedia(\nconst WeatherSample weather, const vec3 position, const vec2 uv, const float mipLevel, const float jitter\n) {\n    ivec3 sampleCount = ivec3(0);\n    return sampleMedia(weather, position, uv, mipLevel, jitter, sampleCount);\n}\n#if !defined(RECIPROCAL_PI4)\n    #define RECIPROCAL_PI4 (0.07957747154594767)\n#endif // !defined(RECIPROCAL_PI4)\nuniform sampler2D depthBuffer;\nuniform mat4 viewMatrix;\nuniform mat4 reprojectionMatrix;\nuniform vec3 previousCameraPosition;\nuniform float cameraNear;\nuniform float cameraFar;\nuniform float cameraHeight;\nuniform vec2 temporalJitter;\nuniform vec2 targetUvScale;\nuniform float mipLevelScale;\n\nconst vec2 scatterAnisotropy = vec2(SCATTER_ANISOTROPY_1, SCATTER_ANISOTROPY_2);\nconst float scatterAnisotropyMix = SCATTER_ANISOTROPY_MIX;\nuniform float skyIrradianceScale;\nuniform float groundIrradianceScale;\nuniform float powderScale;\nuniform float powderExponent;\n\nuniform int maxIterationCount;\nuniform float minStepSize;\nuniform float maxStepSize;\nuniform float maxRayDistance;\nuniform float perspectiveStepScale;\n\nuniform int maxIterationCountToSun;\nuniform int maxIterationCountToGround;\nuniform float minSecondaryStepSize;\nuniform float secondaryStepScale;\n\nuniform sampler2DArray shadowBuffer;\nuniform vec2 shadowTexelSize;\nuniform vec2 shadowIntervals[SHADOW_CASCADE_COUNT];\nuniform mat4 shadowMatrices[SHADOW_CASCADE_COUNT];\nuniform float shadowFar;\nuniform float maxShadowFilterRadius;\n\n#ifdef SHADOW_LENGTH\n    uniform int maxShadowLengthIterationCount;\n    uniform float minShadowLengthStepSize;\n    uniform float maxShadowLengthRayDistance;\n#endif // SHADOW_LENGTH\n\nin vec2 vUv;\nin vec3 vCameraDirection; // Direction to the center of screen\n\nin vec3 vRayDirection; // Direction to the texel\n\nin GroundIrradiance vGroundIrradiance;\nin CloudsIrradiance vCloudsIrradiance;\nlayout(location = 0) out vec4 outputColor;\nlayout(location = 1) out vec4 outputDepthVelocity;\n#ifdef SHADOW_LENGTH\n    layout(location = 2) out float outputShadowLength;\n#endif // SHADOW_LENGTH\n\nfloat readDepth(const vec2 uv) {\n\n    return texture(depthBuffer, uv).r;\n}\n\nfloat getViewZ(const in float depth) {\n\n    float near = czm_currentFrustum.x;\n    float far = czm_currentFrustum.y;\n    return ( near * far ) / ( ( far - near ) * depth - far );\n}   \nvec3 ECEFToWorld(const vec3 positionECEF) {\n    return mat3(ellipsoidMatrix) * (positionECEF + vEllipsoidCenter);\n}\nvec2 getShadowUv(const vec3 worldPosition, const int cascadeIndex) {\n    vec4 clip = shadowMatrices[cascadeIndex] * vec4(worldPosition, 1.0);\n    clip /= clip.w;\n    return clip.xy * 0.5 + 0.5;\n}\nfloat getDistanceToShadowTop(const vec3 rayPosition) {\n\n    return raySphereSecondIntersection(\n    rayPosition, sunDirection, vec3(0.0), bottomRadius + shadowTopHeight\n    );\n}\n#ifdef DEBUG_SHOW_CASCADES\n    const vec3 cascadeColors[4] = vec3[4](\n    vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0), vec3(0.0, 0.0, 1.0), vec3(1.0, 1.0, 0.0)\n    );\n    vec3 getCascadeColor(const vec3 rayPosition) {\n        vec3 worldPosition = ECEFToWorld(rayPosition);\n        int cascadeIndex = getCascadeIndex(\n        viewMatrix, worldPosition, shadowIntervals, cameraNear, shadowFar\n        );\n        vec2 uv = getShadowUv(worldPosition, cascadeIndex);\n        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {\n            return vec3(1.0);\n        }\n        return cascadeColors[cascadeIndex];\n    }\n    vec3 getFadedCascadeColor(const vec3 rayPosition, const float jitter) {\n        vec3 worldPosition = ECEFToWorld(rayPosition);\n        int cascadeIndex = getFadedCascadeIndex(\n        viewMatrix, worldPosition, shadowIntervals, cameraNear, shadowFar, jitter\n        );\n        return cascadeIndex >= 0\n        ? cascadeColors[cascadeIndex]\n        : vec3(1.0);\n    }\n#endif // DEBUG_SHOW_CASCADES\nfloat readShadowOpticalDepth(\nconst vec2 uv, const float distanceToTop, const float distanceOffset, const int cascadeIndex\n) {\n\n    vec4 shadow = texture(shadowBuffer, vec3(uv, float(cascadeIndex)));\n    float distanceToFront = max(0.0, distanceToTop - distanceOffset - shadow.r);\n    return min(shadow.b + shadow.a, shadow.g * distanceToFront);\n}\nfloat sampleShadowOpticalDepthPCF(\nconst vec3 worldPosition, const float distanceToTop, const float distanceOffset, const float radius, const int cascadeIndex\n) {\n    vec2 uv = getShadowUv(worldPosition, cascadeIndex);\n    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {\n        return 0.0;\n    }\n    if (radius < 0.1) {\n        return readShadowOpticalDepth(uv, distanceToTop, distanceOffset, cascadeIndex);\n    }\n    float sum = 0.0;\n    vec2 offset;\n    #if 0 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        0, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 0 < SHADOW_SAMPLE_COUNT\n    \n    #if 1 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        1, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 1 < SHADOW_SAMPLE_COUNT\n    \n    #if 2 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        2, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 2 < SHADOW_SAMPLE_COUNT\n    \n    #if 3 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        3, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 3 < SHADOW_SAMPLE_COUNT\n    \n    #if 4 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        4, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 4 < SHADOW_SAMPLE_COUNT\n    \n    #if 5 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        5, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 5 < SHADOW_SAMPLE_COUNT\n    \n    #if 6 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        6, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 6 < SHADOW_SAMPLE_COUNT\n    \n    #if 7 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        7, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 7 < SHADOW_SAMPLE_COUNT\n    \n    #if 8 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        8, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 8 < SHADOW_SAMPLE_COUNT\n    \n    #if 9 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        9, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 9 < SHADOW_SAMPLE_COUNT\n    \n    #if 10 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        10, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 10 < SHADOW_SAMPLE_COUNT\n    \n    #if 11 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        11, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 11 < SHADOW_SAMPLE_COUNT\n    \n    #if 12 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        12, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 12 < SHADOW_SAMPLE_COUNT\n    \n    #if 13 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        13, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 13 < SHADOW_SAMPLE_COUNT\n    \n    #if 14 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        14, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 14 < SHADOW_SAMPLE_COUNT\n    \n    #if 15 < SHADOW_SAMPLE_COUNT\n        offset = vogelDisk(\n        15, SHADOW_SAMPLE_COUNT, interleavedGradientNoise(gl_FragCoord.xy + temporalJitter * resolution) * PI2\n        );\n        sum += readShadowOpticalDepth(\n        uv + offset * radius * shadowTexelSize, distanceToTop, distanceOffset, cascadeIndex\n        );\n    #endif // 15 < SHADOW_SAMPLE_COUNT\n    \n    return sum / float(SHADOW_SAMPLE_COUNT);\n}\nfloat sampleShadowOpticalDepth(\nconst vec3 rayPosition, const float distanceOffset, const float radius, const float jitter\n) {\n    float distanceToTop = getDistanceToShadowTop(rayPosition);\n    if (distanceToTop <= 0.0) {\n        return 0.0;\n    }\n    vec3 worldPosition = ECEFToWorld(rayPosition);\n    int cascadeIndex = getFadedCascadeIndex(\n    viewMatrix, worldPosition, shadowIntervals, cameraNear, shadowFar, jitter\n    );\n    float mappedDepth = cascadeIndex >= 0\n        ? sampleShadowOpticalDepthPCF(worldPosition, distanceToTop, distanceOffset, radius, cascadeIndex)\n        : 0.0;\n    if (distanceOffset <= 0.0) return mappedDepth;\n    float viewDistance = -(viewMatrix * vec4(worldPosition, 1.0)).z;\n    float blend = smoothstep(shadowFar * 0.9, shadowFar, viewDistance);\n    if (cascadeIndex < 0) blend = 1.0;\n    if (blend <= 0.0) return mappedDepth;\n\n    float span = max(0.0, distanceToTop - distanceOffset);\n    float approximation = 0.0;\n    for (int i = 0; i < 2; ++i) {\n        vec3 position = rayPosition + sunDirection * (distanceOffset + span * (float(i) + 0.5) * 0.5);\n        vec2 uv = getGlobeUv(position);\n        float height = length(position) - bottomRadius;\n        float cameraDistance = length(position - (vCameraPosition - vEllipsoidCenter));\n        float lod = max(2.0, log2(max(1.0, cameraDistance * shapeTexelsPerMeterPerPixel)));\n        WeatherSample weather = sampleWeather(uv, height, lod);\n        MediaSample media = sampleMedia(weather, position, uv, lod, 0.5);\n        approximation += media.extinction * span * 0.5;\n    }\n    return mix(mappedDepth, approximation, blend);\n}\nfloat hazeCascadeTransmittance(const vec3 worldPosition, const float distanceToTop, const int cascadeIndex) {\n    vec2 uv = getShadowUv(worldPosition, cascadeIndex);\n    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1.0;\n    if (hazeShadowSampleCount <= 1) return exp(-readShadowOpticalDepth(uv, distanceToTop, 0.0, cascadeIndex));\n    vec4 shadow = texture(shadowBuffer, vec3(uv, float(cascadeIndex)));\n    float behindCloud = max(0.0, distanceToTop - shadow.r);\n    vec3 projectionRow = vec3(shadowMatrices[cascadeIndex][0][0], shadowMatrices[cascadeIndex][1][0], shadowMatrices[cascadeIndex][2][0]);\n    float metresPerTexel = shadowTexelSize.x / max(0.5 * length(projectionRow), 1e-7);\n    float radius = clamp(tan(u_sun_angular_radius) * behindCloud / metresPerTexel, 0.35, 2.0);\n    float sum = 0.0;\n    int count = clamp(hazeShadowSampleCount, 1, 4);\n    for (int i = 0; i < 4; ++i) {\n        if (i >= count) break;\n        vec2 offset = i == 0 ? vec2(-0.707, -0.707) : (i == 1 ? vec2(0.707, 0.707) : (i == 2 ? vec2(-0.707, 0.707) : vec2(0.707, -0.707)));\n        sum += exp(-readShadowOpticalDepth(clamp(uv + offset * radius * shadowTexelSize, vec2(0.0), vec2(1.0)), distanceToTop, 0.0, cascadeIndex));\n    }\n    return sum / float(count);\n}\nfloat sampleHazeSunlight(const vec3 position) {\n    float distanceToTop = getDistanceToShadowTop(position);\n    if (distanceToTop <= 0.0) return 1.0;\n    vec3 worldPosition = ECEFToWorld(position);\n    int cascadeIndex = getCascadeIndex(viewMatrix, worldPosition, shadowIntervals, cameraNear, shadowFar);\n    if (cascadeIndex < 0) return 1.0;\n    float sunlight = hazeCascadeTransmittance(worldPosition, distanceToTop, cascadeIndex);\n    float depth = (-(viewMatrix * vec4(worldPosition, 1.0)).z - cameraNear) / max(shadowFar - cameraNear, 1.0);\n    vec2 interval = shadowIntervals[cascadeIndex];\n    float margin = max((interval.y - interval.x) * 0.1, 1e-5);\n    float blend = smoothstep(interval.y - margin, interval.y, depth);\n    if (blend > 0.0) {\n        float nextSunlight = 1.0;\n        if (cascadeIndex + 1 < SHADOW_CASCADE_COUNT) nextSunlight = hazeCascadeTransmittance(worldPosition, distanceToTop, cascadeIndex + 1);\n        sunlight = mix(sunlight, nextSunlight, blend);\n    }\n    return sunlight;\n}\n#ifdef DEBUG_SHOW_SHADOW_MAP\n    vec4 getCascadedShadowMaps(vec2 uv) {\n        vec4 coord = vec4(vUv, vUv - 0.5) * 2.0;\n        vec4 shadow = vec4(0.0);\n        if (uv.y > 0.5) {\n            if (uv.x < 0.5) {\n                shadow = texture(shadowBuffer, vec3(coord.xw, 0.0));\n            }\n            else {\n                #if SHADOW_CASCADE_COUNT > 1\n                    shadow = texture(shadowBuffer, vec3(coord.zw, 1.0));\n                #endif // SHADOW_CASCADE_COUNT > 1\n            }\n    \n        }\n        else {\n            if (uv.x < 0.5) {\n                #if SHADOW_CASCADE_COUNT > 2\n                    shadow = texture(shadowBuffer, vec3(coord.xy, 2.0));\n                #endif // SHADOW_CASCADE_COUNT > 2\n            }\n            else {\n                #if SHADOW_CASCADE_COUNT > 3\n                    shadow = texture(shadowBuffer, vec3(coord.zy, 3.0));\n                #endif // SHADOW_CASCADE_COUNT > 3\n            }\n    \n        }\n        #if !defined(DEBUG_SHOW_SHADOW_MAP_TYPE)\n            #define DEBUG_SHOW_SHADOW_MAP_TYPE (0)\n        #endif // !defined(DEBUG_SHOW_SHADOW_MAP_TYPE\n        const float frontDepthScale = 1e-5;\n        const float meanExtinctionScale = 10.0;\n        const float maxOpticalDepthScale = 0.01;\n        vec3 color;\n        #if DEBUG_SHOW_SHADOW_MAP_TYPE == 1\n            color = vec3(shadow.r * frontDepthScale);\n            #elif DEBUG_SHOW_SHADOW_MAP_TYPE == 2\n            color = vec3(shadow.g * meanExtinctionScale);\n            #elif DEBUG_SHOW_SHADOW_MAP_TYPE == 3\n            color = vec3((shadow.b + shadow.a) * maxOpticalDepthScale);\n        #else // DEBUG_SHOW_SHADOW_MAP_TYPE\n            color = (shadow.rgb + vec3(0.0, 0.0, shadow.a)) *\n            vec3(frontDepthScale, meanExtinctionScale, maxOpticalDepthScale);\n        #endif // DEBUG_SHOW_SHADOW_MAP_TYPE\n        return vec4(color, 1.0);\n    }\n#endif // DEBUG_SHOW_SHADOW_MAP\nvec2 henyeyGreenstein(const vec2 g, const float cosTheta) {\n    vec2 g2 = g * g;\n\n    \n    return RECIPROCAL_PI4 *\n    ((1.0 - g2) / max(vec2(1e-7), pow(1.0 + g2 - 2.0 * g * cosTheta, vec2(1.5))));\n}\n#ifdef ACCURATE_PHASE_FUNCTION\n    float draine(float u, float g, float a) {\n        float g2 = g * g;\n\n        \n        return (1.0 - g2) *\n        (1.0 + a * u * u) /\n        (4.0 * (1.0 + a * (1.0 + 2.0 * g2) / 3.0) * PI * pow(1.0 + g2 - 2.0 * g * u, 1.5));\n    }\n\n    float phaseFunction(const float cosTheta, const float attenuation) {\n        const float gHG = 0.988176691700256; // exp(-0.0990567/(d-1.67154))\n        \n        const float gD = 0.5556712547839497; // exp(-2.20679/(d+3.91029) - 0.428934)\n        \n        const float alpha = 21.995520856274638; // exp(3.62489 - 8.29288/(d+5.52825))\n        \n        const float weight = 0.4819554318404214; // exp(-0.599085/(d-0.641583)-0.665888)\n        \n        return mix(\n        henyeyGreenstein(vec2(gHG) * attenuation, cosTheta).x, draine(cosTheta, gD * attenuation, alpha), weight\n        );\n    }\n#else // ACCURATE_PHASE_FUNCTION\n    float phaseFunction(const float cosTheta, const float attenuation) {\n        const vec2 g = scatterAnisotropy;\n        const vec2 weights = vec2(1.0 - scatterAnisotropyMix, scatterAnisotropyMix);\n\n        \n\n        return dot(henyeyGreenstein(g * attenuation, cosTheta), weights);\n    }\n#endif // ACCURATE_PHASE_FUNCTION\nfloat phaseFunction(const float cosTheta) {\n    return phaseFunction(cosTheta, 1.0);\n}\nfloat marchOpticalDepth(\nconst vec3 rayOrigin, const vec3 rayDirection, const int maxIterationCount, const float mipLevel, const float jitter, out float rayDistance\n) {\n\n    int iterationCount = max(1, maxIterationCount);\n    float stepSize = minSecondaryStepSize / float(iterationCount);\n    float nextDistance = stepSize * 0.5;\n    float opticalDepth = 0.0;\n    float cameraDistance = length(rayOrigin - (vCameraPosition - vEllipsoidCenter));\n    float quality = cloudDistanceLod(cameraDistance) * smoothstep(0.5, 2.0, cameraDistance * shapeTexelsPerMeterPerPixel);\n    float previousStep = 0.0;\n    for (int i = 0; i < iterationCount; ++i) {\n        rayDistance = nextDistance;\n\n        float weight = stepSize;\n        if (i % 2 == 0 && i + 1 < iterationCount) weight *= 1.0 - quality;\n        if (i % 2 == 1) weight += previousStep * quality;\n        if (weight > 0.0) {\n            vec3 position = rayDistance * rayDirection + rayOrigin;\n            vec2 uv = getGlobeUv(position);\n            float height = length(position) - bottomRadius;\n            WeatherSample weather = sampleWeather(uv, height, mipLevel);\n            MediaSample media = sampleMedia(weather, position, uv, mipLevel, jitter);\n            opticalDepth += media.extinction * weight;\n        }\n        nextDistance += stepSize;\n        previousStep = stepSize;\n        stepSize *= secondaryStepScale;\n    }\n    return opticalDepth;\n}\nfloat marchOpticalDepth(\nconst vec3 rayOrigin, const vec3 rayDirection, const int maxIterationCount, const float mipLevel, const float jitter\n) {\n    float rayDistance;\n    return marchOpticalDepth(\n    rayOrigin, rayDirection, maxIterationCount, mipLevel, jitter, rayDistance\n    );\n}\nfloat approximateMultipleScattering(const float opticalDepth, const float cosTheta) {\n\n    vec3 coeffs = vec3(1.0); // [a, b, c]\n    \n    const vec3 attenuation = vec3(0.5, 0.5, 0.5); // Should satisfy a <= b\n    \n    float scattering = 0.0;\n    float beerLambert;\n    #if 0 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 0 < MULTI_SCATTERING_OCTAVES\n    \n    #if 1 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 1 < MULTI_SCATTERING_OCTAVES\n    \n    #if 2 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 2 < MULTI_SCATTERING_OCTAVES\n    \n    #if 3 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 3 < MULTI_SCATTERING_OCTAVES\n    \n    #if 4 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 4 < MULTI_SCATTERING_OCTAVES\n    \n    #if 5 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 5 < MULTI_SCATTERING_OCTAVES\n    \n    #if 6 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 6 < MULTI_SCATTERING_OCTAVES\n    \n    #if 7 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 7 < MULTI_SCATTERING_OCTAVES\n    \n    #if 8 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 8 < MULTI_SCATTERING_OCTAVES\n    \n    #if 9 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 9 < MULTI_SCATTERING_OCTAVES\n    \n    #if 10 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 10 < MULTI_SCATTERING_OCTAVES\n    \n    #if 11 < MULTI_SCATTERING_OCTAVES\n        beerLambert = exp(-opticalDepth * coeffs.y);\n        scattering += coeffs.x * beerLambert * phaseFunction(cosTheta, coeffs.z);\n        coeffs *= attenuation;\n    #endif // 11 < MULTI_SCATTERING_OCTAVES\n    \n    return scattering;\n}\n\nvec3 getGroundSunSkyIrradiance(\nconst vec3 position, const vec3 surfaceNormal, const float height, out vec3 skyIrradiance\n) {\n    #ifdef ACCURATE_SUN_SKY_IRRADIANCE\n\n        return GetSunAndSkyIrradiance(\n        (position - surfaceNormal * height) * METER_TO_LENGTH_UNIT, surfaceNormal, sunDirection, skyIrradiance\n        );\n    #else // ACCURATE_SUN_SKY_IRRADIANCE\n        skyIrradiance = vGroundIrradiance.sky;\n        return vGroundIrradiance.sun;\n    #endif // ACCURATE_SUN_SKY_IRRADIANCE\n}\nvec3 getCloudsSunSkyIrradiance(const vec3 position, const float height, out vec3 skyIrradiance) {\n    #ifdef ACCURATE_SUN_SKY_IRRADIANCE\n        return GetSunAndSkyIrradiance(position * METER_TO_LENGTH_UNIT, sunDirection, skyIrradiance);\n    #else // ACCURATE_SUN_SKY_IRRADIANCE\n        float alpha = remapClamped(height, minHeight, maxHeight);\n        skyIrradiance = mix(vCloudsIrradiance.minSky, vCloudsIrradiance.maxSky, alpha);\n        return mix(vCloudsIrradiance.minSun, vCloudsIrradiance.maxSun, alpha);\n    #endif // ACCURATE_SUN_SKY_IRRADIANCE\n}\n#ifdef GROUND_IRRADIANCE\n    vec3 approximateIrradianceFromGround(\n    const vec3 position, const vec3 surfaceNormal, const float height, const float mipLevel, const float jitter\n    ) {\n        float opticalDepthToGround = marchOpticalDepth(\n        position, -surfaceNormal, maxIterationCountToGround, mipLevel, jitter\n        );\n        vec3 skyIrradiance;\n        vec3 sunIrradiance = getGroundSunSkyIrradiance(position, surfaceNormal, height, skyIrradiance);\n        const float groundAlbedo = 0.3;\n\n        vec3 groundIrradiance = skyIrradiance + (1.0 - coverage) * sunIrradiance;\n        vec3 bouncedLight = groundAlbedo * RECIPROCAL_PI * groundIrradiance;\n        vec3 bouncedIrradiance = bouncedLight * exp(-opticalDepthToGround);\n        return albedo * bouncedIrradiance * RECIPROCAL_PI4 * groundIrradianceScale;\n    }\n#endif // GROUND_IRRADIANCE\nstruct CloudRayIntervals {\n    vec2 segment0;\n    vec2 segment1;\n    vec2 segment2;\n    vec2 segment3;\n    vec2 segment4;\n    vec2 segment5;\n    int count;\n    float length;\n};\n\nvec2 cloudIntervalAt(const CloudRayIntervals intervals, const int index) {\n    if (index == 0) return intervals.segment0;\n    if (index == 1) return intervals.segment1;\n    if (index == 2) return intervals.segment2;\n    if (index == 3) return intervals.segment3;\n    if (index == 4) return intervals.segment4;\n    return intervals.segment5;\n}\nvoid setCloudInterval(inout CloudRayIntervals intervals, const int index, const vec2 value) {\n    if (index == 0) intervals.segment0 = value;\n    else if (index == 1) intervals.segment1 = value;\n    else if (index == 2) intervals.segment2 = value;\n    else if (index == 3) intervals.segment3 = value;\n    else if (index == 4) intervals.segment4 = value;\n    else intervals.segment5 = value;\n}\nbool cloudSphereHits(const vec3 origin, const vec3 direction, const float radius, out vec2 hits) {\n    float radialLength = length(origin);\n    float projection = dot(origin, direction);\n\n    float discriminant = projection * projection - (radialLength - radius) * (radialLength + radius);\n    if (discriminant < 0.0) return false;\n    float root = sqrt(max(0.0, discriminant));\n    hits = vec2(-projection - root, -projection + root);\n    return true;\n}\nvoid appendCloudInterval(inout CloudRayIntervals intervals, const vec2 segment, const vec2 bounds) {\n    vec2 clipped = vec2(max(segment.x, bounds.x), min(segment.y, bounds.y));\n    if (clipped.y > clipped.x && intervals.count < 6) {\n        setCloudInterval(intervals, intervals.count, clipped);\n        ++intervals.count;\n    }\n}\nCloudRayIntervals getCloudRayIntervals(const vec3 origin, const vec3 direction, const vec2 bounds) {\n    CloudRayIntervals intervals;\n    intervals.count = 0;\n    intervals.length = 0.0;\n    for (int i = 0; i < 6; ++i) setCloudInterval(intervals, i, vec2(0.0));\n    for (int layer = 0; layer < 3; ++layer) {\n        if (densityScales[layer] <= 0.0 || maxLayerHeights[layer] <= minLayerHeights[layer]) continue;\n        vec2 outerHits, innerHits;\n        if (!cloudSphereHits(origin, direction, bottomRadius + maxLayerHeights[layer], outerHits)) continue;\n        if (cloudSphereHits(origin, direction, bottomRadius + minLayerHeights[layer], innerHits)) {\n            appendCloudInterval(intervals, vec2(outerHits.x, innerHits.x), bounds);\n            appendCloudInterval(intervals, vec2(innerHits.y, outerHits.y), bounds);\n        } else {\n            appendCloudInterval(intervals, outerHits, bounds);\n        }\n    }\n    for (int i = 1; i < 6; ++i) {\n        if (i >= intervals.count) break;\n        vec2 entry = cloudIntervalAt(intervals, i);\n        int target = i;\n        for (int j = i - 1; j >= 0; --j) {\n            vec2 previous = cloudIntervalAt(intervals, j);\n            if (previous.x <= entry.x) break;\n            setCloudInterval(intervals, j + 1, previous);\n            target = j;\n        }\n        setCloudInterval(intervals, target, entry);\n    }\n    int mergedCount = 0;\n    for (int i = 0; i < 6; ++i) {\n        if (i >= intervals.count) break;\n        vec2 entry = cloudIntervalAt(intervals, i);\n        if (mergedCount > 0) {\n            vec2 previous = cloudIntervalAt(intervals, mergedCount - 1);\n            if (entry.x <= previous.y) {\n                setCloudInterval(intervals, mergedCount - 1, vec2(previous.x, max(previous.y, entry.y)));\n                continue;\n            }\n        }\n        setCloudInterval(intervals, mergedCount, entry);\n        ++mergedCount;\n    }\n    intervals.count = mergedCount;\n    for (int i = 0; i < 6; ++i) {\n        if (i >= mergedCount) break;\n        vec2 segment = cloudIntervalAt(intervals, i);\n        intervals.length += segment.y - segment.x;\n    }\n    return intervals;\n}\nvec4 marchClouds(\nconst vec3 rayOrigin, const vec3 rayDirection, const vec2 rayNearFar, const float cosTheta, const float jitter, const float rayStartTexelsPerPixel, out float frontDepth, out ivec3 sampleCount, out vec4 traceStats\n) {\n    vec3 radianceIntegral = vec3(0.0);\n    sampleCount = ivec3(0);\n    float transmittanceIntegral = 1.0;\n    float weightedDistanceSum = 0.0;\n    float transmittanceSum = 0.0;\n    CloudRayIntervals intervals = getCloudRayIntervals(rayOrigin - rayNearFar.x * rayDirection, rayDirection, rayNearFar);\n    traceStats = vec4(rayNearFar.x, intervals.length, 0.0, 0.0);\n    if (intervals.count == 0) {\n        frontDepth = -1.0;\n        return vec4(0.0);\n    }\n    int segmentIndex = 0;\n    float cellStart = intervals.segment0.x;\n    float remainingLength = intervals.length;\n    for (int i = 0; i < maxIterationCount; ++i) {\n        if (segmentIndex >= intervals.count) break;\n        vec2 segment = cloudIntervalAt(intervals, segmentIndex);\n        float quality = cloudDistanceLod(cellStart) * smoothstep(0.5, 2.0, cellStart * shapeTexelsPerMeterPerPixel);\n        float desiredStep = min(maxStepSize, minStepSize + (perspectiveStepScale - 1.0) * cellStart) * mix(1.0, 2.0, quality);\n\n        int available = max(1, maxIterationCount - i - 4 * (intervals.count - segmentIndex - 1));\n        float budgetStep = (segment.y - cellStart) / float(available);\n        if (cloudLodRange.y > cloudLodRange.x && cellStart < cloudLodRange.x) budgetStep = 0.0;\n        float stepSize = min(max(desiredStep, budgetStep), (segment.y - segment.x) * 0.25);\n        float cellEnd = min(segment.y, cellStart + stepSize);\n        if (cellEnd <= cellStart) cellEnd = segment.y;\n        stepSize = cellEnd - cellStart;\n        if (budgetStep > desiredStep && quality == 0.0) traceStats.w = 1.0;\n        float rayDistance = cellStart - rayNearFar.x + stepSize * jitter;\n        remainingLength = max(0.0, remainingLength - stepSize);\n        traceStats.xyz = vec3(cellEnd, remainingLength, float(i + 1));\n        cellStart = cellEnd;\n        if (cellEnd >= segment.y) {\n            ++segmentIndex;\n            if (segmentIndex < intervals.count) cellStart = cloudIntervalAt(intervals, segmentIndex).x;\n        }\n        vec3 position = rayDistance * rayDirection + rayOrigin;\n        float height = length(position) - bottomRadius;\n        float mipLevel = log2(max(1.0, rayStartTexelsPerPixel + rayDistance * 1e-5));\n\n        vec2 uv = getGlobeUv(position);\n        WeatherSample weather = sampleWeather(uv, height, mipLevel);\n        #ifdef DEBUG_SHOW_SAMPLE_COUNT\n            ++sampleCount.x;\n        #endif // DEBUG_SHOW_SAMPLE_COUNT\n        \n        if (!any(greaterThan(weather.density, vec4(minDensity)))) {\n            continue;\n        }\n\n        MediaSample media = sampleMedia(weather, position, uv, mipLevel, jitter, sampleCount);\n        if (media.extinction > minExtinction) {\n            vec3 skyIrradiance;\n            vec3 sunIrradiance = getCloudsSunSkyIrradiance(position, height, skyIrradiance);\n            vec3 surfaceNormal = normalize(position);\n            \n\n            \n            float sunRayDistance = 0.0;\n            float opticalDepth = marchOpticalDepth(\n            position, sunDirection, maxIterationCountToSun, mipLevel, jitter, sunRayDistance\n            );\n            if (height < shadowTopHeight) {\n\n                opticalDepth += sampleShadowOpticalDepth(\n                position, // Take account of only positions further than the marched ray\n\n                sunRayDistance, // Apply PCF only when the sun is close to the horizon.\n                maxShadowFilterRadius * remapClamped(dot(sunDirection, surfaceNormal), 0.1, 0.0), jitter\n                );\n            }\n            float scattering = approximateMultipleScattering(opticalDepth, cosTheta);\n            vec3 radiance = albedo * sunIrradiance * scattering;\n            #ifdef GROUND_IRRADIANCE\n\n                if (height < shadowTopHeight && mipLevel < 0.5) {\n                    radiance += approximateIrradianceFromGround(\n                    position, surfaceNormal, height, mipLevel, jitter\n                    );\n                }\n            #endif // GROUND_IRRADIANCE\n\n            float skyGradient = dot(weather.heightFraction * 0.5 + 0.5, media.weight);\n            radiance += albedo * skyIrradiance * RECIPROCAL_PI4 * skyGradient * skyIrradianceScale;\n            \n\n            \n            radiance *= media.extinction;\n            #ifdef POWDER\n                radiance *= 1.0 - powderScale * exp(-media.extinction * powderExponent);\n            #endif // POWDER\n            \n            #ifdef DEBUG_SHOW_CASCADES\n                if (height < shadowTopHeight) {\n                    radiance = 1e-3 * getFadedCascadeColor(position, jitter);\n                }\n            #endif // DEBUG_SHOW_CASCADES\n\n            float transmittance = exp(-media.extinction * stepSize);\n            float clampedExtinction = max(media.extinction, 1e-7);\n            vec3 scatteringIntegral = (radiance - radiance * transmittance) / clampedExtinction;\n            radianceIntegral += transmittanceIntegral * scatteringIntegral;\n            transmittanceIntegral *= transmittance;\n            \n\n            \n\n            weightedDistanceSum += rayDistance * transmittanceIntegral;\n            transmittanceSum += transmittanceIntegral;\n        }\n        if (transmittanceIntegral <= minTransmittance) {\n            traceStats.y = 0.0;\n            break; // Early termination\n        }\n    }\n    if (segmentIndex >= intervals.count) traceStats.y = 0.0;\n\n    frontDepth = transmittanceSum > 0.0 ? weightedDistanceSum / transmittanceSum : -1.0;\n    return vec4(radianceIntegral, remapClamped(transmittanceIntegral, 1.0, minTransmittance));\n}\n#ifdef SHADOW_LENGTH\n    float marchShadowLength(\n    const vec3 rayOrigin, const vec3 rayDirection, const vec2 rayNearFar, const float jitter\n    ) {\n        float shadowLength = 0.0;\n        float maxRayDistance = rayNearFar.y - rayNearFar.x;\n        float stepSize = minShadowLengthStepSize;\n        float rayDistance = stepSize * jitter;\n\n        const float attenuationFactor = 1.0 - 5e-4;\n        float attenuation = 1.0;\n        \n\n        \n\n        for (int i = 0; i < maxShadowLengthIterationCount; ++i) {\n            if (rayDistance > maxRayDistance) {\n                break; // Termination\n            }\n            vec3 position = rayDistance * rayDirection + rayOrigin;\n            float opticalDepth = sampleShadowOpticalDepth(position, 0.0, 0.0, jitter);\n            shadowLength += (1.0 - exp(-opticalDepth)) * stepSize * attenuation;\n            \n\n            \n\n            attenuation *= attenuationFactor;\n            if (attenuation < 1e-5) {\n                break;\n            }\n            stepSize *= 1.01; // Keep the shadow ray long enough after refining cloud steps.\n            rayDistance += stepSize;\n        }\n        return shadowLength;\n    }\n#endif // SHADOW_LENGTH\n\n#ifdef HAZE\n    CloudRayIntervals getLocalHazeIntervals(const vec3 origin, const vec3 direction, const float distance) {\n        CloudRayIntervals intervals;\n        intervals.count = 0;\n        intervals.length = 0.0;\n        for (int i = 0; i < 6; ++i) setCloudInterval(intervals, i, vec2(0.0));\n        bool firstActive = densityScales.x > 0.0 && shadowLayerMask.x > 0.0 && maxLayerHeights.x > minLayerHeights.x;\n        bool secondActive = densityScales.y > 0.0 && shadowLayerMask.y > 0.0 && maxLayerHeights.y > minLayerHeights.y;\n        if (!firstActive && !secondActive) return intervals;\n        float heightScale = 1.0 / max(hazeExponent, 1e-7);\n        for (int region = 0; region < 3; ++region) {\n            if (region == 0 && hazeGroundDensityScale <= 0.0) continue;\n            float lower = 0.0;\n            float upper = heightScale * 2.0;\n            if (region > 0) {\n                int layer = region - 1;\n                if (densityScales[layer] <= 0.0 || shadowLayerMask[layer] <= 0.0 || maxLayerHeights[layer] <= minLayerHeights[layer]) continue;\n                upper = minLayerHeights[layer];\n                lower = max(0.0, upper - heightScale * 2.0);\n            }\n            if (upper <= lower) continue;\n            vec2 outerHits, innerHits;\n            if (!cloudSphereHits(origin, direction, bottomRadius + upper, outerHits)) continue;\n            if (cloudSphereHits(origin, direction, bottomRadius + lower, innerHits)) {\n                appendCloudInterval(intervals, vec2(outerHits.x, innerHits.x), vec2(0.0, distance));\n                appendCloudInterval(intervals, vec2(innerHits.y, outerHits.y), vec2(0.0, distance));\n            } else {\n                appendCloudInterval(intervals, outerHits, vec2(0.0, distance));\n            }\n        }\n        for (int i = 1; i < 6; ++i) {\n            if (i >= intervals.count) break;\n            vec2 entry = cloudIntervalAt(intervals, i);\n            int target = i;\n            for (int j = i - 1; j >= 0; --j) {\n                vec2 previous = cloudIntervalAt(intervals, j);\n                if (previous.x <= entry.x) break;\n                setCloudInterval(intervals, j + 1, previous);\n                target = j;\n            }\n            setCloudInterval(intervals, target, entry);\n        }\n        int mergedCount = 0;\n        for (int i = 0; i < 6; ++i) {\n            if (i >= intervals.count) break;\n            vec2 entry = cloudIntervalAt(intervals, i);\n            if (mergedCount > 0) {\n                vec2 previous = cloudIntervalAt(intervals, mergedCount - 1);\n                if (entry.x <= previous.y) {\n                    setCloudInterval(intervals, mergedCount - 1, vec2(previous.x, max(previous.y, entry.y)));\n                    continue;\n                }\n            }\n            setCloudInterval(intervals, mergedCount, entry);\n            ++mergedCount;\n        }\n        int count = 0;\n        for (int i = 0; i < 6; ++i) {\n            if (i >= mergedCount || intervals.length >= hazeVolumeLength) break;\n            vec2 entry = cloudIntervalAt(intervals, i);\n            entry.y = min(entry.y, entry.x + hazeVolumeLength - intervals.length);\n            setCloudInterval(intervals, count, entry);\n            intervals.length += entry.y - entry.x;\n            ++count;\n        }\n        intervals.count = count;\n        return intervals;\n    }\n    float localHazeDensity(const vec3 position) {\n        float height = max(length(position) - bottomRadius, 0.0);\n        bool insideCloudShell = false;\n        for (int layer = 0; layer < 3; ++layer) {\n            insideCloudShell = insideCloudShell || (densityScales[layer] > 0.0 && height >= minLayerHeights[layer] && height <= maxLayerHeights[layer]);\n        }\n        float heightScale = 1.0 / max(hazeExponent, 1e-7);\n        vec2 uv = getGlobeUv(position);\n        vec4 weather = pow(textureLod(localWeatherTexture, uv * localWeatherRepeat + localWeatherOffset, 2.0).LOCAL_WEATHER_CHANNELS, weatherExponents);\n        float weight = 0.0;\n        for (int layer = 0; layer < 2; ++layer) {\n            if (densityScales[layer] <= 0.0 || shadowLayerMask[layer] <= 0.0 || maxLayerHeights[layer] <= minLayerHeights[layer]) continue;\n\n            float gate = smoothstep(max(0.0, 1.0 - coverage - 0.6), max(0.1, 1.0 - coverage - 0.1), weather[layer]);\n            float ground = exp(-height * hazeExponent) * (1.0 - smoothstep(heightScale * 1.5, heightScale * 2.0, height));\n            float belowBase = minLayerHeights[layer] - height;\n            float attached = 0.0;\n            if (belowBase > 0.0 && belowBase < heightScale * 2.0) {\n                attached = exp(-belowBase * hazeExponent) * smoothstep(0.0, heightScale * 0.15, belowBase) *\n                    (1.0 - smoothstep(heightScale * 1.5, heightScale * 2.0, belowBase));\n            }\n\n            float attachedGate = 0.0;\n            if (attached > 0.0) {\n                vec2 sunHits;\n                if (cloudSphereHits(position, sunDirection, bottomRadius + minLayerHeights[layer], sunHits)) {\n                    float sunDistance = sunHits.x > 0.0 ? sunHits.x : sunHits.y;\n                    vec2 groundHits;\n                    bool planetOcclusion = cloudSphereHits(position, sunDirection, bottomRadius, groundHits) &&\n                        groundHits.x > 0.0 && groundHits.x < sunDistance;\n                    if (sunDistance > 0.0 && !planetOcclusion) {\n                        vec3 lightEntry = position + sunDirection * sunDistance;\n                        vec2 lightUv = getGlobeUv(lightEntry);\n                        vec4 lightWeather = pow(textureLod(localWeatherTexture, lightUv * localWeatherRepeat + localWeatherOffset, 2.0).LOCAL_WEATHER_CHANNELS, weatherExponents);\n                        attachedGate = smoothstep(max(0.0, 1.0 - coverage - 0.6), max(0.1, 1.0 - coverage - 0.1), lightWeather[layer]);\n                    }\n                }\n            }\n            weight = max(weight, max(ground * hazeGroundDensityScale * gate, attached * attachedGate));\n        }\n        if (weight > 0.0 && insideCloudShell) {\n            float cameraDistance = length(position - (vCameraPosition - vEllipsoidCenter));\n            float lod = log2(max(1.0, cameraDistance * shapeTexelsPerMeterPerPixel));\n            WeatherSample cloudWeather = sampleWeather(uv, height, lod);\n            if (any(greaterThan(cloudWeather.density, vec4(minDensity)))) {\n\n                MediaSample cloud = sampleMedia(cloudWeather, position, uv, lod, 0.5);\n                weight *= 1.0 - smoothstep(0.0, max(minExtinction, 1e-7), cloud.extinction);\n            }\n        }\n        return weight;\n    }\n    vec4 approximateHaze(\n    const vec3 rayOrigin, const vec3 rayDirection, const float maxRayDistance, const float cosTheta, out float hazeDepth\n    ) {\n        hazeDepth = -1.0;\n        float modulation = remapClamped(coverage, 0.2, 0.4);\n        if (cameraHeight < 0.0 || modulation <= 0.0 || hazeDensityScale <= 0.0 || maxRayDistance <= 0.0) {\n            return vec4(0.0);\n        }\n        float distance = clamp(maxRayDistance, 0.0, maxShadowLengthRayDistance);\n        vec3 skyLight = vGroundIrradiance.sky * RECIPROCAL_PI4 * skyIrradianceScale;\n        float hazePhase = henyeyGreenstein(vec2(hazeAnisotropy), cosTheta).x;\n        vec3 sunLight = vGroundIrradiance.sun * hazePhase * hazeSunColor * hazeDirectLightScale;\n        bool hasSunlight = dot(max(sunLight, vec3(0.0)), vec3(1.0)) > 1e-7;\n        vec3 inscatter = vec3(0.0);\n        float transmission = 1.0;\n        int samples = clamp(hazeSampleCount, 1, 32);\n        if (hazeCloudAttached) {\n            float cameraOffset = length(rayOrigin - (vCameraPosition - vEllipsoidCenter));\n            distance = min(maxRayDistance, max(0.0, hazeViewDistance - cameraOffset));\n            CloudRayIntervals intervals = getLocalHazeIntervals(rayOrigin, rayDirection, distance);\n            if (intervals.count == 0) return vec4(0.0);\n            int segmentIndex = 0;\n            int segmentSample = 0;\n            int segmentBudget = 1;\n            float completedLength = 0.0;\n            float depthSum = 0.0;\n            float depthWeight = 0.0;\n            vec2 segment = intervals.segment0;\n            for (int i = 0; i < 32; ++i) {\n                if (i >= samples || segmentIndex >= intervals.count) break;\n                if (segmentSample == 0) {\n                    segment = cloudIntervalAt(intervals, segmentIndex);\n                    int available = max(1, samples - i - (intervals.count - segmentIndex - 1));\n                    segmentBudget = clamp(int(float(samples - i) * (segment.y - segment.x) / max(intervals.length - completedLength, 1.0)), 1, available);\n                }\n                float t0 = float(segmentSample) / float(segmentBudget);\n                float t1 = float(segmentSample + 1) / float(segmentBudget);\n                float start = mix(segment.x, segment.y, t0 * t0);\n                float end = mix(segment.x, segment.y, t1 * t1);\n                float rayDistance = (start + end) * 0.5;\n                float volumeDistance = completedLength + rayDistance - segment.x;\n                ++segmentSample;\n                if (segmentSample >= segmentBudget) {\n                    completedLength += segment.y - segment.x;\n                    ++segmentIndex;\n                    segmentSample = 0;\n                }\n                vec3 position = rayOrigin + rayDirection * rayDistance;\n                float viewFalloff = 1.0 - smoothstep(hazeViewDistance * 0.75, hazeViewDistance, cameraOffset + rayDistance);\n                float volumeFalloff = 1.0 - smoothstep(hazeVolumeLength * 0.8, hazeVolumeLength, volumeDistance);\n                float density = modulation * hazeDensityScale * localHazeDensity(position) * viewFalloff * volumeFalloff;\n                float opacity = 1.0 - exp(-density * (end - start));\n                if (opacity <= 0.0) continue;\n                float sunlight = hasSunlight ? sampleHazeSunlight(position) : 1.0;\n                float contribution = transmission * opacity;\n\n                float directVisibility = smoothstep(0.02, 0.65, sunlight);\n                inscatter += contribution * (skyLight * 0.02 + sunLight * directVisibility);\n                depthSum += contribution * rayDistance;\n                depthWeight += contribution;\n                transmission *= 1.0 - opacity;\n                if (transmission < 0.01) break;\n            }\n            if (depthWeight > 0.0) hazeDepth = depthSum / depthWeight;\n            inscatter *= hazeScatteringCoefficient / max(hazeAbsorptionCoefficient + hazeScatteringCoefficient, 1e-7);\n            return vec4(inscatter, 1.0 - transmission);\n        }\n        for (int i = 0; i < 32; ++i) {\n            if (i >= samples) break;\n            float t0 = float(i) / float(samples);\n            float t1 = float(i + 1) / float(samples);\n\n            float start = maxShadowLengthRayDistance * t0 * t0;\n            if (start >= distance) break;\n            float end = min(distance, maxShadowLengthRayDistance * t1 * t1);\n            vec3 position = rayOrigin + rayDirection * (start + end) * 0.5;\n            float height = max(length(position) - bottomRadius, 0.0);\n            float falloff = 1.0 - smoothstep(maxShadowLengthRayDistance * 0.5, maxShadowLengthRayDistance, (start + end) * 0.5);\n            float density = modulation * hazeDensityScale * exp(-height * hazeExponent) * falloff;\n            float opacity = 1.0 - exp(-density * (end - start));\n            if (opacity <= 0.0) continue;\n            float sunlight = hasSunlight ? sampleHazeSunlight(position) : 1.0;\n            inscatter += transmission * opacity * (skyLight * 0.1 + sunLight * sunlight);\n            transmission *= 1.0 - opacity;\n            if (transmission < 0.01) break;\n        }\n        inscatter *= hazeScatteringCoefficient / max(hazeAbsorptionCoefficient + hazeScatteringCoefficient, 1e-7);\n        return vec4(inscatter, 1.0 - transmission);\n\n    }\n#endif // HAZE\nvoid applyAerialPerspective(\nconst vec3 cameraPosition, const vec3 frontPosition, const float shadowLength, inout vec4 color\n) {\n    vec3 transmittance;\n    vec3 inscatter = GetSkyRadianceToPoint(\n    cameraPosition * METER_TO_LENGTH_UNIT, frontPosition * METER_TO_LENGTH_UNIT, shadowLength * METER_TO_LENGTH_UNIT, sunDirection, transmittance\n    );\n\n    color.rgb = color.rgb * transmittance + inscatter * color.a;\n}\nbool rayIntersectsGround(const vec3 cameraPosition, const vec3 rayDirection) {\n    float r = length(cameraPosition);\n    float mu = dot(cameraPosition, rayDirection) / r;\n    return mu < 0.0 && r * r * (mu * mu - 1.0) + bottomRadius * bottomRadius >= 0.0;\n}\nstruct IntersectionResult {\n    bool ground;\n    vec4 first;\n    vec4 second;\n};\nIntersectionResult getIntersections(const vec3 cameraPosition, const vec3 rayDirection) {\n    IntersectionResult intersections;\n    intersections.ground = rayIntersectsGround(cameraPosition, rayDirection);\n    raySphereIntersections(\n    cameraPosition, rayDirection, bottomRadius + vec4(0.0, minHeight, maxHeight, shadowTopHeight), intersections.first, intersections.second\n    );\n    return intersections;\n}\nvec2 getRayNearFar(const IntersectionResult intersections) {\n    vec2 nearFar;\n    if (cameraHeight < minHeight) {\n\n        if (intersections.ground) {\n            nearFar = vec2(-1.0); // No clouds to the ground\n        }\n        else {\n            nearFar = vec2(intersections.second.y, intersections.second.z);\n        }\n\n    }\n    else if (cameraHeight < maxHeight) {\n\n        if (intersections.ground) {\n            nearFar = vec2(cameraNear, intersections.first.y);\n        }\n        else {\n            nearFar = vec2(cameraNear, intersections.second.z);\n        }\n\n    }\n    else {\n\n        nearFar = vec2(intersections.first.z, intersections.second.z);\n        if (intersections.ground) {\n\n            nearFar.y = intersections.first.y;\n        }\n\n    }\n    nearFar.y = min(nearFar.y, maxRayDistance);\n    return nearFar;\n}\n#ifdef SHADOW_LENGTH\n    vec2 getShadowRayNearFar(const IntersectionResult intersections) {\n        vec2 nearFar;\n        if (cameraHeight < shadowTopHeight) {\n            if (intersections.ground) {\n                nearFar = vec2(cameraNear, intersections.first.x);\n            }\n            else {\n                nearFar = vec2(cameraNear, intersections.second.w);\n            }\n    \n        }\n        else {\n            nearFar = vec2(intersections.first.w, intersections.second.w);\n            if (intersections.ground) {\n\n                nearFar.y = intersections.first.x;\n            }\n    \n        }\n        nearFar.y = min(nearFar.y, maxShadowLengthRayDistance);\n        return nearFar;\n    }\n#endif // SHADOW_LENGTH\n\n#ifdef HAZE\n    vec2 getHazeRayNearFar(const IntersectionResult intersections) {\n        vec2 nearFar;\n        if (cameraHeight < maxHeight) {\n            if (intersections.ground) {\n                nearFar = vec2(cameraNear, intersections.first.x);\n            }\n            else {\n                nearFar = vec2(cameraNear, intersections.second.z);\n            }\n    \n        }\n        else {\n            nearFar = vec2(cameraNear, intersections.second.z);\n            if (intersections.ground) {\n\n                nearFar.y = intersections.first.x;\n            }\n    \n        }\n        return nearFar;\n    }\n#endif // HAZE\nfloat getRayDistanceToScene(const vec3 rayDirection) {\n    float depth = readDepth(vUv * targetUvScale + temporalJitter);\n    if (betterSkyHasDepth(depth)) {\n        vec2 uv = vUv * targetUvScale + temporalJitter;\n        vec4 eye = betterSkyEyePosition(uv, depth);\n        float viewZ = eye.z / eye.w;\n        return -viewZ / dot(rayDirection, vCameraDirection);\n    }\n    return -1.0;\n}\nvoid main() {\n    #ifdef DEBUG_SHOW_SHADOW_MAP\n        outputColor = getCascadedShadowMaps(vUv);\n        outputDepthVelocity = vec4(0.0);\n        #ifdef SHADOW_LENGTH\n            outputShadowLength = 0.0;\n        #endif // SHADOW_LENGTH\n        return;\n    #endif // DEBUG_SHOW_SHADOW_MAP\n    \n    vec3 cameraPosition = vCameraPosition - vEllipsoidCenter;\n    vec3 rayDirection = normalize(vRayDirection);\n    float cosTheta = dot(sunDirection, rayDirection);\n    IntersectionResult intersections = getIntersections(cameraPosition, rayDirection);\n    vec2 rayNearFar = getRayNearFar(intersections);\n    #ifdef SHADOW_LENGTH\n        vec2 shadowRayNearFar = getShadowRayNearFar(intersections);\n    #endif // SHADOW_LENGTH\n    #ifdef HAZE\n        vec2 hazeRayNearFar = getHazeRayNearFar(intersections);\n    #endif // HAZE\n    \n    float rayDistanceToScene = getRayDistanceToScene(rayDirection);\n    if (rayDistanceToScene >= 0.0) {\n        rayNearFar.y = min(rayNearFar.y, rayDistanceToScene);\n        #ifdef SHADOW_LENGTH\n            shadowRayNearFar.y = min(shadowRayNearFar.y, rayDistanceToScene);\n        #endif // SHADOW_LENGTH\n        #ifdef HAZE\n            hazeRayNearFar.y = min(hazeRayNearFar.y, rayDistanceToScene);\n        #endif // HAZE\n    }\n    bool intersectsGround = any(lessThan(rayNearFar, vec2(0.0)));\n    bool intersectsScene = rayNearFar.y < rayNearFar.x;\n    float stbn = getSTBN();\n    vec4 color = vec4(0.0);\n    float frontDepth = rayNearFar.y;\n    vec4 depthVelocity = vec4(0.0);\n    float shadowLength = 0.0;\n\n    vec3 lodRayOrigin = max(cameraNear, rayNearFar.x) * rayDirection + cameraPosition;\n    vec2 globeUv = getGlobeUv(lodRayOrigin);\n    float mipLevel = getMipLevel(globeUv * localWeatherRepeat) * mipLevelScale;\n    mipLevel = mix(0.0, mipLevel, min(1.0, 0.2 * cameraHeight / maxHeight));\n    if (!intersectsGround && !intersectsScene) {\n        vec3 rayOrigin = rayNearFar.x * rayDirection + cameraPosition;\n        #ifdef DEBUG_SHOW_UV\n            outputColor = vec4(vec3(checker(globeUv, localWeatherRepeat + localWeatherOffset)), 1.0);\n            outputDepthVelocity = vec4(0.0);\n            #ifdef SHADOW_LENGTH\n                outputShadowLength = 0.0;\n            #endif // SHADOW_LENGTH\n            return;\n        #endif // DEBUG_SHOW_UV\n        \n        float marchedFrontDepth;\n        ivec3 sampleCount = ivec3(0);\n        vec4 traceStats;\n        color = marchClouds(\n        rayOrigin, rayDirection, rayNearFar, cosTheta, mix(stbn, 0.5, smoothstep(25000.0, 100000.0, rayNearFar.x)), pow(2.0, mipLevel), marchedFrontDepth, sampleCount, traceStats\n        );\n        #ifdef DEBUG_SHOW_SAMPLE_COUNT\n            outputColor = vec4(vec3(sampleCount) / vec3(2048.0, 8192.0, 2048.0), 1.0);\n            outputDepthVelocity = traceStats;\n            #ifdef SHADOW_LENGTH\n                outputShadowLength = 0.0;\n            #endif // SHADOW_LENGTH\n            return;\n        #endif // DEBUG_SHOW_SAMPLE_COUNT\n        \n\n        if (marchedFrontDepth >= 0.0) {\n            frontDepth = rayNearFar.x + marchedFrontDepth;\n            #ifdef SHADOW_LENGTH\n\n                shadowRayNearFar.y = mix(\n                shadowRayNearFar.y, min(frontDepth, shadowRayNearFar.y), color.a // Interpolate by the alpha for smoother edges.\n                );\n            #endif // SHADOW_LENGTH\n            \n            #ifdef HAZE\n\n                hazeRayNearFar.y = mix(\n                hazeRayNearFar.y, min(frontDepth, hazeRayNearFar.y), color.a // Interpolate by the alpha for smoother edges.\n                );\n            #endif // HAZE\n        }\n        #ifdef SHADOW_LENGTH\n            if (all(greaterThanEqual(shadowRayNearFar, vec2(0.0)))) {\n                shadowLength = marchShadowLength(\n                shadowRayNearFar.x * rayDirection + cameraPosition, rayDirection, shadowRayNearFar, stbn\n                );\n            }\n        #endif // SHADOW_LENGTH\n\n        vec3 frontPosition = cameraPosition + frontDepth * rayDirection;\n        applyAerialPerspective(cameraPosition, frontPosition, shadowLength, color);\n        \n\n        \n        vec3 frontPositionWorld = ECEFToWorld(frontPosition);\n        vec4 prevClip = reprojectionMatrix * vec4(frontPositionWorld, 1.0);\n        prevClip /= prevClip.w;\n        vec2 prevUv = prevClip.xy * 0.5 + 0.5;\n        vec2 velocity = (vUv * targetUvScale - prevUv) * resolution;\n        float previousDepth = length(frontPositionWorld - previousCameraPosition);\n        depthVelocity = vec4(frontDepth, velocity, previousDepth);\n    }\n    else {\n        #ifdef SHADOW_LENGTH\n            if (all(greaterThanEqual(shadowRayNearFar, vec2(0.0)))) {\n                shadowLength = marchShadowLength(\n                shadowRayNearFar.x * rayDirection + cameraPosition, rayDirection, shadowRayNearFar, stbn\n                );\n            }\n        #endif // SHADOW_LENGTH\n\n        \n\n    }\n    #ifdef DEBUG_SHOW_FRONT_DEPTH\n        outputColor = vec4(turbo(frontDepth / maxRayDistance), 1.0);\n        outputDepthVelocity = vec4(0.0);\n        #ifdef SHADOW_LENGTH\n            outputShadowLength = 0.0;\n        #endif // SHADOW_LENGTH\n        return;\n    #endif // DEBUG_SHOW_FRONT_DEPTH\n    \n    #ifdef HAZE\n        float hazeDepth;\n        float hazeNear = max(cameraNear, hazeRayNearFar.x);\n        vec4 haze = approximateHaze(\n        hazeNear * rayDirection + cameraPosition, rayDirection, hazeRayNearFar.y - hazeNear, cosTheta, hazeDepth\n        );\n        if (hazeCloudAttached && hazeDepth >= 0.0 && color.a <= 0.0) {\n            vec3 hazePositionWorld = ECEFToWorld(cameraPosition + (hazeNear + hazeDepth) * rayDirection);\n            vec4 prevClip = reprojectionMatrix * vec4(hazePositionWorld, 1.0);\n            if (prevClip.w > 0.0) {\n                vec2 prevUv = prevClip.xy / prevClip.w * 0.5 + 0.5;\n                vec2 velocity = (vUv * targetUvScale - prevUv) * resolution;\n                depthVelocity = vec4(hazeNear + hazeDepth, velocity, length(hazePositionWorld - previousCameraPosition));\n            }\n        }\n\n        color.rgb = color.rgb * (1.0 - haze.a) + haze.rgb;\n        color.a = color.a * (1.0 - haze.a) + haze.a;\n    #endif // HAZE\n    \n    outputColor = color;\n    outputDepthVelocity = depthVelocity;\n    #ifdef SHADOW_LENGTH\n        outputShadowLength = shadowLength * METER_TO_LENGTH_UNIT;\n    #endif // SHADOW_LENGTH\n}\n', gn = "\n#version 300 es\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME CloudsResolveMaterial\n#define TEMPORAL_UPSCALE 1\n#define FRAMEBUFFER_PRECISION_HIGH 1\nprecision highp float;\nlayout(location = 0) in vec3 position;\nout vec2 vUv;\nvoid main() {\n    vUv = position.xy * 0.5 + 0.5;\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", _n = '\n#version 300 es\n#define SHADER_TYPE RawShaderMaterial\n#define SHADER_NAME CloudsResolveMaterial\n#define TEMPORAL_UPSCALE 1\n#define FRAMEBUFFER_PRECISION_HIGH 1\n#define SHADOW_LENGTH 1\nprecision highp float;\nprecision highp sampler2DArray;\n\nvec3 turbo(const float x) {\n    float r = 0.1357 + x * (4.5974 - x * (42.3277 - x * (130.5887 - x * (150.5666 - x * 58.1375))));\n    float g = 0.0914 + x * (2.1856 + x * (4.8052 - x * (14.0195 - x * (4.2109 + x * 2.7747))));\n    float b = 0.1067 + x * (12.5925 - x * (60.1097 - x * (109.0745 - x * (88.5066 - x * 26.8183))));\n    return vec3(r, g, b);\n}\n\n/**\n* MIT License\n*\n* Copyright (c) 2019 MJP\n*\n* Permission is hereby granted, free of charge, to any person obtaining a copy\n* of this software and associated documentation files (the "Software"), to deal\n* in the Software without restriction, including without limitation the rights\n* to use, copy, modify, merge, publish, distribute, sublicense, and/or sell\n* copies of the Software, and to permit persons to whom the Software is\n* furnished to do so, subject to the following conditions:\n*\n* The above copyright notice and this permission notice shall be included in all\n* copies or substantial portions of the Software.\n*\n* THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\n* IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\n* AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\n* LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\n* SOFTWARE.\n*/\n\nvec4 textureCatmullRom(sampler2D tex, vec2 uv) {\n    vec2 texSize = vec2(textureSize(tex, 0));\n    \n\n    \n\n    vec2 samplePos = uv * texSize;\n    vec2 texPos1 = floor(samplePos - 0.5) + 0.5;\n    \n\n    \n\n    vec2 f = samplePos - texPos1;\n    \n\n    \n\n    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));\n    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);\n    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));\n    vec2 w3 = f * f * (-0.5 + 0.5 * f);\n    \n\n    \n\n    vec2 w12 = w1 + w2;\n    vec2 offset12 = w2 / (w1 + w2);\n    \n\n    \n    vec2 texPos0 = texPos1 - 1.0;\n    vec2 texPos3 = texPos1 + 2.0;\n    vec2 texPos12 = texPos1 + offset12;\n    texPos0 /= texSize;\n    texPos3 /= texSize;\n    texPos12 /= texSize;\n    vec4 result = vec4(0.0);\n    result += texture(tex, vec2(texPos0.x, texPos0.y)) * w0.x * w0.y;\n    result += texture(tex, vec2(texPos12.x, texPos0.y)) * w12.x * w0.y;\n    result += texture(tex, vec2(texPos3.x, texPos0.y)) * w3.x * w0.y;\n    result += texture(tex, vec2(texPos0.x, texPos12.y)) * w0.x * w12.y;\n    result += texture(tex, vec2(texPos12.x, texPos12.y)) * w12.x * w12.y;\n    result += texture(tex, vec2(texPos3.x, texPos12.y)) * w3.x * w12.y;\n    result += texture(tex, vec2(texPos0.x, texPos3.y)) * w0.x * w3.y;\n    result += texture(tex, vec2(texPos12.x, texPos3.y)) * w12.x * w3.y;\n    result += texture(tex, vec2(texPos3.x, texPos3.y)) * w3.x * w3.y;\n    return result;\n}\nvec4 textureCatmullRom(sampler2DArray tex, vec3 uv) {\n    vec2 texSize = vec2(textureSize(tex, 0));\n    vec2 samplePos = uv.xy * texSize;\n    vec2 texPos1 = floor(samplePos - 0.5) + 0.5;\n    vec2 f = samplePos - texPos1;\n    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));\n    vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);\n    vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));\n    vec2 w3 = f * f * (-0.5 + 0.5 * f);\n    vec2 w12 = w1 + w2;\n    vec2 offset12 = w2 / (w1 + w2);\n    vec2 texPos0 = texPos1 - 1.0;\n    vec2 texPos3 = texPos1 + 2.0;\n    vec2 texPos12 = texPos1 + offset12;\n    texPos0 /= texSize;\n    texPos3 /= texSize;\n    texPos12 /= texSize;\n    vec4 result = vec4(0.0);\n    result += texture(tex, vec3(texPos0.x, texPos0.y, uv.z)) * w0.x * w0.y;\n    result += texture(tex, vec3(texPos12.x, texPos0.y, uv.z)) * w12.x * w0.y;\n    result += texture(tex, vec3(texPos3.x, texPos0.y, uv.z)) * w3.x * w0.y;\n    result += texture(tex, vec3(texPos0.x, texPos12.y, uv.z)) * w0.x * w12.y;\n    result += texture(tex, vec3(texPos12.x, texPos12.y, uv.z)) * w12.x * w12.y;\n    result += texture(tex, vec3(texPos3.x, texPos12.y, uv.z)) * w3.x * w12.y;\n    result += texture(tex, vec3(texPos0.x, texPos3.y, uv.z)) * w0.x * w3.y;\n    result += texture(tex, vec3(texPos12.x, texPos3.y, uv.z)) * w12.x * w3.y;\n    result += texture(tex, vec3(texPos3.x, texPos3.y, uv.z)) * w3.x * w3.y;\n    return result;\n}\n#ifdef VARIANCE_9_SAMPLES\n    #define VARIANCE_OFFSET_COUNT (8)\n    const ivec2 varianceOffsets[8] = ivec2[8](\n    ivec2(-1, -1), ivec2(-1, 1), ivec2(1, -1), ivec2(1, 1), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1), ivec2(-1, 0)\n    );\n#else // VARIANCE_9_SAMPLES\n    #define VARIANCE_OFFSET_COUNT (4)\n    const ivec2 varianceOffsets[4] = ivec2[4](ivec2(1, 0), ivec2(0, -1), ivec2(0, 1), ivec2(-1, 0));\n#endif // VARIANCE_9_SAMPLES\n\nvec4 clipAABB(const vec4 current, const vec4 history, const vec4 minColor, const vec4 maxColor) {\n\n    vec4 pClip = 0.5 * (maxColor + minColor);\n    vec4 eClip = 0.5 * (maxColor - minColor) + 1e-7;\n    vec4 vClip = history - pClip;\n    vec4 aUnit = abs(vClip / eClip);\n    float maUnit = max(max(aUnit.x, aUnit.y), max(aUnit.z, aUnit.w));\n    if (maUnit > 1.0) {\n        return pClip + vClip / maUnit;\n    }\n    return history;\n}\n#ifdef VARIANCE_SAMPLER_ARRAY\n    #define VARIANCE_SAMPLER sampler2DArray\n    #define VARIANCE_SAMPLER_COORD ivec3\n#else // VARIANCE_SAMPLER_ARRAY\n    #define VARIANCE_SAMPLER sampler2D\n    #define VARIANCE_SAMPLER_COORD ivec2\n#endif // VARIANCE_SAMPLER_ARRAY\n\nvec4 varianceClipping(\nconst VARIANCE_SAMPLER inputBuffer, const VARIANCE_SAMPLER_COORD coord, const vec4 current, const vec4 history, const float gamma\n) {\n    vec4 moment1 = current;\n    vec4 moment2 = current * current;\n    vec4 neighbor;\n    #if 0 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[0]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 0 < VARIANCE_OFFSET_COUNT\n    \n    #if 1 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[1]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 1 < VARIANCE_OFFSET_COUNT\n    \n    #if 2 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[2]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 2 < VARIANCE_OFFSET_COUNT\n    \n    #if 3 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[3]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 3 < VARIANCE_OFFSET_COUNT\n    \n    #if 4 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[4]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 4 < VARIANCE_OFFSET_COUNT\n    \n    #if 5 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[5]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 5 < VARIANCE_OFFSET_COUNT\n    \n    #if 6 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[6]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 6 < VARIANCE_OFFSET_COUNT\n    \n    #if 7 < VARIANCE_OFFSET_COUNT\n        neighbor = texelFetchOffset(inputBuffer, coord, 0, varianceOffsets[7]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 7 < VARIANCE_OFFSET_COUNT\n    \n    \n    const float N = float(VARIANCE_OFFSET_COUNT + 1);\n    vec4 mean = moment1 / N;\n    vec4 varianceGamma = sqrt(max(moment2 / N - mean * mean, 0.0)) * gamma;\n    vec4 minColor = mean - varianceGamma;\n    vec4 maxColor = mean + varianceGamma;\n    return clipAABB(clamp(mean, minColor, maxColor), history, minColor, maxColor);\n}\nvec4 varianceClipping(\nconst VARIANCE_SAMPLER inputBuffer, const VARIANCE_SAMPLER_COORD coord, const vec4 current, const vec4 history\n) {\n    return varianceClipping(inputBuffer, coord, current, history, 1.0);\n}\nvec4 varianceClipping(\nconst sampler2D inputBuffer, const vec2 coord, const vec4 current, const vec4 history, const float gamma\n) {\n    vec4 moment1 = current;\n    vec4 moment2 = current * current;\n    vec4 neighbor;\n    #if 0 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[0]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 0 < VARIANCE_OFFSET_COUNT\n    \n    #if 1 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[1]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 1 < VARIANCE_OFFSET_COUNT\n    \n    #if 2 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[2]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 2 < VARIANCE_OFFSET_COUNT\n    \n    #if 3 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[3]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 3 < VARIANCE_OFFSET_COUNT\n    \n    #if 4 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[4]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 4 < VARIANCE_OFFSET_COUNT\n    \n    #if 5 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[5]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 5 < VARIANCE_OFFSET_COUNT\n    \n    #if 6 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[6]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 6 < VARIANCE_OFFSET_COUNT\n    \n    #if 7 < VARIANCE_OFFSET_COUNT\n        neighbor = textureOffset(inputBuffer, coord, varianceOffsets[7]);\n        moment1 += neighbor;\n        moment2 += neighbor * neighbor;\n    #endif // 7 < VARIANCE_OFFSET_COUNT\n    \n    \n    const float N = float(VARIANCE_OFFSET_COUNT + 1);\n    vec4 mean = moment1 / N;\n    vec4 varianceGamma = sqrt(max(moment2 / N - mean * mean, 0.0)) * gamma;\n    vec4 minColor = mean - varianceGamma;\n    vec4 maxColor = mean + varianceGamma;\n    return clipAABB(clamp(mean, minColor, maxColor), history, minColor, maxColor);\n}\nvec4 varianceClipping(\nconst sampler2D inputBuffer, const vec2 coord, const vec4 current, const vec4 history\n) {\n    return varianceClipping(inputBuffer, coord, current, history, 1.0);\n}\nuniform sampler2D colorBuffer;\nuniform sampler2D depthVelocityBuffer;\nuniform sampler2D colorHistoryBuffer;\n#ifdef SHADOW_LENGTH\n    uniform sampler2D shadowLengthBuffer;\n    uniform sampler2D shadowLengthHistoryBuffer;\n#endif // SHADOW_LENGTH\n\nuniform vec2 texelSize;\nuniform int frame;\nuniform float varianceGamma;\nuniform float temporalAlpha;\nuniform float currentFrameAlpha;\nuniform float spatialFilterStrength;\nuniform bool historyValid;\nuniform bool cameraMoving;\nuniform int historyFrames;\nuniform sampler2D depthHistoryBuffer;\nuniform sampler2D sceneDepthBuffer;\nuniform vec2 targetUvScale;\nuniform vec2 jitterOffset;\nin vec2 vUv;\nlayout(location = 0) out vec4 outputColor;\nlayout(location = 2) out float outputCloudDepth;\n#ifdef SHADOW_LENGTH\n    layout(location = 1) out float outputShadowLength;\n#endif // SHADOW_LENGTH\n\nconst ivec2 neighborOffsets[9] = ivec2[9](\nivec2(-1, -1), ivec2(-1, 0), ivec2(-1, 1), ivec2(0, -1), ivec2(0, 0), ivec2(0, 1), ivec2(1, -1), ivec2(1, 0), ivec2(1, 1)\n);\nconst ivec4[4] bayerIndices = ivec4[4](\nivec4(0, 12, 3, 15), ivec4(8, 4, 11, 7), ivec4(2, 14, 1, 13), ivec4(10, 6, 9, 5)\n);\nvec2 getUnjitteredUv(ivec2 coord) {\n    return (vec2(coord) + 0.5 - jitterOffset) * texelSize / targetUvScale;\n}\nvec4 getClosestFragment(const vec2 uv) {\n    ivec2 size = textureSize(depthVelocityBuffer, 0);\n    ivec2 coord = ivec2(uv * vec2(size));\n    vec4 result = vec4(0.0);\n    for (int i = 0; i < 9; ++i) {\n        ivec2 sampleCoord = clamp(coord + neighborOffsets[i], ivec2(0), size - 1);\n        vec4 neighbor = texelFetch(depthVelocityBuffer, sampleCoord, 0);\n        if (neighbor.r > 0.0 && neighbor.r < 1e7 &&\n            (result.r <= 0.0 || neighbor.r < result.r)) {\n            result = neighbor;\n        }\n    }\n    return result;\n}\nvec4 getClosestFragment(const ivec2 coord) {\n    return getClosestFragment((vec2(coord) + 0.5) / vec2(textureSize(depthVelocityBuffer, 0)));\n}\nvec4 reconstructCloud(const vec2 uv, out float centerDepth) {\n    ivec2 size = textureSize(colorBuffer, 0);\n    ivec2 coord = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);\n    vec4 center = texelFetch(colorBuffer, coord, 0);\n    centerDepth = texelFetch(depthVelocityBuffer, coord, 0).r;\n    if (!(centerDepth > 0.0 && centerDepth < 1e7)) return texture(colorBuffer, uv);\n    vec4 current = texture(colorBuffer, uv);\n    if (spatialFilterStrength <= 0.0 || center.a < 0.01) return current;\n    float distanceWeight = smoothstep(5000.0, 25000.0, centerDepth);\n    vec4 sum = current * 2.0;\n    float weightSum = 2.0;\n    for (int i = 0; i < 9; ++i) {\n        ivec2 offset = neighborOffsets[i];\n        if (all(equal(offset, ivec2(0)))) continue;\n        bool diagonal = offset.x != 0 && offset.y != 0;\n        if (diagonal && distanceWeight <= 0.0) continue;\n        ivec2 sampleCoord = clamp(coord + offset, ivec2(0), size - 1);\n        float depth = texelFetch(depthVelocityBuffer, sampleCoord, 0).r;\n        if (!(depth > 0.0 && depth < 1e7)) continue;\n        vec4 neighbor = texelFetch(colorBuffer, sampleCoord, 0);\n        float depthDelta = abs(depth - centerDepth) / max(centerDepth, 1.0);\n        float alphaDelta = abs(neighbor.a - center.a);\n        float weight = (1.0 - smoothstep(0.02, 0.1, depthDelta)) *\n            (1.0 - smoothstep(0.05, 0.2, alphaDelta));\n        weight *= diagonal ? 0.5 * distanceWeight : 1.0;\n        sum += neighbor * weight;\n        weightSum += weight;\n    }\n    float strength = mix(spatialFilterStrength, max(spatialFilterStrength, 0.9), distanceWeight) *\n        smoothstep(0.01, 0.1, center.a);\n    return mix(current, sum / weightSum, strength);\n}\n\nfloat terrainDistance(vec2 uv) {\n    float depth = texture(sceneDepthBuffer, uv).r;\n    if (!betterSkyHasDepth(depth)) return 1e10;\n    vec4 eye = betterSkyEyePosition(uv, depth);\n    return length(eye.xyz / eye.w);\n}\nfloat getHistoryCloudDepth(vec2 uv) {\n    ivec2 size = textureSize(depthHistoryBuffer, 0);\n    ivec2 coord = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);\n    return texelFetch(depthHistoryBuffer, coord, 0).r;\n}\nbool validCloudDepth(float depth) {\n    return depth > 0.0 && depth < 1e7;\n}\nfloat blendCloudDepth(float currentDepth, float historyDepth, vec4 current, vec4 history, float alpha) {\n\n    float currentWeight = validCloudDepth(currentDepth) ? current.a * alpha : 0.0;\n    float historyWeight = validCloudDepth(historyDepth) ? history.a * (1.0 - alpha) : 0.0;\n    float total = currentWeight + historyWeight;\n    float currentDistance = currentWeight > 0.0 ? currentDepth * currentWeight : 0.0;\n    float historyDistance = historyWeight > 0.0 ? historyDepth * historyWeight : 0.0;\n    return total > 1e-5 ? (currentDistance + historyDistance) / total : 0.0;\n}\nbool resolveTerrainBoundary(vec2 uv, inout vec4 color, inout float cloudDepth, out float targetDepth) {\n    ivec2 size = textureSize(colorBuffer, 0);\n    ivec2 center = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);\n    targetDepth = terrainDistance(vUv);\n    vec4 sum = vec4(0.0);\n    float total = 0.0;\n    float nearestCloud = 1e10;\n    bool boundary = false;\n    for (int i = 0; i < 9; ++i) {\n        ivec2 coord = clamp(center + neighborOffsets[i], ivec2(0), size - 1);\n        vec2 sampleUv = (vec2(coord) + 0.5) / vec2(size) * targetUvScale + jitterOffset * texelSize;\n        float sampleDepth = terrainDistance(sampleUv);\n        float depth = texelFetch(depthVelocityBuffer, coord, 0).r;\n        bool foregroundCloud = depth > 0.0 && depth < 1e7 && depth < min(sampleDepth, targetDepth);\n        bool differentSurface = (sampleDepth > 1e9) != (targetDepth > 1e9);\n        float delta = abs(sampleDepth - targetDepth) / max(targetDepth, 1.0);\n        bool occluded = depth > targetDepth + max(20.0, targetDepth * 0.002);\n        boundary = boundary || (!foregroundCloud && (differentSurface || occluded));\n        float weight = foregroundCloud ? 1.0 : (1.0 - smoothstep(0.02, 0.05, delta));\n        vec2 offset = (sampleUv - vUv) / (texelSize * 4.0);\n        weight *= exp(-dot(offset, offset) * 2.0);\n        if (occluded) weight = 0.0;\n        sum += texelFetch(colorBuffer, coord, 0) * weight;\n        total += weight;\n        if (weight > 0.01 && depth > 0.0) nearestCloud = min(nearestCloud, depth);\n    }\n    if (boundary) {\n        color = total > 1e-5 ? sum / total : vec4(0.0);\n        cloudDepth = nearestCloud;\n    }\n    return boundary;\n}\nvoid temporalUpscale(\nconst ivec2 coord, const bool currentFrame, out vec4 outputColor, out float outputShadowLength\n) {\n    vec2 unjitteredUv = getUnjitteredUv(coord);\n    float centerDepth;\n    vec4 currentColor = reconstructCloud(unjitteredUv, centerDepth);\n    float targetDepth;\n    bool terrainBoundary = resolveTerrainBoundary(unjitteredUv, currentColor, centerDepth, targetDepth);\n    outputColor = currentColor;\n    outputCloudDepth = validCloudDepth(centerDepth) && currentColor.a > 1e-5 ? centerDepth : 0.0;\n    #ifdef SHADOW_LENGTH\n        vec4 currentShadowLength = vec4(texture(shadowLengthBuffer, unjitteredUv).rgb, 1.0);\n        outputShadowLength = currentShadowLength.r;\n    #endif // SHADOW_LENGTH\n    if (!historyValid) return;\n    ivec2 lowSize = textureSize(depthVelocityBuffer, 0);\n    ivec2 lowCoord = clamp(ivec2(unjitteredUv * vec2(lowSize)), ivec2(0), lowSize - 1);\n    vec4 depthVelocity = texelFetch(depthVelocityBuffer, lowCoord, 0);\n    float visibleDepthLimit = targetDepth - max(20.0, targetDepth * 0.002);\n\n    if (!(centerDepth > 0.0 && centerDepth < 1e7) || !(depthVelocity.r > 0.0 && depthVelocity.r < 1e7)) {\n        if (!cameraMoving) {\n            float historyDepth = getHistoryCloudDepth(vUv);\n            bool visibleHistory = historyDepth > 0.0 && historyDepth < min(1e7, visibleDepthLimit);\n\n            if (validCloudDepth(historyDepth) && !visibleHistory) return;\n            if (!terrainBoundary || visibleHistory) {\n                vec4 history = texture(colorHistoryBuffer, vUv);\n                if (any(isnan(history)) || any(isinf(history))) return;\n\n                if (terrainBoundary && visibleHistory && currentColor.a <= 1e-5) {\n                    outputColor = history;\n                    outputCloudDepth = history.a > 1e-5 ? historyDepth : 0.0;\n                    return;\n                }\n                float distanceWeight = visibleHistory ? smoothstep(20000.0, 60000.0, historyDepth) : 0.0;\n                float distantAlpha = (currentFrame ? currentFrameAlpha : temporalAlpha) * 0.35;\n                float alpha = mix(max(temporalAlpha, 0.08), distantAlpha, distanceWeight);\n                alpha = max(alpha, 1.0 / float(historyFrames + 1));\n                outputColor = mix(history, currentColor, alpha);\n                outputCloudDepth = blendCloudDepth(centerDepth, historyDepth, currentColor, history, alpha);\n            }\n        }\n        return;\n    }\n    \n\n    vec2 velocity = depthVelocity.gb * texelSize;\n    vec2 prevUv = vUv - velocity;\n    if (any(isnan(prevUv)) || any(isinf(prevUv)) ||\n        any(lessThan(prevUv, texelSize * 0.5)) ||\n        any(greaterThan(prevUv, vec2(1.0) - texelSize * 0.5))) return;\n    vec4 historyColor = texture(colorHistoryBuffer, prevUv);\n    if (any(isnan(historyColor)) || any(isinf(historyColor))) return;\n    float historyDepth = getHistoryCloudDepth(prevUv);\n    bool visibleHistory = historyDepth > 0.0 && historyDepth < min(1e7, visibleDepthLimit);\n    if (!cameraMoving && !visibleHistory && (terrainBoundary || validCloudDepth(historyDepth))) return;\n    vec4 clippedColor = varianceClipping(colorBuffer, unjitteredUv, currentColor, historyColor, varianceGamma);\n\n    float stationaryHistoryWeight = cameraMoving || (terrainBoundary && !visibleHistory) ? 0.0 : smoothstep(20000.0, 60000.0, centerDepth);\n\n    if (!cameraMoving && terrainBoundary && visibleHistory) stationaryHistoryWeight = 1.0;\n    clippedColor = mix(clippedColor, historyColor, stationaryHistoryWeight);\n    float alpha = currentFrame ? currentFrameAlpha : temporalAlpha;\n\n    alpha *= mix(1.0, 0.35, smoothstep(5000.0, 25000.0, centerDepth));\n\n    if (terrainBoundary) alpha = max(alpha, cameraMoving ? 0.4 : temporalAlpha);\n    alpha = max(alpha, 1.0 / float(historyFrames + 1));\n\n    float motionRejection = smoothstep(0.5, 8.0, length(depthVelocity.gb));\n    float depthDifference = abs(historyDepth - depthVelocity.a) / max(depthVelocity.a, 100.0);\n    float depthRejection = smoothstep(0.04, 0.15, depthDifference);\n    float opacityRejection = smoothstep(0.05, 0.25, abs(historyColor.a - currentColor.a));\n    alpha = max(alpha, depthRejection * opacityRejection * motionRejection);\n\n    alpha = max(alpha, 0.12 * motionRejection);\n    if (currentColor.a < 0.01) alpha = max(alpha, motionRejection);\n    outputColor = mix(clippedColor, currentColor, alpha);\n\n    if (!cameraMoving) outputCloudDepth = blendCloudDepth(centerDepth, historyDepth, currentColor, clippedColor, alpha);\n    #ifdef DEBUG_SHOW_VELOCITY\n        outputColor.rgb = outputColor.rgb + vec3(abs(velocity), 0.0);\n    #endif // DEBUG_SHOW_VELOCITY\n    \n    #ifdef SHADOW_LENGTH\n        vec4 historyShadowLength = vec4(texture(shadowLengthHistoryBuffer, prevUv).r, 0.0, 0.0, 1.0);\n        vec4 clippedShadowLength = varianceClipping(\n        shadowLengthBuffer, unjitteredUv, currentShadowLength, historyShadowLength, varianceGamma\n        );\n        outputShadowLength = mix(clippedShadowLength.r, currentShadowLength.r, max(alpha, 0.25));\n    #endif // SHADOW_LENGTH\n}\nvoid temporalAntialiasing(const ivec2 coord, out vec4 outputColor, out float outputShadowLength) {\n    vec4 currentColor = texelFetch(colorBuffer, coord, 0);\n    float currentDepth = texelFetch(depthVelocityBuffer, coord, 0).r;\n    outputCloudDepth = validCloudDepth(currentDepth) && currentColor.a > 1e-5 ? currentDepth : 0.0;\n    #ifdef SHADOW_LENGTH\n        vec4 currentShadowLength = vec4(texelFetch(shadowLengthBuffer, coord, 0).rgb, 1.0);\n    #endif // SHADOW_LENGTH\n    \n    vec4 depthVelocity = getClosestFragment(coord);\n    vec2 velocity = depthVelocity.gb * texelSize;\n    vec2 prevUv = vUv - velocity;\n    if (prevUv.x < 0.0 || prevUv.x > 1.0 || prevUv.y < 0.0 || prevUv.y > 1.0) {\n        outputColor = currentColor;\n        #ifdef SHADOW_LENGTH\n            outputShadowLength = currentShadowLength.r;\n        #endif // SHADOW_LENGTH\n        return; // Rejection\n    }\n    vec4 historyColor = texture(colorHistoryBuffer, prevUv);\n    vec4 clippedColor = varianceClipping(colorBuffer, coord, currentColor, historyColor);\n    outputColor = mix(clippedColor, currentColor, temporalAlpha);\n    #ifdef DEBUG_SHOW_VELOCITY\n        outputColor.rgb = outputColor.rgb + vec3(abs(velocity), 0.0);\n    #endif // DEBUG_SHOW_VELOCITY\n    \n    #ifdef SHADOW_LENGTH\n        vec4 historyShadowLength = vec4(texture(shadowLengthHistoryBuffer, prevUv).r, 0.0, 0.0, 1.0);\n        vec4 clippedShadowLength = varianceClipping(\n        shadowLengthBuffer, coord, currentShadowLength, historyShadowLength\n        );\n        outputShadowLength = mix(clippedShadowLength.r, currentShadowLength.r, temporalAlpha);\n    #endif // SHADOW_LENGTH\n}\nvoid main() {\n    ivec2 coord = ivec2(gl_FragCoord.xy);\n    outputCloudDepth = 0.0;\n    #if !defined(SHADOW_LENGTH)\n        float outputShadowLength;\n    #endif // !defined(SHADOW_LENGTH)\n    \n    #ifdef TEMPORAL_UPSCALE\n        int bayerValue = bayerIndices[coord.x % 4][coord.y % 4];\n        bool currentFrame = bayerValue == frame % 16;\n        temporalUpscale(coord, currentFrame, outputColor, outputShadowLength);\n    #else // TEMPORAL_UPSCALE\n        temporalAntialiasing(coord, outputColor, outputShadowLength);\n    #endif // TEMPORAL_UPSCALE\n    \n    #if defined(SHADOW_LENGTH) && defined(DEBUG_SHOW_SHADOW_LENGTH)\n        outputColor = vec4(turbo(outputShadowLength * 0.05), 1.0);\n    #endif // defined(SHADOW_LENGTH) && defined(DEBUG_SHOW_SHADOW_LENGTH)\n}\n', vn = 1 / 1e3;
Object.freeze({});
var yn = pn, bn = mn, xn = hn.replace("/*__CLOUD_LAYER_DENSITY__*/", bn), Sn = gn, Cn = _n;
new B(), new z();
var wn = [
  "x",
  "y",
  "z",
  "w"
], Tn = Array.from({ length: 8 }, () => ({
  value: 0,
  flag: 0
})), En = Array.from({ length: 3 }, () => ({
  min: 0,
  max: 0
})), Dn = class {
  constructor(e3, t2 = {}) {
    this._destroyed = false, this.id = pe(), this._show = t2.show ?? true, this._scene = e3, this.pipeline = t2.pipeline, this._showTAA = false, this.minHeight = 750, this.maxHeight = 8e3, this.albedo = new B(), this.altitudes = new V(750, 1e3, 7500, 0), this.heights = new V(650, 1200, 500, 0), this.minLayerHeights = new V(750, 1e3, 7500, 0), this.maxLayerHeights = new V(1400, 2200, 8e3, 0), this.minIntervalHeights = new B(0, 2200, 0), this.maxIntervalHeights = new B(750, 7500, 0), this.densityScales = new V(0.2, 0.2, 3e-3, 0.2), this.shapeAmounts = new V(1, 1, 0.4, 1), this.shapeDetailAmounts = new V(0.35, 0.35, 0, 1), this.weatherExponents = new V(1, 1, 1, 1), this.shapeAlteringBiases = new V(0.35, 0.35, 0.35, 0.35), this.coverageFilterWidths = new V(0.6, 0.6, 0.5, 0.6), this.shadowTopHeight = 2200, this.shadowBottomHeight = 750, this.shadowLayerMask = new V(1, 1, 0, 0), this.expTerms = new V(0, 0, 0, 0), this.exponents = new V(0, 0, 0, 0), this.linearTerms = new V(0.75, 0.75, 0.75, 0.75), this.constantTerms = new V(0.25, 0.25, 0.25, 0.25), this.temporalUpscale = true, this.inverseProjectionMatrix = new H(), this.reprojectionMatrix = new H(), this.temporalJitter = new z(), this.mipLevelScale = 1, this.shapeTexelsPerMeterPerPixel = 0, this.layerTypes = new V(0, 0, 0, 0), this.lodRange = new z(2e5, 5e5), this.targetUvScale = new z(1, 1), this.previousProjectionMatrix = new H(), this.previousViewMatrix = new H(), this._varianceGamma = 1.5, this._jitterOffset = new z(), this._temporalAlpha = 0.12, this._currentFrameAlpha = 0.35, this._motionAlpha = 0.9, this._activeTemporalAlpha = this._temporalAlpha, this._activeCurrentFrameAlpha = this._currentFrameAlpha, this._spatialFilterStrength = 0.35, this._historyValid = false, this._historyFrames = 0, this._previousCameraPosition = new B(), this._previousCameraDirection = new B(), this._previousCameraUp = new B(), this._previousSunDirection = new B(), this._previousFrustumProjection = new H(), this._historyTextures = [], this._texelSize = new z(), this.inverseShadowMatrices = Array.from({ length: 4 }, () => new H()), this.reprojectionMatrices = Array.from({ length: 4 }, () => new H()), this.maxIterationCount = q.clouds.maxIterationCount, this.minStepSize = q.clouds.minStepSize, this.maxStepSize = q.clouds.maxStepSize, this.minDensity = q.clouds.minDensity, this.minExtinction = q.clouds.minExtinction, this.minTransmittance = q.clouds.minTransmittance, this.opticalDepthTailScale = 2, this.shadowCascadeCount = q.shadow.cascadeCount, this.shadowMapSize = q.shadow.mapSize, this.hazeDensityScale = 0, this.hazeCloudAttached = false, this.hazeGroundDensityScale = 1, this.hazeViewDistance = 2e4, this.hazeVolumeLength = 3e3, this.hazeDirectLightScale = 1, this.hazeSunColor = new B(1, 1, 1), this.hazeExponent = 1e-3, this.hazeAnisotropy = 0.6, this.hazeSampleCount = 24, this.hazeShadowSampleCount = 2, this.hazeScatteringCoefficient = 0.9, this.hazeAbsorptionCoefficient = 0.5, this.skyIrradianceScale = 1, this.groundIrradianceScale = 1, this.powderScale = 0.8, this.powderExponent = 150, this.maxRayDistance = q.clouds.maxRayDistance, this.perspectiveStepScale = q.clouds.perspectiveStepScale, this.maxIterationCountToSun = q.clouds.maxIterationCountToSun, this.maxIterationCountToGround = q.clouds.maxIterationCountToGround, this.minSecondaryStepSize = q.clouds.minSecondaryStepSize, this.secondaryStepScale = q.clouds.secondaryStepScale, this.shadowTexelSize = new z(), this.shadowIntervals = Array.from({ length: 4 }, () => new z()), this.shadowMatrices = Array.from({ length: 4 }, () => new H()), this.shadowFar = 1e5, this.maxShadowFilterRadius = 6, this.maxShadowLengthIterationCount = q.clouds.maxShadowLengthIterationCount, this.minShadowLengthStepSize = q.clouds.minShadowLengthStepSize, this.maxShadowLengthRayDistance = q.clouds.maxShadowLengthRayDistance, this._cloudsUniform = {
      betterSkyLinearDepth: () => this.pipeline.sceneDepth?.linear ?? false,
      shadowBuffer: () => this.shadowBuffer,
      shadowTexelSize: () => this.shadowTexelSize.set(1 / this.shadowMapSize.x, 1 / this.shadowMapSize.y),
      shadowIntervals: () => this.shadowIntervals,
      shadowMatrices: () => this.shadowMatrices,
      shadowFar: () => this.shadowFar,
      maxShadowFilterRadius: () => this.maxShadowFilterRadius,
      maxShadowLengthIterationCount: () => this.maxShadowLengthIterationCount,
      minShadowLengthStepSize: () => this.minShadowLengthStepSize,
      maxShadowLengthRayDistance: () => this.maxShadowLengthRayDistance,
      maxIterationCountToSun: () => this.maxIterationCountToSun,
      maxIterationCountToGround: () => this.maxIterationCountToGround,
      minSecondaryStepSize: () => this.minSecondaryStepSize,
      secondaryStepScale: () => this.secondaryStepScale,
      albedo: () => this.albedo,
      hazeDensityScale: () => this.pipeline.volumetricLightOptions?.mode === "volumetric" || this.pipeline.volumetricLightOptions?.mode === "off" ? 0 : this.hazeDensityScale,
      hazeCloudAttached: () => this.hazeCloudAttached,
      hazeGroundDensityScale: () => this.hazeGroundDensityScale,
      hazeViewDistance: () => this.hazeViewDistance,
      hazeVolumeLength: () => this.hazeVolumeLength,
      hazeDirectLightScale: () => this.hazeDirectLightScale,
      hazeSunColor: () => this.hazeSunColor,
      hazeExponent: () => this.hazeExponent,
      hazeAnisotropy: () => this.hazeAnisotropy,
      hazeSampleCount: () => this.hazeSampleCount,
      hazeShadowSampleCount: () => this.hazeShadowSampleCount,
      hazeScatteringCoefficient: () => this.hazeScatteringCoefficient,
      hazeAbsorptionCoefficient: () => this.hazeAbsorptionCoefficient,
      reprojectionMatrix: () => this.reprojectionMatrix,
      previousCameraPosition: () => this._previousCameraPosition,
      inverseProjectionMatrix: () => this.inverseProjectionMatrix,
      skyIrradianceScale: () => this.skyIrradianceScale,
      groundIrradianceScale: () => this.groundIrradianceScale,
      powderScale: () => this.powderScale,
      powderExponent: () => this.powderExponent,
      maxRayDistance: () => this.maxRayDistance,
      perspectiveStepScale: () => this.perspectiveStepScale,
      scatteringCoefficient: () => this.pipeline.scatteringCoefficient,
      absorptionCoefficient: () => this.pipeline.absorptionCoefficient,
      coverage: () => this.pipeline.effectiveCloudCoverage,
      localWeatherTexture: () => this.pipeline.localWeatherTexture,
      localWeatherRepeat: () => this.pipeline.localWeatherRepeat,
      localWeatherOffset: () => this.pipeline.localWeatherOffset,
      shapeTexture: () => this.pipeline.shapeTexture,
      shapeRepeat: () => this.pipeline.shapeRepeat,
      shapeOffset: () => this.pipeline.shapeOffset,
      shapeDetailTexture: () => this.pipeline.shapeDetailTexture,
      shapeDetailRepeat: () => this.pipeline.shapeDetailRepeat,
      shapeDetailOffset: () => this.pipeline.shapeDetailOffset,
      cloudLayerTypes: () => this.layerTypes,
      cloudLodRange: () => this.lodRange,
      turbulenceTexture: () => this.pipeline.turbulenceTexture,
      turbulenceRepeat: () => this.pipeline.turbulenceRepeat,
      turbulenceDisplacement: () => this.pipeline.turbulenceDisplacement,
      minLayerHeights: () => this.minLayerHeights,
      maxLayerHeights: () => this.maxLayerHeights,
      minIntervalHeights: () => this.minIntervalHeights,
      maxIntervalHeights: () => this.maxIntervalHeights,
      densityScales: () => this.densityScales,
      shapeAmounts: () => this.shapeAmounts,
      shapeDetailAmounts: () => this.shapeDetailAmounts,
      weatherExponents: () => this.weatherExponents,
      shapeAlteringBiases: () => this.shapeAlteringBiases,
      coverageFilterWidths: () => this.coverageFilterWidths,
      minHeight: () => this.minHeight,
      maxHeight: () => this.maxHeight,
      shadowTopHeight: () => this.shadowTopHeight,
      shadowBottomHeight: () => this.shadowBottomHeight,
      shadowLayerMask: () => this.shadowLayerMask,
      bottomRadius: () => this.pipeline.atmosphere.bottomRadius,
      topRadius: () => this.pipeline.atmosphere.topRadius,
      ellipsoidCenter: () => this.pipeline._ellipsoidCenter,
      ellipsoidMatrix: () => this.pipeline.ellipsoidMatrix,
      inverseEllipsoidMatrix: () => this.pipeline._inverseEllipsoidMatrix,
      altitudeCorrection: () => this.pipeline.shadowMaterialPass._altitudeCorrection,
      sunDirection: () => this._scene.context.uniformState.sunDirectionWC,
      "densityProfile.expTerms": () => this.expTerms,
      "densityProfile.exponents": () => this.exponents,
      "densityProfile.linearTerms": () => this.linearTerms,
      "densityProfile.constantTerms": () => this.constantTerms,
      inverseShadowMatrices: () => this.inverseShadowMatrices,
      reprojectionMatrices: () => this.reprojectionMatrices,
      resolution: () => this.pipeline._resolution,
      frame: () => this.pipeline._frame,
      stbnTexture: () => this.pipeline.stbnTexture,
      maxIterationCount: () => this.maxIterationCount,
      minStepSize: () => this.minStepSize,
      maxStepSize: () => this.maxStepSize,
      minDensity: () => this.minDensity,
      minExtinction: () => this.minExtinction,
      minTransmittance: () => this.minTransmittance,
      opticalDepthTailScale: () => this.opticalDepthTailScale,
      projectionMatrix: () => this._scene.context.uniformState.projection,
      viewMatrix: () => this._scene.context.uniformState.view,
      inverseViewMatrix: () => this._scene.context.uniformState.inverseView,
      cameraPosition: () => Le(this._scene),
      ellipsoidRadii: () => this.pipeline._ellipsoidRadii,
      u_solar_irradiance: () => this.pipeline.atmosphere.solarIrradiance,
      u_sun_angular_radius: () => this.pipeline.atmosphere.sunAngularRadius,
      u_bottom_radius: () => this.pipeline.atmosphere.bottomRadius * vn,
      u_top_radius: () => this.pipeline.atmosphere.topRadius * vn,
      u_rayleigh_scattering: () => this.pipeline.atmosphere.rayleighScattering,
      u_mie_scattering: () => this.pipeline.atmosphere.mieScattering,
      u_mie_phase_function_g: () => this.pipeline.atmosphere.miePhaseFunctionG,
      u_mu_s_min: () => this.pipeline.atmosphere.muSMin,
      u_irradiance_texture: () => this.pipeline._u_irradiance_texture,
      u_scattering_texture: () => this.pipeline._u_scattering_texture,
      u_single_mie_scattering_texture: () => this.pipeline._u_single_mie_scattering_texture,
      u_transmittance_texture: () => this.pipeline._u_transmittance_texture,
      depthBuffer: () => this.depthBuffer,
      cameraNear: () => this.pipeline.shadowMaterialPass.shadowNear,
      cameraHeight: () => this.pipeline.cameraHeight,
      temporalJitter: () => this.temporalJitter,
      targetUvScale: () => this.targetUvScale,
      mipLevelScale: () => this.mipLevelScale,
      shapeTexelsPerMeterPerPixel: () => this.shapeTexelsPerMeterPerPixel
    };
    try {
      this.init();
    } catch (e4) {
      try {
        this.destroy();
      } catch (t3) {
        throw AggregateError([e4, t3], "Pipeline initialization and cleanup failed");
      }
      throw e4;
    }
  }
  init(t2 = false) {
    if (this._destroyed) return;
    let n2 = !!this.pipeline._useLogDepth;
    if (this._useLogDepth !== n2) {
      for (let e3 of [this._cloudDrawComomand, this._cloudResolveDrawComomand]) e3?.shaderProgram?.destroy();
      this._cloudDrawComomand = void 0, this._cloudResolveDrawComomand = void 0, this._useLogDepth = n2, this.invalidateHistory();
    }
    let r2 = this._scene.context, i2 = "";
    if (r2.renderGBuffer && (r2.renderGBufferTexture && (i2 += "#define HAS_M3D_GUFFER_TEXTURE\n"), r2.renderGBufferTexture2 && (i2 += "#define HAS_M3D_GUFFER_TEXTURE2\n")), this._scene.context._gl, this._width !== this._scene.drawingBufferWidth || this._height !== this._scene.drawingBufferHeight) {
      this._releaseRenderTargets(), this.invalidateHistory(), this._width = this._scene.drawingBufferWidth, this._height = this._scene.drawingBufferHeight, this._defaultTexture = this._scene.defaultTexture, this._lowResWidth = Math.ceil(this._width / 4), this._lowResHeight = Math.ceil(this._height / 4), this._outputColor = new O({
        context: this._scene.context,
        width: this._lowResWidth,
        height: this._lowResHeight,
        pixelFormat: C.RGBA,
        pixelDatatype: S.HALF_FLOAT,
        flipY: false
      }), this._depthVelocityBuffer = new O({
        context: this._scene.context,
        width: this._lowResWidth,
        height: this._lowResHeight,
        pixelFormat: C.RGBA,
        pixelDatatype: S.FLOAT,
        flipY: false
      }), this._shadowLengthBuffer = new O({
        context: this._scene.context,
        width: this._lowResWidth,
        height: this._lowResHeight,
        pixelFormat: C.RED,
        pixelDatatype: S.HALF_FLOAT,
        flipY: false
      }), this._cloudResolveBuffer = new O({
        context: this._scene.context,
        width: this._width,
        height: this._height,
        pixelFormat: C.RGBA,
        pixelDatatype: S.HALF_FLOAT,
        flipY: false
      }), this._colorResolveHistoryBuffer = new O({
        context: this._scene.context,
        width: this._width,
        height: this._height,
        pixelFormat: C.RGBA,
        pixelDatatype: S.HALF_FLOAT,
        flipY: false
      });
      let e3 = new D({
        minificationFilter: k.NEAREST,
        magnificationFilter: ce.NEAREST
      });
      this._cloudResolveDepthBuffer = new O({
        context: r2,
        width: this._width,
        height: this._height,
        pixelFormat: C.RED,
        pixelDatatype: S.FLOAT,
        sampler: e3,
        flipY: false
      }), this._cloudResolveDepthHistoryBuffer = new O({
        context: r2,
        width: this._width,
        height: this._height,
        pixelFormat: C.RED,
        pixelDatatype: S.FLOAT,
        sampler: e3,
        flipY: false
      }), this._shadowResolveLengthBuffer = new O({
        context: this._scene.context,
        width: this._width,
        height: this._height,
        pixelFormat: C.RED,
        pixelDatatype: S.HALF_FLOAT,
        flipY: false
      }), this._shadowResolveLengthHistoryBuffer = new O({
        context: this._scene.context,
        width: this._width,
        height: this._height,
        pixelFormat: C.RED,
        pixelDatatype: S.HALF_FLOAT,
        flipY: false
      }), this.targetUvScale.set(this._lowResWidth * 4 / this._width, this._lowResHeight * 4 / this._height), this._texelSize.set(1 / this._width, 1 / this._height);
    }
    if (!this._cloudDrawComomand) {
      let e3 = new oe({
        defines: this._useLogDepth ? ["LOG_DEPTH"] : [],
        sources: [Je + xn]
      });
      this._passState ?? (this._passState = new x(this._scene.context)), this._cloudDrawComomand = this._scene.context.createViewportQuadCommand(e3, {
        uniformMap: this._cloudsUniform,
        primitiveType: E.TRIANGLES
      }, yn);
      let t3 = new oe({
        defines: this._useLogDepth ? ["LOG_DEPTH"] : [],
        sources: [Je + Cn]
      });
      this._passState2 ?? (this._passState2 = new x(this._scene.context)), this._cloudResolveDrawComomand = this._scene.context.createViewportQuadCommand(t3, {
        uniformMap: {
          betterSkyLinearDepth: () => this.pipeline.sceneDepth?.linear ?? false,
          frame: () => this.pipeline._frame,
          varianceGamma: () => this._varianceGamma,
          jitterOffset: () => this._jitterOffset,
          temporalAlpha: () => this._activeTemporalAlpha,
          currentFrameAlpha: () => this._activeCurrentFrameAlpha,
          spatialFilterStrength: () => this._spatialFilterStrength,
          historyValid: () => this._historyValid,
          cameraMoving: () => this._cameraMoving ?? false,
          historyFrames: () => this._historyFrames,
          depthHistoryBuffer: () => this._cloudResolveDepthHistoryBuffer,
          sceneDepthBuffer: () => this.depthBuffer,
          targetUvScale: () => this.targetUvScale,
          texelSize: () => this._texelSize,
          colorBuffer: () => this._outputColor,
          depthVelocityBuffer: () => this._depthVelocityBuffer,
          shadowLengthBuffer: () => this._shadowLengthBuffer,
          colorHistoryBuffer: () => this._colorResolveHistoryBuffer,
          shadowLengthHistoryBuffer: () => this._shadowResolveLengthHistoryBuffer
        },
        primitiveType: E.TRIANGLES
      }, Sn);
    }
    this._passState.framebuffer || (this._passState.viewport = new e(0, 0, this._lowResWidth, this._lowResHeight), this._passState.framebuffer = new m({
      context: r2,
      colorTextures: [
        this._outputColor,
        this._depthVelocityBuffer,
        this._shadowLengthBuffer
      ],
      destroyAttachments: false
    }), this._passState2.viewport = new e(0, 0, this._width, this._height), this._passState2.framebuffer = new m({
      context: this._scene.context,
      colorTextures: [
        this._cloudResolveBuffer,
        this._shadowResolveLengthBuffer,
        this._cloudResolveDepthBuffer
      ],
      destroyAttachments: false
    }));
  }
  invalidateHistory() {
    this._historyValid = false, this._historyFrames = 0, this.pipeline.shadowMaterialPass?.invalidateHistory(), this.pipeline.volumetricLightPass?.invalidateHistory();
  }
  _releaseRenderTargets() {
    for (let e3 of [this._passState, this._passState2]) e3 && e3.framebuffer && (e3.framebuffer.destroy(), e3.framebuffer = void 0);
    for (let e3 of [
      "_outputColor",
      "_depthVelocityBuffer",
      "_shadowLengthBuffer",
      "_cloudResolveBuffer",
      "_colorResolveHistoryBuffer",
      "_cloudResolveDepthBuffer",
      "_cloudResolveDepthHistoryBuffer",
      "_shadowResolveLengthBuffer",
      "_shadowResolveLengthHistoryBuffer"
    ]) this[e3] && (this[e3].destroy(), this[e3] = void 0);
  }
  execute(e3, t2, n2, r2) {
    let i2 = this._scene.context._gl;
    (this._useLogDepth !== !!this.pipeline._useLogDepth || this._width !== this._scene.drawingBufferWidth || this._height !== this._scene.drawingBufferHeight) && this.init(true);
    let a2 = Infinity, o2 = 0, s2 = Infinity, c2 = 0;
    for (let e4 = 0; e4 < 3; ++e4) {
      let t3 = wn[e4], n3 = this.altitudes[t3], r3 = this.heights[t3], i3 = this.shadowLayerMask[t3], l3 = n3 + r3;
      r3 > 0 && (n3 < a2 && (a2 = n3), i3 === 1 && n3 < s2 && (s2 = n3), l3 > o2 && (o2 = l3), i3 === 1 && l3 > c2 && (c2 = l3)), (this.minLayerHeights[t3] !== n3 || this.maxLayerHeights[t3] !== l3) && this.pipeline.shadowMaterialPass.invalidateHistory(), this.minLayerHeights[t3] = n3, this.maxLayerHeights[t3] = l3;
    }
    a2 === Infinity ? this.minHeight = 0 : (this.minHeight = a2, this.maxHeight = o2), s2 === Infinity ? this.shadowBottomHeight = 0 : (this.shadowBottomHeight = s2, this.shadowTopHeight = c2), this.packIntervalHeights();
    let l2 = this._scene.camera, u2 = l2.frustum.projectionMatrix, d2 = this._historyValid && (B.distance(l2.positionWC, this._previousCameraPosition) > 0.5 || B.dot(l2.directionWC, this._previousCameraDirection) < 0.99999999 || B.dot(l2.upWC, this._previousCameraUp) < 0.99999999);
    this._cameraMoving = d2, this._activeTemporalAlpha = d2 ? Math.max(this._temporalAlpha, this._motionAlpha) : this._temporalAlpha, this._activeCurrentFrameAlpha = d2 ? Math.max(this._currentFrameAlpha, this._motionAlpha) : this._currentFrameAlpha;
    let f2 = Math.max(1, Math.abs(u2[5]) * this._lowResHeight * 0.5);
    this.shapeTexelsPerMeterPerPixel = this.pipeline.shapeRepeat.x * this.pipeline.shapeTexture.width / f2;
    let p2 = e3.uniformState.sunDirectionWC;
    this._historyValid && (this._previousSceneMode !== this._scene.mode || !H.equalsEpsilon(u2, this._previousFrustumProjection, 1e-6) || B.distance(l2.positionWC, this._previousCameraPosition) > Math.max(1e3, Math.abs(this.pipeline.cameraHeight) * 0.5) || B.dot(l2.directionWC, this._previousCameraDirection) < 0.94 || B.dot(l2.upWC, this._previousCameraUp) < 0.94 || B.dot(p2, this._previousSunDirection) < 0.9998) && this.invalidateHistory();
    let m2 = [
      this.pipeline.localWeatherTexture,
      this.pipeline.shapeTexture,
      this.pipeline.shapeDetailTexture,
      this.pipeline.stbnTexture,
      this.pipeline._u_irradiance_texture,
      this.pipeline._u_scattering_texture,
      this.pipeline._u_transmittance_texture
    ];
    m2.some((e4, t3) => e4 !== this._historyTextures[t3]) && (this.invalidateHistory(), this._historyTextures = m2), this._historyValid || (B.clone(l2.positionWC, this._previousCameraPosition), H.clone(e3.uniformState.projection, this.previousProjectionMatrix), H.clone(e3.uniformState.view, this.previousViewMatrix));
    let h2 = this.previousProjectionMatrix ?? this._scene.context.uniformState.projection, g2 = this.previousViewMatrix ?? this._scene.context.uniformState.view;
    if (this.temporalUpscale) {
      let e4 = this.pipeline._frame % 16, t3 = this.pipeline._resolution, n3 = An[e4], r3 = (n3.x - 0.5) / t3.x * 4, i3 = (n3.y - 0.5) / t3.y * 4;
      this.temporalJitter.set(r3, i3), this.mipLevelScale = 0.25, this.inverseProjectionMatrix.copy(this._scene.context.uniformState.projection), this.inverseProjectionMatrix[8] += r3 * 2, this.inverseProjectionMatrix[9] += i3 * 2, H.inverse(this.inverseProjectionMatrix, this.inverseProjectionMatrix), this.reprojectionMatrix.copy(h2), this.reprojectionMatrix[8] += r3 * 2, this.reprojectionMatrix[9] += i3 * 2, H.multiply(this.reprojectionMatrix, g2, this.reprojectionMatrix);
      let a3 = (n3.x - 0.5) * 4, o3 = (n3.y - 0.5) * 4;
      this._jitterOffset.set(a3, o3);
    } else B.clone(B.ZERO, this.temporalJitter), this.mipLevelScale = 1, this.inverseProjectionMatrix.copy(this._scene.context.uniformState.projection), this.reprojectionMatrix.copy(h2), H.multiply(this.reprojectionMatrix, g2, this.reprojectionMatrix);
    let _2 = this.pipeline.scatteringCoefficient / (this.pipeline.absorptionCoefficient + this.pipeline.scatteringCoefficient);
    this.albedo.set(_2, _2, _2), this.depthBuffer = n2, this.shadowBuffer = this.pipeline.shadowMaterialPass._historyBuffer;
    let v2 = this.pipeline.shadowMaterialPass.shadowMaps;
    for (let e4 = 0; e4 < v2.cascadeCount; ++e4) {
      let t3 = v2.cascades[e4];
      this.shadowIntervals[e4].copy(t3.interval), this.shadowMatrices[e4].copy(t3.matrix.elements);
    }
    this.shadowFar = v2.far, this._passState.framebuffer && !this._passState.framebuffer.onDrawEvent && (this._passState.framebuffer.onDrawEvent = (e4) => {
      i2.clear(i2.COLOR_BUFFER_BIT | i2.STENCIL_BUFFER_BIT | i2.DEPTH_BUFFER_BIT);
    }), qe(this._passState.framebuffer), this._cloudDrawComomand && this._cloudDrawComomand.execute(this._scene.context, this._passState), this._passState2.framebuffer && !this._passState2.framebuffer.onBindEvent && (this._passState2.framebuffer.onBindEvent = (e4) => {
      i2.framebufferTexture2D(i2.FRAMEBUFFER, e4[0], this._cloudResolveBuffer._target, this._cloudResolveBuffer._texture, 0), i2.framebufferTexture2D(i2.FRAMEBUFFER, e4[1], this._shadowResolveLengthBuffer._target, this._shadowResolveLengthBuffer._texture, 0), i2.framebufferTexture2D(i2.FRAMEBUFFER, e4[2], this._cloudResolveDepthBuffer._target, this._cloudResolveDepthBuffer._texture, 0);
    }, this._passState2.framebuffer.onDrawEvent = (e4) => {
      i2.clear(i2.COLOR_BUFFER_BIT | i2.STENCIL_BUFFER_BIT | i2.DEPTH_BUFFER_BIT);
    }), qe(this._passState2.framebuffer), this._cloudResolveDrawComomand && this._cloudResolveDrawComomand.execute(this._scene.context, this._passState2), this.previousProjectionMatrix.copy(this._scene.context.uniformState.projection), this.previousViewMatrix.copy(this._scene.context.uniformState.view), jn(this._cloudResolveBuffer, this._colorResolveHistoryBuffer), jn(this._cloudResolveDepthBuffer, this._cloudResolveDepthHistoryBuffer), jn(this._shadowResolveLengthBuffer, this._shadowResolveLengthHistoryBuffer), B.clone(l2.positionWC, this._previousCameraPosition), B.clone(l2.directionWC, this._previousCameraDirection), B.clone(l2.upWC, this._previousCameraUp), B.clone(p2, this._previousSunDirection), H.clone(u2, this._previousFrustumProjection), this._previousSceneMode = this._scene.mode, this._historyValid = true, this._historyFrames = Math.min(this._historyFrames + 1, 64);
  }
  packIntervalHeights() {
    for (let e4 = 0; e4 < 4; ++e4) {
      let t3 = wn[e4], n2 = this.altitudes[t3], r2 = this.heights[t3], i2 = {};
      i2.value = n2, i2.flag = 0, Tn[e4] = i2, i2 = {}, i2.value = n2 + r2, i2.flag = 1, Tn[e4 + 4] = i2;
    }
    Tn.sort(On);
    let e3 = 0, t2 = 0;
    for (let n2 = 0; n2 < Tn.length; n2++) {
      let { value: r2, flag: i2 } = Tn[n2];
      if (t2 === 0 && n2 > 0) {
        if (e3 >= 3) break;
        let t3 = En[e3++];
        t3.min = Tn[n2 - 1].value, t3.max = r2;
      }
      t2 += i2 === 0 ? 1 : -1;
    }
    this.minIntervalHeights.set(En[0].min, En[1].min, En[2].min), this.maxIntervalHeights.set(En[0].max, En[1].max, En[2].max);
  }
  destroy() {
    if (!this._destroyed) {
      this._destroyed = true, this._releaseRenderTargets();
      for (let e3 of [this._cloudDrawComomand, this._cloudResolveDrawComomand]) e3 && (e3.shaderProgram = e3.shaderProgram?.destroy());
      return this._cloudDrawComomand = void 0, this._cloudResolveDrawComomand = void 0, me(this);
    }
  }
  isDestroyed() {
    return this._destroyed;
  }
};
function On(e3, t2) {
  return e3.value === t2.value ? e3.flag - t2.flag : e3.value - t2.value;
}
var kn = [
  0,
  8,
  2,
  10,
  12,
  4,
  14,
  6,
  3,
  11,
  1,
  9,
  15,
  7,
  13,
  5
], An = /* @__PURE__ */ (() => {
  let e3 = Array(16), t2 = new z(), n2 = /* @__PURE__ */ new Map();
  kn.forEach((e4, t3) => {
    n2.set(e4, t3);
  });
  for (let r2 = 0; r2 < 16; r2++) {
    let i2 = n2.get(r2);
    z.fromElements((i2 % 4 + 0.5) / 4, (Math.floor(i2 / 4) + 0.5) / 4, t2), e3[r2] = z.clone(t2);
  }
  return e3;
})();
function jn(e3, t2) {
  let n2 = e3._texture;
  e3._texture = t2._texture, t2._texture = n2;
}
Object.freeze({});
var Mn = Ot, Nn = kt.replace("/*__CLOUD_LAYER_DENSITY__*/", bn), Pn = At, Fn = jt;
new _(), new B();
var In = new B(), Ln = new z(), Rn = class {
  constructor(e3, t2 = {}) {
    this._destroyed = false, this.id = pe(), this._show = t2.show ?? true, this._scene = e3, this.pipeline = t2.pipeline, this._showTAA = false, this.minHeight = 0, this.maxHeight = 0, this.minLayerHeights = new V(750, 1e3, 7500, 0), this.maxLayerHeights = new V(1400, 2200, 8e3, 0), this.minIntervalHeights = new B(0, 2200, 0), this.maxIntervalHeights = new B(750, 7500, 0), this.densityScales = new V(0.2, 0.2, 3e-3, 0.2), this.shapeAmounts = new V(1, 1, 0.4, 1), this.shapeDetailAmounts = new V(1, 1, 0, 1), this.weatherExponents = new V(1, 1, 1, 1), this.shapeAlteringBiases = new V(0.35, 0.35, 0.35, 0.35), this.coverageFilterWidths = new V(0.6, 0.6, 0.5, 0.6), this.shadowTopHeight = 2200, this.shadowBottomHeight = 750, this.shadowLayerMask = new V(1, 1, 0, 0), this.expTerms = new V(0, 0, 0, 0), this.exponents = new V(0, 0, 0, 0), this.linearTerms = new V(0.75, 0.75, 0.75, 0.75), this.constantTerms = new V(0.25, 0.25, 0.25, 0.25), this._varianceGamma = 1, this._jitterOffset = new z(), this._temporalAlpha = 0.01, this._historyValid = false, this._texelSize = new z(), this._altitudeCorrection = new B(), this.shadowNear = 1, this.inverseShadowMatrices = Array.from({ length: 4 }, () => new H()), this.reprojectionMatrices = Array.from({ length: 4 }, () => new H()), this.maxIterationCount = q.shadow.maxIterationCount, this.minStepSize = q.shadow.minStepSize, this.maxStepSize = q.shadow.maxStepSize, this.minDensity = q.shadow.minDensity, this.minExtinction = q.shadow.minExtinction, this.minTransmittance = q.shadow.minTransmittance, this.opticalDepthTailScale = 2, this.shadowCascadeCount = q.shadow.cascadeCount, this.shadowMapSize = q.shadow.mapSize, this.shadowMaps = new fn({
      cascadeCount: this.shadowCascadeCount,
      mapSize: this.shadowMapSize,
      splitLambda: 0.6
    }), this._shadowUniform = {
      scatteringCoefficient: () => this.pipeline.scatteringCoefficient,
      absorptionCoefficient: () => this.pipeline.absorptionCoefficient,
      coverage: () => this.pipeline.effectiveCloudCoverage,
      localWeatherTexture: () => this.pipeline.localWeatherTexture,
      localWeatherRepeat: () => this.pipeline.localWeatherRepeat,
      localWeatherOffset: () => this.pipeline.localWeatherOffset,
      shapeTexture: () => this.pipeline.shapeTexture,
      shapeRepeat: () => this.pipeline.shapeRepeat,
      shapeOffset: () => this.pipeline.shapeOffset,
      shapeDetailTexture: () => this.pipeline.shapeDetailTexture,
      shapeDetailRepeat: () => this.pipeline.shapeDetailRepeat,
      shapeDetailOffset: () => this.pipeline.shapeDetailOffset,
      cloudLayerTypes: () => this.pipeline.cloudMaterialPass.layerTypes,
      cloudLodRange: () => this.pipeline.cloudMaterialPass.lodRange,
      turbulenceTexture: () => this.pipeline.turbulenceTexture,
      turbulenceRepeat: () => this.pipeline.turbulenceRepeat,
      turbulenceDisplacement: () => this.pipeline.turbulenceDisplacement,
      minLayerHeights: () => this.pipeline.cloudMaterialPass.minLayerHeights,
      maxLayerHeights: () => this.pipeline.cloudMaterialPass.maxLayerHeights,
      minIntervalHeights: () => this.pipeline.cloudMaterialPass.minIntervalHeights,
      maxIntervalHeights: () => this.pipeline.cloudMaterialPass.maxIntervalHeights,
      densityScales: () => this.pipeline.cloudMaterialPass.densityScales,
      shapeAmounts: () => this.pipeline.cloudMaterialPass.shapeAmounts,
      shapeDetailAmounts: () => this.pipeline.cloudMaterialPass.shapeDetailAmounts,
      weatherExponents: () => this.pipeline.cloudMaterialPass.weatherExponents,
      shapeAlteringBiases: () => this.pipeline.cloudMaterialPass.shapeAlteringBiases,
      coverageFilterWidths: () => this.pipeline.cloudMaterialPass.coverageFilterWidths,
      minHeight: () => this.pipeline.cloudMaterialPass.minHeight,
      maxHeight: () => this.pipeline.cloudMaterialPass.maxHeight,
      shadowTopHeight: () => this.pipeline.cloudMaterialPass.shadowTopHeight,
      shadowBottomHeight: () => this.pipeline.cloudMaterialPass.shadowBottomHeight,
      shadowLayerMask: () => this.pipeline.cloudMaterialPass.shadowLayerMask,
      bottomRadius: () => this.pipeline.atmosphere.bottomRadius,
      topRadius: () => this.pipeline.atmosphere.topRadius,
      ellipsoidCenter: () => this.pipeline._ellipsoidCenter,
      ellipsoidMatrix: () => this.pipeline.ellipsoidMatrix,
      inverseEllipsoidMatrix: () => this.pipeline._inverseEllipsoidMatrix,
      altitudeCorrection: () => this._altitudeCorrection,
      sunDirection: () => this._scene.context.uniformState.sunDirectionWC,
      "densityProfile.expTerms": () => this.pipeline.cloudMaterialPass.expTerms,
      "densityProfile.exponents": () => this.pipeline.cloudMaterialPass.exponents,
      "densityProfile.linearTerms": () => this.pipeline.cloudMaterialPass.linearTerms,
      "densityProfile.constantTerms": () => this.pipeline.cloudMaterialPass.constantTerms,
      inverseShadowMatrices: () => this.inverseShadowMatrices,
      reprojectionMatrices: () => this.reprojectionMatrices,
      resolution: () => Ln.set(this.shadowMapSize.x, this.shadowMapSize.y),
      frame: () => this.pipeline._frame,
      stbnTexture: () => this.pipeline.stbnTexture,
      maxIterationCount: () => this.maxIterationCount,
      minStepSize: () => this.minStepSize,
      maxStepSize: () => this.maxStepSize,
      minDensity: () => this.minDensity,
      minExtinction: () => this.minExtinction,
      minTransmittance: () => this.minTransmittance,
      opticalDepthTailScale: () => this.opticalDepthTailScale
    };
    try {
      this.init();
    } catch (e4) {
      try {
        this.destroy();
      } catch (t3) {
        throw AggregateError([e4, t3], "Pipeline initialization and cleanup failed");
      }
      throw e4;
    }
  }
  init(t2 = false) {
    if (this._destroyed) return;
    let n2 = this._scene.context, r2 = "";
    n2.renderGBuffer && (n2.renderGBufferTexture && (r2 += "#define HAS_M3D_GUFFER_TEXTURE\n"), n2.renderGBufferTexture2 && (r2 += "#define HAS_M3D_GUFFER_TEXTURE2\n"));
    let i2 = this._scene.context._gl;
    if ((this._width !== this._scene.drawingBufferWidth || this._height !== this._scene.drawingBufferHeight) && (this._releaseRenderTargets(), this.invalidateHistory(), this._width = this._scene.drawingBufferWidth, this._height = this._scene.drawingBufferHeight, this._shadowLevel = new O({
      context: this._scene.context,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._shadowLevel2 = new O({
      context: this._scene.context,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._shadowLevel3 = new O({
      context: this._scene.context,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._shadowVecLevel1 = new O({
      context: this._scene.context,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._shadowVecLevel2 = new O({
      context: this._scene.context,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._shadowVecLevel3 = new O({
      context: this._scene.context,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._shadowBuffer = new W({
      context: this._scene.context,
      textureType: i2.TEXTURE_2D_ARRAY,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      depth: 6,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      useTexStorage: true,
      flipY: false
    }), this._currentBuffer = new W({
      context: this._scene.context,
      textureType: i2.TEXTURE_2D_ARRAY,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      depth: 3,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      useTexStorage: true,
      flipY: false
    }), this._historyBuffer = new W({
      context: this._scene.context,
      textureType: i2.TEXTURE_2D_ARRAY,
      width: this.shadowMapSize.x,
      height: this.shadowMapSize.y,
      depth: 3,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      useTexStorage: true,
      flipY: false
    }), this._texelSize.set(1 / this.shadowMapSize.x, 1 / this.shadowMapSize.y)), !this._shadowDrawComomand) {
      let e3 = new ne({
        cull: {
          enabled: true,
          face: u.BACK
        },
        colorMask: {
          red: true,
          green: true,
          blue: true,
          alpha: true
        }
      });
      this._passState = new x(this._scene.context), this._shadowDrawComomand = this._scene.context.createViewportQuadCommand(Nn, {
        renderState: e3,
        uniformMap: this._shadowUniform,
        primitiveType: E.TRIANGLES
      }, Mn), this._passState2 = new x(this._scene.context), this._shadowResolveDrawComomand = this._scene.context.createViewportQuadCommand(Fn, {
        renderState: e3,
        uniformMap: {
          frame: () => this.pipeline._frame,
          varianceGamma: () => this._varianceGamma,
          jitterOffset: () => this._jitterOffset,
          temporalAlpha: () => this._temporalAlpha,
          historyValid: () => this._historyValid,
          texelSize: () => this._texelSize,
          inputBuffer: () => this._shadowBuffer,
          historyBuffer: () => this._historyBuffer
        },
        primitiveType: E.TRIANGLES
      }, Pn);
    }
    this._passState.framebuffer || (this._passState.viewport = new e(0, 0, this.shadowMapSize.x, this.shadowMapSize.y), this._passState.framebuffer = new m({
      context: n2,
      colorTextures: [
        this._shadowLevel,
        this._shadowLevel2,
        this._shadowLevel3,
        this._shadowVecLevel1,
        this._shadowVecLevel2,
        this._shadowVecLevel3
      ],
      destroyAttachments: false
    }), this._passState2.viewport = new e(0, 0, this.shadowMapSize.x, this.shadowMapSize.y), this._passState2.framebuffer = new m({
      context: n2,
      colorTextures: [
        this._shadowLevel,
        this._shadowLevel2,
        this._shadowLevel3
      ],
      destroyAttachments: false
    }));
  }
  invalidateHistory() {
    this._historyValid = false;
  }
  execute(e3, t2, n2, r2) {
    let i2 = this.shadowMaps;
    this.csmCamera || (this.csmCamera = {}, this.csmCamera.near = this.shadowNear, this.csmCamera.viewMatrix = new H(), this.csmCamera.projectionMatrix = new H(), this.csmCamera.inverseViewMatrix = new H(), this.csmCamera.inverseProjectionMatrix = new H()), this.csmCamera.far = v.clamp(this._scene.context.uniformState.currentFrustum.y, 1e5, 2e5), this._scene.camera.positionCartographic.height > 1e5 && (this.csmCamera.far = 10), H.computeView(this._scene.camera.position, this._scene.camera.direction, this._scene.camera.up, this._scene.camera.right, this.csmCamera.viewMatrix), H.computePerspectiveFieldOfView(this._scene.camera.frustum.fov, this._scene.camera.frustum._aspectRatio, this.csmCamera.near, this.csmCamera.far, this.csmCamera.projectionMatrix), this.csmCamera.matrixWorld = { elements: H.inverse(this.csmCamera.viewMatrix, this.csmCamera.inverseViewMatrix) }, this.csmCamera.projectionMatrixInverse = { elements: H.inverse(this.csmCamera.projectionMatrix, this.csmCamera.inverseProjectionMatrix) };
    let a2 = this._scene.context.uniformState.sunDirectionWC, o2 = p.WGS84.geodeticSurfaceNormal(this.pipeline.cameraPositionECEF, In), s2 = B.dot(a2, o2), c2 = v.lerp(1e6, 1e3, s2);
    if (i2.update(this.csmCamera, In.copy(a2).applyMatrix4(this.pipeline.ellipsoidMatrix), c2), i2.cascadeCount !== this.shadowCascadeCount || !i2.mapSize.equals(this.shadowMapSize)) {
      let { width: e4, height: t3 } = i2.mapSize, n3 = i2.cascadeCount;
      this.shadowMapSize.set(e4, t3), this.shadowCascadeCount = n3;
    }
    for (let e4 = 0; e4 < this.shadowCascadeCount; ++e4) {
      let t3 = this.shadowMaps.cascades[e4];
      this.inverseShadowMatrices[e4].copy(t3.inverseMatrix.elements);
    }
    let l2 = An[this.pipeline._frame % 16], u2 = (l2.x - 0.5) * 4, d2 = (l2.y - 0.5) * 4;
    this._jitterOffset.set(u2, d2);
    let f2 = this._altitudeCorrection;
    this.pipeline.correctAltitude ? Oi(this.pipeline.cameraPositionECEF, this.pipeline.atmosphere.bottomRadius, this.pipeline.ellipsoid, f2, false) : B.clone(B.ZERO, f2);
    let m2 = this._scene.context._gl;
    this._passState.framebuffer && !this._passState.framebuffer.onBindEvent && (this._passState.framebuffer.onBindEvent = (e4) => {
      for (let t3 = 0; t3 < 6; ++t3) m2.framebufferTextureLayer(m2.FRAMEBUFFER, e4[t3], this._shadowBuffer._texture, 0, t3);
    }, this._passState.framebuffer.onDrawEvent = (e4) => {
      m2.clear(m2.COLOR_BUFFER_BIT | m2.STENCIL_BUFFER_BIT | m2.DEPTH_BUFFER_BIT);
    }), qe(this._passState.framebuffer), this._shadowDrawComomand && this._shadowDrawComomand.execute(this._scene.context, this._passState), this._passState2.framebuffer && !this._passState2.framebuffer.onBindEvent && (this._passState2.framebuffer.onBindEvent = (e4) => {
      for (let t3 = 0; t3 < 3; ++t3) m2.framebufferTextureLayer(m2.FRAMEBUFFER, e4[t3], this._currentBuffer._texture, 0, t3);
    }, this._passState2.framebuffer.onDrawEvent = (e4) => {
      m2.clear(m2.COLOR_BUFFER_BIT | m2.STENCIL_BUFFER_BIT | m2.DEPTH_BUFFER_BIT);
    }), qe(this._passState2.framebuffer), this._shadowResolveDrawComomand && this._shadowResolveDrawComomand.execute(this._scene.context, this._passState2);
    for (let e4 = 0; e4 < this.shadowCascadeCount; ++e4) {
      let t3 = i2.cascades[e4];
      this.reprojectionMatrices[e4].copy(t3.matrix.elements);
    }
    zn(this._currentBuffer, this._historyBuffer), this._historyValid = true;
  }
  update(e3, t2) {
    (this._width !== this._scene.drawingBufferWidth || this._height !== this._scene.drawingBufferHeight) && this.init(true);
  }
  _releaseRenderTargets() {
    for (let e3 of [this._passState, this._passState2]) e3?.framebuffer && (e3.framebuffer.destroy(), e3.framebuffer = void 0);
    for (let e3 of [
      "_shadowLevel",
      "_shadowLevel2",
      "_shadowLevel3",
      "_shadowVecLevel1",
      "_shadowVecLevel2",
      "_shadowVecLevel3",
      "_shadowBuffer",
      "_currentBuffer",
      "_historyBuffer"
    ]) this[e3] && (this[e3].destroy(), this[e3] = void 0);
  }
  destroy() {
    if (!this._destroyed) {
      this._destroyed = true, this._releaseRenderTargets();
      for (let e3 of [this._shadowDrawComomand, this._shadowResolveDrawComomand]) e3 && (e3.shaderProgram = e3.shaderProgram?.destroy());
      return this._shadowDrawComomand = void 0, this._shadowResolveDrawComomand = void 0, me(this);
    }
  }
  isDestroyed() {
    return this._destroyed;
  }
};
function zn(e3, t2) {
  let n2 = e3._texture;
  e3._texture = t2._texture, t2._texture = n2;
}
var Bn = "uniform sampler2D u_volumetricShadowTexture;\nuniform mat4 u_volumetricShadowMatrix;\nuniform mat4 u_volumetricShadowEllipsoidMatrix;\nuniform vec3 u_volumetricShadowCenter;\nuniform vec3 u_volumetricShadowSunDirection;\nuniform float u_volumetricShadowTopRadius;\nuniform vec2 u_volumetricShadowTexelSize;\nuniform bool u_volumetricShadowReady;\nuniform float u_volumetricShadowSunAngularRadius;\nuniform float u_volumetricShadowWorldTexelSize;\n\nfloat readVolumetricLightSunlight(const vec2 uv, const float distanceToTop) {\n\n    vec4 shadow = texture(u_volumetricShadowTexture, uv);\n    float distanceToFront = max(0.0, distanceToTop * 0.001 - shadow.r);\n    float opticalDepth = min(max(0.0, shadow.b + shadow.a), max(0.0, shadow.g) * distanceToFront);\n    return exp(-opticalDepth);\n}\n\nfloat sampleVolumetricLightSunlight(const vec3 positionECEF) {\n    if (!u_volumetricShadowReady) {\n        return 1.0;\n    }\n    vec3 worldPosition = mat3(u_volumetricShadowEllipsoidMatrix) *\n        (positionECEF + u_volumetricShadowCenter);\n    vec4 clip = u_volumetricShadowMatrix * vec4(worldPosition, 1.0);\n    vec2 uv = clip.xy / clip.w * 0.5 + 0.5;\n    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) {\n        return 1.0;\n    }\n\n    float b = dot(positionECEF, u_volumetricShadowSunDirection);\n    float c = dot(positionECEF, positionECEF) -\n        u_volumetricShadowTopRadius * u_volumetricShadowTopRadius;\n    float discriminant = b * b - c;\n    if (discriminant < 0.0 || (c > 0.0 && b >= 0.0)) {\n        return 1.0;\n    }\n    float distanceToTop = max(0.0, -b + sqrt(max(0.0, discriminant)));\n    vec4 centerShadow = texture(u_volumetricShadowTexture, uv);\n    float distanceBehindCloud = max(0.0, distanceToTop - centerShadow.r * 1000.0);\n    float penumbraRadius = tan(u_volumetricShadowSunAngularRadius) * distanceBehindCloud;\n    float filterRadius = clamp(penumbraRadius / max(1.0, u_volumetricShadowWorldTexelSize), 0.35, 2.0);\n    vec2 filterOffset = u_volumetricShadowTexelSize * filterRadius * 0.70710678;\n    float sunlight = readVolumetricLightSunlight(uv + filterOffset, distanceToTop);\n    sunlight += readVolumetricLightSunlight(uv - filterOffset, distanceToTop);\n    sunlight += readVolumetricLightSunlight(uv + vec2(filterOffset.x, -filterOffset.y), distanceToTop);\n    sunlight += readVolumetricLightSunlight(uv + vec2(-filterOffset.x, filterOffset.y), distanceToTop);\n    float edgeDistance = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));\n    float edgeWeight = smoothstep(0.0, max(u_volumetricShadowTexelSize.x,\n        u_volumetricShadowTexelSize.y) * 2.0, edgeDistance);\n    return mix(1.0, sunlight * 0.25, edgeWeight);\n}\n", Vn = Object.freeze({
  low: {
    size: 512,
    iterations: 32,
    minStepSize: 50
  },
  balanced: {
    size: 1024,
    iterations: 48,
    minStepSize: 32
  },
  high: {
    size: 2048,
    iterations: 64,
    minStepSize: 24
  }
});
function Hn() {
  let e3 = kt.replace("/*__CLOUD_LAYER_DENSITY__*/", bn), t2 = e3.indexOf("uniform mat4 inverseShadowMatrices"), n2 = e3.indexOf("vec4 marchClouds(", t2), r2 = e3.indexOf("void getRayNearFar(", n2);
  if (t2 < 0 || n2 < 0 || r2 < 0) throw Error("Focused cloud shadows require the shared cloud shadow integration.");
  let i2 = e3.slice(n2, r2).replace("float transmittanceSum = 0.0;", "float transmittanceSum = 0.0;\n    float firstSampleDistance = maxRayDistance;").replace("extinctionSum += media.extinction;", "firstSampleDistance = min(firstSampleDistance, rayDistance);\n                extinctionSum += media.extinction;").replace("float frontDepth = min(weightedDistanceSum / transmittanceSum, maxRayDistance);", "float frontDepth = transmittanceSum > 1e-20\n        ? clamp(weightedDistanceSum / transmittanceSum, 0.0, maxRayDistance)\n        : clamp(firstSampleDistance, 0.0, maxRayDistance);");
  return e3.slice(0, t2) + "\nuniform mat4 focusedInverseShadowMatrix;\nuniform int maxIterationCount;\nuniform float minStepSize;\nuniform float maxStepSize;\nuniform float opticalDepthTailScale;\nuniform float focusedWorldTexelSize;\nin vec2 vUv;\nin vec3 vEllipsoidCenter;\nlayout(location = 0) out vec4 focusedShadow;\n" + i2 + "\nvoid main() {\n    vec4 point = focusedInverseShadowMatrix * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);\n    vec3 sunPosition = mat3(inverseEllipsoidMatrix) * (point.xyz / point.w) - vEllipsoidCenter;\n    vec3 rayDirection = normalize(-sunDirection);\n    float rayNear;\n    float shellExit;\n    raySphereIntersections(sunPosition, rayDirection, vec3(0.0),\n        bottomRadius + shadowTopHeight, rayNear, shellExit);\n    if (shellExit <= 0.0) {\n        focusedShadow = vec4(0.0);\n        return;\n    }\n    rayNear = max(0.0, rayNear);\n    float bottomHit = raySphereFirstIntersection(sunPosition, rayDirection,\n        vec3(0.0), bottomRadius + shadowBottomHeight);\n    float rayFar = bottomHit > rayNear ? bottomHit : shellExit;\n    vec3 rayOrigin = rayNear * rayDirection + sunPosition;\n    // Analytic orthographic footprint remains defined across the shell boundary.\n    // Oblique sunlight stretches a texel over the curved cloud shell.\n    float shellCosine = max(0.05, abs(dot(normalize(rayOrigin), rayDirection)));\n    float shapeFrequency = max(abs(shapeRepeat.x), max(abs(shapeRepeat.y), abs(shapeRepeat.z)));\n    shadowTexelsPerPixel = focusedWorldTexelSize * shapeFrequency *\n        float(textureSize(shapeTexture, 0).x) / shellCosine;\n    focusedShadow = marchClouds(rayOrigin, rayDirection, max(0.0, rayFar - rayNear), 0.5, 0.0);\n    // Kilometres and extinction per kilometre keep long solar paths finite in\n    // RGBA16F, including low-angle paths beyond its 65,504 metre limit.\n    focusedShadow.r *= 0.001;\n    focusedShadow.g *= 1000.0;\n    focusedShadow = clamp(focusedShadow, vec4(0.0), vec4(65504.0));\n}\n";
}
var Un = Hn(), Wn = class {
  constructor(e3, t2 = {}) {
    this._scene = e3, this.pipeline = t2.pipeline, this._ready = false, this._historyGeneration = 0, this._size = 0, this._center = new r(), this._texelSize = new n(1, 1), this._sunDirection = new r(), this._shadowMatrix = new b(), this._inverseShadowMatrix = new b(), this._inverseProjection = new b(), this._lightView = new b(), this._lightProjection = new b(), this._corners = Array.from({ length: 8 }, () => new r()), this._scratchPoint = new i(), this._scratchWorld = new r(), this._lightRight = new r(), this._lightUp = new r(), this._lightForward = new r(), this._lightSun = new r(), this._lightPosition = new r(), this._receiverCenter = new r(), this._planetCenterWorld = new r(), this._parameterState = [], this._textureState = [], this._uniforms = this._createTraceUniformMap(), this._uniformMap = {
      u_volumetricShadowTexture: () => this._texture ?? this._scene.context.defaultTexture,
      u_volumetricShadowMatrix: () => this._shadowMatrix,
      u_volumetricShadowEllipsoidMatrix: () => this.pipeline.ellipsoidMatrix,
      u_volumetricShadowCenter: () => this._center,
      u_volumetricShadowSunDirection: () => this._sunDirection,
      u_volumetricShadowTopRadius: () => this.pipeline.atmosphere.bottomRadius + this.pipeline.cloudMaterialPass.shadowTopHeight,
      u_volumetricShadowTexelSize: () => this._texelSize,
      u_volumetricShadowReady: () => this._ready,
      u_volumetricShadowSunAngularRadius: () => this.pipeline.atmosphere.sunAngularRadius,
      u_volumetricShadowWorldTexelSize: () => this.worldTexelSize
    };
  }
  get ready() {
    return this._ready;
  }
  get uniformMap() {
    return this._uniformMap;
  }
  get historyGeneration() {
    return this._historyGeneration;
  }
  get byteLength() {
    return this._texture ? this._size * this._size * 8 : 0;
  }
  get mapSize() {
    return this._size;
  }
  get worldTexelSize() {
    return this._worldTexelSize ?? 0;
  }
  _createTraceUniformMap() {
    let e3 = {
      focusedInverseShadowMatrix: () => this._inverseShadowMatrix,
      ellipsoidCenter: () => this._center,
      altitudeCorrection: () => r.ZERO,
      ellipsoidMatrix: () => this.pipeline.ellipsoidMatrix,
      inverseEllipsoidMatrix: () => this.pipeline._inverseEllipsoidMatrix,
      bottomRadius: () => this.pipeline.atmosphere.bottomRadius,
      sunDirection: () => this._sunDirection,
      resolution: () => this._resolution,
      frame: () => this.pipeline._frame,
      maxIterationCount: () => this._settings.iterations,
      minStepSize: () => this._settings.minStepSize,
      maxStepSize: () => 1e5,
      minDensity: () => 1e-5,
      minExtinction: () => 1e-5,
      minTransmittance: () => 1e-4,
      opticalDepthTailScale: () => 2,
      focusedWorldTexelSize: () => this.worldTexelSize,
      coverage: () => this.pipeline.effectiveCloudCoverage,
      cloudLayerTypes: () => this.pipeline.cloudMaterialPass.layerTypes,
      cloudLodRange: () => this.pipeline.cloudMaterialPass.lodRange
    };
    for (let t2 of [
      "scatteringCoefficient",
      "absorptionCoefficient",
      "localWeatherTexture",
      "localWeatherRepeat",
      "localWeatherOffset",
      "shapeTexture",
      "shapeRepeat",
      "shapeOffset",
      "shapeDetailTexture",
      "shapeDetailRepeat",
      "shapeDetailOffset",
      "turbulenceTexture",
      "turbulenceRepeat",
      "turbulenceDisplacement",
      "stbnTexture"
    ]) e3[t2] = () => this.pipeline[t2];
    for (let t2 of [
      "minLayerHeights",
      "maxLayerHeights",
      "minIntervalHeights",
      "maxIntervalHeights",
      "densityScales",
      "shapeAmounts",
      "shapeDetailAmounts",
      "weatherExponents",
      "shapeAlteringBiases",
      "coverageFilterWidths",
      "minHeight",
      "maxHeight",
      "shadowTopHeight",
      "shadowBottomHeight",
      "shadowLayerMask"
    ]) e3[t2] = () => this.pipeline.cloudMaterialPass[t2];
    for (let t2 of [
      "expTerms",
      "exponents",
      "linearTerms",
      "constantTerms"
    ]) e3[`densityProfile.${t2}`] = () => this.pipeline.cloudMaterialPass[t2];
    return e3;
  }
  invalidateHistory() {
    this._ready = false, this._historyGeneration++;
  }
  _releaseRenderTargets() {
    this._passState?.framebuffer && (this._passState.framebuffer.destroy(), this._passState.framebuffer = void 0), this._texture && (this._texture = (this._texture.destroy(), void 0)), this._ready = false;
  }
  releaseResources() {
    this._releaseRenderTargets(), this.invalidateHistory();
  }
  _ensureRenderTarget(t2, r2) {
    this._settings = r2, !(this._size === r2.size && this._texture) && (this._releaseRenderTargets(), this._size = r2.size, this._resolution = new n(this._size, this._size), this._texelSize.x = this._texelSize.y = 1 / this._size, this._texture = new O({
      context: t2,
      width: this._size,
      height: this._size,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      sampler: new D({
        minificationFilter: k.LINEAR,
        magnificationFilter: ce.LINEAR
      }),
      flipY: false
    }), this._passState ?? (this._passState = new x(t2)), this._passState.viewport = new e(0, 0, this._size, this._size), this._passState.framebuffer = new m({
      context: t2,
      colorTextures: [this._texture],
      destroyAttachments: false
    }), this._command ?? (this._command = t2.createViewportQuadCommand(Un, {
      uniformMap: this._uniforms,
      renderState: ne.fromCache({
        depthTest: { enabled: false },
        depthMask: false
      }),
      owner: this
    }, Ot)), this.invalidateHistory());
  }
  _updateProjection(e3) {
    let t2 = this._scene.camera;
    b.inverse(t2.frustum.projectionMatrix, this._inverseProjection);
    let n2 = Math.max(0.1, Math.min(t2.frustum.near, e3)), i2 = r.clone(r.ZERO, this._receiverCenter);
    for (let a3 = 0; a3 < 2; a3++) for (let o3 = 0; o3 < 4; o3++) {
      let s3 = this._scratchPoint;
      s3.x = o3 & 1 ? 1 : -1, s3.y = o3 & 2 ? 1 : -1, s3.z = -1, s3.w = 1, b.multiplyByVector(this._inverseProjection, s3, s3);
      let c3 = (a3 === 0 ? n2 : e3) / Math.max(1e-6, Math.abs(s3.z)), l3 = this._corners[a3 * 4 + o3];
      l3.x = s3.x * c3, l3.y = s3.y * c3, l3.z = s3.z * c3, b.multiplyByPoint(t2.inverseViewMatrix, l3, l3), r.add(i2, l3, i2);
    }
    r.multiplyByScalar(i2, 1 / 8, i2);
    let a2 = 0;
    for (let e4 of this._corners) a2 = Math.max(a2, r.distance(i2, e4));
    a2 = Math.ceil(a2 * 16) / 16, a2 /= 1 - 4 / this._size;
    let o2 = 2 * a2 / this._size;
    this._worldTexelSize = o2, r.normalize(b.multiplyByPointAsVector(this.pipeline.ellipsoidMatrix, this._sunDirection, this._lightSun), this._lightSun), r.negate(this._lightSun, this._lightForward);
    let s2 = Math.abs(r.dot(this._lightSun, r.UNIT_Z)) < 0.98 ? r.UNIT_Z : r.UNIT_Y;
    r.normalize(r.cross(this._lightForward, s2, this._lightRight), this._lightRight), r.cross(this._lightRight, this._lightForward, this._lightUp);
    let c2 = Math.round(r.dot(i2, this._lightRight) / o2) * o2, l2 = Math.round(r.dot(i2, this._lightUp) / o2) * o2;
    b.multiplyByPointAsVector(this.pipeline.ellipsoidMatrix, this._center, this._planetCenterWorld);
    let u2 = c2 - r.dot(this._planetCenterWorld, this._lightRight), d2 = l2 - r.dot(this._planetCenterWorld, this._lightUp), f2 = Math.max(0, Math.abs(u2) - a2), p2 = Math.max(0, Math.abs(d2) - a2), m2 = this.pipeline.atmosphere.bottomRadius + this.pipeline.cloudMaterialPass.shadowTopHeight, h2 = r.dot(this._planetCenterWorld, this._lightSun) + Math.sqrt(Math.max(0, m2 * m2 - f2 * f2 - p2 * p2)) + 100;
    r.multiplyByScalar(this._lightRight, c2, this._lightPosition), r.add(this._lightPosition, r.multiplyByScalar(this._lightUp, l2, this._scratchWorld), this._lightPosition), r.add(this._lightPosition, r.multiplyByScalar(this._lightSun, h2, this._scratchWorld), this._lightPosition), b.computeView(this._lightPosition, this._lightForward, this._lightUp, this._lightRight, this._lightView), b.computeOrthographicOffCenter(-a2, a2, -a2, a2, 0, 2 * m2, this._lightProjection), b.multiply(this._lightProjection, this._lightView, this._shadowMatrix), b.inverse(this._shadowMatrix, this._inverseShadowMatrix);
  }
  _updateParameterState(e3, t2) {
    let n2 = this.pipeline.cloudMaterialPass, r2 = [
      e3.quality,
      t2,
      e3.layerDepth,
      this.pipeline.effectiveCloudCoverage,
      this.pipeline.scatteringCoefficient,
      this.pipeline.absorptionCoefficient
    ];
    for (let e4 of [
      "altitudes",
      "heights",
      "layerTypes",
      "densityScales",
      "shapeAmounts",
      "shapeDetailAmounts",
      "weatherExponents",
      "shapeAlteringBiases",
      "coverageFilterWidths",
      "shadowLayerMask"
    ]) for (let t3 of [
      "x",
      "y",
      "z",
      "w"
    ]) r2.push(n2[e4]?.[t3]);
    let i2 = [
      this.pipeline.localWeatherTexture,
      this.pipeline.shapeTexture,
      this.pipeline.shapeDetailTexture
    ];
    (r2.some((e4, t3) => e4 !== this._parameterState[t3]) || i2.some((e4, t3) => e4 !== this._textureState[t3])) && (this.invalidateHistory(), this._parameterState = r2, this._textureState = i2);
  }
  execute(e3, t2 = {}) {
    let n2 = this.pipeline.cloudMaterialPass;
    if (!n2 || !this.pipeline.shapeTexture || this.pipeline.shapeTexture.width <= 1 || !(n2.shadowTopHeight > n2.shadowBottomHeight)) {
      this._ready = false;
      return;
    }
    let i2 = Vn[t2.quality] ?? Vn.balanced, a2 = Math.max(1, t2.maxDistance ?? 16e3);
    this._ensureRenderTarget(e3, i2), this._updateParameterState(t2, a2), r.add(this.pipeline._ellipsoidCenter, this.pipeline.shadowMaterialPass._altitudeCorrection, this._center), r.normalize(e3.uniformState.sunDirectionWC, this._sunDirection), this._updateProjection(a2), this._command.execute(e3, this._passState), this._ready = true;
  }
  destroy() {
    return this._releaseRenderTargets(), this._command?.shaderProgram && this._command.shaderProgram.destroy(), this._command = void 0, me(this);
  }
  isDestroyed() {
    return false;
  }
}, Gn = "#version 300 es\nprecision highp float;\n\nlayout(location = 0) in vec3 position;\nuniform mat4 u_volumetricLightInverseProjection;\nuniform mat4 u_volumetricLightInverseView;\nuniform mat4 u_volumetricLightInverseEllipsoid;\nuniform vec3 u_volumetricLightCamera;\nuniform vec3 u_volumetricLightCenter;\nout vec2 vUv;\nout vec3 vFogCamera;\nout vec3 vFogRay;\n\nvoid main() {\n    vUv = position.xy * 0.5 + 0.5;\n    vec4 eyeRay = u_volumetricLightInverseProjection * vec4(position.xy, 1.0, 1.0);\n    mat3 rotation = mat3(u_volumetricLightInverseEllipsoid);\n    vFogCamera = rotation * u_volumetricLightCamera - u_volumetricLightCenter;\n    vFogRay = rotation * (u_volumetricLightInverseView * vec4(eyeRay.xyz, 0.0)).xyz;\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", Kn = "#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n\nin vec2 vUv;\nin vec3 vFogCamera;\nin vec3 vFogRay;\nlayout(location = 0) out vec4 outputBefore;\nlayout(location = 1) out vec4 outputAfter;\n\nlayout(location = 2) out vec4 outputDepth;\n\nuniform sampler2D u_volumetricLightSceneDepth;\nuniform sampler2D u_volumetricLightCloudDepth;\nuniform sampler2D u_volumetricLightCloudColor;\nuniform float u_volumetricLightCloudVisibility;\nuniform sampler2D u_volumetricLightAtmosphereTransmittance;\nuniform float u_volumetricLightBottomRadius;\nuniform float u_volumetricLightTopRadius;\nuniform float u_volumetricLightLayerBottom;\nuniform float u_volumetricLightLayerTop;\nuniform float u_volumetricLightDensity;\nuniform float u_volumetricLightIntensity;\nuniform float u_volumetricLightMaxDistance;\nuniform float u_volumetricLightAnisotropy;\nuniform float u_volumetricLightSunAngularRadius;\nuniform vec3 u_volumetricLightSolarIrradiance;\nuniform vec3 u_volumetricLightSunRadianceToRelativeLuminance;\nuniform vec3 u_volumetricLightSunDirection;\nuniform int u_volumetricLightStepCount;\nuniform int u_volumetricLightFrame;\nuniform vec2 u_volumetricLightTexelSize;\n\n/*__VOLUMETRIC_LIGHT_SUNLIGHT__*/\n\nconst float FOG_PI = 3.141592653589793;\n\nvec2 fogSphereInterval(vec3 origin, vec3 direction, float radius) {\n    float b = dot(origin, direction);\n    float originRadius = length(origin);\n    float discriminant = b * b - (originRadius - radius) * (originRadius + radius);\n    if (discriminant < 0.0) return vec2(-1.0);\n    float root = sqrt(max(discriminant, 0.0));\n    return vec2(-b - root, -b + root);\n}\n\nfloat fogSceneDistance(vec2 uv) {\n    float depth = texture(u_volumetricLightSceneDepth, uv).r;\n    if (!betterSkyHasDepth(depth)) return u_volumetricLightMaxDistance + 1.0;\n\n    vec4 eye = betterSkyEyePosition(uv, depth);\n    return min(length(eye.xyz / eye.w), u_volumetricLightMaxDistance + 1.0);\n}\n\nvec3 fogSolarIrradiance(vec3 point) {\n    float r = clamp(length(point), u_volumetricLightBottomRadius, u_volumetricLightTopRadius);\n    float mu = clamp(dot(normalize(point), u_volumetricLightSunDirection), -1.0, 1.0);\n    float bottom = u_volumetricLightBottomRadius;\n    float top = u_volumetricLightTopRadius;\n    float h = sqrt(max(top * top - bottom * bottom, 0.0));\n    float rho = sqrt(max(r * r - bottom * bottom, 0.0));\n    float distanceToTop = max(-r * mu + sqrt(max(r * r * (mu * mu - 1.0) + top * top, 0.0)), 0.0);\n    float minimumDistance = top - r;\n    vec2 unitUv = vec2((distanceToTop - minimumDistance) / max(rho + h - minimumDistance, 1.0), rho / max(h, 1.0));\n    vec2 lutSize = vec2(textureSize(u_volumetricLightAtmosphereTransmittance, 0));\n    vec2 uv = 0.5 / lutSize + clamp(unitUv, 0.0, 1.0) * (1.0 - 1.0 / lutSize);\n    float horizonMu = -sqrt(max(1.0 - (bottom * bottom) / (r * r), 0.0));\n    float sunDisk = smoothstep(horizonMu - u_volumetricLightSunAngularRadius,\n        horizonMu + u_volumetricLightSunAngularRadius, mu);\n    return u_volumetricLightSolarIrradiance * texture(u_volumetricLightAtmosphereTransmittance, uv).rgb\n        * u_volumetricLightSunRadianceToRelativeLuminance * sunDisk;\n}\n\nvoid accumulateFog(inout vec4 integral, float extinction, float lengthInStep, vec3 incidentLight) {\n    float transmittance = exp(-extinction * max(lengthInStep, 0.0));\n    integral.rgb += integral.a * (1.0 - transmittance) * incidentLight;\n    integral.a *= transmittance;\n}\n\nvoid main() {\n    outputBefore = vec4(0.0, 0.0, 0.0, 1.0);\n    outputAfter = outputBefore;\n    float terrainDistance = fogSceneDistance(vUv);\n    vec4 cloud = texture(u_volumetricLightCloudColor, vUv);\n    cloud.a *= u_volumetricLightCloudVisibility;\n    float cloudDistance = texture(u_volumetricLightCloudDepth, vUv).r;\n    bool hasCloud = cloud.a > 0.001 && cloudDistance > 0.0;\n    float splitDistance = hasCloud ? cloudDistance : u_volumetricLightMaxDistance + 1.0;\n    outputDepth = vec4(0.0, terrainDistance, splitDistance, hasCloud ? cloud.a : 0.0);\n    if (u_volumetricLightDensity <= 0.0 || u_volumetricLightLayerTop <= u_volumetricLightLayerBottom) return;\n\n    vec3 ray = normalize(vFogRay);\n    vec2 outer = fogSphereInterval(vFogCamera, ray, u_volumetricLightBottomRadius + u_volumetricLightLayerTop);\n    float rayStart = max(outer.x, 0.0);\n    float rayEnd = min(outer.y, min(terrainDistance, u_volumetricLightMaxDistance));\n\n    vec2 ground = fogSphereInterval(vFogCamera, ray, u_volumetricLightBottomRadius);\n    if (ground.x > 0.0) rayEnd = min(rayEnd, ground.x);\n    if (outer.y <= 0.0 || rayEnd <= rayStart) return;\n    if (cloud.a >= 0.999 && cloudDistance <= rayStart) {\n\n        float neighborOpacity = 1.0;\n        for (int y = -1; y <= 1; y += 2) {\n            for (int x = -1; x <= 1; x += 2) {\n                neighborOpacity = min(neighborOpacity, texture(u_volumetricLightCloudColor,\n                    clamp(vUv + vec2(x, y) * u_volumetricLightTexelSize, 0.0, 1.0)).a * u_volumetricLightCloudVisibility);\n            }\n        }\n        if (neighborOpacity >= 0.999) {\n            outputDepth.x = -1.0; // Hidden, untraced fog must not guide clear-sky neighbors.\n            return;\n        }\n    }\n\n    vec2 inner = fogSphereInterval(vFogCamera, ray, u_volumetricLightBottomRadius + u_volumetricLightLayerBottom);\n    vec2 first = vec2(rayStart, rayEnd);\n    vec2 second = vec2(rayEnd);\n    if (inner.y > rayStart && inner.x < rayEnd && inner.y > inner.x) {\n        first.y = clamp(inner.x, rayStart, rayEnd);\n        second = vec2(clamp(inner.y, rayStart, rayEnd), rayEnd);\n    }\n    float firstLength = max(first.y - first.x, 0.0);\n    float totalLength = firstLength + max(second.y - second.x, 0.0);\n    if (totalLength <= 0.0) return;\n\n    float g = u_volumetricLightAnisotropy;\n    float mu = dot(ray, u_volumetricLightSunDirection);\n    float phase = (1.0 - g * g) / (4.0 * FOG_PI * pow(max(1.0 + g * g - 2.0 * g * mu, 1e-3), 1.5));\n    float stepLength = totalLength / float(u_volumetricLightStepCount);\n\n    float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + float(u_volumetricLightFrame) * 0.754877666) * 43758.5453);\n    float centroidDistanceSum = 0.0;\n    float centroidWeight = 0.0;\n    for (int i = 0; i < 64; ++i) {\n        if (i >= u_volumetricLightStepCount) break;\n        float packedStart = float(i) * stepLength;\n        float packedEnd = packedStart + stepLength;\n\n        for (int part = 0; part < 2; ++part) {\n            float segmentStart = part == 0 ? max(packedStart, 0.0) : max(packedStart, firstLength);\n            float segmentEnd = part == 0 ? min(packedEnd, firstLength) : min(packedEnd, totalLength);\n            if (segmentEnd <= segmentStart) continue;\n            float offset = part == 0 ? first.x : second.x - firstLength;\n            float distanceStart = offset + segmentStart;\n            float distanceEnd = offset + segmentEnd;\n            float sampleDistance = mix(distanceStart, distanceEnd, 0.25 + 0.5 * jitter);\n            vec3 point = vFogCamera + ray * sampleDistance;\n            float height = length(point) - u_volumetricLightBottomRadius;\n\n            float fadeWidth = max((u_volumetricLightLayerTop - u_volumetricLightLayerBottom) * 0.65, 1.0);\n            float envelope = smoothstep(u_volumetricLightLayerBottom, u_volumetricLightLayerBottom + fadeWidth, height);\n\n            float distanceFade = 1.0 - smoothstep(u_volumetricLightMaxDistance * 0.65,\n                u_volumetricLightMaxDistance, sampleDistance);\n            float extinction = u_volumetricLightDensity * envelope * distanceFade;\n            vec3 incident = fogSolarIrradiance(point) * sampleVolumetricLightSunlight(point)\n                * phase * u_volumetricLightIntensity;\n            float weight = (outputBefore.a * outputAfter.a) * (1.0 - exp(-extinction * (distanceEnd - distanceStart)))\n                * max(dot(incident, vec3(0.2126, 0.7152, 0.0722)), 1e-8);\n            centroidDistanceSum += sampleDistance * weight;\n            centroidWeight += weight;\n            accumulateFog(outputBefore, extinction, max(min(distanceEnd, splitDistance) - distanceStart, 0.0), incident);\n            accumulateFog(outputAfter, extinction, max(distanceEnd - max(distanceStart, splitDistance), 0.0), incident);\n        }\n    }\n    outputDepth.x = centroidWeight > 0.0 ? centroidDistanceSum / centroidWeight : 0.0;\n}\n", qn = "#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n\nin vec2 vUv;\nin vec3 vFogCamera;\nin vec3 vFogRay;\nlayout(location = 0) out vec4 outputBefore;\nlayout(location = 1) out vec4 outputAfter;\nlayout(location = 2) out vec4 outputDepth;\n\nuniform sampler2D u_volumetricLightCurrentBefore;\nuniform sampler2D u_volumetricLightCurrentAfter;\nuniform sampler2D u_volumetricLightCurrentDepth;\nuniform sampler2D u_volumetricLightHistoryBefore;\nuniform sampler2D u_volumetricLightHistoryAfter;\nuniform sampler2D u_volumetricLightHistoryDepth;\nuniform mat4 u_volumetricLightPreviousViewProjection;\nuniform mat4 u_volumetricLightEllipsoid;\nuniform vec3 u_volumetricLightCenter;\nuniform vec3 u_volumetricLightPreviousCamera;\nuniform vec2 u_volumetricLightTexelSize;\nuniform float u_volumetricLightMaxDistance;\nuniform float u_volumetricLightTemporalAlpha;\nuniform bool u_volumetricLightHistoryValid;\n\nfloat fogLuminance(vec3 value) {\n    return dot(value, vec3(0.2126, 0.7152, 0.0722));\n}\n\nvoid main() {\n    vec4 currentBefore = texture(u_volumetricLightCurrentBefore, vUv);\n    vec4 currentAfter = texture(u_volumetricLightCurrentAfter, vUv);\n    vec4 currentDepth = texture(u_volumetricLightCurrentDepth, vUv);\n    outputBefore = currentBefore;\n    outputAfter = currentAfter;\n    outputDepth = currentDepth;\n    if (!u_volumetricLightHistoryValid || currentDepth.x <= 0.0) return;\n\n    vec3 ray = normalize(vFogRay);\n    vec3 world = mat3(u_volumetricLightEllipsoid) * (vFogCamera + ray * currentDepth.x + u_volumetricLightCenter);\n    vec4 previousClip = u_volumetricLightPreviousViewProjection * vec4(world, 1.0);\n    if (previousClip.w <= 0.0) return;\n    vec2 previousUv = previousClip.xy / previousClip.w * 0.5 + 0.5;\n    vec2 margin = u_volumetricLightTexelSize * 0.5;\n    if (any(lessThan(previousUv, margin)) || any(greaterThan(previousUv, 1.0 - margin))) return;\n    vec4 previousDepth = texture(u_volumetricLightHistoryDepth, previousUv);\n    float expectedDistance = length(world - u_volumetricLightPreviousCamera);\n    if (previousDepth.x <= 0.0 || abs(previousDepth.x - expectedDistance) > max(80.0, expectedDistance * 0.06)) return;\n\n    bool currentSky = currentDepth.y >= u_volumetricLightMaxDistance;\n    bool previousSky = previousDepth.y >= u_volumetricLightMaxDistance;\n    if (currentSky != previousSky) return;\n    if (!currentSky && abs(currentDepth.y - previousDepth.y) > max(60.0, currentDepth.y * 0.025)) return;\n    bool currentCloud = currentDepth.w > 0.001;\n    bool previousCloud = previousDepth.w > 0.001;\n    if (currentCloud != previousCloud || abs(currentDepth.w - previousDepth.w) > 0.12) return;\n    if (currentCloud && abs(currentDepth.z - previousDepth.z) > max(80.0, currentDepth.z * 0.025)) return;\n\n    vec4 minimumBefore = currentBefore;\n    vec4 maximumBefore = currentBefore;\n    vec4 minimumAfter = currentAfter;\n    vec4 maximumAfter = currentAfter;\n    for (int y = -1; y <= 1; ++y) {\n        for (int x = -1; x <= 1; ++x) {\n            vec2 uv = clamp(vUv + vec2(x, y) * u_volumetricLightTexelSize, margin, 1.0 - margin);\n            vec4 neighborDepth = texture(u_volumetricLightCurrentDepth, uv);\n            if (abs(neighborDepth.y - currentDepth.y) > max(60.0, currentDepth.y * 0.025)) continue;\n            if (abs(neighborDepth.z - currentDepth.z) > max(80.0, currentDepth.z * 0.025)) continue;\n            vec4 before = texture(u_volumetricLightCurrentBefore, uv);\n            vec4 after = texture(u_volumetricLightCurrentAfter, uv);\n            minimumBefore = min(minimumBefore, before);\n            maximumBefore = max(maximumBefore, before);\n            minimumAfter = min(minimumAfter, after);\n            maximumAfter = max(maximumAfter, after);\n        }\n    }\n    vec4 historyBefore = texture(u_volumetricLightHistoryBefore, previousUv);\n    vec4 historyAfter = texture(u_volumetricLightHistoryAfter, previousUv);\n    float currentLuminance = fogLuminance(currentBefore.rgb + currentAfter.rgb);\n    float previousLuminance = fogLuminance(historyBefore.rgb + historyAfter.rgb);\n\n    if (abs(currentLuminance - previousLuminance) > max(0.002, currentLuminance * 0.45)) return;\n    historyBefore = clamp(historyBefore, minimumBefore, maximumBefore);\n    historyAfter = clamp(historyAfter, minimumAfter, maximumAfter);\n    outputBefore = mix(historyBefore, currentBefore, u_volumetricLightTemporalAlpha);\n    outputAfter = mix(historyAfter, currentAfter, u_volumetricLightTemporalAlpha);\n}\n", Jn = "uniform sampler2D u_volumetricLightBefore;\nuniform sampler2D u_volumetricLightAfter;\nuniform sampler2D u_volumetricLightDepth;\nuniform sampler2D u_volumetricLightSceneDepth;\nuniform sampler2D u_volumetricLightCloudDepth;\nuniform bool u_volumetricLightEnabled;\nuniform float u_volumetricLightMaxDistance;\nuniform mat4 u_volumetricLightInverseProjection;\nuniform mat4 u_volumetricLightInverseView;\nuniform mat4 u_volumetricLightInverseEllipsoid;\nuniform vec3 u_volumetricLightCamera;\nuniform vec3 u_volumetricLightCenter;\nuniform float u_volumetricLightBottomRadius;\nuniform float u_volumetricLightLayerBottom;\nuniform float u_volumetricLightLayerTop;\n\nfloat volumetricLightCompositeSceneDistance(vec2 uv) {\n    float depth = texture(u_volumetricLightSceneDepth, uv).r;\n    if (!betterSkyHasDepth(depth)) return u_volumetricLightMaxDistance + 1.0;\n    vec4 eye = betterSkyEyePosition(uv, depth);\n    return min(length(eye.xyz / eye.w), u_volumetricLightMaxDistance + 1.0);\n}\n\nvec2 volumetricLightCompositeSphere(vec3 origin, vec3 ray, float radius) {\n    float b = dot(origin, ray);\n    float originRadius = length(origin);\n    float discriminant = b * b - (originRadius - radius) * (originRadius + radius);\n    if (discriminant < 0.0) return vec2(-1.0);\n    float root = sqrt(max(discriminant, 0.0));\n    return vec2(-b - root, -b + root);\n}\n\nfloat volumetricLightCompositeFrontFraction(vec2 uv, float sceneDistance, float cloudDistance) {\n    if (cloudDistance >= u_volumetricLightMaxDistance) return 1.0;\n    vec4 eyeRay = u_volumetricLightInverseProjection * vec4(uv * 2.0 - 1.0, 1.0, 1.0);\n    mat3 rotation = mat3(u_volumetricLightInverseEllipsoid);\n    vec3 ray = normalize(rotation * (u_volumetricLightInverseView * vec4(eyeRay.xyz, 0.0)).xyz);\n    vec3 camera = rotation * u_volumetricLightCamera - u_volumetricLightCenter;\n    vec2 outer = volumetricLightCompositeSphere(camera, ray, u_volumetricLightBottomRadius + u_volumetricLightLayerTop);\n    float rayStart = max(outer.x, 0.0);\n    float rayEnd = min(outer.y, min(sceneDistance, u_volumetricLightMaxDistance));\n    if (outer.y <= 0.0 || rayEnd <= rayStart || cloudDistance <= rayStart) return 0.0;\n    if (cloudDistance >= rayEnd) return 1.0;\n    vec2 inner = volumetricLightCompositeSphere(camera, ray, u_volumetricLightBottomRadius + u_volumetricLightLayerBottom);\n    vec2 first = vec2(rayStart, rayEnd);\n    vec2 second = vec2(rayEnd);\n    if (inner.y > rayStart && inner.x < rayEnd && inner.y > inner.x) {\n        first.y = clamp(inner.x, rayStart, rayEnd);\n        second = vec2(clamp(inner.y, rayStart, rayEnd), rayEnd);\n    }\n    float totalOpticalLength = 0.0;\n    float frontOpticalLength = 0.0;\n    float fadeWidth = max((u_volumetricLightLayerTop - u_volumetricLightLayerBottom) * 0.65, 1.0);\n    for (int segment = 0; segment < 2; ++segment) {\n        vec2 interval = segment == 0 ? first : second;\n        float stepLength = max(interval.y - interval.x, 0.0) * 0.125;\n        for (int i = 0; i < 8; ++i) {\n            float distanceStart = interval.x + float(i) * stepLength;\n            float sampleDistance = distanceStart + stepLength * 0.5;\n            float height = length(camera + ray * sampleDistance) - u_volumetricLightBottomRadius;\n            float envelope = smoothstep(u_volumetricLightLayerBottom, u_volumetricLightLayerBottom + fadeWidth, height);\n            envelope *= 1.0 - smoothstep(u_volumetricLightMaxDistance * 0.65,\n                u_volumetricLightMaxDistance, sampleDistance);\n            totalOpticalLength += envelope * stepLength;\n            frontOpticalLength += envelope * clamp(cloudDistance - distanceStart, 0.0, stepLength);\n        }\n    }\n    return totalOpticalLength > 0.0 ? frontOpticalLength / totalOpticalLength : 0.0;\n}\n\nvec3 compositeVolumetricLight(vec2 uv, vec3 baseAtmosphere, vec4 cloud, out float baseTransmittance) {\n\n    baseTransmittance = 1.0 - cloud.a;\n    if (!u_volumetricLightEnabled) return cloud.rgb + (1.0 - cloud.a) * baseAtmosphere;\n    float sceneDistance = volumetricLightCompositeSceneDistance(uv);\n    float cloudDistance = texture(u_volumetricLightCloudDepth, uv).r;\n    bool hasCloud = cloud.a > 0.001 && cloudDistance > 0.0;\n    if (!hasCloud) cloudDistance = u_volumetricLightMaxDistance + 1.0;\n    float frontFraction = volumetricLightCompositeFrontFraction(uv, sceneDistance, cloudDistance);\n    vec2 dimensions = vec2(textureSize(u_volumetricLightBefore, 0));\n    vec2 grid = uv * dimensions - 0.5;\n    vec2 anchor = floor(grid);\n    vec2 fraction = fract(grid);\n    vec4 before = vec4(0.0);\n    vec4 after = vec4(0.0);\n    float weightSum = 0.0;\n\n    vec3 reference = vec3(0.0);\n    float bestError = 1e30;\n    for (int tap = 0; tap < 4; ++tap) {\n        vec2 offset = vec2(tap % 2, tap / 2);\n        vec2 sampleUv = clamp((anchor + offset + 0.5) / dimensions, 0.5 / dimensions, 1.0 - 0.5 / dimensions);\n        vec4 geometry = texture(u_volumetricLightDepth, sampleUv);\n        if (geometry.x < 0.0) continue;\n        float error = abs(geometry.y - sceneDistance);\n        if (error < bestError) {\n            bestError = error;\n            vec4 referenceBefore = texture(u_volumetricLightBefore, sampleUv);\n            reference = referenceBefore.rgb + referenceBefore.a * texture(u_volumetricLightAfter, sampleUv).rgb;\n        }\n    }\n    float referenceLuminance = dot(reference, vec3(0.2126, 0.7152, 0.0722));\n    for (int tap = 0; tap < 4; ++tap) {\n        vec2 offset = vec2(tap % 2, tap / 2);\n        vec2 sampleUv = clamp((anchor + offset + 0.5) / dimensions, 0.5 / dimensions, 1.0 - 0.5 / dimensions);\n        vec4 geometry = texture(u_volumetricLightDepth, sampleUv);\n        if (geometry.x < 0.0) continue;\n        if ((geometry.y >= u_volumetricLightMaxDistance) != (sceneDistance >= u_volumetricLightMaxDistance)) continue;\n        if (geometry.x > sceneDistance + max(5.0, sceneDistance * 0.002)) continue;\n        float sceneError = abs(geometry.y - sceneDistance) / max(30.0, sceneDistance * 0.015);\n        if (sceneError > 3.0) continue;\n        vec4 sampleBefore = texture(u_volumetricLightBefore, sampleUv);\n        vec4 sampleAfter = texture(u_volumetricLightAfter, sampleUv);\n        vec3 totalScattering = sampleBefore.rgb + sampleBefore.a * sampleAfter.rgb;\n        float totalTransmittance = sampleBefore.a * sampleAfter.a;\n        float cloudError = abs(geometry.z - cloudDistance) / max(60.0, cloudDistance * 0.02);\n        if ((geometry.w > 0.001) != hasCloud || cloudError > 1.0 || abs(geometry.w - cloud.a) > 0.12) {\n\n            float frontTransmittance = pow(max(totalTransmittance, 1e-6), frontFraction);\n            float backTransmittance = pow(max(totalTransmittance, 1e-6), 1.0 - frontFraction);\n            vec3 source = totalScattering / max(1.0 - totalTransmittance, 1e-6);\n            sampleBefore = vec4(source * (1.0 - frontTransmittance), frontTransmittance);\n            sampleAfter = vec4(source * (1.0 - backTransmittance), backTransmittance);\n        }\n        float luminance = dot(totalScattering, vec3(0.2126, 0.7152, 0.0722));\n        float brightnessWeight = 1.0 / (1.0 + abs(luminance - referenceLuminance) / max(0.002, referenceLuminance * 0.5));\n        vec2 bilinear = mix(1.0 - fraction, fraction, offset);\n        float weight = max(bilinear.x * bilinear.y, 1e-5) * exp(-sceneError * sceneError) * brightnessWeight;\n        before += sampleBefore * weight;\n        after += sampleAfter * weight;\n        weightSum += weight;\n    }\n    if (weightSum <= 1e-6) return cloud.rgb + (1.0 - cloud.a) * baseAtmosphere;\n    before /= weightSum;\n    after /= weightSum;\n    baseTransmittance *= before.a * after.a;\n    return before.rgb + before.a * (cloud.rgb + (1.0 - cloud.a) * (after.rgb + after.a * baseAtmosphere));\n}\n", Yn = Object.freeze({
  low: {
    scale: 0.25,
    steps: 24
  },
  balanced: {
    scale: 0.5,
    steps: 48
  },
  high: {
    scale: 0.5,
    steps: 64
  }
}), Xn = Object.freeze({
  mode: "off",
  density: 8e-6,
  intensity: 2,
  layerDepth: 2400,
  maxDistance: 16e3,
  anisotropy: 0.55,
  quality: "balanced"
});
function Zn(e3, t2, n2 = 0, r2 = Infinity) {
  return Number.isFinite(e3) ? Math.min(r2, Math.max(n2, e3)) : t2;
}
var Qn = class {
  constructor(e3, { pipeline: t2, shadowPass: i2 } = {}) {
    this._scene = e3, this.pipeline = t2, this.shadowPass = i2, this.options = { ...Xn }, this._inverseProjection = new b(), this._previousViewProjection = new b(), this._currentViewProjection = new b(), this._previousProjection = new b(), this._center = new r(), this._sunDirection = new r(), this._previousSunDirection = new r(), this._previousCameraPosition = new r(), this._previousCameraDirection = new r(), this._previousCameraUp = new r(), this._texelSize = new n(1, 1), this._historyTextures = [], this._historyValid = false, this._rendered = false, this._historyIndex = 0, this._frame = 0, this._temporalAlpha = 1, this._layerBottom = 0, this._layerTop = 0, this._byteLength = 0;
    let a2 = () => e3.context.defaultTexture;
    this.uniformMap = {
      betterSkyLinearDepth: () => t2.sceneDepth?.linear ?? false,
      u_volumetricLightBefore: () => this.beforeColorTexture ?? a2(),
      u_volumetricLightAfter: () => this.afterColorTexture ?? a2(),
      u_volumetricLightDepth: () => this.depthTexture ?? a2(),
      u_volumetricLightEnabled: () => this.ready,
      u_volumetricLightMaxDistance: () => this.options.maxDistance,
      u_volumetricLightSceneDepth: () => this._sceneDepth ?? a2(),
      u_volumetricLightCloudDepth: () => t2.cloudMaterialPass._cloudResolveDepthHistoryBuffer ?? a2(),
      u_volumetricLightInverseProjection: () => this._inverseProjection,
      u_volumetricLightInverseView: () => e3.context.uniformState.inverseView,
      u_volumetricLightInverseEllipsoid: () => t2._inverseEllipsoidMatrix,
      u_volumetricLightCamera: () => e3.camera.positionWC,
      u_volumetricLightCenter: () => this._center,
      u_volumetricLightBottomRadius: () => t2.atmosphere.bottomRadius,
      u_volumetricLightLayerBottom: () => this._layerBottom,
      u_volumetricLightLayerTop: () => this._layerTop
    }, this._renderUniformMap = {
      ...i2.uniformMap,
      ...this.uniformMap,
      u_volumetricLightInverseProjection: () => this._inverseProjection,
      u_volumetricLightInverseView: () => e3.context.uniformState.inverseView,
      u_volumetricLightInverseEllipsoid: () => t2._inverseEllipsoidMatrix,
      u_volumetricLightEllipsoid: () => t2.ellipsoidMatrix,
      u_volumetricLightCamera: () => e3.camera.positionWC,
      u_volumetricLightCenter: () => this._center,
      u_volumetricLightBottomRadius: () => t2.atmosphere.bottomRadius,
      u_volumetricLightTopRadius: () => t2.atmosphere.topRadius,
      u_volumetricLightAtmosphereTransmittance: () => t2._u_transmittance_texture ?? a2(),
      u_volumetricLightCloudColor: () => t2.cloudMaterialPass._colorResolveHistoryBuffer ?? a2(),
      u_volumetricLightCloudVisibility: () => t2.cloudVisibility,
      u_volumetricLightLayerBottom: () => this._layerBottom,
      u_volumetricLightLayerTop: () => this._layerTop,
      u_volumetricLightDensity: () => this.options.density,
      u_volumetricLightIntensity: () => this.options.intensity,
      u_volumetricLightAnisotropy: () => this.options.anisotropy,
      u_volumetricLightSunAngularRadius: () => t2.atmosphere.sunAngularRadius,
      u_volumetricLightSolarIrradiance: () => t2.atmosphere.solarIrradiance,
      u_volumetricLightSunRadianceToRelativeLuminance: () => t2.atmosphere.sunRadianceToRelativeLuminance,
      u_volumetricLightSunDirection: () => this._sunDirection,
      u_volumetricLightStepCount: () => Yn[this.options.quality].steps,
      u_volumetricLightFrame: () => this._frame,
      u_volumetricLightCurrentBefore: () => this._current.before,
      u_volumetricLightCurrentAfter: () => this._current.after,
      u_volumetricLightCurrentDepth: () => this._current.depth,
      u_volumetricLightHistoryBefore: () => this._history[this._historyIndex].before,
      u_volumetricLightHistoryAfter: () => this._history[this._historyIndex].after,
      u_volumetricLightHistoryDepth: () => this._history[this._historyIndex].depth,
      u_volumetricLightHistoryValid: () => this._historyValid,
      u_volumetricLightPreviousViewProjection: () => this._previousViewProjection,
      u_volumetricLightPreviousCamera: () => this._previousCameraPosition,
      u_volumetricLightTexelSize: () => this._texelSize,
      u_volumetricLightTemporalAlpha: () => this._temporalAlpha
    };
  }
  get ready() {
    return this.options.mode === "volumetric" && this._rendered && this.shadowPass.ready;
  }
  get beforeColorTexture() {
    return this._history?.[this._historyIndex].before;
  }
  get afterColorTexture() {
    return this._history?.[this._historyIndex].after;
  }
  get depthTexture() {
    return this._history?.[this._historyIndex].depth;
  }
  get byteLength() {
    return this._byteLength;
  }
  setOptions(e3 = {}) {
    let t2 = this.options, n2 = {
      mode: [
        "volumetric",
        "legacy",
        "off"
      ].includes(e3.mode) ? e3.mode : t2.mode,
      quality: Object.hasOwn(Yn, e3.quality) ? e3.quality : t2.quality,
      density: Zn(e3.density, t2.density),
      intensity: Zn(e3.intensity, t2.intensity),
      layerDepth: Zn(e3.layerDepth, t2.layerDepth, Number.MIN_VALUE),
      maxDistance: Zn(e3.maxDistance, t2.maxDistance, Number.MIN_VALUE),
      anisotropy: Zn(e3.anisotropy, t2.anisotropy, 0, 0.9)
    };
    Object.keys(n2).some((e4) => n2[e4] !== t2[e4]) && this.invalidateHistory(), this.options = n2, (n2.quality !== t2.quality || n2.mode !== "volumetric") && this._releaseRenderTargets(), n2.mode !== "volumetric" && this._destroyCommands();
  }
  invalidateHistory() {
    this._historyValid = false, this._rendered = false;
  }
  _createTarget(t2, n2, r2) {
    let i2 = new D({
      minificationFilter: k.NEAREST,
      magnificationFilter: ce.NEAREST
    }), a2 = (e3) => new O({
      context: t2,
      width: n2,
      height: r2,
      pixelFormat: C.RGBA,
      pixelDatatype: e3,
      sampler: i2,
      flipY: false
    }), o2 = {
      before: a2(S.HALF_FLOAT),
      after: a2(S.HALF_FLOAT),
      depth: a2(S.FLOAT)
    };
    return o2.passState = new x(t2), o2.passState.viewport = new e(0, 0, n2, r2), o2.passState.framebuffer = new m({
      context: t2,
      colorTextures: [
        o2.before,
        o2.after,
        o2.depth
      ],
      destroyAttachments: false
    }), o2;
  }
  _ensureResources(e3) {
    let t2 = !!this.pipeline._useLogDepth;
    this._useLogDepth !== t2 && (this._destroyCommands(), this.invalidateHistory(), this._useLogDepth = t2);
    let n2 = Yn[this.options.quality].scale, r2 = Math.max(1, Math.ceil(this._scene.drawingBufferWidth * n2)), i2 = Math.max(1, Math.ceil(this._scene.drawingBufferHeight * n2));
    if ((!this._current || this._width !== r2 || this._height !== i2 || this._fullWidth !== this._scene.drawingBufferWidth || this._fullHeight !== this._scene.drawingBufferHeight) && (this._releaseRenderTargets(), this._width = r2, this._height = i2, this._fullWidth = this._scene.drawingBufferWidth, this._fullHeight = this._scene.drawingBufferHeight, this._texelSize.x = 1 / r2, this._texelSize.y = 1 / i2, this._current = this._createTarget(e3, r2, i2), this._history = [this._createTarget(e3, r2, i2), this._createTarget(e3, r2, i2)], this._historyIndex = 0, this._byteLength = r2 * i2 * 32 * 3), !this._drawCommand) {
      let t3 = ne.fromCache({
        depthTest: { enabled: false },
        depthMask: false
      });
      this._drawCommand = e3.createViewportQuadCommand(new oe({
        defines: this._useLogDepth ? ["LOG_DEPTH"] : [],
        sources: [Je + Kn.replace("/*__VOLUMETRIC_LIGHT_SUNLIGHT__*/", Bn)]
      }), {
        uniformMap: this._renderUniformMap,
        renderState: t3
      }, Gn), this._resolveCommand = e3.createViewportQuadCommand(new oe({
        defines: [],
        sources: [qn]
      }), {
        uniformMap: this._renderUniformMap,
        renderState: t3
      }, Gn);
    }
  }
  _updateEnvelope() {
    let e3 = this.pipeline.cloudMaterialPass, t2 = Infinity;
    for (let n3 of [
      "x",
      "y",
      "z",
      "w"
    ]) e3.shadowLayerMask[n3] <= 0 || e3.densityScales[n3] <= 0 || e3.maxLayerHeights[n3] <= e3.minLayerHeights[n3] || (t2 = Math.min(t2, e3.minLayerHeights[n3]));
    if (!Number.isFinite(t2)) return false;
    let n2 = Math.max(0, t2 - this.options.layerDepth);
    return (t2 !== this._layerTop || n2 !== this._layerBottom) && this.invalidateHistory(), this._layerTop = t2, this._layerBottom = n2, true;
  }
  _prepareHistory(e3) {
    let t2 = this._scene.camera, n2 = e3.uniformState.projection, i2 = e3.uniformState.sunDirectionWC, a2 = this.pipeline.shadowMaterialPass._altitudeCorrection ?? r.ZERO;
    r.add(this.pipeline._ellipsoidCenter, a2, this._center), b.multiplyByPointAsVector(this.pipeline._inverseEllipsoidMatrix, i2, this._sunDirection), r.normalize(this._sunDirection, this._sunDirection);
    let o2 = [
      this.pipeline.localWeatherTexture,
      this.pipeline.shapeTexture,
      this.pipeline.shapeDetailTexture,
      this.pipeline._u_transmittance_texture
    ], s2 = this.shadowPass.historyGeneration;
    (o2.some((e4, t3) => e4 !== this._historyTextures[t3]) || s2 !== this._shadowGeneration) && (this.invalidateHistory(), this._historyTextures = o2, this._shadowGeneration = s2);
    let c2 = r.distance(t2.positionWC, this._previousCameraPosition), l2 = r.dot(t2.directionWC, this._previousCameraDirection), u2 = r.dot(t2.upWC, this._previousCameraUp);
    this._historyValid && (this._previousSceneMode !== this._scene.mode || !b.equalsEpsilon(n2, this._previousProjection, 1e-6) || c2 > 1e3 || l2 < 0.97 || u2 < 0.97 || r.dot(i2, this._previousSunDirection) < 0.999999) && this.invalidateHistory();
    let d2 = c2 > 0.1 || l2 < 0.9999999 || u2 < 0.9999999;
    this._temporalAlpha = d2 ? 0.4 : 0.16, b.inverse(n2, this._inverseProjection), b.multiply(n2, e3.uniformState.view, this._currentViewProjection);
  }
  execute(e3, t2, n2, i2) {
    if (this.options.mode !== "volumetric") return;
    if (!this.shadowPass.ready || !this.pipeline._u_transmittance_texture || !n2 || !this._updateEnvelope()) {
      this.invalidateHistory();
      return;
    }
    this._sceneDepth = n2, this._ensureResources(e3), this._prepareHistory(e3), this._drawCommand.execute(e3, this._current.passState);
    let a2 = 1 - this._historyIndex;
    this._resolveCommand.execute(e3, this._history[a2].passState), this._historyIndex = a2;
    let o2 = this._scene.camera;
    b.clone(this._currentViewProjection, this._previousViewProjection), b.clone(e3.uniformState.projection, this._previousProjection), r.clone(o2.positionWC, this._previousCameraPosition), r.clone(o2.directionWC, this._previousCameraDirection), r.clone(o2.upWC, this._previousCameraUp), r.clone(e3.uniformState.sunDirectionWC, this._previousSunDirection), this._previousSceneMode = this._scene.mode, this._historyValid = true, this._rendered = true, this._frame = (this._frame + 1) % 1024;
  }
  _releaseRenderTargets() {
    this.invalidateHistory();
    for (let e3 of [this._current, ...this._history ?? []]) e3 && (e3.passState.framebuffer.destroy(), e3.before.destroy(), e3.after.destroy(), e3.depth.destroy());
    this._current = void 0, this._history = void 0, this._byteLength = 0;
  }
  _destroyCommands() {
    for (let e3 of [this._drawCommand, this._resolveCommand]) e3?.shaderProgram?.destroy();
    this._drawCommand = void 0, this._resolveCommand = void 0;
  }
  destroy() {
    return this._releaseRenderTargets(), this._destroyCommands(), me(this);
  }
  isDestroyed() {
    return false;
  }
}, $n = "\n#version 300 es\n#define attribute in\n#define varying out\n#define texture2D texture\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME DownsampleThresholdMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 modelMatrix;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\nuniform mat3 normalMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\n#ifdef USE_INSTANCING\n    attribute mat4 instanceMatrix;\n#endif\n#ifdef USE_INSTANCING_COLOR\n    attribute vec3 instanceColor;\n#endif\n#ifdef USE_INSTANCING_MORPH\n    uniform sampler2D morphTexture;\n#endif\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv;\n#ifdef USE_UV1\n    attribute vec2 uv1;\n#endif\n#ifdef USE_UV2\n    attribute vec2 uv2;\n#endif\n#ifdef USE_UV3\n    attribute vec2 uv3;\n#endif\n#ifdef USE_TANGENT\n    attribute vec4 tangent;\n#endif\n#if defined( USE_COLOR_ALPHA )\n    attribute vec4 color;\n    #elif defined( USE_COLOR )\n    attribute vec3 color;\n#endif\n#ifdef USE_SKINNING\n    attribute vec4 skinIndex;\n    attribute vec4 skinWeight;\n#endif\n\nuniform vec2 texelSize;\nout vec2 vCenterUv1;\nout vec2 vCenterUv2;\nout vec2 vCenterUv3;\nout vec2 vCenterUv4;\nout vec2 vRowUv1;\nout vec2 vRowUv2;\nout vec2 vRowUv3;\nout vec2 vRowUv4;\nout vec2 vRowUv5;\nout vec2 vRowUv6;\nout vec2 vRowUv7;\nout vec2 vRowUv8;\nout vec2 vRowUv9;\nvoid main() {\n    vec2 uv = position.xy * 0.5 + 0.5;\n    vCenterUv1 = uv + texelSize * vec2(-1.0, 1.0);\n    vCenterUv2 = uv + texelSize * vec2(1.0, 1.0);\n    vCenterUv3 = uv + texelSize * vec2(-1.0, -1.0);\n    vCenterUv4 = uv + texelSize * vec2(1.0, -1.0);\n    vRowUv1 = uv + texelSize * vec2(-2.0, 2.0);\n    vRowUv2 = uv + texelSize * vec2(0.0, 2.0);\n    vRowUv3 = uv + texelSize * vec2(2.0, 2.0);\n    vRowUv4 = uv + texelSize * vec2(-2.0, 0.0);\n    vRowUv5 = uv + texelSize;\n    vRowUv6 = uv + texelSize * vec2(2.0, 0.0);\n    vRowUv7 = uv + texelSize * vec2(-2.0, -2.0);\n    vRowUv8 = uv + texelSize * vec2(0.0, -2.0);\n    vRowUv9 = uv + texelSize * vec2(2.0, -2.0);\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", er = "\n#version 300 es\n#define varying in\n#define texture2D texture\n#define textureCube texture\n#define texture2DProj textureProj\n#define texture2DLodEXT textureLod\n#define texture2DProjLodEXT textureProjLod\n#define textureCubeLodEXT textureLod\n#define texture2DGradEXT textureGrad\n#define texture2DProjGradEXT textureProjGrad\n#define textureCubeGradEXT textureGrad\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME DownsampleThresholdMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\n#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n    #define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nfloat pow2( const in float x ) {\n    return x*x;\n}\nvec3 pow2( const in vec3 x ) {\n    return x*x;\n}\nfloat pow3( const in float x ) {\n    return x*x*x;\n}\nfloat pow4( const in float x ) {\n    float x2 = x*x;\n    return x2*x2;\n}\nfloat max3( const in vec3 v ) {\n    return max( max( v.x, v.y ), v.z );\n}\nfloat average( const in vec3 v ) {\n    return dot( v, vec3( 0.3333333 ) );\n}\nhighp float rand( const in vec2 uv ) {\n    const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n    highp float dt = dot( uv.xy, vec2( a, b ) ), sn = mod( dt, PI );\n    return fract( sin( sn ) * c );\n}\n#ifdef HIGH_PRECISION\n    float precisionSafeLength( vec3 v ) {\n        return length( v );\n    }\n#else\n    float precisionSafeLength( vec3 v ) {\n        float maxComponent = max3( abs( v ) );\n        return length( v / maxComponent ) * maxComponent;\n    }\n#endif\nstruct IncidentLight {\n    vec3 color;\n    vec3 direction;\n    bool visible;\n};\nstruct ReflectedLight {\n    vec3 directDiffuse;\n    vec3 directSpecular;\n    vec3 indirectDiffuse;\n    vec3 indirectSpecular;\n};\n#ifdef USE_ALPHAHASH\n    varying vec3 vPosition;\n#endif\nvec3 transformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );\n}\nvec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );\n}\nmat3 transposeMat3( const in mat3 m ) {\n    mat3 tmp;\n    tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );\n    tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );\n    tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );\n    return tmp;\n}\nbool isPerspectiveMatrix( mat4 m ) {\n    return m[ 2 ][ 3 ] == - 1.0;\n}\nvec2 equirectUv( in vec3 dir ) {\n    float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;\n    float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;\n    return vec2( u, v );\n}\nvec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n    return RECIPROCAL_PI * diffuseColor;\n}\nvec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\nfloat F_Schlick( const in float f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\n\nuniform sampler2D inputBuffer;\nuniform float thresholdLevel;\nuniform float thresholdRange;\nin vec2 vCenterUv1;\nin vec2 vCenterUv2;\nin vec2 vCenterUv3;\nin vec2 vCenterUv4;\nin vec2 vRowUv1;\nin vec2 vRowUv2;\nin vec2 vRowUv3;\nin vec2 vRowUv4;\nin vec2 vRowUv5;\nin vec2 vRowUv6;\nin vec2 vRowUv7;\nin vec2 vRowUv8;\nin vec2 vRowUv9;\nfloat clampToBorder(const vec2 uv) {\n    return float(uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0);\n}\n\nvoid main() {\n    vec3 color = 0.125 * texture(inputBuffer, vec2(vRowUv5)).rgb;\n    vec4 weight = 0.03125 *\n    vec4(\n    clampToBorder(vRowUv1), clampToBorder(vRowUv3), clampToBorder(vRowUv7), clampToBorder(vRowUv9)\n    );\n    color += weight.x * texture(inputBuffer, vec2(vRowUv1)).rgb;\n    color += weight.y * texture(inputBuffer, vec2(vRowUv3)).rgb;\n    color += weight.z * texture(inputBuffer, vec2(vRowUv7)).rgb;\n    color += weight.w * texture(inputBuffer, vec2(vRowUv9)).rgb;\n    weight = 0.0625 *\n    vec4(\n    clampToBorder(vRowUv2), clampToBorder(vRowUv4), clampToBorder(vRowUv6), clampToBorder(vRowUv8)\n    );\n    color += weight.x * texture(inputBuffer, vec2(vRowUv2)).rgb;\n    color += weight.y * texture(inputBuffer, vec2(vRowUv4)).rgb;\n    color += weight.z * texture(inputBuffer, vec2(vRowUv6)).rgb;\n    color += weight.w * texture(inputBuffer, vec2(vRowUv8)).rgb;\n    weight = 0.125 *\n    vec4(\n    clampToBorder(vRowUv2), clampToBorder(vRowUv4), clampToBorder(vRowUv6), clampToBorder(vRowUv8)\n    );\n    color += weight.x * texture(inputBuffer, vec2(vCenterUv1)).rgb;\n    color += weight.y * texture(inputBuffer, vec2(vCenterUv2)).rgb;\n    color += weight.z * texture(inputBuffer, vec2(vCenterUv3)).rgb;\n    color += weight.w * texture(inputBuffer, vec2(vCenterUv4)).rgb;\n    \n\n    \n\n    if (any(isnan(color))) {\n        out_FragColor = vec4(vec3(0.0), 1.0);\n        return;\n    }\n    float l = luminance(color);\n    float scale = saturate(smoothstep(thresholdLevel, thresholdLevel + thresholdRange, l));\n    out_FragColor = vec4(color * scale, 1.0);\n}\n", tr = $n, nr = er, rr = "\n#version 300 es\n\n#define attribute in\n#define varying out\n#define texture2D texture\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME DownsamplingMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 modelMatrix;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\nuniform mat3 normalMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\n#ifdef USE_INSTANCING\n    attribute mat4 instanceMatrix;\n#endif\n#ifdef USE_INSTANCING_COLOR\n    attribute vec3 instanceColor;\n#endif\n#ifdef USE_INSTANCING_MORPH\n    uniform sampler2D morphTexture;\n#endif\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv;\n#ifdef USE_UV1\n    attribute vec2 uv1;\n#endif\n#ifdef USE_UV2\n    attribute vec2 uv2;\n#endif\n#ifdef USE_UV3\n    attribute vec2 uv3;\n#endif\n#ifdef USE_TANGENT\n    attribute vec4 tangent;\n#endif\n#if defined( USE_COLOR_ALPHA )\n    attribute vec4 color;\n    #elif defined( USE_COLOR )\n    attribute vec3 color;\n#endif\n#ifdef USE_SKINNING\n    attribute vec4 skinIndex;\n    attribute vec4 skinWeight;\n#endif\n\nuniform vec2 texelSize;\nvarying vec2 vUv;\nvarying vec2 vUv00;\nvarying vec2 vUv01;\nvarying vec2 vUv02;\nvarying vec2 vUv03;\nvarying vec2 vUv04;\nvarying vec2 vUv05;\nvarying vec2 vUv06;\nvarying vec2 vUv07;\nvarying vec2 vUv08;\nvarying vec2 vUv09;\nvarying vec2 vUv10;\nvarying vec2 vUv11;\nvoid main() {\n    vUv = position.xy*0.5+0.5;\n    vUv00 = vUv+texelSize*vec2(-1.0, 1.0);\n    vUv01 = vUv+texelSize*vec2(1.0, 1.0);\n    vUv02 = vUv+texelSize*vec2(-1.0, -1.0);\n    vUv03 = vUv+texelSize*vec2(1.0, -1.0);\n    vUv04 = vUv+texelSize*vec2(-2.0, 2.0);\n    vUv05 = vUv+texelSize*vec2(0.0, 2.0);\n    vUv06 = vUv+texelSize*vec2(2.0, 2.0);\n    vUv07 = vUv+texelSize*vec2(-2.0, 0.0);\n    vUv08 = vUv+texelSize*vec2(2.0, 0.0);\n    vUv09 = vUv+texelSize*vec2(-2.0, -2.0);\n    vUv10 = vUv+texelSize*vec2(0.0, -2.0);\n    vUv11 = vUv+texelSize*vec2(2.0, -2.0);\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", ir = "\n#version 300 es\n#define varying in\n#define texture2D texture\n#define textureCube texture\n#define texture2DProj textureProj\n#define texture2DLodEXT textureLod\n#define texture2DProjLodEXT textureProjLod\n#define textureCubeLodEXT textureLod\n#define texture2DGradEXT textureGrad\n#define texture2DProjGradEXT textureProjGrad\n#define textureCubeGradEXT textureGrad\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME DownsamplingMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\nuniform sampler2D inputBuffer;\n#define WEIGHT_INNER 0.125\n#define WEIGHT_OUTER 0.0555555\nvarying vec2 vUv;\nvarying vec2 vUv00;\nvarying vec2 vUv01;\nvarying vec2 vUv02;\nvarying vec2 vUv03;\nvarying vec2 vUv04;\nvarying vec2 vUv05;\nvarying vec2 vUv06;\nvarying vec2 vUv07;\nvarying vec2 vUv08;\nvarying vec2 vUv09;\nvarying vec2 vUv10;\nvarying vec2 vUv11;\nfloat clampToBorder(const in vec2 uv) {\n    return float(uv.s >= 0.0&&uv.s <= 1.0&&uv.t >= 0.0&&uv.t <= 1.0);\n}\nvoid main() {\n    vec4 c = vec4(0.0);\n    vec4 w = WEIGHT_INNER*vec4(clampToBorder(vUv00), clampToBorder(vUv01), clampToBorder(vUv02), clampToBorder(vUv03));\n    c += w.x*texture2D(inputBuffer, vUv00);\n    c += w.y*texture2D(inputBuffer, vUv01);\n    c += w.z*texture2D(inputBuffer, vUv02);\n    c += w.w*texture2D(inputBuffer, vUv03);\n    w = WEIGHT_OUTER*vec4(clampToBorder(vUv04), clampToBorder(vUv05), clampToBorder(vUv06), clampToBorder(vUv07));\n    c += w.x*texture2D(inputBuffer, vUv04);\n    c += w.y*texture2D(inputBuffer, vUv05);\n    c += w.z*texture2D(inputBuffer, vUv06);\n    c += w.w*texture2D(inputBuffer, vUv07);\n    w = WEIGHT_OUTER*vec4(clampToBorder(vUv08), clampToBorder(vUv09), clampToBorder(vUv10), clampToBorder(vUv11));\n    c += w.x*texture2D(inputBuffer, vUv08);\n    c += w.y*texture2D(inputBuffer, vUv09);\n    c += w.z*texture2D(inputBuffer, vUv10);\n    c += w.w*texture2D(inputBuffer, vUv11);\n    c += WEIGHT_OUTER*texture2D(inputBuffer, vUv);\n    out_FragColor = c;\n    out_FragColor = linearToOutputTexel( out_FragColor );\n}\n", ar = rr, or = ir;
function sr(e3, t2, n2, r2, i2) {
  let a2 = { texelSize: () => r2 };
  a2.inputBuffer = e3 === 1 ? function() {
    return t2;
  } : t2.name;
  let o2 = new K({
    name: "czm_downsamplingMaterial" + e3,
    fragmentShader: or,
    vertexShader: ar,
    uniforms: a2,
    pixelDatatype: S.HALF_FLOAT,
    textureScale: n2,
    sampleMode: T.LINEAR
  });
  return i2 ? new w({
    name: o2.name + "_" + t2.name,
    inputPreviousStageTexture: false,
    stages: [t2, o2]
  }) : o2;
}
var cr = "\n#version 300 es\n\n#define attribute in\n#define varying out\n#define texture2D texture\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME UpsamplingMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 modelMatrix;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\nuniform mat3 normalMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\n#ifdef USE_INSTANCING\n    attribute mat4 instanceMatrix;\n#endif\n#ifdef USE_INSTANCING_COLOR\n    attribute vec3 instanceColor;\n#endif\n#ifdef USE_INSTANCING_MORPH\n    uniform sampler2D morphTexture;\n#endif\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv;\n#ifdef USE_UV1\n    attribute vec2 uv1;\n#endif\n#ifdef USE_UV2\n    attribute vec2 uv2;\n#endif\n#ifdef USE_UV3\n    attribute vec2 uv3;\n#endif\n#ifdef USE_TANGENT\n    attribute vec4 tangent;\n#endif\n#if defined( USE_COLOR_ALPHA )\n    attribute vec4 color;\n    #elif defined( USE_COLOR )\n    attribute vec3 color;\n#endif\n#ifdef USE_SKINNING\n    attribute vec4 skinIndex;\n    attribute vec4 skinWeight;\n#endif\n\nuniform vec2 texelSize;\nvarying vec2 vUv;\nvarying vec2 vUv0;\nvarying vec2 vUv1;\nvarying vec2 vUv2;\nvarying vec2 vUv3;\nvarying vec2 vUv4;\nvarying vec2 vUv5;\nvarying vec2 vUv6;\nvarying vec2 vUv7;\nvoid main() {\n    vUv = position.xy*0.5+0.5;\n    vUv0 = vUv+texelSize*vec2(-1.0, 1.0);\n    vUv1 = vUv+texelSize*vec2(0.0, 1.0);\n    vUv2 = vUv+texelSize*vec2(1.0, 1.0);\n    vUv3 = vUv+texelSize*vec2(-1.0, 0.0);\n    vUv4 = vUv+texelSize*vec2(1.0, 0.0);\n    vUv5 = vUv+texelSize*vec2(-1.0, -1.0);\n    vUv6 = vUv+texelSize*vec2(0.0, -1.0);\n    vUv7 = vUv+texelSize*vec2(1.0, -1.0);\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", lr = "\n#version 300 es\n#define varying in\n#define texture2D texture\n#define textureCube texture\n#define texture2DProj textureProj\n#define texture2DLodEXT textureLod\n#define texture2DProjLodEXT textureProjLod\n#define textureCubeLodEXT textureLod\n#define texture2DGradEXT textureGrad\n#define texture2DProjGradEXT textureProjGrad\n#define textureCubeGradEXT textureGrad\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME UpsamplingMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\nuniform sampler2D inputBuffer;\nuniform sampler2D supportBuffer;\nuniform float radius;\nvarying vec2 vUv;\nvarying vec2 vUv0;\nvarying vec2 vUv1;\nvarying vec2 vUv2;\nvarying vec2 vUv3;\nvarying vec2 vUv4;\nvarying vec2 vUv5;\nvarying vec2 vUv6;\nvarying vec2 vUv7;\nvoid main() {\n    vec4 c = vec4(0.0);\n    c += texture2D(inputBuffer, vUv0)*0.0625;\n    c += texture2D(inputBuffer, vUv1)*0.125;\n    c += texture2D(inputBuffer, vUv2)*0.0625;\n    c += texture2D(inputBuffer, vUv3)*0.125;\n    c += texture2D(inputBuffer, vUv)*0.25;\n    c += texture2D(inputBuffer, vUv4)*0.125;\n    c += texture2D(inputBuffer, vUv5)*0.0625;\n    c += texture2D(inputBuffer, vUv6)*0.125;\n    c += texture2D(inputBuffer, vUv7)*0.0625;\n    vec4 baseColor = texture2D(supportBuffer, vUv);\n    out_FragColor = mix(baseColor, c, radius);\n    out_FragColor = linearToOutputTexel( out_FragColor );\n}\n", ur = cr, dr = lr;
function fr(e3, t2, n2, r2, i2, a2) {
  let o2 = new K({
    name: "czm_upsamplingMaterial" + e3,
    fragmentShader: dr,
    vertexShader: ur,
    uniforms: {
      inputBuffer: t2.name,
      supportBuffer: n2.name,
      texelSize: () => i2,
      radius: () => 0.85
    },
    pixelDatatype: S.HALF_FLOAT,
    textureScale: r2,
    sampleMode: T.LINEAR
  });
  return new w({
    name: o2.name + "_" + t2.name + "_" + n2.name,
    inputPreviousStageTexture: false,
    stages: [t2, o2]
  });
}
var pr = "\n#version 300 es\n\n#define attribute in\n#define varying out\n#define texture2D texture\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME KawaseBlurMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 modelMatrix;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\nuniform mat3 normalMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\n#ifdef USE_INSTANCING\n    attribute mat4 instanceMatrix;\n#endif\n#ifdef USE_INSTANCING_COLOR\n    attribute vec3 instanceColor;\n#endif\n#ifdef USE_INSTANCING_MORPH\n    uniform sampler2D morphTexture;\n#endif\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv;\n#ifdef USE_UV1\n    attribute vec2 uv1;\n#endif\n#ifdef USE_UV2\n    attribute vec2 uv2;\n#endif\n#ifdef USE_UV3\n    attribute vec2 uv3;\n#endif\n#ifdef USE_TANGENT\n    attribute vec4 tangent;\n#endif\n#if defined( USE_COLOR_ALPHA )\n    attribute vec4 color;\n    #elif defined( USE_COLOR )\n    attribute vec3 color;\n#endif\n#ifdef USE_SKINNING\n    attribute vec4 skinIndex;\n    attribute vec4 skinWeight;\n#endif\n\nuniform vec4 texelSize;\nuniform float kernel;\nuniform float scale;\nvarying vec2 vUv0;\nvarying vec2 vUv1;\nvarying vec2 vUv2;\nvarying vec2 vUv3;\nvoid main() {\n    vec2 uv = position.xy*0.5+0.5;\n    vec2 dUv = (texelSize.xy*vec2(kernel)+texelSize.zw)*scale;\n    vUv0 = vec2(uv.x-dUv.x, uv.y+dUv.y);\n    vUv1 = vec2(uv.x+dUv.x, uv.y+dUv.y);\n    vUv2 = vec2(uv.x+dUv.x, uv.y-dUv.y);\n    vUv3 = vec2(uv.x-dUv.x, uv.y-dUv.y);\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", mr = "\n#version 300 es\n#define varying in\n#define texture2D texture\n#define textureCube texture\n#define texture2DProj textureProj\n#define texture2DLodEXT textureLod\n#define texture2DProjLodEXT textureProjLod\n#define textureCubeLodEXT textureLod\n#define texture2DGradEXT textureGrad\n#define texture2DProjGradEXT textureProjGrad\n#define textureCubeGradEXT textureGrad\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME KawaseBlurMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\nuniform sampler2D inputBuffer;\nvarying vec2 vUv0;\nvarying vec2 vUv1;\nvarying vec2 vUv2;\nvarying vec2 vUv3;\nvoid main() {\n    vec4 sum = texture2D(inputBuffer, vUv0);\n    sum += texture2D(inputBuffer, vUv1);\n    sum += texture2D(inputBuffer, vUv2);\n    sum += texture2D(inputBuffer, vUv3);\n    out_FragColor = sum*0.25;\n    out_FragColor = linearToOutputTexel( out_FragColor );\n}\n", hr = pr, gr = mr;
function _r(e3, t2, n2, r2, i2, a2, o2) {
  let s2 = {
    texelSize: () => r2,
    kernel: () => i2,
    scale: () => a2
  };
  s2.inputBuffer = e3 === 0 ? function() {
    return t2;
  } : t2.name;
  let c2 = new K({
    name: "czm_kawaseBlurMaterial" + e3,
    fragmentShader: gr,
    vertexShader: hr,
    uniforms: s2,
    pixelDatatype: S.HALF_FLOAT,
    textureScale: n2,
    sampleMode: T.LINEAR
  });
  return o2 ? new w({
    name: c2.name + "_" + t2.name,
    inputPreviousStageTexture: false,
    stages: [t2, c2]
  }) : c2;
}
var vr = "\n#version 300 es\n#define attribute in\n#define varying out\n#define texture2D texture\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME CopyMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 modelMatrix;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\nuniform mat3 normalMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\n#ifdef USE_INSTANCING\n    attribute mat4 instanceMatrix;\n#endif\n#ifdef USE_INSTANCING_COLOR\n    attribute vec3 instanceColor;\n#endif\n#ifdef USE_INSTANCING_MORPH\n    uniform sampler2D morphTexture;\n#endif\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv;\n#ifdef USE_UV1\n    attribute vec2 uv1;\n#endif\n#ifdef USE_UV2\n    attribute vec2 uv2;\n#endif\n#ifdef USE_UV3\n    attribute vec2 uv3;\n#endif\n#ifdef USE_TANGENT\n    attribute vec4 tangent;\n#endif\n#if defined( USE_COLOR_ALPHA )\n    attribute vec4 color;\n    #elif defined( USE_COLOR )\n    attribute vec3 color;\n#endif\n#ifdef USE_SKINNING\n    attribute vec4 skinIndex;\n    attribute vec4 skinWeight;\n#endif\n\nvarying vec2 vUv;\nvoid main() {\n    vUv = position.xy*0.5+0.5;\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", yr = "\n#version 300 es\n#define varying in\n#define texture2D texture\n#define textureCube texture\n#define texture2DProj textureProj\n#define texture2DLodEXT textureLod\n#define texture2DProjLodEXT textureProjLod\n#define textureCubeLodEXT textureLod\n#define texture2DGradEXT textureGrad\n#define texture2DProjGradEXT textureProjGrad\n#define textureCubeGradEXT textureGrad\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME CopyMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\n#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n    #define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nfloat pow2( const in float x ) {\n    return x*x;\n}\nvec3 pow2( const in vec3 x ) {\n    return x*x;\n}\nfloat pow3( const in float x ) {\n    return x*x*x;\n}\nfloat pow4( const in float x ) {\n    float x2 = x*x;\n    return x2*x2;\n}\nfloat max3( const in vec3 v ) {\n    return max( max( v.x, v.y ), v.z );\n}\nfloat average( const in vec3 v ) {\n    return dot( v, vec3( 0.3333333 ) );\n}\nhighp float rand( const in vec2 uv ) {\n    const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n    highp float dt = dot( uv.xy, vec2( a, b ) ), sn = mod( dt, PI );\n    return fract( sin( sn ) * c );\n}\n#ifdef HIGH_PRECISION\n    float precisionSafeLength( vec3 v ) {\n        return length( v );\n    }\n#else\n    float precisionSafeLength( vec3 v ) {\n        float maxComponent = max3( abs( v ) );\n        return length( v / maxComponent ) * maxComponent;\n    }\n#endif\nstruct IncidentLight {\n    vec3 color;\n    vec3 direction;\n    bool visible;\n};\nstruct ReflectedLight {\n    vec3 directDiffuse;\n    vec3 directSpecular;\n    vec3 indirectDiffuse;\n    vec3 indirectSpecular;\n};\n#ifdef USE_ALPHAHASH\n    varying vec3 vPosition;\n#endif\nvec3 transformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );\n}\nvec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );\n}\nmat3 transposeMat3( const in mat3 m ) {\n    mat3 tmp;\n    tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );\n    tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );\n    tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );\n    return tmp;\n}\nbool isPerspectiveMatrix( mat4 m ) {\n    return m[ 2 ][ 3 ] == - 1.0;\n}\nvec2 equirectUv( in vec3 dir ) {\n    float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;\n    float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;\n    return vec2( u, v );\n}\nvec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n    return RECIPROCAL_PI * diffuseColor;\n}\nvec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\nfloat F_Schlick( const in float f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\n\n#ifdef DITHERING\n    vec3 dithering( vec3 color ) {\n        float grid_position = rand( gl_FragCoord.xy );\n        vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );\n        dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );\n        return color + dither_shift_RGB;\n    }\n#endif\nuniform sampler2D inputBuffer;\nuniform float opacity;\nvarying vec2 vUv;\nvoid main() {\n    vec4 texel = texture2D(inputBuffer, vUv);\n    out_FragColor = opacity*texel;\n    out_FragColor = linearToOutputTexel( out_FragColor );\n    #ifdef DITHERING\n        out_FragColor.rgb = dithering( out_FragColor.rgb );\n    #endif\n}\n", br = vr, xr = yr;
function Sr(e3, t2, n2, r2) {
  let i2 = new K({
    name: "czm_copysamplingMaterial" + e3,
    fragmentShader: xr,
    vertexShader: br,
    uniforms: {
      inputBuffer: t2.name,
      opacity: () => r2
    },
    pixelDatatype: S.HALF_FLOAT,
    textureScale: n2,
    sampleMode: T.LINEAR
  });
  return new w({
    name: i2.name + "_" + t2.name,
    inputPreviousStageTexture: false,
    stages: [t2, i2]
  });
}
var Cr = "\n#version 300 es\n\n#define attribute in\n#define varying out\n#define texture2D texture\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME LensFlareFeaturesMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 modelMatrix;\nuniform mat4 modelViewMatrix;\nuniform mat4 projectionMatrix;\nuniform mat4 viewMatrix;\nuniform mat3 normalMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\n#ifdef USE_INSTANCING\n    attribute mat4 instanceMatrix;\n#endif\n#ifdef USE_INSTANCING_COLOR\n    attribute vec3 instanceColor;\n#endif\n#ifdef USE_INSTANCING_MORPH\n    uniform sampler2D morphTexture;\n#endif\nattribute vec3 position;\nattribute vec3 normal;\nattribute vec2 uv;\n#ifdef USE_UV1\n    attribute vec2 uv1;\n#endif\n#ifdef USE_UV2\n    attribute vec2 uv2;\n#endif\n#ifdef USE_UV3\n    attribute vec2 uv3;\n#endif\n#ifdef USE_TANGENT\n    attribute vec4 tangent;\n#endif\n#if defined( USE_COLOR_ALPHA )\n    attribute vec4 color;\n    #elif defined( USE_COLOR )\n    attribute vec3 color;\n#endif\n#ifdef USE_SKINNING\n    attribute vec4 skinIndex;\n    attribute vec4 skinWeight;\n#endif\n\nuniform vec2 texelSize;\nout vec2 vUv;\nout vec2 vAspectRatio;\nvoid main() {\n    vUv = position.xy * 0.5 + 0.5;\n    vAspectRatio = vec2(texelSize.x / texelSize.y, 1.0);\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", wr = "\n#version 300 es\n#define varying in\n#define texture2D texture\n#define textureCube texture\n#define texture2DProj textureProj\n#define texture2DLodEXT textureLod\n#define texture2DProjLodEXT textureProjLod\n#define textureCubeLodEXT textureLod\n#define texture2DGradEXT textureGrad\n#define texture2DProjGradEXT textureProjGrad\n#define textureCubeGradEXT textureGrad\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME LensFlareFeaturesMaterial\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\n#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n    #define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nfloat pow2( const in float x ) {\n    return x*x;\n}\nvec3 pow2( const in vec3 x ) {\n    return x*x;\n}\nfloat pow3( const in float x ) {\n    return x*x*x;\n}\nfloat pow4( const in float x ) {\n    float x2 = x*x;\n    return x2*x2;\n}\nfloat max3( const in vec3 v ) {\n    return max( max( v.x, v.y ), v.z );\n}\nfloat average( const in vec3 v ) {\n    return dot( v, vec3( 0.3333333 ) );\n}\nhighp float rand( const in vec2 uv ) {\n    const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n    highp float dt = dot( uv.xy, vec2( a, b ) ), sn = mod( dt, PI );\n    return fract( sin( sn ) * c );\n}\n#ifdef HIGH_PRECISION\n    float precisionSafeLength( vec3 v ) {\n        return length( v );\n    }\n#else\n    float precisionSafeLength( vec3 v ) {\n        float maxComponent = max3( abs( v ) );\n        return length( v / maxComponent ) * maxComponent;\n    }\n#endif\nstruct IncidentLight {\n    vec3 color;\n    vec3 direction;\n    bool visible;\n};\nstruct ReflectedLight {\n    vec3 directDiffuse;\n    vec3 directSpecular;\n    vec3 indirectDiffuse;\n    vec3 indirectSpecular;\n};\n#ifdef USE_ALPHAHASH\n    varying vec3 vPosition;\n#endif\nvec3 transformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );\n}\nvec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );\n}\nmat3 transposeMat3( const in mat3 m ) {\n    mat3 tmp;\n    tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );\n    tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );\n    tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );\n    return tmp;\n}\nbool isPerspectiveMatrix( mat4 m ) {\n    return m[ 2 ][ 3 ] == - 1.0;\n}\nvec2 equirectUv( in vec3 dir ) {\n    float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;\n    float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;\n    return vec2( u, v );\n}\nvec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n    return RECIPROCAL_PI * diffuseColor;\n}\nvec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\nfloat F_Schlick( const in float f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\n\n#define SQRT_2 (0.7071067811865476)\n\nuniform sampler2D inputBuffer;\nuniform vec2 texelSize;\nuniform float ghostAmount;\nuniform float haloAmount;\nuniform float chromaticAberration;\nin vec2 vUv;\nin vec2 vAspectRatio;\nvec3 sampleGhost(const vec2 direction, const vec3 color, const float offset) {\n    vec2 suv = clamp(1.0 - vUv + direction * offset, 0.0, 1.0);\n    vec3 result = texture(inputBuffer, suv).rgb * color;\n    \n\n    \n    float d = clamp(length(0.5 - suv) / (0.5 * SQRT_2), 0.0, 1.0);\n    result *= pow(1.0 - d, 3.0);\n    return result;\n}\nvec4 sampleGhosts(float amount) {\n    vec3 color = vec3(0.0);\n    vec2 direction = vUv - 0.5;\n    color += sampleGhost(direction, vec3(0.8, 0.8, 1.0), -5.0);\n    color += sampleGhost(direction, vec3(1.0, 0.8, 0.4), -1.5);\n    color += sampleGhost(direction, vec3(0.9, 1.0, 0.8), -0.4);\n    color += sampleGhost(direction, vec3(1.0, 0.8, 0.4), -0.2);\n    color += sampleGhost(direction, vec3(0.9, 0.7, 0.7), -0.1);\n    color += sampleGhost(direction, vec3(0.5, 1.0, 0.4), 0.7);\n    color += sampleGhost(direction, vec3(0.5, 0.5, 0.5), 1.0);\n    color += sampleGhost(direction, vec3(1.0, 1.0, 0.6), 2.5);\n    color += sampleGhost(direction, vec3(0.5, 0.8, 1.0), 10.0);\n    return vec4(color * amount, 1.0);\n}\n\nfloat cubicRingMask(const float x, const float radius, const float thickness) {\n    float v = min(abs(x - radius) / thickness, 1.0);\n    return 1.0 - v * v * (3.0 - 2.0 * v);\n}\nvec3 sampleHalo(const float radius) {\n    vec2 direction = normalize((vUv - 0.5) / vAspectRatio) * vAspectRatio;\n    vec3 offset = vec3(texelSize.x * chromaticAberration) * vec3(-1.0, 0.0, 1.0);\n    vec2 suv = fract(1.0 - vUv + direction * radius);\n    vec3 result = vec3(\n    texture(inputBuffer, suv + direction * offset.r).r, texture(inputBuffer, suv + direction * offset.g).g, texture(inputBuffer, suv + direction * offset.b).b\n    );\n    \n\n    \n    vec2 wuv = (vUv - vec2(0.5, 0.0)) / vAspectRatio + vec2(0.5, 0.0);\n    float d = saturate(distance(wuv, vec2(0.5)));\n    result *= cubicRingMask(d, 0.45, 0.25);\n    return result;\n}\nvec4 sampleHalos(const float amount) {\n    vec3 color = vec3(0.0);\n    color += sampleHalo(0.3);\n    return vec4(color, 1.0) * amount;\n}\nvoid main() {\n    out_FragColor += sampleGhosts(ghostAmount);\n    out_FragColor += sampleHalos(haloAmount);\n}\n", Tr = Cr, Er = wr;
function Dr(e3, t2, n2, r2, i2) {
  let a2 = new K({
    name: "czm_lensFlareFeaturesMaterial" + e3,
    fragmentShader: Er,
    vertexShader: Tr,
    uniforms: {
      inputBuffer: t2.name,
      texelSize: () => r2,
      ghostAmount: () => i2._ghostAmount,
      haloAmount: () => i2._haloAmount,
      chromaticAberration: () => i2._chromaticAberration
    },
    pixelDatatype: S.HALF_FLOAT,
    textureScale: n2,
    sampleMode: T.LINEAR
  });
  return new w({
    name: a2.name + "_" + t2.name,
    inputPreviousStageTexture: false,
    stages: [t2, a2]
  });
}
var Or = "\n#version 300 es\nin vec3 position;\nout vec2 vUv;\nvoid main() {\n    vUv = position.xy*0.5+0.5;\n    gl_Position = vec4(position.xy, 1.0, 1.0);\n}\n", kr = "\n#version 300 es\n#define varying in\n#define texture2D texture\n#define textureCube texture\n#define texture2DProj textureProj\n#define texture2DLodEXT textureLod\n#define texture2DProjLodEXT textureProjLod\n#define textureCubeLodEXT textureLod\n#define texture2DGradEXT textureGrad\n#define texture2DProjGradEXT textureProjGrad\n#define textureCubeGradEXT textureGrad\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp samplerCube;\nprecision highp sampler3D;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\nprecision highp samplerCubeShadow;\nprecision highp sampler2DArrayShadow;\nprecision highp isampler2D;\nprecision highp isampler3D;\nprecision highp isamplerCube;\nprecision highp isampler2DArray;\nprecision highp usampler2D;\nprecision highp usampler3D;\nprecision highp usamplerCube;\nprecision highp usampler2DArray;\n#define HIGH_PRECISION\n#define SHADER_TYPE ShaderMaterial\n#define SHADER_NAME EffectMaterial\n#define THREE_REVISION 174\n#define DEPTH_PACKING 3200\n#define ENCODE_OUTPUT 1\n#define PERSPECTIVE_CAMERA 1\n#define UV vUv\n#define FRAMEBUFFER_PRECISION_HIGH 1\nuniform mat4 viewMatrix;\nuniform vec3 cameraPosition;\nuniform bool isOrthographic;\nvec4 LinearTransferOETF( in vec4 value ) {\n    return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n    return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}\nvec4 linearToOutputTexel( vec4 value ) {\n    return LinearTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n}\nfloat luminance( const in vec3 rgb ) {\n    const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n    return dot( weights, rgb );\n}\n#define DEPTH_PACKING 3200\n\n#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n    #define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nfloat pow2( const in float x ) {\n    return x*x;\n}\nvec3 pow2( const in vec3 x ) {\n    return x*x;\n}\nfloat pow3( const in float x ) {\n    return x*x*x;\n}\nfloat pow4( const in float x ) {\n    float x2 = x*x;\n    return x2*x2;\n}\nfloat max3( const in vec3 v ) {\n    return max( max( v.x, v.y ), v.z );\n}\nfloat average( const in vec3 v ) {\n    return dot( v, vec3( 0.3333333 ) );\n}\nhighp float rand( const in vec2 uv ) {\n    const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n    highp float dt = dot( uv.xy, vec2( a, b ) ), sn = mod( dt, PI );\n    return fract( sin( sn ) * c );\n}\n#ifdef HIGH_PRECISION\n    float precisionSafeLength( vec3 v ) {\n        return length( v );\n    }\n#else\n    float precisionSafeLength( vec3 v ) {\n        float maxComponent = max3( abs( v ) );\n        return length( v / maxComponent ) * maxComponent;\n    }\n#endif\nstruct IncidentLight {\n    vec3 color;\n    vec3 direction;\n    bool visible;\n};\nstruct ReflectedLight {\n    vec3 directDiffuse;\n    vec3 directSpecular;\n    vec3 indirectDiffuse;\n    vec3 indirectSpecular;\n};\n#ifdef USE_ALPHAHASH\n    varying vec3 vPosition;\n#endif\nvec3 transformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );\n}\nvec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {\n    return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );\n}\nmat3 transposeMat3( const in mat3 m ) {\n    mat3 tmp;\n    tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );\n    tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );\n    tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );\n    return tmp;\n}\nbool isPerspectiveMatrix( mat4 m ) {\n    return m[ 2 ][ 3 ] == - 1.0;\n}\nvec2 equirectUv( in vec3 dir ) {\n    float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;\n    float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;\n    return vec2( u, v );\n}\nvec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n    return RECIPROCAL_PI * diffuseColor;\n}\nvec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\nfloat F_Schlick( const in float f0, const in float f90, const in float dotVH ) {\n    float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n    return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\n\nvec3 packNormalToRGB( const in vec3 normal ) {\n    return normalize( normal ) * 0.5 + 0.5;\n}\nvec3 unpackRGBToNormal( const in vec3 rgb ) {\n    return 2.0 * rgb.xyz - 1.0;\n}\nconst float PackUpscale = 256. / 255.;\nconst float UnpackDownscale = 255. / 256.;\nconst float ShiftRight8 = 1. / 256.;\nconst float Inv255 = 1. / 255.;\nconst vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );\nconst vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );\nconst vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );\nconst vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );\nvec4 packDepthToRGBA( const in float v ) {\n    if( v <= 0.0 )\n    return vec4( 0., 0., 0., 0. );\n    if( v >= 1.0 )\n    return vec4( 1., 1., 1., 1. );\n    float vuf;\n    float af = modf( v * PackFactors.a, vuf );\n    float bf = modf( vuf * ShiftRight8, vuf );\n    float gf = modf( vuf * ShiftRight8, vuf );\n    return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );\n}\nvec3 packDepthToRGB( const in float v ) {\n    if( v <= 0.0 )\n    return vec3( 0., 0., 0. );\n    if( v >= 1.0 )\n    return vec3( 1., 1., 1. );\n    float vuf;\n    float bf = modf( v * PackFactors.b, vuf );\n    float gf = modf( vuf * ShiftRight8, vuf );\n    return vec3( vuf * Inv255, gf * PackUpscale, bf );\n}\nvec2 packDepthToRG( const in float v ) {\n    if( v <= 0.0 )\n    return vec2( 0., 0. );\n    if( v >= 1.0 )\n    return vec2( 1., 1. );\n    float vuf;\n    float gf = modf( v * 256., vuf );\n    return vec2( vuf * Inv255, gf );\n}\nfloat unpackRGBAToDepth( const in vec4 v ) {\n    return dot( v, UnpackFactors4 );\n}\nfloat unpackRGBToDepth( const in vec3 v ) {\n    return dot( v, UnpackFactors3 );\n}\nfloat unpackRGToDepth( const in vec2 v ) {\n    return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;\n}\nvec4 pack2HalfToRGBA( const in vec2 v ) {\n    vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );\n    return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );\n}\nvec2 unpackRGBATo2Half( const in vec4 v ) {\n    return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );\n}\nfloat viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {\n    return ( viewZ + near ) / ( near - far );\n}\nfloat orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {\n    return depth * ( near - far ) - near;\n}\nfloat viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {\n    return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );\n}\nfloat perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {\n    return ( near * far ) / ( ( far - near ) * depth - far );\n}\n#ifdef DITHERING\n    vec3 dithering( vec3 color ) {\n        float grid_position = rand( gl_FragCoord.xy );\n        vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );\n        dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );\n        return color + dither_shift_RGB;\n    }\n#endif\n#define packFloatToRGBA(v) packDepthToRGBA(v)\n#define unpackRGBAToFloat(v) unpackRGBAToDepth(v)\nuniform sampler2D inputBuffer;\n#if DEPTH_PACKING == 3201\n    uniform lowp sampler2D depthBuffer;\n    #elif defined(GL_FRAGMENT_PRECISION_HIGH)\n    uniform highp sampler2D depthBuffer;\n#else\n    uniform mediump sampler2D depthBuffer;\n#endif\nuniform vec2 resolution;\nuniform vec2 texelSize;\nuniform float cameraNear;\nuniform float cameraFar;\nuniform float aspect;\nuniform float time;\nvarying vec2 vUv;\nvec4 sRGBToLinear(const in vec4 value) {\n    return vec4(mix(pow(value.rgb*0.9478672986+vec3(0.0521327014), vec3(2.4)), value.rgb*0.0773993808, vec3(lessThanEqual(value.rgb, vec3(0.04045)))), value.a);\n}\nfloat readDepth(const in vec2 uv) {\n    #if DEPTH_PACKING == 3201\n        return unpackRGBAToDepth(texture2D(depthBuffer, uv));\n    #else\n        return texture2D(depthBuffer, uv).r;\n    #endif\n}\nfloat getViewZ(const in float depth) {\n    #ifdef PERSPECTIVE_CAMERA\n        return perspectiveDepthToViewZ(depth, cameraNear, cameraFar);\n    #else\n        return orthographicDepthToViewZ(depth, cameraNear, cameraFar);\n    #endif\n}\nvec3 RGBToHCV(const in vec3 RGB) {\n    vec4 P = mix(vec4(RGB.bg, -1.0, 2.0/3.0), vec4(RGB.gb, 0.0, -1.0/3.0), step(RGB.b, RGB.g));\n    vec4 Q = mix(vec4(P.xyw, RGB.r), vec4(RGB.r, P.yzx), step(P.x, RGB.r));\n    float C = Q.x-min(Q.w, Q.y);\n    float H = abs((Q.w-Q.y)/(6.0*C+EPSILON)+Q.z);\n    return vec3(H, C, Q.x);\n}\nvec3 RGBToHSL(const in vec3 RGB) {\n    vec3 HCV = RGBToHCV(RGB);\n    float L = HCV.z-HCV.y*0.5;\n    float S = HCV.y/(1.0-abs(L*2.0-1.0)+EPSILON);\n    return vec3(HCV.x, S, L);\n}\nvec3 HueToRGB(const in float H) {\n    float R = abs(H*6.0-3.0)-1.0;\n    float G = 2.0-abs(H*6.0-2.0);\n    float B = 2.0-abs(H*6.0-4.0);\n    return clamp(vec3(R, G, B), 0.0, 1.0);\n}\nvec3 HSLToRGB(const in vec3 HSL) {\n    vec3 RGB = HueToRGB(HSL.x);\n    float C = (1.0-abs(2.0*HSL.z-1.0))*HSL.y;\n    return(RGB-0.5)*C+HSL.z;\n}\nuniform float e0BlendOpacity;\nuniform sampler2D e0BloomBuffer;\nuniform sampler2D e0FeaturesBuffer;\nuniform float e0Intensity;\nvoid e0MainImage(const vec4 inputColor, const vec2 uv, out vec4 outputColor) {\n    vec3 bloom = texture(e0BloomBuffer, uv).rgb;\n    vec3 features = texture(e0FeaturesBuffer, uv).rgb;\n    outputColor = vec4(inputColor.rgb + (bloom + features) * e0Intensity, inputColor.a);\n\n}\nvec4 blend23(const in vec4 x, const in vec4 y, const in float opacity) {\n    return mix(x, y, opacity);\n}\nvoid main() {\n    vec4 color0 = texture2D(inputBuffer, UV);\n    vec4 color1 = vec4(0.0);\n    e0MainImage(color0, UV, color1);\n    color0 = blend23(color0, color1, e0BlendOpacity);\n    color0.a = clamp(color0.a, 0.0, 1.0);\n    out_FragColor = color0;\n    #ifdef ENCODE_OUTPUT\n        out_FragColor = linearToOutputTexel( out_FragColor );\n    #endif\n    #ifdef DITHERING\n        out_FragColor.rgb = dithering( out_FragColor.rgb );\n    #endif\n}\n", Ar = Or, jr = kr;
function Mr(e3, t2, n2) {
  let r2 = new K({
    name: "czm_applyBloomMaterial",
    fragmentShader: jr,
    vertexShader: Ar,
    uniforms: {
      inputBuffer: () => n2._aerialPerspectiveOutputColor,
      e0BloomBuffer: e3.name,
      e0FeaturesBuffer: t2.name,
      e0BlendOpacity: () => n2._bloomBlendOpacity,
      e0Intensity: () => n2._bloomIntensity
    },
    pixelDatatype: S.HALF_FLOAT,
    sampleMode: T.LINEAR
  });
  return new w({
    name: r2.name + "_" + t2.name + "_" + e3.name,
    inputPreviousStageTexture: false,
    stages: [
      t2,
      e3,
      r2
    ]
  });
}
var Nr = [
  "solarIrradiance",
  "sunAngularRadius",
  "bottomRadius",
  "topRadius",
  "rayleighScattering",
  "mieScattering",
  "miePhaseFunctionG",
  "muSMin",
  "skyRadianceToLuminance",
  "sunRadianceToLuminance",
  "luminousEfficiency"
];
function Pr(e3, t2) {
  if (t2 != null) for (let n2 of Nr) {
    let r2 = t2[n2];
    r2 != null && (e3[n2] instanceof B ? e3[n2].copy(r2) : e3[n2] = r2);
  }
}
var Fr = (_a = class {
  constructor(e3) {
    this.solarIrradiance = new B(1.474, 1.8504, 1.91198), this.sunAngularRadius = 4675e-6, this.bottomRadius = 636e4, this.topRadius = 642e4, this.rayleighScattering = new B(5802e-6, 0.013558, 0.0331), this.mieScattering = new B(3996e-6, 3996e-6, 3996e-6), this.miePhaseFunctionG = 0.8, this.muSMin = Math.cos(v.toRadians(120)), this.skyRadianceToLuminance = new B(114974.916437, 71305.954816, 65310.548555), this.sunRadianceToLuminance = new B(98242.786222, 69954.398112, 66475.012354), this.luminousEfficiency = new B(0.2126, 0.7152, 0.0722), this.skyRadianceToRelativeLuminance = new B(), this.sunRadianceToRelativeLuminance = new B(), Pr(this, e3);
    let t2 = B.dot(this.luminousEfficiency, this.skyRadianceToLuminance);
    B.divideByScalar(this.skyRadianceToLuminance, t2, this.skyRadianceToRelativeLuminance), B.divideByScalar(this.sunRadianceToLuminance, t2, this.sunRadianceToRelativeLuminance);
  }
}, __publicField(_a, "DEFAULT", new _a()), _a), J = Uint8Array, Ir = Uint16Array, Lr = Int32Array, Rr = new J([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  0,
  0,
  0
]), zr = new J([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  0,
  0
]), Br = new J([
  16,
  17,
  18,
  0,
  8,
  7,
  9,
  6,
  10,
  5,
  11,
  4,
  12,
  3,
  13,
  2,
  14,
  1,
  15
]), Vr = function(e3, t2) {
  for (var n2 = new Ir(31), r2 = 0; r2 < 31; ++r2) n2[r2] = t2 += 1 << e3[r2 - 1];
  for (var i2 = new Lr(n2[30]), r2 = 1; r2 < 30; ++r2) for (var a2 = n2[r2]; a2 < n2[r2 + 1]; ++a2) i2[a2] = a2 - n2[r2] << 5 | r2;
  return {
    b: n2,
    r: i2
  };
}, Hr = Vr(Rr, 2), Ur = Hr.b, Wr = Hr.r;
Ur[28] = 258, Wr[258] = 28;
var Gr = Vr(zr, 0), Kr = Gr.b;
Gr.r;
for (var qr = new Ir(32768), Y = 0; Y < 32768; ++Y) {
  var Jr = (Y & 43690) >> 1 | (Y & 21845) << 1;
  Jr = (Jr & 52428) >> 2 | (Jr & 13107) << 2, Jr = (Jr & 61680) >> 4 | (Jr & 3855) << 4, qr[Y] = ((Jr & 65280) >> 8 | (Jr & 255) << 8) >> 1;
}
for (var Yr = (function(e3, t2, n2) {
  for (var r2 = e3.length, i2 = 0, a2 = new Ir(t2); i2 < r2; ++i2) e3[i2] && ++a2[e3[i2] - 1];
  var o2 = new Ir(t2);
  for (i2 = 1; i2 < t2; ++i2) o2[i2] = o2[i2 - 1] + a2[i2 - 1] << 1;
  var s2;
  if (n2) {
    s2 = new Ir(1 << t2);
    var c2 = 15 - t2;
    for (i2 = 0; i2 < r2; ++i2) if (e3[i2]) for (var l2 = i2 << 4 | e3[i2], u2 = t2 - e3[i2], d2 = o2[e3[i2] - 1]++ << u2, f2 = d2 | (1 << u2) - 1; d2 <= f2; ++d2) s2[qr[d2] >> c2] = l2;
  } else for (s2 = new Ir(r2), i2 = 0; i2 < r2; ++i2) e3[i2] && (s2[i2] = qr[o2[e3[i2] - 1]++] >> 15 - e3[i2]);
  return s2;
}), Xr = new J(288), Y = 0; Y < 144; ++Y) Xr[Y] = 8;
for (var Y = 144; Y < 256; ++Y) Xr[Y] = 9;
for (var Y = 256; Y < 280; ++Y) Xr[Y] = 7;
for (var Y = 280; Y < 288; ++Y) Xr[Y] = 8;
for (var Zr = new J(32), Y = 0; Y < 32; ++Y) Zr[Y] = 5;
var Qr = /* @__PURE__ */ Yr(Xr, 9, 1), $r = /* @__PURE__ */ Yr(Zr, 5, 1), ei = function(e3) {
  for (var t2 = e3[0], n2 = 1; n2 < e3.length; ++n2) e3[n2] > t2 && (t2 = e3[n2]);
  return t2;
}, ti = function(e3, t2, n2) {
  var r2 = t2 / 8 | 0;
  return (e3[r2] | e3[r2 + 1] << 8) >> (t2 & 7) & n2;
}, ni = function(e3, t2) {
  var n2 = t2 / 8 | 0;
  return (e3[n2] | e3[n2 + 1] << 8 | e3[n2 + 2] << 16) >> (t2 & 7);
}, ri = function(e3) {
  return (e3 + 7) / 8 | 0;
}, ii = function(e3, t2, n2) {
  return (t2 == null || t2 < 0) && (t2 = 0), (n2 == null || n2 > e3.length) && (n2 = e3.length), new J(e3.subarray(t2, n2));
}, ai = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
], oi = function(e3, t2, n2) {
  var r2 = Error(t2 || ai[e3]);
  if (r2.code = e3, Error.captureStackTrace && Error.captureStackTrace(r2, oi), !n2) throw r2;
  return r2;
}, si = function(e3, t2, n2, r2) {
  var i2 = e3.length, a2 = r2 ? r2.length : 0;
  if (!i2 || t2.f && !t2.l) return n2 || new J(0);
  var o2 = !n2, s2 = o2 || t2.i != 2, c2 = t2.i;
  o2 && (n2 = new J(i2 * 3));
  var l2 = function(e4) {
    var t3 = n2.length;
    if (e4 > t3) {
      var r3 = new J(Math.max(t3 * 2, e4));
      r3.set(n2), n2 = r3;
    }
  }, u2 = t2.f || 0, d2 = t2.p || 0, f2 = t2.b || 0, p2 = t2.l, m2 = t2.d, h2 = t2.m, g2 = t2.n, _2 = i2 * 8;
  do {
    if (!p2) {
      u2 = ti(e3, d2, 1);
      var v2 = ti(e3, d2 + 1, 3);
      if (d2 += 3, !v2) {
        var y2 = ri(d2) + 4, b2 = e3[y2 - 4] | e3[y2 - 3] << 8, ee2 = y2 + b2;
        if (ee2 > i2) {
          c2 && oi(0);
          break;
        }
        s2 && l2(f2 + b2), n2.set(e3.subarray(y2, ee2), f2), t2.b = f2 += b2, t2.p = d2 = ee2 * 8, t2.f = u2;
        continue;
      }
      if (v2 == 1) p2 = Qr, m2 = $r, h2 = 9, g2 = 5;
      else if (v2 == 2) {
        var x2 = ti(e3, d2, 31) + 257, te2 = ti(e3, d2 + 10, 15) + 4, S2 = x2 + ti(e3, d2 + 5, 31) + 1;
        d2 += 14;
        for (var C2 = new J(S2), w2 = new J(19), T2 = 0; T2 < te2; ++T2) w2[Br[T2]] = ti(e3, d2 + T2 * 3, 7);
        d2 += te2 * 3;
        for (var E2 = ei(w2), ne2 = (1 << E2) - 1, re2 = Yr(w2, E2, 1), T2 = 0; T2 < S2; ) {
          var D2 = re2[ti(e3, d2, ne2)];
          d2 += D2 & 15;
          var y2 = D2 >> 4;
          if (y2 < 16) C2[T2++] = y2;
          else {
            var ie2 = 0, ae2 = 0;
            for (y2 == 16 ? (ae2 = 3 + ti(e3, d2, 3), d2 += 2, ie2 = C2[T2 - 1]) : y2 == 17 ? (ae2 = 3 + ti(e3, d2, 7), d2 += 3) : y2 == 18 && (ae2 = 11 + ti(e3, d2, 127), d2 += 7); ae2--; ) C2[T2++] = ie2;
          }
        }
        var oe2 = C2.subarray(0, x2), se2 = C2.subarray(x2);
        h2 = ei(oe2), g2 = ei(se2), p2 = Yr(oe2, h2, 1), m2 = Yr(se2, g2, 1);
      } else oi(1);
      if (d2 > _2) {
        c2 && oi(0);
        break;
      }
    }
    s2 && l2(f2 + 131072);
    for (var O2 = (1 << h2) - 1, ce2 = (1 << g2) - 1, k2 = d2; ; k2 = d2) {
      var ie2 = p2[ni(e3, d2) & O2], A2 = ie2 >> 4;
      if (d2 += ie2 & 15, d2 > _2) {
        c2 && oi(0);
        break;
      }
      if (ie2 || oi(2), A2 < 256) n2[f2++] = A2;
      else if (A2 == 256) {
        k2 = d2, p2 = null;
        break;
      } else {
        var le2 = A2 - 254;
        if (A2 > 264) {
          var T2 = A2 - 257, ue2 = Rr[T2];
          le2 = ti(e3, d2, (1 << ue2) - 1) + Ur[T2], d2 += ue2;
        }
        var j2 = m2[ni(e3, d2) & ce2], de2 = j2 >> 4;
        j2 || oi(3), d2 += j2 & 15;
        var se2 = Kr[de2];
        if (de2 > 3) {
          var ue2 = zr[de2];
          se2 += ni(e3, d2) & (1 << ue2) - 1, d2 += ue2;
        }
        if (d2 > _2) {
          c2 && oi(0);
          break;
        }
        s2 && l2(f2 + 131072);
        var fe2 = f2 + le2;
        if (f2 < se2) {
          var pe2 = a2 - se2, M2 = Math.min(se2, fe2);
          for (pe2 + f2 < 0 && oi(3); f2 < M2; ++f2) n2[f2] = r2[pe2 + f2];
        }
        for (; f2 < fe2; ++f2) n2[f2] = n2[f2 - se2];
      }
    }
    t2.l = p2, t2.p = k2, t2.b = f2, t2.f = u2, p2 && (u2 = 1, t2.m = h2, t2.d = m2, t2.n = g2);
  } while (!u2);
  return f2 != n2.length && o2 ? ii(n2, 0, f2) : n2.subarray(0, f2);
}, ci = /* @__PURE__ */ new J(0), li = function(e3, t2) {
  return ((e3[0] & 15) != 8 || e3[0] >> 4 > 7 || (e3[0] << 8 | e3[1]) % 31) && oi(6, "invalid zlib data"), (e3[1] >> 5 & 1) == +!t2 && oi(6, "invalid zlib data: " + (e3[1] & 32 ? "need" : "unexpected") + " dictionary"), (e3[1] >> 3 & 4) + 2;
};
function ui(e3, t2) {
  return si(e3.subarray(li(e3, t2 && t2.dictionary), -4), { i: 2 }, t2 && t2.out, t2 && t2.dictionary);
}
var di = typeof TextDecoder < "u" && /* @__PURE__ */ new TextDecoder();
try {
  di.decode(ci, { stream: true });
} catch {
}
var fi = class extends ve {
  constructor(e3) {
    super(e3), this.type = xe;
  }
  parse(e3) {
    let t2 = 65536, n2 = 8192, r2 = 65537, i2 = 16384, a2 = 16383, o2 = 65535, s2 = 2.7182818 ** 2.2;
    function c2(e4, n3) {
      let r3 = 0;
      for (let i4 = 0; i4 < t2; ++i4) (i4 == 0 || e4[i4 >> 3] & 1 << (i4 & 7)) && (n3[r3++] = i4);
      let i3 = r3 - 1;
      for (; r3 < t2; ) n3[r3++] = 0;
      return i3;
    }
    function l2(e4) {
      for (let t3 = 0; t3 < i2; t3++) e4[t3] = {}, e4[t3].len = 0, e4[t3].lit = 0, e4[t3].p = null;
    }
    let u2 = {
      l: 0,
      c: 0,
      lc: 0
    };
    function d2(e4, t3, n3, r3, i3) {
      for (; n3 < e4; ) t3 = t3 << 8 | Se2(r3, i3), n3 += 8;
      n3 -= e4, u2.l = t3 >> n3 & (1 << e4) - 1, u2.c = t3, u2.lc = n3;
    }
    let f2 = Array(59);
    function p2(e4) {
      for (let e5 = 0; e5 <= 58; ++e5) f2[e5] = 0;
      for (let t4 = 0; t4 < r2; ++t4) f2[e4[t4]] += 1;
      let t3 = 0;
      for (let e5 = 58; e5 > 0; --e5) {
        let n3 = t3 + f2[e5] >> 1;
        f2[e5] = t3, t3 = n3;
      }
      for (let t4 = 0; t4 < r2; ++t4) {
        let n3 = e4[t4];
        n3 > 0 && (e4[t4] = n3 | f2[n3]++ << 6);
      }
    }
    function m2(e4, t3, n3, r3, i3, a3) {
      let o3 = t3, s3 = 0, c3 = 0;
      for (; r3 <= i3; r3++) {
        if (o3.value - t3.value > n3) return false;
        d2(6, s3, c3, e4, o3);
        let l3 = u2.l;
        if (s3 = u2.c, c3 = u2.lc, a3[r3] = l3, l3 == 63) {
          if (o3.value - t3.value > n3) throw Error("Something wrong with hufUnpackEncTable");
          d2(8, s3, c3, e4, o3);
          let l4 = u2.l + 6;
          if (s3 = u2.c, c3 = u2.lc, r3 + l4 > i3 + 1) throw Error("Something wrong with hufUnpackEncTable");
          for (; l4--; ) a3[r3++] = 0;
          r3--;
        } else if (l3 >= 59) {
          let e5 = l3 - 59 + 2;
          if (r3 + e5 > i3 + 1) throw Error("Something wrong with hufUnpackEncTable");
          for (; e5--; ) a3[r3++] = 0;
          r3--;
        }
      }
      p2(a3);
    }
    function h2(e4) {
      return e4 & 63;
    }
    function g2(e4) {
      return e4 >> 6;
    }
    function _2(e4, t3, n3, r3) {
      for (; t3 <= n3; t3++) {
        let n4 = g2(e4[t3]), i3 = h2(e4[t3]);
        if (n4 >> i3) throw Error("Invalid table entry");
        if (i3 > 14) {
          let e5 = r3[n4 >> i3 - 14];
          if (e5.len) throw Error("Invalid table entry");
          if (e5.lit++, e5.p) {
            let t4 = e5.p;
            e5.p = Array(e5.lit);
            for (let n5 = 0; n5 < e5.lit - 1; ++n5) e5.p[n5] = t4[n5];
          } else e5.p = [,];
          e5.p[e5.lit - 1] = t3;
        } else if (i3) {
          let e5 = 0;
          for (let a3 = 1 << 14 - i3; a3 > 0; a3--) {
            let a4 = r3[(n4 << 14 - i3) + e5];
            if (a4.len || a4.p) throw Error("Invalid table entry");
            a4.len = i3, a4.lit = t3, e5++;
          }
        }
      }
      return true;
    }
    let v2 = {
      c: 0,
      lc: 0
    };
    function y2(e4, t3, n3, r3) {
      e4 = e4 << 8 | Se2(n3, r3), t3 += 8, v2.c = e4, v2.lc = t3;
    }
    let b2 = {
      c: 0,
      lc: 0
    };
    function ee2(e4, t3, n3, r3, i3, a3, o3, s3, c3) {
      if (e4 == t3) {
        r3 < 8 && (y2(n3, r3, i3, a3), n3 = v2.c, r3 = v2.lc), r3 -= 8;
        let e5 = n3 >> r3;
        if (e5 = new Uint8Array([e5])[0], s3.value + e5 > c3) return false;
        let t4 = o3[s3.value - 1];
        for (; e5-- > 0; ) o3[s3.value++] = t4;
      } else if (s3.value < c3) o3[s3.value++] = e4;
      else return false;
      b2.c = n3, b2.lc = r3;
    }
    function x2(e4) {
      return e4 & 65535;
    }
    function te2(e4) {
      let t3 = x2(e4);
      return t3 > 32767 ? t3 - 65536 : t3;
    }
    let S2 = {
      a: 0,
      b: 0
    };
    function C2(e4, t3) {
      let n3 = te2(e4), r3 = te2(t3), i3 = n3 + (r3 & 1) + (r3 >> 1), a3 = i3, o3 = i3 - r3;
      S2.a = a3, S2.b = o3;
    }
    function w2(e4, t3) {
      let n3 = x2(e4), r3 = x2(t3), i3 = n3 - (r3 >> 1) & o2, a3 = r3 + i3 - 32768 & o2;
      S2.a = a3, S2.b = i3;
    }
    function T2(e4, t3, n3, r3, i3, a3, o3) {
      let s3 = o3 < 16384, c3 = n3 > i3 ? i3 : n3, l3 = 1, u3, d3;
      for (; l3 <= c3; ) l3 <<= 1;
      for (l3 >>= 1, u3 = l3, l3 >>= 1; l3 >= 1; ) {
        d3 = 0;
        let o4 = d3 + a3 * (i3 - u3), c4 = a3 * l3, f3 = a3 * u3, p3 = r3 * l3, m3 = r3 * u3, h3, g3, _3, v3;
        for (; d3 <= o4; d3 += f3) {
          let i4 = d3, a4 = d3 + r3 * (n3 - u3);
          for (; i4 <= a4; i4 += m3) {
            let n4 = i4 + p3, r4 = i4 + c4, a5 = r4 + p3;
            s3 ? (C2(e4[i4 + t3], e4[r4 + t3]), h3 = S2.a, _3 = S2.b, C2(e4[n4 + t3], e4[a5 + t3]), g3 = S2.a, v3 = S2.b, C2(h3, g3), e4[i4 + t3] = S2.a, e4[n4 + t3] = S2.b, C2(_3, v3), e4[r4 + t3] = S2.a, e4[a5 + t3] = S2.b) : (w2(e4[i4 + t3], e4[r4 + t3]), h3 = S2.a, _3 = S2.b, w2(e4[n4 + t3], e4[a5 + t3]), g3 = S2.a, v3 = S2.b, w2(h3, g3), e4[i4 + t3] = S2.a, e4[n4 + t3] = S2.b, w2(_3, v3), e4[r4 + t3] = S2.a, e4[a5 + t3] = S2.b);
          }
          if (n3 & l3) {
            let n4 = i4 + c4;
            s3 ? C2(e4[i4 + t3], e4[n4 + t3]) : w2(e4[i4 + t3], e4[n4 + t3]), h3 = S2.a, e4[n4 + t3] = S2.b, e4[i4 + t3] = h3;
          }
        }
        if (i3 & l3) {
          let i4 = d3, a4 = d3 + r3 * (n3 - u3);
          for (; i4 <= a4; i4 += m3) {
            let n4 = i4 + p3;
            s3 ? C2(e4[i4 + t3], e4[n4 + t3]) : w2(e4[i4 + t3], e4[n4 + t3]), h3 = S2.a, e4[n4 + t3] = S2.b, e4[i4 + t3] = h3;
          }
        }
        u3 = l3, l3 >>= 1;
      }
      return d3;
    }
    function E2(e4, t3, n3, r3, i3, o3, s3, c3, l3) {
      let u3 = 0, d3 = 0, f3 = s3, p3 = Math.trunc(r3.value + (i3 + 7) / 8);
      for (; r3.value < p3; ) for (y2(u3, d3, n3, r3), u3 = v2.c, d3 = v2.lc; d3 >= 14; ) {
        let i4 = t3[u3 >> d3 - 14 & a2];
        if (i4.len) d3 -= i4.len, ee2(i4.lit, o3, u3, d3, n3, r3, c3, l3, f3), u3 = b2.c, d3 = b2.lc;
        else {
          if (!i4.p) throw Error("hufDecode issues");
          let t4 = 0;
          for (; t4 < i4.lit; t4++) {
            let a3 = h2(e4[i4.p[t4]]);
            for (; d3 < a3 && r3.value < p3; ) y2(u3, d3, n3, r3), u3 = v2.c, d3 = v2.lc;
            if (d3 >= a3 && g2(e4[i4.p[t4]]) == (u3 >> d3 - a3 & (1 << a3) - 1)) {
              d3 -= a3, ee2(i4.p[t4], o3, u3, d3, n3, r3, c3, l3, f3), u3 = b2.c, d3 = b2.lc;
              break;
            }
          }
          if (t4 == i4.lit) throw Error("hufDecode issues");
        }
      }
      let m3 = 8 - i3 & 7;
      for (u3 >>= m3, d3 -= m3; d3 > 0; ) {
        let e5 = t3[u3 << 14 - d3 & a2];
        if (e5.len) d3 -= e5.len, ee2(e5.lit, o3, u3, d3, n3, r3, c3, l3, f3), u3 = b2.c, d3 = b2.lc;
        else throw Error("hufDecode issues");
      }
      return true;
    }
    function ne2(e4, t3, n3, a3, o3, s3) {
      let c3 = { value: 0 }, u3 = n3.value, d3 = ve2(t3, n3), f3 = ve2(t3, n3);
      n3.value += 4;
      let p3 = ve2(t3, n3);
      if (n3.value += 4, d3 < 0 || d3 >= r2 || f3 < 0 || f3 >= r2) throw Error("Something wrong with HUF_ENCSIZE");
      let h3 = Array(r2), g3 = Array(i2);
      if (l2(g3), m2(e4, n3, a3 - (n3.value - u3), d3, f3, h3), p3 > 8 * (a3 - (n3.value - u3))) throw Error("Something wrong with hufUncompress");
      _2(h3, d3, f3, g3), E2(h3, g3, e4, n3, p3, f3, s3, o3, c3);
    }
    function re2(e4, t3, n3) {
      for (let r3 = 0; r3 < n3; ++r3) t3[r3] = e4[t3[r3]];
    }
    function D2(e4) {
      for (let t3 = 1; t3 < e4.length; t3++) {
        let n3 = e4[t3 - 1] + e4[t3] - 128;
        e4[t3] = n3;
      }
    }
    function ie2(e4, t3) {
      let n3 = 0, r3 = Math.floor((e4.length + 1) / 2), i3 = 0, a3 = e4.length - 1;
      for (; !(i3 > a3 || (t3[i3++] = e4[n3++], i3 > a3)); ) t3[i3++] = e4[r3++];
    }
    function ae2(e4) {
      let t3 = e4.byteLength, n3 = [], r3 = 0, i3 = new DataView(e4);
      for (; t3 > 0; ) {
        let e5 = i3.getInt8(r3++);
        if (e5 < 0) {
          let a3 = -e5;
          t3 -= a3 + 1;
          for (let e6 = 0; e6 < a3; e6++) n3.push(i3.getUint8(r3++));
        } else {
          let a3 = e5;
          t3 -= 2;
          let o3 = i3.getUint8(r3++);
          for (let e6 = 0; e6 < a3 + 1; e6++) n3.push(o3);
        }
      }
      return n3;
    }
    function oe2(e4, t3, n3, r3, i3, a3) {
      let o3 = new DataView(a3.buffer), s3 = n3[e4.idx[0]].width, c3 = n3[e4.idx[0]].height, l3 = Math.floor(s3 / 8), u3 = Math.ceil(s3 / 8), d3 = Math.ceil(c3 / 8), f3 = s3 - (u3 - 1) * 8, p3 = c3 - (d3 - 1) * 8, m3 = { value: 0 }, h3 = [
        ,
        ,
        ,
      ], g3 = [
        ,
        ,
        ,
      ], _3 = [
        ,
        ,
        ,
      ], v3 = [
        ,
        ,
        ,
      ], y3 = [
        ,
        ,
        ,
      ];
      for (let n4 = 0; n4 < 3; ++n4) y3[n4] = t3[e4.idx[n4]], h3[n4] = n4 < 1 ? 0 : h3[n4 - 1] + u3 * d3, g3[n4] = /* @__PURE__ */ new Float32Array(64), _3[n4] = /* @__PURE__ */ new Uint16Array(64), v3[n4] = new Uint16Array(u3 * 64);
      for (let t4 = 0; t4 < d3; ++t4) {
        let a4 = 8;
        t4 == d3 - 1 && (a4 = p3);
        let s4 = 8;
        for (let e5 = 0; e5 < u3; ++e5) {
          e5 == u3 - 1 && (s4 = f3);
          for (let e6 = 0; e6 < 3; ++e6) _3[e6].fill(0), _3[e6][0] = i3[h3[e6]++], se2(m3, r3, _3[e6]), O2(_3[e6], g3[e6]), ce2(g3[e6]);
          k2(g3);
          for (let t5 = 0; t5 < 3; ++t5) A2(g3[t5], v3[t5], e5 * 64);
        }
        let c4 = 0;
        for (let r4 = 0; r4 < 3; ++r4) {
          let i4 = n3[e4.idx[r4]].type;
          for (let e5 = 8 * t4; e5 < 8 * t4 + a4; ++e5) {
            c4 = y3[r4][e5];
            for (let t5 = 0; t5 < l3; ++t5) {
              let n4 = t5 * 64 + (e5 & 7) * 8;
              o3.setUint16(c4 + 0 * i4, v3[r4][n4 + 0], true), o3.setUint16(c4 + 2 * i4, v3[r4][n4 + 1], true), o3.setUint16(c4 + 4 * i4, v3[r4][n4 + 2], true), o3.setUint16(c4 + 6 * i4, v3[r4][n4 + 3], true), o3.setUint16(c4 + 8 * i4, v3[r4][n4 + 4], true), o3.setUint16(c4 + 10 * i4, v3[r4][n4 + 5], true), o3.setUint16(c4 + 12 * i4, v3[r4][n4 + 6], true), o3.setUint16(c4 + 14 * i4, v3[r4][n4 + 7], true), c4 += 16 * i4;
            }
          }
          if (l3 != u3) for (let e5 = 8 * t4; e5 < 8 * t4 + a4; ++e5) {
            let t5 = y3[r4][e5] + 8 * l3 * 2 * i4, n4 = l3 * 64 + (e5 & 7) * 8;
            for (let e6 = 0; e6 < s4; ++e6) o3.setUint16(t5 + e6 * 2 * i4, v3[r4][n4 + e6], true);
          }
        }
      }
      let b3 = new Uint16Array(s3);
      o3 = new DataView(a3.buffer);
      for (let t4 = 0; t4 < 3; ++t4) {
        n3[e4.idx[t4]].decoded = true;
        let r4 = n3[e4.idx[t4]].type;
        if (n3[t4].type == 2) for (let e5 = 0; e5 < c3; ++e5) {
          let n4 = y3[t4][e5];
          for (let e6 = 0; e6 < s3; ++e6) b3[e6] = o3.getUint16(n4 + e6 * 2 * r4, true);
          for (let e6 = 0; e6 < s3; ++e6) o3.setFloat32(n4 + e6 * 2 * r4, L2(b3[e6]), true);
        }
      }
    }
    function se2(e4, t3, n3) {
      let r3, i3 = 1;
      for (; i3 < 64; ) r3 = t3[e4.value], r3 == 65280 ? i3 = 64 : r3 >> 8 == 255 ? i3 += r3 & 255 : (n3[i3] = r3, i3++), e4.value++;
    }
    function O2(e4, t3) {
      t3[0] = L2(e4[0]), t3[1] = L2(e4[1]), t3[2] = L2(e4[5]), t3[3] = L2(e4[6]), t3[4] = L2(e4[14]), t3[5] = L2(e4[15]), t3[6] = L2(e4[27]), t3[7] = L2(e4[28]), t3[8] = L2(e4[2]), t3[9] = L2(e4[4]), t3[10] = L2(e4[7]), t3[11] = L2(e4[13]), t3[12] = L2(e4[16]), t3[13] = L2(e4[26]), t3[14] = L2(e4[29]), t3[15] = L2(e4[42]), t3[16] = L2(e4[3]), t3[17] = L2(e4[8]), t3[18] = L2(e4[12]), t3[19] = L2(e4[17]), t3[20] = L2(e4[25]), t3[21] = L2(e4[30]), t3[22] = L2(e4[41]), t3[23] = L2(e4[43]), t3[24] = L2(e4[9]), t3[25] = L2(e4[11]), t3[26] = L2(e4[18]), t3[27] = L2(e4[24]), t3[28] = L2(e4[31]), t3[29] = L2(e4[40]), t3[30] = L2(e4[44]), t3[31] = L2(e4[53]), t3[32] = L2(e4[10]), t3[33] = L2(e4[19]), t3[34] = L2(e4[23]), t3[35] = L2(e4[32]), t3[36] = L2(e4[39]), t3[37] = L2(e4[45]), t3[38] = L2(e4[52]), t3[39] = L2(e4[54]), t3[40] = L2(e4[20]), t3[41] = L2(e4[22]), t3[42] = L2(e4[33]), t3[43] = L2(e4[38]), t3[44] = L2(e4[46]), t3[45] = L2(e4[51]), t3[46] = L2(e4[55]), t3[47] = L2(e4[60]), t3[48] = L2(e4[21]), t3[49] = L2(e4[34]), t3[50] = L2(e4[37]), t3[51] = L2(e4[47]), t3[52] = L2(e4[50]), t3[53] = L2(e4[56]), t3[54] = L2(e4[59]), t3[55] = L2(e4[61]), t3[56] = L2(e4[35]), t3[57] = L2(e4[36]), t3[58] = L2(e4[48]), t3[59] = L2(e4[49]), t3[60] = L2(e4[57]), t3[61] = L2(e4[58]), t3[62] = L2(e4[62]), t3[63] = L2(e4[63]);
    }
    function ce2(e4) {
      let t3 = 0.5 * Math.cos(3.14159 / 4), n3 = 0.5 * Math.cos(3.14159 / 16), r3 = 0.5 * Math.cos(3.14159 / 8), i3 = 0.5 * Math.cos(3 * 3.14159 / 16), a3 = 0.5 * Math.cos(15.70795 / 16), o3 = 0.5 * Math.cos(3 * 3.14159 / 8), s3 = 0.5 * Math.cos(21.99113 / 16), c3 = [
        ,
        ,
        ,
        ,
      ], l3 = [
        ,
        ,
        ,
        ,
      ], u3 = [
        ,
        ,
        ,
        ,
      ], d3 = [
        ,
        ,
        ,
        ,
      ];
      for (let f3 = 0; f3 < 8; ++f3) {
        let p3 = f3 * 8;
        c3[0] = r3 * e4[p3 + 2], c3[1] = o3 * e4[p3 + 2], c3[2] = r3 * e4[p3 + 6], c3[3] = o3 * e4[p3 + 6], l3[0] = n3 * e4[p3 + 1] + i3 * e4[p3 + 3] + a3 * e4[p3 + 5] + s3 * e4[p3 + 7], l3[1] = i3 * e4[p3 + 1] - s3 * e4[p3 + 3] - n3 * e4[p3 + 5] - a3 * e4[p3 + 7], l3[2] = a3 * e4[p3 + 1] - n3 * e4[p3 + 3] + s3 * e4[p3 + 5] + i3 * e4[p3 + 7], l3[3] = s3 * e4[p3 + 1] - a3 * e4[p3 + 3] + i3 * e4[p3 + 5] - n3 * e4[p3 + 7], u3[0] = t3 * (e4[p3 + 0] + e4[p3 + 4]), u3[3] = t3 * (e4[p3 + 0] - e4[p3 + 4]), u3[1] = c3[0] + c3[3], u3[2] = c3[1] - c3[2], d3[0] = u3[0] + u3[1], d3[1] = u3[3] + u3[2], d3[2] = u3[3] - u3[2], d3[3] = u3[0] - u3[1], e4[p3 + 0] = d3[0] + l3[0], e4[p3 + 1] = d3[1] + l3[1], e4[p3 + 2] = d3[2] + l3[2], e4[p3 + 3] = d3[3] + l3[3], e4[p3 + 4] = d3[3] - l3[3], e4[p3 + 5] = d3[2] - l3[2], e4[p3 + 6] = d3[1] - l3[1], e4[p3 + 7] = d3[0] - l3[0];
      }
      for (let f3 = 0; f3 < 8; ++f3) c3[0] = r3 * e4[16 + f3], c3[1] = o3 * e4[16 + f3], c3[2] = r3 * e4[48 + f3], c3[3] = o3 * e4[48 + f3], l3[0] = n3 * e4[8 + f3] + i3 * e4[24 + f3] + a3 * e4[40 + f3] + s3 * e4[56 + f3], l3[1] = i3 * e4[8 + f3] - s3 * e4[24 + f3] - n3 * e4[40 + f3] - a3 * e4[56 + f3], l3[2] = a3 * e4[8 + f3] - n3 * e4[24 + f3] + s3 * e4[40 + f3] + i3 * e4[56 + f3], l3[3] = s3 * e4[8 + f3] - a3 * e4[24 + f3] + i3 * e4[40 + f3] - n3 * e4[56 + f3], u3[0] = t3 * (e4[f3] + e4[32 + f3]), u3[3] = t3 * (e4[f3] - e4[32 + f3]), u3[1] = c3[0] + c3[3], u3[2] = c3[1] - c3[2], d3[0] = u3[0] + u3[1], d3[1] = u3[3] + u3[2], d3[2] = u3[3] - u3[2], d3[3] = u3[0] - u3[1], e4[0 + f3] = d3[0] + l3[0], e4[8 + f3] = d3[1] + l3[1], e4[16 + f3] = d3[2] + l3[2], e4[24 + f3] = d3[3] + l3[3], e4[32 + f3] = d3[3] - l3[3], e4[40 + f3] = d3[2] - l3[2], e4[48 + f3] = d3[1] - l3[1], e4[56 + f3] = d3[0] - l3[0];
    }
    function k2(e4) {
      for (let t3 = 0; t3 < 64; ++t3) {
        let n3 = e4[0][t3], r3 = e4[1][t3], i3 = e4[2][t3];
        e4[0][t3] = n3 + 1.5747 * i3, e4[1][t3] = n3 - 0.1873 * r3 - 0.4682 * i3, e4[2][t3] = n3 + 1.8556 * r3;
      }
    }
    function A2(e4, t3, n3) {
      for (let r3 = 0; r3 < 64; ++r3) t3[n3 + r3] = ye.toHalfFloat(le2(e4[r3]));
    }
    function le2(e4) {
      return e4 <= 1 ? Math.sign(e4) * Math.abs(e4) ** 2.2 : Math.sign(e4) * s2 ** (Math.abs(e4) - 1);
    }
    function ue2(e4) {
      return new DataView(e4.array.buffer, e4.offset.value, e4.size);
    }
    function j2(e4) {
      let t3 = e4.viewer.buffer.slice(e4.offset.value, e4.offset.value + e4.size), n3 = new Uint8Array(ae2(t3)), r3 = new Uint8Array(n3.length);
      return D2(n3), ie2(n3, r3), new DataView(r3.buffer);
    }
    function de2(e4) {
      let t3 = ui(e4.array.slice(e4.offset.value, e4.offset.value + e4.size)), n3 = new Uint8Array(t3.length);
      return D2(t3), ie2(t3, n3), new DataView(n3.buffer);
    }
    function fe2(e4) {
      let r3 = e4.viewer, i3 = { value: e4.offset.value }, a3 = new Uint16Array(e4.width * e4.scanlineBlockSize * (e4.channels * e4.type)), o3 = new Uint8Array(n2), s3 = 0, l3 = Array(e4.channels);
      for (let t3 = 0; t3 < e4.channels; t3++) l3[t3] = {}, l3[t3].start = s3, l3[t3].end = l3[t3].start, l3[t3].nx = e4.width, l3[t3].ny = e4.lines, l3[t3].size = e4.type, s3 += l3[t3].nx * l3[t3].ny * l3[t3].size;
      let u3 = Oe2(r3, i3), d3 = Oe2(r3, i3);
      if (d3 >= n2) throw Error("Something is wrong with PIZ_COMPRESSION BITMAP_SIZE");
      if (u3 <= d3) for (let e5 = 0; e5 < d3 - u3 + 1; e5++) o3[e5 + u3] = P2(r3, i3);
      let f3 = new Uint16Array(t2), p3 = c2(o3, f3), m3 = ve2(r3, i3);
      ne2(e4.array, r3, i3, m3, a3, s3);
      for (let t3 = 0; t3 < e4.channels; ++t3) {
        let e5 = l3[t3];
        for (let n3 = 0; n3 < l3[t3].size; ++n3) T2(a3, e5.start + n3, e5.nx, e5.size, e5.ny, e5.nx * e5.size, p3);
      }
      re2(f3, a3, s3);
      let h3 = 0, g3 = new Uint8Array(a3.buffer.byteLength);
      for (let t3 = 0; t3 < e4.lines; t3++) for (let t4 = 0; t4 < e4.channels; t4++) {
        let e5 = l3[t4], n3 = e5.nx * e5.size, r4 = new Uint8Array(a3.buffer, e5.end * 2, n3 * 2);
        g3.set(r4, h3), h3 += n3 * 2, e5.end += n3;
      }
      return new DataView(g3.buffer);
    }
    function pe2(e4) {
      let t3 = ui(e4.array.slice(e4.offset.value, e4.offset.value + e4.size)), n3 = e4.lines * e4.channels * e4.width, r3 = e4.type == 1 ? new Uint16Array(n3) : new Uint32Array(n3), i3 = 0, a3 = 0, o3 = [
        ,
        ,
        ,
        ,
      ];
      for (let n4 = 0; n4 < e4.lines; n4++) for (let n5 = 0; n5 < e4.channels; n5++) {
        let n6 = 0;
        switch (e4.type) {
          case 1:
            o3[0] = i3, o3[1] = o3[0] + e4.width, i3 = o3[1] + e4.width;
            for (let i4 = 0; i4 < e4.width; ++i4) {
              let e5 = t3[o3[0]++] << 8 | t3[o3[1]++];
              n6 += e5, r3[a3] = n6, a3++;
            }
            break;
          case 2:
            o3[0] = i3, o3[1] = o3[0] + e4.width, o3[2] = o3[1] + e4.width, i3 = o3[2] + e4.width;
            for (let i4 = 0; i4 < e4.width; ++i4) {
              let e5 = t3[o3[0]++] << 24 | t3[o3[1]++] << 16 | t3[o3[2]++] << 8;
              n6 += e5, r3[a3] = n6, a3++;
            }
        }
      }
      return new DataView(r3.buffer);
    }
    function M2(e4) {
      let t3 = e4.viewer, n3 = { value: e4.offset.value }, r3 = new Uint8Array(e4.width * e4.lines * (e4.channels * e4.type * 2)), i3 = {
        version: F2(t3, n3),
        unknownUncompressedSize: F2(t3, n3),
        unknownCompressedSize: F2(t3, n3),
        acCompressedSize: F2(t3, n3),
        dcCompressedSize: F2(t3, n3),
        rleCompressedSize: F2(t3, n3),
        rleUncompressedSize: F2(t3, n3),
        rleRawSize: F2(t3, n3),
        totalAcUncompressedCount: F2(t3, n3),
        totalDcUncompressedCount: F2(t3, n3),
        acCompression: F2(t3, n3)
      };
      if (i3.version < 2) throw Error("EXRLoader.parse: " + Ue2.compression + " version " + i3.version + " is unsupported");
      let a3 = [], o3 = Oe2(t3, n3) - 2;
      for (; o3 > 0; ) {
        let e5 = me2(t3.buffer, n3), r4 = P2(t3, n3), i4 = r4 >> 2 & 3, s4 = (r4 >> 4) - 1, c4 = new Int8Array([s4])[0], l4 = P2(t3, n3);
        a3.push({
          name: e5,
          index: c4,
          type: l4,
          compression: i4
        }), o3 -= e5.length + 3;
      }
      let s3 = Ue2.channels, c3 = Array(e4.channels);
      for (let t4 = 0; t4 < e4.channels; ++t4) {
        let n4 = c3[t4] = {}, r4 = s3[t4];
        n4.name = r4.name, n4.compression = 0, n4.decoded = false, n4.type = r4.pixelType, n4.pLinear = r4.pLinear, n4.width = e4.width, n4.height = e4.lines;
      }
      let l3 = { idx: [
        ,
        ,
        ,
      ] };
      for (let t4 = 0; t4 < e4.channels; ++t4) {
        let e5 = c3[t4];
        for (let n4 = 0; n4 < a3.length; ++n4) {
          let r4 = a3[n4];
          e5.name == r4.name && (e5.compression = r4.compression, r4.index >= 0 && (l3.idx[r4.index] = t4), e5.offset = t4);
        }
      }
      let u3, d3, f3;
      if (i3.acCompressedSize > 0) switch (i3.acCompression) {
        case 0:
          u3 = new Uint16Array(i3.totalAcUncompressedCount), ne2(e4.array, t3, n3, i3.acCompressedSize, u3, i3.totalAcUncompressedCount);
          break;
        case 1:
          let r4 = ui(e4.array.slice(n3.value, n3.value + i3.totalAcUncompressedCount));
          u3 = new Uint16Array(r4.buffer), n3.value += i3.totalAcUncompressedCount;
      }
      if (i3.dcCompressedSize > 0) {
        let t4 = {
          array: e4.array,
          offset: n3,
          size: i3.dcCompressedSize
        };
        d3 = new Uint16Array(de2(t4).buffer), n3.value += i3.dcCompressedSize;
      }
      i3.rleRawSize > 0 && (f3 = ae2(ui(e4.array.slice(n3.value, n3.value + i3.rleCompressedSize)).buffer), n3.value += i3.rleCompressedSize);
      let p3 = 0, m3 = Array(c3.length);
      for (let e5 = 0; e5 < m3.length; ++e5) m3[e5] = [];
      for (let t4 = 0; t4 < e4.lines; ++t4) for (let t5 = 0; t5 < c3.length; ++t5) m3[t5].push(p3), p3 += c3[t5].width * e4.type * 2;
      oe2(l3, m3, c3, u3, d3, r3);
      for (let t4 = 0; t4 < c3.length; ++t4) {
        let n4 = c3[t4];
        if (!n4.decoded) switch (n4.compression) {
          case 2:
            let i4 = 0, a4 = 0;
            for (let o4 = 0; o4 < e4.lines; ++o4) {
              let e5 = m3[t4][i4];
              for (let t5 = 0; t5 < n4.width; ++t5) {
                for (let t6 = 0; t6 < 2 * n4.type; ++t6) r3[e5++] = f3[a4 + t6 * n4.width * n4.height];
                a4++;
              }
              i4++;
            }
            break;
          default:
            throw Error("EXRLoader.parse: unsupported channel compression");
        }
      }
      return new DataView(r3.buffer);
    }
    function me2(e4, t3) {
      let n3 = new Uint8Array(e4), r3 = 0;
      for (; n3[t3.value + r3] != 0; ) r3 += 1;
      let i3 = new TextDecoder().decode(n3.slice(t3.value, t3.value + r3));
      return t3.value = t3.value + r3 + 1, i3;
    }
    function he2(e4, t3, n3) {
      let r3 = new TextDecoder().decode(new Uint8Array(e4).slice(t3.value, t3.value + n3));
      return t3.value += n3, r3;
    }
    function ge2(e4, t3) {
      return [N2(e4, t3), ve2(e4, t3)];
    }
    function _e2(e4, t3) {
      return [ve2(e4, t3), ve2(e4, t3)];
    }
    function N2(e4, t3) {
      let n3 = e4.getInt32(t3.value, true);
      return t3.value += 4, n3;
    }
    function ve2(e4, t3) {
      let n3 = e4.getUint32(t3.value, true);
      return t3.value += 4, n3;
    }
    function Se2(e4, t3) {
      let n3 = e4[t3.value];
      return t3.value += 1, n3;
    }
    function P2(e4, t3) {
      let n3 = e4.getUint8(t3.value);
      return t3.value += 1, n3;
    }
    let F2 = function(e4, t3) {
      let n3;
      return n3 = "getBigInt64" in DataView.prototype ? Number(e4.getBigInt64(t3.value, true)) : e4.getUint32(t3.value + 4, true) + Number(e4.getUint32(t3.value, true) << 32), t3.value += 8, n3;
    };
    function I2(e4, t3) {
      let n3 = e4.getFloat32(t3.value, true);
      return t3.value += 4, n3;
    }
    function we2(e4, t3) {
      return ye.toHalfFloat(I2(e4, t3));
    }
    function L2(e4) {
      let t3 = (e4 & 31744) >> 10, n3 = e4 & 1023;
      return (e4 >> 15 ? -1 : 1) * (t3 ? t3 === 31 ? n3 ? NaN : Infinity : 2 ** (t3 - 15) * (1 + n3 / 1024) : n3 / 1024 * 6103515625e-14);
    }
    function Oe2(e4, t3) {
      let n3 = e4.getUint16(t3.value, true);
      return t3.value += 2, n3;
    }
    function ke2(e4, t3) {
      return L2(Oe2(e4, t3));
    }
    function Ae2(e4, t3, n3, r3) {
      let i3 = n3.value, a3 = [];
      for (; n3.value < i3 + r3 - 1; ) {
        let r4 = me2(t3, n3), i4 = N2(e4, n3), o3 = P2(e4, n3);
        n3.value += 3;
        let s3 = N2(e4, n3), c3 = N2(e4, n3);
        a3.push({
          name: r4,
          pixelType: i4,
          pLinear: o3,
          xSampling: s3,
          ySampling: c3
        });
      }
      return n3.value += 1, a3;
    }
    function je2(e4, t3) {
      return {
        redX: I2(e4, t3),
        redY: I2(e4, t3),
        greenX: I2(e4, t3),
        greenY: I2(e4, t3),
        blueX: I2(e4, t3),
        blueY: I2(e4, t3),
        whiteX: I2(e4, t3),
        whiteY: I2(e4, t3)
      };
    }
    function Me2(e4, t3) {
      return [
        "NO_COMPRESSION",
        "RLE_COMPRESSION",
        "ZIPS_COMPRESSION",
        "ZIP_COMPRESSION",
        "PIZ_COMPRESSION",
        "PXR24_COMPRESSION",
        "B44_COMPRESSION",
        "B44A_COMPRESSION",
        "DWAA_COMPRESSION",
        "DWAB_COMPRESSION"
      ][P2(e4, t3)];
    }
    function Ne2(e4, t3) {
      return {
        xMin: N2(e4, t3),
        yMin: N2(e4, t3),
        xMax: N2(e4, t3),
        yMax: N2(e4, t3)
      };
    }
    function Pe2(e4, t3) {
      return ["INCREASING_Y", "DECREASING_Y"][P2(e4, t3)];
    }
    function Fe2(e4, t3) {
      return [I2(e4, t3), I2(e4, t3)];
    }
    function Ie2(e4, t3) {
      return [
        I2(e4, t3),
        I2(e4, t3),
        I2(e4, t3)
      ];
    }
    function Le2(e4, t3, n3, r3, i3) {
      if (r3 === "string" || r3 === "stringvector" || r3 === "iccProfile") return he2(t3, n3, i3);
      if (r3 === "chlist") return Ae2(e4, t3, n3, i3);
      if (r3 === "chromaticities") return je2(e4, n3);
      if (r3 === "compression") return Me2(e4, n3);
      if (r3 === "box2i") return Ne2(e4, n3);
      if (r3 === "lineOrder") return Pe2(e4, n3);
      if (r3 === "float") return I2(e4, n3);
      if (r3 === "v2f") return Fe2(e4, n3);
      if (r3 === "v3f") return Ie2(e4, n3);
      if (r3 === "int") return N2(e4, n3);
      if (r3 === "rational") return ge2(e4, n3);
      if (r3 === "timecode") return _e2(e4, n3);
      if (r3 === "preview") return n3.value += i3, "skipped";
      n3.value += i3;
    }
    function Re2(e4, t3, n3) {
      let r3 = {};
      if (e4.getUint32(0, true) != 20000630) throw Error("THREE.EXRLoader: Provided file doesn't appear to be in OpenEXR format.");
      r3.version = e4.getUint8(4);
      let i3 = e4.getUint8(5);
      r3.spec = {
        singleTile: !!(i3 & 2),
        longName: !!(i3 & 4),
        deepFormat: !!(i3 & 8),
        multiPart: !!(i3 & 16)
      }, n3.value = 8;
      let a3 = true;
      for (; a3; ) {
        let i4 = me2(t3, n3);
        if (i4 == 0) a3 = false;
        else {
          let a4 = me2(t3, n3), o3 = Le2(e4, t3, n3, a4, ve2(e4, n3));
          o3 === void 0 ? console.warn(`THREE.EXRLoader: Skipped unknown header attribute type '${a4}'.`) : r3[i4] = o3;
        }
      }
      if (i3 & -5) throw console.error("THREE.EXRHeader:", r3), Error("THREE.EXRLoader: Provided file is currently unsupported.");
      return r3;
    }
    function ze2(e4, t3, n3, r3, i3) {
      let a3 = {
        size: 0,
        viewer: t3,
        array: n3,
        offset: r3,
        width: e4.dataWindow.xMax - e4.dataWindow.xMin + 1,
        height: e4.dataWindow.yMax - e4.dataWindow.yMin + 1,
        channels: e4.channels.length,
        channelLineOffsets: {},
        scanOrder: null,
        bytesPerLine: null,
        lines: null,
        inputSize: null,
        type: null,
        uncompress: null,
        getter: null,
        format: null,
        colorSpace: Ce
      };
      switch (e4.compression) {
        case "NO_COMPRESSION":
          a3.lines = 1, a3.uncompress = ue2;
          break;
        case "RLE_COMPRESSION":
          a3.lines = 1, a3.uncompress = j2;
          break;
        case "ZIPS_COMPRESSION":
          a3.lines = 1, a3.uncompress = de2;
          break;
        case "ZIP_COMPRESSION":
          a3.lines = 16, a3.uncompress = de2;
          break;
        case "PIZ_COMPRESSION":
          a3.lines = 32, a3.uncompress = fe2;
          break;
        case "PXR24_COMPRESSION":
          a3.lines = 16, a3.uncompress = pe2;
          break;
        case "DWAA_COMPRESSION":
          a3.lines = 32, a3.uncompress = M2;
          break;
        case "DWAB_COMPRESSION":
          a3.lines = 256, a3.uncompress = M2;
          break;
        default:
          throw Error("EXRLoader.parse: " + e4.compression + " is unsupported");
      }
      a3.scanlineBlockSize = a3.lines;
      let o3 = {};
      for (let t4 of e4.channels) switch (t4.name) {
        case "Y":
        case "R":
        case "G":
        case "B":
        case "A":
          o3[t4.name] = true, a3.type = t4.pixelType;
      }
      let s3 = false;
      if (o3.R && o3.G && o3.B) s3 = !o3.A, a3.outputChannels = 4, a3.decodeChannels = {
        R: 0,
        G: 1,
        B: 2,
        A: 3
      };
      else if (o3.Y) a3.outputChannels = 1, a3.decodeChannels = { Y: 0 };
      else throw Error("EXRLoader.parse: file contains unsupported data channels.");
      if (a3.type == 1) switch (i3) {
        case be:
          a3.getter = ke2, a3.inputSize = 2;
          break;
        case xe:
          a3.getter = Oe2, a3.inputSize = 2;
      }
      else if (a3.type == 2) switch (i3) {
        case be:
          a3.getter = I2, a3.inputSize = 4;
          break;
        case xe:
          a3.getter = we2, a3.inputSize = 4;
      }
      else throw Error("EXRLoader.parse: unsupported pixelType " + a3.type + " for " + e4.compression + ".");
      a3.blockCount = a3.height / a3.scanlineBlockSize;
      for (let e5 = 0; e5 < a3.blockCount; e5++) F2(t3, r3);
      let c3 = a3.width * a3.height * a3.outputChannels;
      switch (i3) {
        case be:
          a3.byteArray = new Float32Array(c3), s3 && a3.byteArray.fill(1, 0, c3);
          break;
        case xe:
          a3.byteArray = new Uint16Array(c3), s3 && a3.byteArray.fill(15360, 0, c3);
          break;
        default:
          console.error("THREE.EXRLoader: unsupported type: ", i3);
      }
      let l3 = 0;
      for (let t4 of e4.channels) a3.decodeChannels[t4.name] !== void 0 && (a3.channelLineOffsets[t4.name] = l3 * a3.width), l3 += t4.pixelType * 2;
      return a3.bytesPerLine = a3.width * l3, a3.outLineWidth = a3.width * a3.outputChannels, a3.scanOrder = e4.lineOrder === "INCREASING_Y" ? (e5) => e5 : (e5) => a3.height - 1 - e5, a3.outputChannels == 4 ? (a3.format = Ee, a3.colorSpace = Ce) : (a3.format = De, a3.colorSpace = Te), a3;
    }
    let Be2 = new DataView(e3), Ve2 = new Uint8Array(e3), He2 = { value: 0 }, Ue2 = Re2(Be2, e3, He2), R2 = ze2(Ue2, Be2, Ve2, He2, this.type), We2 = { value: 0 };
    for (let e4 = 0; e4 < R2.height / R2.scanlineBlockSize; e4++) {
      let t3 = N2(Be2, He2) - Ue2.dataWindow.yMin;
      R2.size = ve2(Be2, He2), R2.lines = t3 + R2.scanlineBlockSize > R2.height ? R2.height - t3 : R2.scanlineBlockSize;
      let n3 = R2.size < R2.lines * R2.bytesPerLine ? R2.uncompress(R2) : ue2(R2);
      He2.value += R2.size;
      for (let t4 = 0; t4 < R2.scanlineBlockSize; t4++) {
        let r3 = e4 * R2.scanlineBlockSize, i3 = t4 + R2.scanOrder(r3);
        if (i3 >= R2.height) continue;
        let a3 = t4 * R2.bytesPerLine, o3 = (R2.height - 1 - i3) * R2.outLineWidth;
        for (let e5 = 0; e5 < R2.channels; e5++) {
          let t5 = Ue2.channels[e5].name, r4 = R2.channelLineOffsets[t5], i4 = R2.decodeChannels[t5];
          if (i4 !== void 0) {
            We2.value = a3 + r4;
            for (let e6 = 0; e6 < R2.width; e6++) {
              let t6 = o3 + e6 * R2.outputChannels + i4;
              R2.byteArray[t6] = R2.getter(n3, We2);
            }
          }
        }
      }
    }
    return {
      header: Ue2,
      width: R2.width,
      height: R2.height,
      data: R2.byteArray,
      format: R2.format,
      colorSpace: R2.colorSpace,
      type: this.type
    };
  }
  setDataType(e3) {
    return this.type = e3, this;
  }
  load(e3, t2, n2, r2) {
    let i2 = new N(), a2 = new gt(this.manager);
    return a2.setRequestHeader(this.requestHeader), a2.setPath(this.path), a2.setWithCredentials(this.withCredentials), a2.load(e3, (e4) => {
      let n3 = this.parse(e4);
      i2.image = {
        data: n3.data,
        width: n3.width,
        height: n3.height
      }, i2.type = n3.type, i2.format = n3.format, i2.colorSpace = n3.colorSpace, i2.minFilter = P, i2.magFilter = P, i2.generateMipmaps = false, i2.flipY = false, i2.needsUpdate = true, t2 && t2(i2, n3);
    }, n2, r2), i2;
  }
}, pi = class extends F {
  constructor(e3) {
    super(e3), this.depth = void 0;
  }
  setDepth(e3) {
    return this.depth = e3, this;
  }
  load(e3, t2, n2, r2) {
    let i2 = new fi(this.manager);
    i2.setRequestHeader(this.requestHeader), i2.setPath(this.path), i2.setWithCredentials(this.withCredentials), i2.load(e3, (n3) => {
      let { data: i3, width: a2, height: o2 } = n3.image, s2 = this.depth === void 0 ? Math.sqrt(o2) : this.depth, c2 = new _e(i3, a2, o2 / s2, s2);
      c2.type = n3.type, c2.format = n3.format, c2.colorSpace = n3.colorSpace, c2.needsUpdate = true;
      try {
        t2(c2);
      } catch (t3) {
        r2 == null ? console.error(t3) : r2(t3), this.manager.itemError(e3);
      }
    }, n2, r2);
  }
};
function mi(...e3) {
  return e3.filter((e4) => e4).map((e4, t2) => t2 === 0 ? e4.replace(/\/+$/g, "") : e4.replace(/^\/+|\/+$/g, "")).join("/");
}
var hi = class extends F {
  constructor() {
    super(), this.format = "exr", this.type = be;
  }
  setTypeFromRenderer(e3) {
    return this.type = e3.getContext().getExtension("OES_texture_float_linear") == null ? xe : be, this;
  }
  load(e3, t2, n2, r2) {
    let i2 = {}, a2 = false, o2 = (e4) => {
      a2 || (a2 = true, r2 == null ? console.error(e4) : r2(e4));
    }, s2 = (r3, { loader: s3, extension: c2 }) => {
      s3.setRequestHeader(this.requestHeader), s3.setPath(this.path), s3.setWithCredentials(this.withCredentials), s3.load(mi(e3, `${r3}${c2}`), (e4) => {
        if (!a2) try {
          e4.minFilter = P, e4.magFilter = P, e4.type = this.type, this.type === be && (e4.image.data = new Float32Array(new Float16Array(e4.image.data.buffer))), i2[`${r3}Texture`] = e4, i2.irradianceTexture != null && i2.scatteringTexture != null && i2.transmittanceTexture != null && (t2(i2), a2 = true);
        } catch (e5) {
          o2(e5);
        }
      }, n2, o2);
    };
    this.format === "exr" ? (s2("irradiance", {
      loader: new fi(this.manager),
      extension: ".exr"
    }), s2("scattering", {
      loader: new pi(this.manager).setDepth(32),
      extension: ".exr"
    }), s2("transmittance", {
      loader: new fi(this.manager),
      extension: ".exr"
    })) : (s2("irradiance", {
      loader: Dt(ht, {
        width: 64,
        height: 16
      }),
      extension: ".bin"
    }), s2("scattering", {
      loader: Et(ht, {
        width: 256,
        height: 128,
        depth: 32
      }),
      extension: ".bin"
    }), s2("transmittance", {
      loader: Dt(ht, {
        width: 256,
        height: 64
      }),
      extension: ".bin"
    }));
  }
}, gi = "\n        __GS_MASK_DEFINE__\n        #define SKY 1\n        #define SUN 1\n        #define MOON 1\n        #define SKY 1\n        #define CORRECT_GEOMETRIC_ERROR 1\n        #define PHOTOMETRIC 1\n        #define TRANSMITTANCE 1\n        #define INSCATTER 1\n        #define ENCODE_OUTPUT 1\n        #define PERSPECTIVE_CAMERA 1\n        #define HAS_OVERLAY 1 \n        #define HAS_SHADOW 1\n        #define SHADOW_CASCADE_COUNT 3\n        #define HAS_SHADOW_LENGTH 1\n        #define FRAMEBUFFER_PRECISION_HIGH 1\n        #define SHADOW_SAMPLE_COUNT 8\n        #define SKIP_RENDERING 1\n        #define ENABLE_STARS 1\n        #define RECONSTRUCT_NORMAL 1\n", _i = "\n\n            uniform sampler2D inputBuffer;\n            uniform sampler2D sceneBaseBuffer;\n            uniform sampler2D u_accumulation;\n            uniform sampler2D u_revealage;\n            uniform float cameraHeight;\n            uniform float toneMappingExposure;\n            uniform vec3 sunPositionWC;\n            #ifdef ENABLE_FIELDS\n                uniform sampler2D viewsheSpotsTexture;\n                uniform float u_transparency;\n                uniform vec4 u_color1;\n                uniform vec4 u_color2;\n            #endif\n            in vec2 v_textureCoordinates;\n            #define TONE_MAPPING_MODE __TONE_MAPPING_MODE__\n            #define DITHERING\n            vec4 LinearTransferOETF( in vec4 value ) {\n                return value;\n            }\n            vec4 sRGBTransferEOTF( in vec4 value ) {\n                return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n            }\n            vec4 sRGBTransferOETF( in vec4 value ) {\n                return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n            }\n            vec4 linearToOutputTexel( vec4 value ) {\n                return sRGBTransferOETF( vec4( value.rgb * mat3( 1.0000, -0.0000, -0.0000, -0.0000, 1.0000, 0.0000, 0.0000, 0.0000, 1.0000 ), value.a ) );\n            }\n            float luminance( const in vec3 rgb ) {\n                const vec3 weights = vec3( 0.2126, 0.7152, 0.0722 );\n                return dot( weights, rgb );\n            }\n            #define PI 3.141592653589793\n            #define PI2 6.283185307179586\n            #define PI_HALF 1.5707963267948966\n            #define RECIPROCAL_PI 0.3183098861837907\n            #define RECIPROCAL_PI2 0.15915494309189535\n            #define EPSILON 1e-6\n            #ifndef saturate\n                #define saturate( a ) clamp( a, 0.0, 1.0 )\n            #endif\n            #define whiteComplement( a ) ( 1.0 - saturate( a ) )\n            highp float rand( const in vec2 uv ) {\n                const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n                highp float dt = dot( uv.xy, vec2( a, b ) ), sn = mod( dt, PI );\n                return fract( sin( sn ) * c );\n            }\n            const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(\n            vec3( 1.6605, - 0.1246, - 0.0182 ), vec3( - 0.5876, 1.1329, - 0.1006 ), vec3( - 0.0728, - 0.0083, 1.1187 )\n            );\n            const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(\n            vec3( 0.6274, 0.0691, 0.0164 ), vec3( 0.3293, 0.9195, 0.0880 ), vec3( 0.0433, 0.0113, 0.8956 )\n            );\n            vec3 agxDefaultContrastApprox( vec3 x ) {\n                vec3 x2 = x * x;\n                vec3 x4 = x2 * x2;\n                return + 15.5 * x4 * x2\n                - 40.14 * x4 * x\n                + 31.96 * x4\n                - 6.868 * x2 * x\n                + 0.4298 * x2\n                + 0.1191 * x\n                - 0.00232;\n            }\n            vec3 AgXToneMapping( vec3 color ) {\n                const mat3 AgXInsetMatrix = mat3(\n                vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )\n                );\n                const mat3 AgXOutsetMatrix = mat3(\n                vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ), vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ), vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )\n                );\n                const float AgxMinEv = - 12.47393;\n                const float AgxMaxEv = 4.026069;\n                color *= toneMappingExposure;\n                color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;\n                color = AgXInsetMatrix * color;\n                color = max( color, 1e-10 );\n                color = log2( color );\n                color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );\n                color = clamp( color, 0.0, 1.0 );\n                color = agxDefaultContrastApprox( color );\n                color = AgXOutsetMatrix * color;\n                color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );\n                color = LINEAR_REC2020_TO_LINEAR_SRGB * color;\n                color = clamp( color, 0.0, 1.0 );\n                return color;\n            }\n            vec3 RRTAndODTFit( vec3 v ) {\n                vec3 a = v * ( v + 0.0245786 ) - 0.000090537;\n                vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;\n                return a / b;\n            }\n            vec3 ACESFilmicToneMapping( vec3 color ) {\n                const mat3 ACESInputMat = mat3(\n                vec3( 0.59719, 0.07600, 0.02840 ), vec3( 0.35458, 0.90834, 0.13383 ), vec3( 0.04823, 0.01566, 0.83777 )\n                );\n                const mat3 ACESOutputMat = mat3(\n                vec3(  1.60475, -0.10208, -0.00327 ), vec3( -0.53108, 1.10813, -0.07276 ), vec3( -0.07367, -0.00605, 1.07602 )\n                );\n                color *= toneMappingExposure / 0.6;\n                color = ACESInputMat * color;\n                color = RRTAndODTFit( color );\n                color = ACESOutputMat * color;\n                return saturate( color );\n            }\n            vec3 NeutralToneMapping( vec3 color ) {\n                const float StartCompression = 0.8 - 0.04;\n                const float Desaturation = 0.15;\n                color *= toneMappingExposure;\n                float x = min( color.r, min( color.g, color.b ) );\n                float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;\n                color -= offset;\n                float peak = max( color.r, max( color.g, color.b ) );\n                if ( peak < StartCompression ) return color;\n                float d = 1. - StartCompression;\n                float newPeak = 1. - d * d / ( peak + d - StartCompression );\n                color *= newPeak / peak;\n                float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );\n                return mix( color, vec3( newPeak ), g );\n            }\n            uniform float WhitePoint;\n            #if TONE_MAPPING_MODE == 2 || TONE_MAPPING_MODE == 3\n                uniform float MiddleGrey;\n                #if TONE_MAPPING_MODE == 3\n                    uniform lowp sampler2D LuminanceBuffer;\n                #else\n                    uniform float AverageLuminance;\n                #endif\n                vec3 Reinhard2ToneMapping(vec3 color) {\n                    color *= toneMappingExposure;\n                    float l = luminance(color);\n                    #if TONE_MAPPING_MODE == 3\n                        float lumAvg = unpackRGBAToFloat(texture2D(LuminanceBuffer, vec2(0.5)));\n                    #else\n                        float lumAvg = AverageLuminance;\n                    #endif\n                    float lumScaled = (l*MiddleGrey)/max(lumAvg, 1e-6);\n                    float lumCompressed = lumScaled*(1.0+lumScaled/(WhitePoint*WhitePoint));\n                    lumCompressed /= (1.0+lumScaled);\n                    return clamp(lumCompressed*color, 0.0, 1.0);\n                }\n            #elif TONE_MAPPING_MODE == 4\n                #define A 0.15\n                #define B 0.50\n                #define C 0.10\n                #define D 0.20\n                #define E 0.02\n                #define F 0.30\n                vec3 Uncharted2Helper(const in vec3 x) {\n                    return((x*(A*x+C*B)+D*E)/(x*(A*x+B)+D*F))-E/F;\n                }\n                vec3 Uncharted2ToneMapping(vec3 color) {\n                    color *= toneMappingExposure;\n                    return clamp(Uncharted2Helper(color)/Uncharted2Helper(vec3(WhitePoint)), 0.0, 1.0);\n                }\n            #endif\n            vec3 LinearToneMapping( vec3 color ) {\n                return saturate( toneMappingExposure * color );\n            }\n            vec3 ReinhardToneMapping( vec3 color ) {\n                color *= toneMappingExposure;\n                return saturate( color / ( vec3( 1.0 ) + color ) );\n            }\n            vec3 CineonToneMapping( vec3 color ) {\n                color *= toneMappingExposure;\n                color = max( vec3( 0.0 ), color - 0.004 );\n                return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );\n            }\n            void ToneMapMain(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {\n                #if TONE_MAPPING_MODE == 2 || TONE_MAPPING_MODE == 3\n                    outputColor = vec4(Reinhard2ToneMapping(inputColor.rgb), inputColor.a);\n                #elif TONE_MAPPING_MODE == 4\n                    outputColor = vec4(Uncharted2ToneMapping(inputColor.rgb), inputColor.a);\n                #elif TONE_MAPPING_MODE == 7\n                    outputColor = vec4(AgXToneMapping(inputColor.rgb), inputColor.a);\n                #elif TONE_MAPPING_MODE == 8\n                    outputColor = vec4(NeutralToneMapping(inputColor.rgb), inputColor.a);\n                #elif TONE_MAPPING_MODE == 9\n                    outputColor = vec4(ACESFilmicToneMapping(inputColor.rgb), inputColor.a);\n                #elif TONE_MAPPING_MODE == 10\n                    outputColor = vec4(LinearToneMapping(inputColor.rgb), inputColor.a);\n                #elif TONE_MAPPING_MODE == 11\n                    outputColor = vec4(ReinhardToneMapping(inputColor.rgb), inputColor.a);\n                #elif TONE_MAPPING_MODE == 12\n                    outputColor = vec4(CineonToneMapping(inputColor.rgb), inputColor.a);\n                #endif\n            }\n            vec4 blend30(const in vec4 x, const in vec4 y, const in float opacity) {\n                return y;\n            }\n            #ifdef DITHERING\n                vec3 dithering( vec3 color ) {\n                    float grid_position = rand( gl_FragCoord.xy );\n                    vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );\n                    dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );\n                    return color + dither_shift_RGB;\n                }\n            #endif\n            void DITMain(const vec4 inputColor, const vec2 uv, out vec4 outputColor) {\n                outputColor = vec4(saturate(dithering(inputColor.rgb)), inputColor.a);\n            }\n            vec4 blend23(const in vec4 x, const in vec4 y, const in float opacity) {\n                return mix(x, y, opacity);\n            }\n            #ifdef ENABLE_SSR\n                #define REFLECTION_SAMPLES 64\n                #define RIGHT_HANDED_SCENE\n                uniform sampler2D czm_reflectivityTexture;\n                uniform sampler2D czm_normalTexture;\n                uniform sampler2D czm_positionTexture;\n                uniform vec4 ssrParam;\n                vec3 fresnelSchlick(float cosTheta, vec3 F0) {\n                    return F0 + (1.0 - F0) * pow(1.0 - cosTheta, 5.0);\n                }\n\n                vec3 hash(vec3 a) {\n                    a = fract(a * 0.8);\n                    a += dot(a, a.yxz + 19.19);\n                    return fract((a.xxy + a.yxx) * a.zyx);\n                }\n\n                vec4 applyProjectionMat(mat4 projectionMat, vec3 x) {\n                    vec4 projectedCoord = projectionMat * vec4(x, 1.0);\n                    projectedCoord.xy /= projectedCoord.w;\n                    projectedCoord.xy = projectedCoord.xy * 0.5 + 0.5;\n                    return projectedCoord;\n                }\n\n                vec3 screenSpaceIntersection(vec3 dir, vec3 startPosition, vec3 viewDir) {\n                    vec3 viewPos = startPosition;\n                    vec4 projectedCoordStart = applyProjectionMat(czm_projection, viewPos);\n                    vec3 Q0 = viewPos / projectedCoordStart.w;\n                    float k0 = 1.0 / projectedCoordStart.w;\n\n                    viewPos += dir;\n                    vec4 projectedCoordVanishingPoint = applyProjectionMat(czm_projection, dir);\n                    vec4 projectedCoordEnd = applyProjectionMat(czm_projection, viewPos);\n                    vec3 Q1 = viewPos / projectedCoordEnd.w;\n                    float k1 = 1.0 / projectedCoordEnd.w;\n\n                    vec2 projectedCoordDir = projectedCoordEnd.xy - projectedCoordStart.xy;\n                    vec2 projectedCoordDistVanishingPoint = projectedCoordVanishingPoint.xy - projectedCoordStart.xy;\n                    float rayScale = min(\n                        max(abs(projectedCoordDistVanishingPoint.x), abs(projectedCoordDistVanishingPoint.y)),\n                        1.0\n                    );\n                    float projectedCoordDirLength = max(length(projectedCoordDir), 1e-5);\n                    float maxSt = float(REFLECTION_SAMPLES);\n\n                    vec2 dP = rayScale * projectedCoordDir / (maxSt * projectedCoordDirLength);\n                    vec3 dQ = rayScale * (Q1 - Q0) / (maxSt * projectedCoordDirLength);\n                    float dk = rayScale * (k1 - k0) / (maxSt * projectedCoordDirLength);\n\n                    vec2 P = projectedCoordStart.xy;\n                    vec3 Q = Q0;\n                    float k = k0;\n                    float rayStartZ = -startPosition.z;\n                    float rayEndZ = -startPosition.z;\n                    float prevEstimateZ = -startPosition.z;\n                    float rayDiffZ = 0.0;\n                    float dDepth;\n                    float depth;\n                    float invResolutionWidth = 1.0 / czm_viewport.z;\n                    float invResolutionHeight = 1.0 / czm_viewport.w;\n\n                    for (int i = 0; i < REFLECTION_SAMPLES - 1; i++) {\n                        depth = -texelFetch(czm_positionTexture, ivec2(P * czm_viewport.zw), 0).z;\n                        rayStartZ = prevEstimateZ;\n                        dDepth = -rayStartZ - depth;\n                        rayEndZ = (dQ.z * 0.5 + Q.z) / ((dk * 0.5 + k));\n                        rayDiffZ = rayEndZ - rayStartZ;\n                        prevEstimateZ = rayEndZ;\n\n                        if (-rayEndZ > czm_currentFrustum.y ||\n                            -rayEndZ < czm_currentFrustum.x ||\n                            P.x < 0.0 || P.x > 1.0 ||\n                            P.y < 0.0 || P.y > 1.0) {\n                            return vec3(P, 0.0);\n                        }\n\n                        if (dDepth < 0.025 / max(abs(k), 1e-5) + abs(rayDiffZ) &&\n                            dDepth > 0.0 &&\n                            depth > czm_currentFrustum.x &&\n                            depth < czm_currentFrustum.y &&\n                            (abs(P.x - projectedCoordStart.x) > invResolutionWidth ||\n                                abs(P.y - projectedCoordStart.y) > invResolutionHeight)) {\n                            return vec3(P, depth);\n                        }\n\n                        P = clamp(P + dP, vec2(0.0), vec2(0.999));\n                        Q.z += dQ.z;\n                        k += dk;\n                    }\n\n                    P = P - dP;\n                    return vec3(P, 0.0);\n                }\n\n                void SSR(in vec4 sceneColor) {\n\n                    vec3 albedo = sceneColor.rgb;\n                    float spec = texelFetch(czm_normalTexture, ivec2(v_textureCoordinates * czm_viewport.zw), 0).w;\n                    \n                    float roughness = 1.0 - spec;\n                    if (roughness > 0.99) {\n                        out_FragColor = sceneColor;\n                        return;\n                    }\n\n                    vec3 normal = texelFetch(czm_normalTexture, ivec2(v_textureCoordinates * czm_viewport.zw), 0).xyz;\n                    vec3 position = texelFetch(czm_positionTexture, ivec2(v_textureCoordinates * czm_viewport.zw), 0).xyz;\n\n                    vec3 reflected = normalize(reflect(normalize(position), normalize(normal)));\n                    vec3 viewDir = normalize(position);\n\n                    vec3 jitt = mix(vec3(0.0), hash(position), roughness) * ssrParam.y;\n                    vec3 hitCoordinate = screenSpaceIntersection(reflected + jitt, position, viewDir);\n\n                    if (hitCoordinate.x < 0.998 && hitCoordinate.x > 0.002 &&\n                        hitCoordinate.y < 0.998 && hitCoordinate.y > 0.002) {\n                        float specValue = 1.0 - roughness;\n                        vec3 F0 = vec3(0.04);\n                        F0 = mix(F0, albedo, specValue);\n\n                        vec3 fresnel = fresnelSchlick(max(dot(normalize(normal), viewDir), 0.0), F0);\n\n                        #ifdef RIGHT_HANDED_SCENE\n                            reflected.z *= -1.0;\n                        #endif\n\n                        vec2 dCoords = smoothstep(0.2, 0.6, abs(vec2(0.5, 0.5) - hitCoordinate.xy));\n                        float screenEdgefactor = clamp(1.0 - (dCoords.x + dCoords.y), 0.0, 1.0);\n\n                        float viewFacing = clamp(dot(normalize(normal), normalize(-position)), 0.0, 1.0);\n                        float frontalReflectionBoost = 0.18 * smoothstep(0.85, 1.0, viewFacing);\n                        float reflectionFacing = max(reflected.z, frontalReflectionBoost);\n\n                        float reflectionMultiplier = clamp(\n                            pow(specValue * ssrParam.x, ssrParam.z) *\n                            screenEdgefactor *\n                            reflectionFacing,\n                            0.0,\n                            0.9\n                        );\n                        float albedoMultiplier = 1.0 - reflectionMultiplier;\n\n                        vec2 texCoord = clamp(hitCoordinate.xy, vec2(0.0), vec2(1.0));\n                        vec3 curColor = texelFetch(inputBuffer, ivec2(texCoord * czm_viewport.zw), 0).rgb;\n                        vec3 ssr = curColor * fresnel;\n\n                        out_FragColor = vec4((albedo * albedoMultiplier) + (ssr * reflectionMultiplier), sceneColor.a);\n                    } else {\n                        out_FragColor = vec4(albedo, sceneColor.a);\n                    }\n                }\n            #endif\n            void main() {\n\n                vec4 sdkRadiance = texture(inputBuffer, v_textureCoordinates);\n                vec4 sceneBase = texture(sceneBaseBuffer, v_textureCoordinates);\n                vec4 color0 = vec4(max(sdkRadiance.rgb, vec3(0.0)), sdkRadiance.a);\n                vec4 color1 = vec4(0.0);\n                bool hasSdkRadiance = any(greaterThan(color0.rgb, vec3(0.0))) && toneMappingExposure > 0.0;\n                if (hasSdkRadiance) ToneMapMain(color0, v_textureCoordinates, color1);\n\n                color1.rgb = clamp(color1.rgb, 0.0, 1.0);\n                color1.rgb = mix(color1.rgb, pow(color1.rgb, vec3(0.55)), clamp(sdkRadiance.a, 0.0, 1.0));\n\n                vec3 sdkWeight = sceneBase.a <= 0.0 ? vec3(clamp(1.0 + sceneBase.a, 0.0, 1.0))\n                    : 1.0 - clamp(sceneBase.rgb, 0.0, 1.0);\n                color0 = vec4(sceneBase.rgb + sdkWeight * color1.rgb, 1.0);\n\n                color0.rgb = czm_inverseGamma(max(color0.rgb, vec3(0.0)));\n                out_FragColor = color0;\n\n                #ifdef ENABLE_FIELDS\n                    vec4 viewsheSpotColor = texture(viewsheSpotsTexture, v_textureCoordinates);\n                    if(viewsheSpotColor.g>0.01){\n                        out_FragColor = mix(out_FragColor, u_color2, u_transparency);\n                    }\n                    if(viewsheSpotColor.r>0.01){\n                        out_FragColor = mix(out_FragColor, u_color1, u_transparency);\n                    }\n                #endif\n                #ifdef HAS_GS_MASK\n                    vec4 gsMask = texture(czm_gsMaskTexture, v_textureCoordinates);\n                    if (gsMask.a > 0.5) {\n                        out_FragColor.rgb *= gsMask.rgb;\n                    }\n                #endif \n                #ifdef ENABLE_SSR\n                    SSR(out_FragColor);\n                #endif\n\n                #ifdef ENABLE_TRANSLUCENT\n                    vec3 sunDir = normalize(sunPositionWC);\n                    vec3 viewDir = normalize(czm_viewerPositionWC);\n                    float sunViewCosTheta = dot(viewDir, sunDir);\n                    vec4 opaque = out_FragColor;\n                    vec4 accum = texture(u_accumulation, v_textureCoordinates);\n                    float r = texture(u_revealage, v_textureCoordinates).r;\n                    vec4 transparent = vec4(accum.rgb / clamp(r, 1e-4, 5e4), accum.a);\n                    transparent.rgb = transparent.rgb * mix(0.0, 1.0, step(0.0, sunViewCosTheta));\n                    out_FragColor = (1.0 - transparent.a) * transparent + transparent.a * opaque;\n                    if (opaque != czm_backgroundColor) {\n                        out_FragColor.a = 1.0;\n                    }\n                #endif\n                #ifdef DITHERING\n                    if (hasSdkRadiance) out_FragColor.rgb = dithering(out_FragColor.rgb);\n                #endif\n            }\n", vi = (e3, t2) => e3 ?? t2;
vi.EMPTY_OBJECT = Object.freeze({});
var yi = new B(), bi = new B(), xi = new z(), Si = new B();
function Ci(e3) {
  return Math.min(Math.max(e3, 0), 1);
}
function wi(e3, t2, n2, r2, i2) {
  return r2 + (e3 - t2) * (i2 - r2) / (n2 - t2);
}
var Ti = new B(), Ei = new B();
function Di(e3, t2, n2 = new B()) {
  let r2 = p.WGS84.geodeticSurfaceNormal(e3, Ti), i2 = B.multiplyByScalar(r2, -t2, Ei);
  return B.add(e3, i2, n2);
}
function Oi(e3, t2, n2 = p.WGS84, r2 = new B(), i2 = true) {
  let a2 = n2.scaleToGeodeticSurface(e3, yi);
  return a2 ? Di(!i2 || B.magnitudeSquared(a2) < B.magnitudeSquared(e3) ? a2 : e3, t2, r2) : B.clone(B.ZERO, r2);
}
var ki = {
  octEncodedNormal: false,
  reconstructNormal: false,
  ellipsoid: p.WGS84,
  correctAltitude: true,
  correctGeometricError: true,
  photometric: true,
  sunIrradiance: false,
  skyIrradiance: false,
  transmittance: true,
  inscatter: true,
  irradianceScale: 1,
  sky: false,
  sun: true,
  moon: true,
  moonAngularRadius: 45e-4,
  lunarRadianceScale: 1
}, Ai = new y(), ji = new B();
new y();
var Mi = new _(), Ni = new V(0, 0, 0, 0), Pi = class {
  constructor(e3, t2, n2 = Fr.DEFAULT) {
    let { blendFunction: r2, normalBuffer: i2 = null, octEncodedNormal: a2, reconstructNormal: o2, irradianceTexture: s2 = null, scatteringTexture: c2 = null, transmittanceTexture: l2 = null, ellipsoid: u2 = p.WGS84, correctAltitude: d2, correctGeometricError: f2, photometric: m2, sunDirection: h2, sunIrradiance: g2, skyIrradiance: _2, transmittance: v2, inscatter: y2, irradianceScale: b2, sky: ee2, sun: x2, moon: te2, moonDirection: S2, moonAngularRadius: C2, lunarRadianceScale: w2 } = {
      ...ki,
      ...t2
    };
    this._scene = e3, this.sceneDepth = new Ye(e3), this._destroyed = false, this._ownedTextures = /* @__PURE__ */ new Set(), this._assets = new Xe({ onError: ({ error: e4 }) => console.error(e4) });
    try {
      this.id = pe(), this._showTAA = false, this._show = t2.show ?? true, this._showSSR = t2.showSSR ?? true, this._showFields = t2.showFields ?? false, this._showTranslucent = t2.showTranslucent ?? true, this._showGSMask = t2.showGSMask ?? false, this._sunCull = t2.sunCull ?? false, this._showDrakLight = t2.showDrakLight ?? true, this._showRain = t2.showRain ?? false, this._showSnow = t2.showSnow ?? false, this._resolution = new B(0, 0, 1), this._sunPosPC = new z(0, 0), this._moonPosPC = new z(0, 0), this._globeNormal = new B(0, 0, 0), this._moonPositionWC = new B(0, 0, 0), this._time = 0, this._dynamicPlanet = true, this._planetRadius = 636e4, this._defaultTexture3D = new W({
        context: this._scene.context,
        width: 1,
        height: 1,
        depth: 1,
        source: {
          width: 1,
          height: 1,
          depth: 1,
          arrayBufferView: new Uint8Array([
            255,
            255,
            255,
            255
          ])
        },
        flipY: false
      }), this._ownedTextures.add(this._defaultTexture3D), this._u_irradiance_texture = this._scene.context.defaultTexture, this._u_scattering_texture = this._defaultTexture3D, this._u_single_mie_scattering_texture = this._defaultTexture3D, this._u_transmittance_texture = this._scene.context.defaultTexture, this.localWeatherTexture = this._scene.context.defaultTexture, this.cameraHeight = 0, this.toneMappingExposure = 10, this.whitePoint = 1, this.middleGrey = 0.6, this.averageLuminance = 0.01, this._toneMappingMode = 7, this.coverage = 0.3, this.cloudAltitudeFadeRange = null, this.cloudVisibility = 1, this.effectiveCloudCoverage = this.coverage, this.turbulenceTexture = this._scene.context.defaultTexture, this.shapeTexture = this._defaultTexture3D, this.shapeDetailTexture = this._defaultTexture3D, this.stbnTexture = this._defaultTexture3D, this.localWeatherRepeat = new z(100, 100), this.localWeatherOffset = new z(0, 0), this.shapeRepeat = new B(3e-4, 3e-4, 3e-4), this.shapeOffset = new B(0, 0, 0), this.shapeDetailRepeat = new B(6e-3, 6e-3, 6e-3), this.shapeDetailOffset = new B(0, 0, 0), this.turbulenceRepeat = new z(20, 20), this.localWeatherVelocity = new z(1e-3, 0), this.shapeVelocity = new B(), this.shapeDetailVelocity = new B(), this.turbulenceDisplacement = 350, this.scatteringCoefficient = 1, this.absorptionCoefficient = 0, this._snowCoverParam = new V(0.5, 100, 10, -999), this._weatherParam = new V(10, 0, 0.01, 60), this._weatherParam2 = new V(1, 0.02, 0, 0), this._bottomRadius = n2.bottomRadius, this._ellipsoidRadii = new B(), this._ellipsoidCenter = new B(), this._inverseEllipsoidMatrix = new H(), this._altitudeCorrection = new B(), this._sunDirection = h2?.clone() ?? new B(), this._irradianceScale = b2, this.aerialPerspectiveStrength = 1, this._idealSphereAlpha = 0, this._moonPositionWC = new B(), this._moonDirection = S2?.clone() ?? new B(), this._moonAngularRadius = C2, this._lunarRadianceScale = w2, this._ghostAmount = 2e-3, this._haloAmount = 5e-3, this._chromaticAberration = 10, this._thresholdLevel = 10, this._thresholdRange = 1, this._bloomBlendOpacity = 1, this._bloomIntensity = 8e-3, this._overlayBuffer = null, this._shadowBuffer = null, this._shadowMapSize = new B(), this._shadowIntervals = [], this._shadowMatrices = [], this._inverseShadowMatrices = [], this._shadowFar = 0, this._shadowTopHeight = 0, this._shadowRadius = 3, this._frame = 0, this._shadowLengthBuffer = null, this._u_solar_irradiance = n2.solarIrradiance, this._u_sun_angular_radius = n2.sunAngularRadius, this._u_bottom_radius = n2.bottomRadius * vn, this._u_top_radius = n2.topRadius * vn, this._u_rayleigh_scattering = n2.rayleighScattering, this._u_mie_scattering = n2.mieScattering, this._u_mie_phase_function_g = n2.miePhaseFunctionG, this._u_mu_s_min = n2.muSMin, this._u_max_rayleigh_shadow_length = 1e4 * vn, this._systemLight = vi(t2.systemLight, true), this._scene.context.uniformState.sunPositionWC2 = new B(5784852039659603e-5, 1344034469148757e-4, -22823453895737892e-6), this._scene.context.uniformState.sunDirectionWC2 = new B(0.39062193129550293, 0.9075588043864757, -0.15411529246496697), this._ellipsoidRadii = u2.radii, this._ellipsoidCenter = new B(), this._altitudeCorrection = new B(), this._inverseEllipsoidMatrix = new H(), this._ssrParam = new V(1, 0.01, 2, 0), this._customDarkParam = new V(10, 0.1, 0, 0);
      let r3 = new z();
      this.aerialPerspectiveUniforms = {
        betterSkyLinearDepth: () => this.sceneDepth.linear,
        sceneCoverageTexture: () => Be(this._scene)?.color ?? this._colorTexture,
        sceneTransmittanceTexture: () => Be(this._scene)?.transmittance ?? this._scene.context.defaultTexture,
        sceneHasOit: () => !!Be(this._scene),
        sceneOitMrt: () => Be(this._scene)?.alphaChannel ?? false,
        normalBuffer: () => this._scene.context.defaultTexture,
        positionTexture: () => this._scene.context.defaultTexture,
        projectionMatrix: () => this._scene.context.uniformState.projection,
        viewMatrix: () => this._scene.context.uniformState.view,
        inverseProjectionMatrix: () => this._scene.context.uniformState.inverseProjection,
        inverseViewMatrix: () => this._scene.context.uniformState.inverseView,
        cameraPosition: () => Le(this._scene),
        bottomRadius: () => n2.bottomRadius,
        ellipsoidRadii: () => this._ellipsoidRadii,
        ellipsoidCenter: () => this._ellipsoidCenter,
        inverseEllipsoidMatrix: () => this._inverseEllipsoidMatrix,
        altitudeCorrection: () => this._altitudeCorrection,
        sunDirection: () => this._systemLight ? this._scene.context.uniformState.sunDirectionWC : this._scene.context.uniformState.sunDirectionWC2,
        irradianceScale: () => this._irradianceScale,
        aerialPerspectiveStrength: () => this.aerialPerspectiveStrength,
        cloudVisibility: () => this.cloudVisibility,
        idealSphereAlpha: () => this._idealSphereAlpha,
        moonDirection: () => this._scene.context.uniformState.moonDirectionEC,
        moonAngularRadius: () => this._moonAngularRadius,
        lunarRadianceScale: () => this._lunarRadianceScale,
        shadowLengthBuffer: () => this.cloudMaterialPass._shadowResolveLengthHistoryBuffer,
        shadowBuffer: () => this.shadowMaterialPass._historyBuffer,
        shadowMapSize: () => r3.set(this.shadowMaterialPass.shadowMapSize.x, this.shadowMaterialPass.shadowMapSize.y),
        shadowIntervals: () => this.cloudMaterialPass.shadowIntervals,
        shadowMatrices: () => this.cloudMaterialPass.shadowMatrices,
        inverseShadowMatrices: () => this.shadowMaterialPass.inverseShadowMatrices,
        reprojectionMatrices: () => this.shadowMaterialPass.reprojectionMatrices,
        shadowFar: () => this.cloudMaterialPass.shadowFar,
        maxShadowFilterRadius: () => this.cloudMaterialPass.maxShadowFilterRadius,
        shadowTopHeight: () => this.shadowMaterialPass.shadowTopHeight,
        shadowRadius: () => this._shadowRadius,
        stbnTexture: () => this.stbnTexture,
        frame: () => this._frame,
        u_solar_irradiance: () => n2.solarIrradiance,
        u_sun_angular_radius: () => n2.sunAngularRadius,
        u_bottom_radius: () => n2.bottomRadius * vn,
        u_top_radius: () => n2.topRadius * vn,
        u_rayleigh_scattering: () => n2.rayleighScattering,
        u_mie_scattering: () => n2.mieScattering,
        u_mie_phase_function_g: () => n2.miePhaseFunctionG,
        u_mu_s_min: () => n2.muSMin,
        u_max_rayleigh_shadow_length: () => this._u_max_rayleigh_shadow_length,
        u_irradiance_texture: () => this._u_irradiance_texture,
        u_scattering_texture: () => this._u_scattering_texture,
        u_single_mie_scattering_texture: () => this._u_single_mie_scattering_texture,
        u_transmittance_texture: () => this._u_transmittance_texture,
        u_customDarkParam: () => this._customDarkParam,
        cameraNear: () => this.shadowMaterialPass.shadowNear,
        overlayBuffer: () => this.cloudMaterialPass._colorResolveHistoryBuffer,
        resolution: () => r3.set(this._resolution.x, this._resolution.y),
        globeNormal: () => this._globeNormal,
        cameraHeight: () => this.cameraHeight,
        depthTexture: () => this._depthTexture,
        colorTexture: () => this._colorTexture,
        snowCoverParam: () => this._snowCoverParam,
        snowCoverMaskMap: () => this._snowCoverMaskMap,
        weatherParam: () => this._weatherParam,
        weatherParam2: () => this._weatherParam2
      }, this.octEncodedNormal = a2, this.reconstructNormal = o2, this.ellipsoid = u2, this.correctAltitude = d2, this.correctGeometricError = f2, this.photometric = m2, this.sunIrradiance = g2, this.skyIrradiance = _2, this.transmittance = v2, this.inscatter = y2, this.sky = ee2, this.sun = x2, this.moon = te2, this.camera = this._scene.camera, this.atmosphere = n2, this.ellipsoidMatrix = H.clone(H.IDENTITY), this.overlay = null, this.shadow = null, this.shadowLength = null, this._isPrecomputed = false, this.time = Date.now(), this.lastFrameTime = this.time, this.frameTime = 0, this.shadowMaterialPass = new Rn(e3, {
        show: true,
        pipeline: this
      }), this.cloudMaterialPass = new Dn(e3, {
        show: true,
        pipeline: this
      }), this.volumetricLightOptions = { mode: "legacy" }, this.focusedCloudShadowPass = new Wn(e3, { pipeline: this }), this.volumetricLightPass = new Qn(e3, {
        pipeline: this,
        shadowPass: this.focusedCloudShadowPass
      }), Object.assign(this.aerialPerspectiveUniforms, this.volumetricLightPass.uniformMap), this.aerialPerspectiveUniforms.u_volumetricLightEnabled = () => this.volumetricLightOptions.mode === "volumetric" && this.cloudVisibility > 0 && this.volumetricLightPass.ready, this.init();
    } catch (e4) {
      try {
        this.destroy();
      } catch (t3) {
        throw AggregateError([e4, t3], "Pipeline initialization and cleanup failed");
      }
      throw e4;
    }
  }
  setVolumetricLightOptions(e3) {
    let t2 = this.volumetricLightOptions.mode;
    this.volumetricLightOptions = {
      ...this.volumetricLightOptions,
      ...e3
    }, this.volumetricLightPass.setOptions(this.volumetricLightOptions), this.volumetricLightOptions.mode !== "volumetric" && this.focusedCloudShadowPass.releaseResources(), t2 !== this.volumetricLightOptions.mode && this.cloudMaterialPass.invalidateHistory();
  }
  set toneMappingMode(e3) {
    e3 !== this._toneMappingMode && (this._toneMappingMode = e3, this.init(true));
  }
  set showSSR(e3) {
    this._showSSR = e3, this.init(true);
  }
  set showDrakLight(e3) {
    this._showDrakLight = e3, this.init(true), this.cloudMaterialPass && this.cloudMaterialPass.init(true);
  }
  set showSnow(e3) {
    e3 !== this._showSnow && (this._showSnow = e3, this.init(true));
  }
  set showRain(e3) {
    e3 !== this._showRain && (this._showRain = e3, this.init(true), this.cloudMaterialPass && this.cloudMaterialPass.init(true));
  }
  set sunCull(e3) {
    this._sunCull = e3, this.init(true), this.cloudMaterialPass && this.cloudMaterialPass.init(true);
  }
  init(t2 = false) {
    if (this._destroyed) return;
    this._useLogDepth ?? (this._useLogDepth = !!this._scene.logarithmicDepthBuffer);
    let n2;
    if (t2 && M(this._stage)) {
      let e3 = this._scene.postProcessStages;
      typeof e3.contains == "function" && e3.contains(this._stage) ? (n2 = ze(this._stage), e3.remove(this._stage)) : this._stage.isDestroyed() || this._stage.destroy(), this._stage = void 0;
    }
    if (M(this._stage)) return false;
    this._releaseThresholdResources();
    let r2 = this._scene.context, i2 = gi.replace("__GS_MASK_DEFINE__", this._showGSMask ? "#define HAS_GS_MASK" : "");
    this._showSSR && (i2 += "#define ENABLE_SSR\n"), this._showFields && (i2 += "#define ENABLE_FIELDS\n"), this._sunCull && (i2 += "#define SUNLIGHT_CULL\n"), this._showDrakLight && (i2 += "#define DARKLIGHT\n"), this._showSnow && (i2 += "#define ENABLE_SNOWEFFECT\n"), this._showRain && (i2 += "#define ENABLE_THUNDERCLOUDS\n"), i2 += "#define TRANSMITTANCE_TEXTURE_WIDTH " + 256 .toFixed(0) + "\n", i2 += "#define TRANSMITTANCE_TEXTURE_HEIGHT " + 64 .toFixed(0) + "\n", i2 += "#define SCATTERING_TEXTURE_R_SIZE " + 32 .toFixed(0) + "\n", i2 += "#define SCATTERING_TEXTURE_MU_SIZE " + 128 .toFixed(0) + "\n", i2 += "#define SCATTERING_TEXTURE_MU_S_SIZE " + 32 .toFixed(0) + "\n", i2 += "#define SCATTERING_TEXTURE_NU_SIZE " + 8 .toFixed(0) + "\n", i2 += "#define IRRADIANCE_TEXTURE_WIDTH " + 64 .toFixed(0) + "\n", i2 += "#define IRRADIANCE_TEXTURE_HEIGHT " + 16 .toFixed(0) + "\n", i2 += "#define METER_TO_LENGTH_UNIT " + vn.toFixed(7) + "\n", i2 += `#define SUN_SPECTRAL_RADIANCE_TO_LUMINANCE vec3(${this.atmosphere.sunRadianceToRelativeLuminance.toArray().map((e3) => e3.toFixed(12)).join(",")})
`, i2 += `#define SKY_SPECTRAL_RADIANCE_TO_LUMINANCE vec3(${this.atmosphere.skyRadianceToRelativeLuminance.toArray().map((e3) => e3.toFixed(12)).join(",")})
`, r2.renderGBuffer && (r2.renderGBufferTexture && (i2 += "#define HAS_M3D_GUFFER_TEXTURE\n"), r2.renderGBufferTexture2 && (i2 += "#define HAS_M3D_GUFFER_TEXTURE2\n")), (this._width !== this._scene.drawingBufferWidth || this._height !== this._scene.drawingBufferHeight) && (this._width = this._scene.drawingBufferWidth, this._height = this._scene.drawingBufferHeight, this._releaseAerialRenderTarget(), this._passState || (this._passState = new x(this._scene.context)), this._aerialPerspectiveOutputColor = new O({
      context: this._scene.context,
      width: this._width,
      height: this._height,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._aerialPerspectiveSceneColor = new O({
      context: this._scene.context,
      width: this._width,
      height: this._height,
      pixelFormat: C.RGBA,
      pixelDatatype: S.HALF_FLOAT,
      flipY: false
    }), this._passState.viewport = new e(0, 0, this._width, this._height), this._passState.framebuffer = new m({
      context: this._scene.context,
      colorTextures: [this._aerialPerspectiveOutputColor, this._aerialPerspectiveSceneColor],
      destroyAttachments: false
    })), !this._snowCoverMaskMap && this._showSnow && (this._registerSnowAsset(), this._assets.start(["snow"])), Fe(this._scene.context), this._aerialPerspectiveComoman && (this._aerialPerspectiveComoman.shaderProgram = this._aerialPerspectiveComoman.shaderProgram?.destroy());
    let a2 = new oe({
      defines: this._useLogDepth ? ["LOG_DEPTH"] : [],
      sources: [Je + i2 + "\n" + st.replace("/*__VOLUMETRIC_LIGHT_COMPOSITE__*/", Jn)]
    });
    this._aerialPerspectiveComoman = this._scene.context.createViewportQuadCommand(a2, {
      uniformMap: this.aerialPerspectiveUniforms,
      primitiveType: E.TRIANGLES
    }, i2 + "\n" + ct);
    let o2 = 1, s2 = this._width, c2 = this._height, l2;
    this._iterations = 8, this._downSamplesMap = [];
    for (let t3 = 0; t3 <= this._iterations; t3++) {
      o2 /= 2;
      let n3, r3 = new z(1 / s2, 1 / c2);
      if (t3 == 0) {
        let t4 = new oe({
          defines: ["LOG_DEPTH"],
          sources: [nr]
        });
        this._downsampleThresholdPassState = new x(this._scene.context), this._downsampleThresholdBuffer = new O({
          context: this._scene.context,
          width: s2 * o2,
          height: c2 * o2,
          pixelFormat: C.RGBA,
          pixelDatatype: S.HALF_FLOAT,
          flipY: false
        }), this._downsampleThresholdPassState.viewport = new e(0, 0, s2 * o2, c2 * o2), this._downsampleThresholdPassState.framebuffer = new m({
          context: this._scene.context,
          colorTextures: [this._downsampleThresholdBuffer],
          destroyAttachments: false
        }), this.downsampleThresholdDrawComomand = this._scene.context.createViewportQuadCommand(t4, {
          uniformMap: {
            inputBuffer: () => _2._aerialPerspectiveOutputColor,
            texelSize: () => r3,
            thresholdLevel: () => _2._thresholdLevel,
            thresholdRange: () => _2._thresholdRange
          },
          primitiveType: E.TRIANGLES
        }, tr);
      } else t3 == 1 ? (n3 = sr(t3, this._downsampleThresholdBuffer, o2, r3, false), l2 = n3) : n3 = sr(t3, this._downSamplesMap[this._downSamplesMap.length - 1], o2, r3, true);
      n3 && this._downSamplesMap.push(n3), s2 = Math.max(s2 / 2, 1), c2 = Math.max(c2 / 2, 1);
    }
    this._upSamplesMap = [];
    let u2 = this._downSamplesMap[this._iterations - 1];
    for (let e3 = this._iterations - 2; e3 >= 0; e3--) {
      o2 *= 2;
      let t3 = this._downSamplesMap[e3], n3 = new z(1 / s2, 1 / c2), r3 = fr(e3, u2, t3, o2, n3);
      this._upSamplesMap.push(r3), u2 = r3, s2 = Math.max(s2 * 2, 1), c2 = Math.max(c2 * 2, 1);
    }
    let d2 = 1 / this._width * 0.5, f2 = 1 / this._height * 0.5, p2 = new V(d2, f2, d2 * 0.5, f2 * 0.5), h2 = Dr(0, Sr(0, _r(2, _r(1, _r(0, this._downsampleThresholdBuffer, 1 / 4, p2, 0, 1, false), 1 / 4, p2, 1, 1, true), 1 / 4, p2, 1, 1, true), 0.5, 1), 0.5, new z(d2, f2), this), g2 = Mr(this._upSamplesMap[this._upSamplesMap.length - 1], h2, this);
    if (this._renderAtmospherePass = new K({
      name: "czm_geospatialPipelinePass",
      fragmentShader: i2 + _i.replace("__TONE_MAPPING_MODE__", () => this._toneMappingMode),
      uniforms: {
        inputBuffer: g2.name,
        sceneBaseBuffer: () => this._aerialPerspectiveSceneColor,
        cameraHeight: () => this.cameraHeight,
        toneMappingExposure: () => this.toneMappingExposure,
        WhitePoint: () => this.whitePoint,
        MiddleGrey: () => this.middleGrey,
        AverageLuminance: () => this.averageLuminance,
        sunPositionWC: () => this._systemLight ? this._scene.context.uniformState.sunPositionWC : this._scene.context.uniformState.sunPositionWC2,
        u_accumulation: () => this._scene.context.defaultTexture,
        u_revealage: () => this._scene.context.defaultTexture,
        ssrParam: () => this._ssrParam,
        czm_positionTexture: () => this._scene.context.defaultTexture,
        czm_normalTexture: () => this._scene.context.defaultTexture,
        czm_reflectivityTexture: () => this._scene.context.defaultTexture,
        u_color1: () => Ni,
        u_color2: () => Ni,
        u_transparency: () => 0,
        viewsheSpotsTexture: () => this._scene.context.defaultTexture
      },
      sampleMode: T.LINEAR
    }), this._stage = new w({
      name: "czm_geospatialPipelinePass_composite",
      inputPreviousStageTexture: false,
      stages: [g2, this._renderAtmospherePass]
    }), this._stage.enabled = this._show, t2) {
      let e3 = this._scene.postProcessStages;
      typeof e3.contains == "function" && !e3.contains(this._stage) && (e3.add(this._stage), He(e3, this._stage, n2));
    }
    let _2 = this, v2 = l2, y2 = v2.execute;
    v2.execute = function(e3, t3, n3, r3) {
      return n3 = _2.sceneDepth.prepare(e3, n3), _2._depthTexture = n3, _2._colorTexture = t3, _2.cloudVisibility > 0 && (_2.shadowMaterialPass.execute(e3, t3, n3, r3), _2.cloudMaterialPass.execute(e3, t3, n3, r3), _2.volumetricLightOptions.mode === "volumetric" && (_2.focusedCloudShadowPass.execute(e3, _2.volumetricLightOptions), _2.volumetricLightPass.execute(e3, t3, n3, r3))), _2._aerialPerspectiveComoman.execute(e3, _2._passState), _2.downsampleThresholdDrawComomand.execute(e3, _2._downsampleThresholdPassState), y2.call(v2, e3, t3, n3, r3);
    };
  }
  update(e3, t2) {
    if (this._stage && this._stage.enabled) {
      let n2 = this._useLogDepth !== !!t2;
      if (this._useLogDepth = !!t2, n2 && (this.cloudMaterialPass.invalidateHistory(), this.volumetricLightPass.invalidateHistory()), (n2 || this._width !== this._scene.drawingBufferWidth || this._height !== this._scene.drawingBufferHeight) && this.init(true), !this._sceneLease) {
        let e4 = this._scene;
        this._sceneLease = new nt({ restore: "always" });
        for (let [t3, n3, r3] of [
          [
            e4.skyAtmosphere,
            "show",
            false
          ],
          [
            e4.skyBox,
            "show",
            false
          ],
          [
            e4,
            "backgroundColor",
            c.TRANSPARENT
          ],
          [
            e4.sun,
            "show",
            false
          ],
          [
            e4.fog,
            "enabled",
            false
          ],
          [
            e4.globe,
            "showGroundAtmosphere",
            false
          ],
          [
            e4.globe,
            "enableLighting",
            true
          ],
          [
            e4.globe,
            "tileCacheSize",
            2e3
          ],
          [
            e4.globe,
            "maximumScreenSpaceError",
            2
          ]
        ]) this._sceneLease.write(t3, n3, r3);
      }
      this._useLogDepth || this._sceneLease.write(this._scene, "useDepthPicking", true), this._isPrecomputed || (this._isPrecomputed = (this.precomputed(), true));
      let r2 = performance.now();
      if (this._time = r2 / 1e3, this._resolution.x = this._scene.drawingBufferWidth, this._resolution.y = this._scene.drawingBufferHeight, ++this._frame, this._dynamicPlanet) {
        let e4 = p.WGS84.cartesianToCartographic(this._scene.camera.position), t3 = this._scene.globe.ellipsoid.cartographicToCartesian(new a(e4.latitude, e4.longitude, 0));
        t3 = B.magnitude(t3), this._planetRadius = t3;
      }
      let i2 = p.WGS84.scaleToGeodeticSurface(this._scene.camera.position);
      i2 && B.normalize(i2, this._globeNormal);
      let o2 = Ai, s2 = this._scene.frameState && this._scene.frameState.time ? this._scene.frameState.time : _.now(Mi);
      M(le.computeIcrfToFixedMatrix(s2, o2)) || le.computeTemeToPseudoFixedMatrix(s2, o2);
      let l2 = se.computeMoonPositionInEarthInertialFrame(s2, ji);
      y.multiplyByVector(o2, l2, this._moonPositionWC);
      let u2 = this._scene.camera.frustum.projectionMatrix, d2 = this._scene.camera.positionWC;
      H.inverse(this.ellipsoidMatrix, this._inverseEllipsoidMatrix);
      let f2 = H.multiplyByPoint(this._inverseEllipsoidMatrix, d2, yi), m2 = B.subtract(f2, this._ellipsoidCenter, bi);
      this.cameraPositionECEF = m2;
      try {
        let e4 = p.WGS84.cartesianToCartographic(d2).height;
        this.cameraHeight = e4;
        let t3 = this.cloudAltitudeFadeRange, n3 = t3 ? Math.min(1, Math.max(0, (e4 - t3[0]) / (t3[1] - t3[0]))) : 0, r3 = 1 - n3 * n3 * (3 - 2 * n3);
        r3 === 0 != (this.cloudVisibility === 0) && this.cloudMaterialPass.invalidateHistory(), this.cloudVisibility = r3, this.effectiveCloudCoverage = this.coverage * r3;
        let i3 = new B(0, this.ellipsoid.maximumRadius, -e4).applyMatrix4(u2);
        this._idealSphereAlpha = Ci(wi(i3.y, 41.5, 13.8, 0, 1));
      } catch (e4) {
        console.log(e4);
        return;
      }
      let h2 = this._altitudeCorrection;
      this.correctAltitude ? Oi(m2, this.atmosphere.bottomRadius, this.ellipsoid, h2) : B.clone(B.ZERO, h2), this.time = Date.now(), this.frameTime = this.time - this.lastFrameTime, this.frameTime > 100 && (this.frameTime = 100), this.lastFrameTime = this.time;
      let g2 = this.frameTime / 1e3;
      z.add(this.localWeatherOffset, z.multiplyByScalar(z.clone(this.localWeatherVelocity, xi), g2, xi), this.localWeatherOffset), B.add(this.shapeOffset, B.multiplyByScalar(B.clone(this.shapeVelocity, Si), g2, Si), this.shapeOffset), B.add(this.shapeDetailOffset, B.multiplyByScalar(B.clone(this.shapeDetailVelocity, Si), g2, Si), this.shapeDetailOffset), this.shadowMaterialPass.update(e3, t2), this._stage.update(e3, t2);
    }
  }
  _publishTexture(e3, t2, n2 = false) {
    let r2;
    try {
      r2 = t2(), this._ownedTextures.add(r2), n2 && r2.generateMipmap();
    } catch (e4) {
      if (r2) try {
        r2.isDestroyed() || r2.destroy(), this._ownedTextures.delete(r2);
      } catch (t3) {
        throw AggregateError([e4, t3], "Texture upload and cleanup failed");
      }
      throw e4;
    }
    this[e3] = r2;
  }
  _registerImageAsset(e3, t2, n2, r2 = true, i2 = false) {
    let a2 = de(t2);
    this._assets.add({
      id: e3,
      url: a2,
      required: r2,
      load: async () => {
        let e4 = await tt(a2);
        if (this._destroyed) return;
        let t3;
        try {
          let n3 = new Blob([e4], { type: "image/png" });
          if (typeof globalThis.createImageBitmap == "function") t3 = await createImageBitmap(n3, {
            imageOrientation: "flipY",
            premultiplyAlpha: "none",
            colorSpaceConversion: "default"
          });
          else {
            let e5 = URL.createObjectURL(n3);
            try {
              t3 = await re.createIfNeeded(e5).fetchImage();
            } finally {
              URL.revokeObjectURL(e5);
            }
          }
        } catch (t4) {
          throw et(a2, e4), t4;
        }
        try {
          if (this._destroyed) return;
          this._publishTexture(n2, () => new O({
            context: this._scene.context,
            source: t3,
            width: t3.width,
            height: t3.height,
            sampler: new D({
              wrapS: j.REPEAT,
              wrapT: j.REPEAT,
              minificationFilter: i2 ? j.LINEAR_MIPMAP_LINEAR : j.LINEAR,
              magnificationFilter: j.LINEAR
            })
          }), i2);
        } finally {
          t3.close?.();
        }
      }
    });
  }
  _registerVolumeAsset(e3, t2, n2, r2, i2, a2, { levels: o2, nearest: s2 = false } = {}) {
    let c2 = de("BetterSkyAssets/GeospatialAssets/" + t2);
    this._assets.add({
      id: e3,
      url: c2,
      load: async () => {
        let e4 = await tt(c2);
        if (this._destroyed) return;
        if (e4.byteLength !== r2 * i2 * a2) throw et(c2, e4), Error(`[BetterSky] Invalid volume asset size: ${c2}`);
        let t3 = await new (wt(mt, {
          width: r2,
          height: i2,
          depth: a2,
          format: De,
          minFilter: s2 ? we : P,
          magFilter: s2 ? we : P,
          wrapS: Oe,
          wrapT: Oe,
          wrapR: Oe,
          ...s2 ? {} : { colorSpace: Te }
        }))().loadAsync(c2);
        this._destroyed || this._publishTexture(n2, () => new W({
          context: this._scene.context,
          width: r2,
          height: i2,
          depth: a2,
          pixelFormat: C.RED,
          pixelDatatype: S.UNSIGNED_BYTE,
          useTexStorage: true,
          ...o2 === void 0 ? {} : { levels: o2 },
          flipY: false,
          sampler: new D({
            wrapS: A.REPEAT,
            wrapT: A.REPEAT,
            wrapR: A.REPEAT,
            minificationFilter: s2 ? k.NEAREST : k.LINEAR_MIPMAP_LINEAR,
            magnificationFilter: s2 ? ce.NEAREST : ce.LINEAR
          }),
          source: { arrayBufferView: t3.image.data }
        }), !s2);
      }
    });
  }
  _registerSnowAsset() {
    this._destroyed || this._snowCoverMaskMap || (this._snowCoverMaskMap = this._scene.context.defaultTexture, this._registerImageAsset("snow", "BetterSkyAssets/snowCoverMask.png", "_snowCoverMaskMap", false));
  }
  _assetIds(e3 = false) {
    let t2 = [
      "weather",
      "turbulence",
      "shape",
      "shape-detail",
      "stbn",
      "atmosphere"
    ];
    return e3 && t2.push("snow"), t2;
  }
  getAssetState({ includeSnow: e3 = false } = {}) {
    return this._assets.getState(this._assetIds(e3));
  }
  captureAssets({ start: e3 = false, retry: t2 = false, includeSnow: n2 = false } = {}) {
    return e3 && (this.precomputed(), n2 && this._registerSnowAsset()), t2 && this.precomputed(), t2 && n2 && this._registerSnowAsset(), this._assets.capture(this._assetIds(n2), {
      start: e3,
      retry: t2
    });
  }
  precomputed() {
    if (this._destroyed || this._isPrecomputed) return;
    this._isPrecomputed = true, this._registerImageAsset("weather", "BetterSkyAssets/GeospatialAssets/local_weather.png", "localWeatherTexture", true, true), this._registerImageAsset("turbulence", "BetterSkyAssets/GeospatialAssets/turbulence.png", "turbulenceTexture", true, true), this._registerVolumeAsset("shape", "shape.bin", "shapeTexture", 128, 128, 128, { levels: 8 }), this._registerVolumeAsset("shape-detail", "shape_detail.bin", "shapeDetailTexture", 32, 32, 32, { levels: 1 + Math.floor(Math.log2(32)) }), this._registerVolumeAsset("stbn", "stbn.bin", "stbnTexture", 128, 128, 64, { nearest: true });
    let e3 = de("BetterSkyAssets/GeospatialAssets/");
    this._assets.add({
      id: "atmosphere",
      url: e3,
      load: () => new Promise((t2, n2) => {
        new hi().load(e3, (e4) => {
          if (this._destroyed) {
            t2();
            return;
          }
          let r2 = [];
          try {
            for (let [t3, n3] of [
              ["scatteringTexture", W],
              ["irradianceTexture", O],
              ["transmittanceTexture", O]
            ]) {
              let i2 = e4[t3].image, a2 = new n3({
                context: this._scene.context,
                width: i2.width,
                height: i2.height,
                ...t3 === "scatteringTexture" ? { depth: i2.depth } : {},
                pixelFormat: C.RGBA,
                pixelDatatype: S.FLOAT,
                useTexStorage: true,
                flipY: false,
                source: { arrayBufferView: i2.data }
              });
              r2.push(a2), this._ownedTextures.add(a2);
            }
            [this._u_scattering_texture, this._u_irradiance_texture, this._u_transmittance_texture] = r2, this._u_single_mie_scattering_texture = this._u_scattering_texture, t2();
          } catch (e5) {
            let t3 = [e5];
            for (let e6 of r2) try {
              e6.isDestroyed() || e6.destroy(), this._ownedTextures.delete(e6);
            } catch (e7) {
              t3.push(e7);
            }
            n2(t3.length === 1 ? e5 : AggregateError(t3, "Atmosphere upload and cleanup failed"));
          }
        }, void 0, n2);
      })
    }), this._assets.start(this._assetIds());
  }
  get assetStatus() {
    return this._assets.status;
  }
  get assetErrors() {
    return this._assets.errors;
  }
  get assetsReady() {
    return this.precomputed(), this._assets.success;
  }
  retryAssets() {
    return this._assets.retry();
  }
  subscribeAssets(e3) {
    return this._assets.subscribe(e3);
  }
  get stage() {
    return this._stage;
  }
  get ready() {
    return this._stage.ready;
  }
  get name() {
    return this._stage.name;
  }
  get enabled() {
    return this._show;
  }
  set enabled(e3) {
    e3 && !this._show && this.cloudMaterialPass && this.cloudMaterialPass.invalidateHistory(), this._show = e3, this._stage && (this._stage.enabled = this._show), e3 || this.restoreScene();
  }
  restoreScene() {
    let e3 = this._sceneLease;
    this._sceneLease = void 0, e3?.restore();
  }
  _isSupported(e3) {
    return this._stage._isSupported(e3);
  }
  _releaseAerialRenderTarget() {
    let e3 = this._passState?.framebuffer, t2 = this._aerialPerspectiveOutputColor, n2 = this._aerialPerspectiveSceneColor;
    this._passState && (this._passState.framebuffer = void 0), this._aerialPerspectiveOutputColor = void 0, this._aerialPerspectiveSceneColor = void 0, rt([
      () => e3?.destroy(),
      () => t2?.destroy(),
      () => n2?.destroy()
    ], "Aerial render target cleanup failed");
  }
  _releaseThresholdResources() {
    let e3 = this._downsampleThresholdPassState?.framebuffer, t2 = this._downsampleThresholdBuffer, n2 = this.downsampleThresholdDrawComomand;
    this._downsampleThresholdPassState && (this._downsampleThresholdPassState.framebuffer = void 0), this._downsampleThresholdBuffer = void 0, this.downsampleThresholdDrawComomand = void 0, rt([
      () => e3?.destroy(),
      () => t2?.destroy(),
      () => n2?.shaderProgram?.destroy()
    ], "Threshold resource cleanup failed");
  }
  destroy() {
    if (this._destroyed) return;
    this._destroyed = true, this._assets.dispose();
    let e3 = this._stage, t2 = this._aerialPerspectiveComoman;
    this._stage = void 0, this._aerialPerspectiveComoman = void 0;
    let n2 = [
      () => this.restoreScene(),
      () => {
        if (!e3) return;
        let t3 = this._scene.postProcessStages;
        typeof t3.contains == "function" && t3.contains(e3) && t3.remove(e3);
      },
      () => {
        e3 && !e3.isDestroyed() && e3.destroy();
      }
    ];
    for (let e4 of [
      this.volumetricLightPass,
      this.focusedCloudShadowPass,
      this.cloudMaterialPass,
      this.shadowMaterialPass
    ]) n2.push(() => {
      e4 && !e4.isDestroyed() && e4.destroy();
    });
    n2.push(() => this.sceneDepth?.destroy(), () => this._releaseAerialRenderTarget(), () => this._releaseThresholdResources(), () => t2?.shaderProgram?.destroy());
    for (let e4 of this._ownedTextures) n2.push(() => {
      e4.isDestroyed() || e4.destroy();
    });
    this._ownedTextures.clear(), this._downSamplesMap = void 0, this._upSamplesMap = void 0, rt(n2, "Pipeline cleanup failed");
  }
  isDestroyed() {
    return this._destroyed;
  }
}, Fi = "\n#ifndef NUM_DIRECTIONS\n#define NUM_DIRECTIONS (16)\n#endif\n\n#ifndef NUM_STEPS\n#define NUM_STEPS (12)\n#endif\n\n#ifndef OUTPUT_TYPE\n#define OUTPUT_TYPE (0)\n#endif\n\nuniform sampler2D depthTexture;\nuniform float textureScale;\nuniform float intensity;\nuniform float bias;\nuniform float maxRadius;\nuniform float frustumLength;\nuniform vec2 focalLength;\n\nin vec2 v_textureCoordinates;\n\nvec2 rotateDirection(const vec2 dir, const vec2 cosSin) {\n  return vec2(\n    dir.x * cosSin.x - dir.y * cosSin.y,\n    dir.x * cosSin.y + dir.y * cosSin.x\n  );\n}\n\nvec2 getStepSize(const vec3 position) {\n  vec2 uvMaxRadius = focalLength * maxRadius / -position.z;\n  return 0.5 * uvMaxRadius / (float(NUM_STEPS) + 1.0);\n}\n\nvec2 getSnappedUV(const vec2 uv) {\n  return round(uv * czm_viewport.zw) / czm_viewport.zw;\n}\n\nfloat getBiasedTangent(const vec3 v, const float bias) {\n  return v.z / max(length(v.xy), 1e-6) + tan(bias);\n}\n\nfloat getSinFromTan(const float x) {\n  return x * inversesqrt(x * x + 1.0);\n}\n\nfloat computeOcclusion(\n  vec3 position,\n  vec3 dPdx,\n  vec3 dPdy,\n  vec2 deltaUV,\n  float randomStep\n) {\n\n  vec2 uv = v_textureCoordinates + getSnappedUV(randomStep * deltaUV);\n  deltaUV = getSnappedUV(deltaUV);\n  if (all(equal(deltaUV, vec2(0.0)))) return 0.0;\n\n  vec3 T = dPdx * deltaUV.x * czm_viewport.z + dPdy * deltaUV.y * czm_viewport.w;\n\n  float tanT = getBiasedTangent(T, bias);\n  float sinT = getSinFromTan(tanT);\n\n  float ao = 0.0;\n  float prevSinH = sinT;\n  for (int i = 0; i < NUM_STEPS; ++i) {\n    uv += deltaUV;\n    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;\n\n    float sampleDepth = readDepth(depthTexture, uv);\n    if (!betterSkyHasDepth(sampleDepth)) continue;\n    vec3 samplePosition = reconstructPosition(uv, sampleDepth);\n    vec3 view = samplePosition - position;\n    float len = length(view);\n\n    float tanH = view.z / max(length(view.xy), 1e-6);\n    float sinH = getSinFromTan(tanH);\n    if (len < maxRadius && sinH > prevSinH) {\n      float falloff = 1.0 - len / maxRadius * (len / maxRadius);\n      ao += (sinH - prevSinH) * falloff;\n      prevSinH = sinH;\n    }\n  }\n\n  return ao;\n}\n\nvoid main() {\n  vec2 uv = v_textureCoordinates;\n  float depth = readDepth(depthTexture, uv);\n  if (!betterSkyHasDepth(depth) || maxRadius <= 0.0) {\n    out_FragColor = vec4(1.0, packNormal(vec3(0.0, 0.0, 1.0)));\n    return;\n  }\n  vec3 position = reconstructPosition(uv, depth);\n\n  #if OUTPUT_TYPE != 1\n  if (-position.z > frustumLength) {\n    out_FragColor = vec4(1.0);\n    return;\n  }\n  #endif\n\n  vec2 pixelSize = textureScale / czm_viewport.zw;\n  vec3 dPdx;\n  vec3 dPdy;\n  vec3 normal = reconstructNormal(\n    depthTexture,\n    uv,\n    position,\n    depth,\n    pixelSize,\n    dPdx,\n    dPdy\n  );\n\n  vec3 random = computeHighPassRandom3D(uv);\n\n  float ao = 0.0;\n\n  vec2 stepSize = getStepSize(position);\n  float alpha = czm_twoPi / float(NUM_DIRECTIONS);\n  for (\n    int directionIndex = 0;\n    directionIndex < NUM_DIRECTIONS;\n    ++directionIndex\n  ) {\n\n    float theta = alpha * float(directionIndex);\n    vec2 direction = rotateDirection(\n      vec2(cos(theta), sin(theta)),\n      normalize(2.0 * random.xy - 1.0)\n    );\n\n    ao += computeOcclusion(\n      position,\n      dPdx,\n      dPdy,\n      direction * stepSize,\n      random.z\n    );\n  }\n\n  ao /= float(NUM_DIRECTIONS * NUM_STEPS);\n  ao = 1.0 - 1.0 / czm_twoPi * clamp(ao, 0.0, 1.0);\n  ao = pow(ao, intensity);\n\n  out_FragColor = vec4(ao, packNormal(normal));\n}\n", Ii = "\n#ifndef OUTPUT_TYPE\n#define OUTPUT_TYPE (0)\n#endif\n\nuniform sampler2D colorTexture;\nuniform sampler2D depthTexture;\nuniform sampler2D ambientOcclusionTexture;\n\nuniform vec3 color;\nuniform float blackPoint;\nuniform float whitePoint;\nuniform float gamma;\nuniform float frustumLength;\n\nin vec2 v_textureCoordinates;\n\nvec3 shade(vec3 color, float a, float b, float p) {\n  return clamp(\n    b * pow(max(color - a, 0.0), vec3(p)) / pow(1.0 - a, p),\n    vec3(0.0),\n    vec3(1.0)\n  );\n}\n\nvoid main() {\n  vec4 base = texture(colorTexture, v_textureCoordinates);\n  vec4 ao = texture(ambientOcclusionTexture, v_textureCoordinates);\n\n  #if OUTPUT_TYPE == 1 // Occlusion\n  out_FragColor = vec4(vec3(ao.x), base.a);\n  #elif OUTPUT_TYPE == 2 // Normal\n  out_FragColor = vec4(ao.yzw, base.a);\n  #elif OUTPUT_TYPE == 3 // Depth\n  float depth = -readPosition(depthTexture, v_textureCoordinates).z;\n  out_FragColor = vec4(getTurboColormap(depth / frustumLength), base.a);\n  #elif OUTPUT_TYPE == 4 // Weight\n  out_FragColor = vec4(vec3(ao.x), base.a);\n  #elif OUTPUT_TYPE == 5 // Shade\n  out_FragColor = vec4(shade(base.rgb, blackPoint, whitePoint, gamma), base.a);\n  #else\n  out_FragColor = vec4(\n    mix(base.rgb, shade(base.rgb, blackPoint, whitePoint, gamma), 1.0 - ao.x),\n    base.a\n  );\n  #endif // OUTPUT_TYPE\n}\n", Li = "\n#define SAMPLES (8.0)\n\n#ifndef OUTPUT_TYPE\n#define OUTPUT_TYPE (0)\n#endif\n\nuniform sampler2D colorTexture2;\nuniform sampler2D depthTexture;\nuniform float textureScale;\nuniform float frustumLength;\nuniform float normalExponent;\nuniform float depthExponent;\n\nin vec2 v_textureCoordinates;\n\nconst float sigma = float(SAMPLES) * 0.5 + 0.5;\nconst float falloff = 1.0 / (2.0 * sigma * sigma);\n\nfloat computeWeight(\n  const vec3 normal,\n  const float depth,\n  const vec3 normal0,\n  const float depth0\n) {\n\n  float normalWeight = pow(\n    clamp(dot(normal0, normal), 0.0, 1.0),\n    normalExponent\n  );\n  float depthWeight = pow(1.0 / (1.0 + abs(depth0 - depth)), depthExponent);\n  return normalWeight * depthWeight;\n}\n\nvoid addWeight(\n  const vec2 uv,\n  const vec2 d,\n  const vec2 dd,\n  const vec3 normal0,\n  const float depth0,\n  inout float ao,\n  inout float weight\n) {\n  vec4 aon = texture(colorTexture2, uv + d);\n  vec3 normal = unpackNormal(aon.yzw);\n\n  float depth = readPosition(depthTexture, uv + dd).z;\n  float w = computeWeight(normal, depth, normal0, depth0);\n  ao = aon.x * w + ao;\n  weight += w;\n}\n\nvoid main() {\n  vec2 uv = v_textureCoordinates;\n  vec4 center = texture(colorTexture2, uv);\n  float depth0 = readPosition(depthTexture, uv).z;\n\n  if (-depth0 > frustumLength) {\n    #if OUTPUT_TYPE == 4 // Weight\n    out_FragColor = vec4(vec3(0.0), center.yzw);\n    #else\n    out_FragColor = vec4(vec3(1.0), center.yzw);\n    #endif // OUTPUT_TYPE\n    return;\n  }\n\n  vec3 normal0 = unpackNormal(center.yzw);\n\n  #if OUTPUT_TYPE == 4 // Weight\n  float prevWeight = center.x;\n  #endif\n\n  vec2 pixelSize = 1.0 / czm_viewport.zw;\n  #if DIRECTION == 0\n  vec2 delta = vec2(pixelSize.x, 0.0) / textureScale;\n  vec2 depthDelta = delta;\n  #else\n  vec2 delta = vec2(0.0, pixelSize.y) / textureScale;\n  vec2 depthDelta = delta;\n  #endif // DIRECTION\n\n  float ao = center.x;\n  float weight = 1.0;\n  float r = 1.0;\n\n  for (; r <= SAMPLES / 2.0; r += 1.0) {\n    vec2 d = r * delta;\n    vec2 dd = r * depthDelta;\n    addWeight(uv, d, dd, normal0, depth0, ao, weight);\n    addWeight(uv, -d, -dd, normal0, depth0, ao, weight);\n  }\n  for (r += 0.5; r <= SAMPLES; r += 2.0) {\n    vec2 d = r * delta;\n    vec2 dd = r * depthDelta;\n    addWeight(uv, d, dd, normal0, depth0, ao, weight);\n    addWeight(uv, -d, -dd, normal0, depth0, ao, weight);\n  }\n\n  #if OUTPUT_TYPE == 4 // Weight\n  #if DIRECTION == 0\n  out_FragColor = vec4(weight * 0.05, center.yzw);\n  #else\n  out_FragColor = vec4(prevWeight + weight * 0.05, center.yzw);\n  #endif // DIRECTION\n  #else\n  out_FragColor = vec4(ao / weight, center.yzw);\n  #endif // OUTPUT_TYPE\n}\n", Ri = "\nfloat readDepth(sampler2D depthTexture, vec2 texCoords) {\n    return texture(depthTexture, texCoords).r;\n}\n", zi = "\nfloat readDepth(sampler2D depthTexture, vec2 texCoords) {\n\n  return texture(depthTexture, texCoords).r;\n}\n", Bi = "\n\nvec3 computeRandom3D(const vec2 uv) {\n  return vec3(\n    fract(sin(dot(uv, vec2(12.75613, 38.12123))) * 13234.76575),\n    fract(sin(dot(uv, vec2(19.45531, 58.46547))) * 43678.23431),\n    fract(sin(dot(uv, vec2(23.67817, 78.23121))) * 93567.23423)\n  );\n}\n\nvec3 computeLowPassRandom3D(const vec2 uv) {\n  vec3 result = vec3(0.0);\n  result += computeRandom3D(uv + vec2(-1.0, -1.0));\n  result += computeRandom3D(uv + vec2(-1.0, 0.0));\n  result += computeRandom3D(uv + vec2(-1.0, 1.0));\n  result += computeRandom3D(uv + vec2(0.0, -1.0));\n  result += computeRandom3D(uv + vec2(0.0, 0.0));\n  result += computeRandom3D(uv + vec2(0.0, 1.0));\n  result += computeRandom3D(uv + vec2(1.0, -1.0));\n  result += computeRandom3D(uv + vec2(1.0, 0.0));\n  result += computeRandom3D(uv + vec2(1.0, 1.0));\n  result *= 0.111111111; // 1.0 / 9.0\n  return result;\n}\n\nvec3 computeHighPassRandom3D(const vec2 uv) {\n  return computeRandom3D(uv) - computeLowPassRandom3D(uv) + 0.5;\n}\n", Vi = "\nvec3 packNormal(const vec3 normal) {\n    return normalize(normal) * 0.5 + 0.5;\n}\n  \nvec3 unpackNormal(const vec3 normal) {\nreturn normal * 2.0 - 1.0;\n}\n", Hi = "\nvec3 getMinDiff(const vec3 position, const vec3 right, const vec3 left) {\n    vec3 v1 = right - position;\n    vec3 v2 = position - left;\n    return dot(v1, v1) < dot(v2, v2)\n      ? v1\n      : v2;\n  }\n  \n\n  vec3 reconstructNormalNaive(\n    const sampler2D depthTexture,\n    const vec2 uv,\n    const vec3 position,\n    const float depth,\n    const vec2 pixelSize,\n    out vec3 dPdx,\n    out vec3 dPdy\n  ) {\n    vec2 ddx = vec2(pixelSize.x, 0.0);\n    vec2 ddy = vec2(0.0, pixelSize.y);\n  \n    vec3 up = readPosition(depthTexture, uv + ddy);\n    vec3 down = readPosition(depthTexture, uv - ddy);\n    vec3 right = readPosition(depthTexture, uv + ddx);\n    vec3 left = readPosition(depthTexture, uv - ddx);\n  \n    dPdx = getMinDiff(position, right, left);\n    dPdy = getMinDiff(position, up, down);\n  \n    return normalize(cross(dPdx, dPdy));\n  }\n  \n  vec3 readMinDiff(\n    const sampler2D depthTexture,\n    const vec2 uv,\n    const vec3 position,\n    const float depth,\n    const vec4 depths,\n    const vec2 delta\n  ) {\n\n    vec2 denominator = 2.0 * depths.zw - depths.xy;\n    denominator = mix(vec2(-1e-6), denominator, greaterThan(abs(denominator), vec2(1e-6)));\n    vec2 e = abs(depths.xy * depths.zw / denominator - position.z);\n    return e.x > e.y\n      ? readPosition(depthTexture, uv + delta) - position\n      : position - readPosition(depthTexture, uv - delta);\n  }\n  \n\n  vec3 reconstructNormalAccurate(\n    const sampler2D depthTexture,\n    const vec2 uv,\n    const vec3 position,\n    const float depth,\n    const vec2 pixelSize,\n    out vec3 dPdx,\n    out vec3 dPdy\n  ) {\n    vec2 ddx = vec2(pixelSize.x, 0.0);\n    vec2 ddy = vec2(0.0, pixelSize.y);\n  \n    vec4 H = vec4(\n      readPosition(depthTexture, uv - ddx).z,\n      readPosition(depthTexture, uv + ddx).z,\n      readPosition(depthTexture, ddx * -2.0 + uv).z,\n      readPosition(depthTexture, ddx * 2.0 + uv).z\n    );\n    vec4 V = vec4(\n      readPosition(depthTexture, uv - ddy).z,\n      readPosition(depthTexture, uv + ddy).z,\n      readPosition(depthTexture, ddy * -2.0 + uv).z,\n      readPosition(depthTexture, ddy * 2.0 + uv).z\n    );\n  \n    dPdx = readMinDiff(depthTexture, uv, position, depth, H, ddx);\n    dPdy = readMinDiff(depthTexture, uv, position, depth, V, ddy);\n  \n    return normalize(cross(dPdx, dPdy));\n  }\n  \n  vec3 reconstructNormal(\n    const sampler2D depthTexture,\n    const vec2 uv,\n    const vec3 position,\n    const float depth,\n    const vec2 pixelSize,\n    out vec3 dPdx,\n    out vec3 dPdy\n  ) {\n    #ifdef USE_ACCURATE_NORMAL\n    return reconstructNormalAccurate(\n      depthTexture,\n      uv,\n      position,\n      depth,\n      pixelSize,\n      dPdx,\n      dPdy\n    );\n    #else\n    return reconstructNormalNaive(\n      depthTexture,\n      uv,\n      position,\n      depth,\n      pixelSize,\n      dPdx,\n      dPdy\n    );\n    #endif\n  }  \n", Ui = "\nvec3 reconstructPosition(const vec2 uv, const float depth) {\n    vec4 position = betterSkyEyePosition(uv, depth);\n    position = position / position.w;\n    return position.xyz;\n  }\n  \n  vec3 readPosition(const sampler2D depthTexture, const vec2 uv) {\n    return reconstructPosition(uv, readDepth(depthTexture, uv));\n  }  \n", Wi = "\n// Copyright 2019 Google LLC. Original portions are licensed under Apache-2.0.\n\n// See THIRD_PARTY_NOTICES.md for the original attribution and license.\n\nconst vec4 kRedVec4 = vec4(0.13572138, 4.6153926, -42.66032258, 132.13108234);\nconst vec4 kGreenVec4 = vec4(0.09140261, 2.19418839, 4.84296658, -14.18503333);\nconst vec4 kBlueVec4 = vec4(0.1066733, 12.64194608, -60.58204836, 110.36276771);\nconst vec2 kRedVec2 = vec2(-152.94239396, 59.28637943);\nconst vec2 kGreenVec2 = vec2(4.27729857, 2.82956604);\nconst vec2 kBlueVec2 = vec2(-89.90310912, 27.34824973);\n\nvec3 getTurboColormap(const float v) {\n  float x = clamp(v, 0.0, 1.0);\n  float x2 = x * x;\n  vec4 v4 = vec4(1.0, x, x2, x2 * x);\n  vec2 v2 = v4.zw * v4.z;\n  return vec3(\n    dot(v4, kRedVec4) + dot(v2, kRedVec2),\n    dot(v4, kGreenVec4) + dot(v2, kGreenVec2),\n    dot(v4, kBlueVec4) + dot(v2, kBlueVec2)\n  );\n}\n", X = (e3, t2) => e3 ?? t2;
X.EMPTY_OBJECT = Object.freeze({});
var Gi = "czm_hbao", Ki = class {
  constructor(e3, t2 = {}) {
    this.id = pe(), this._scene = e3, this._hbaoEffect = void 0, this._lastViewPosition = new r(), this._cameraFov = 0, this._destroyed = false, this._show = X(t2.show, true), this._intensity = X(t2.intensity, 100), this._color = X(t2.color, c.BLACK), this._maxRadius = X(t2.maxRadius, 30), this._bias = X(t2.bias, 0.1), this._frustumLength = X(t2.frustumLength, 1e5), this._focalLength = X(t2.focalLength, new n()), this._blackPoint = X(t2.blackPoint, 0.05), this._whitePoint = X(t2.whitePoint, 0.9), this._gamma = X(t2.gamma, 2.5), this._useGlobeDepth = X(t2.useGlobeDepth, true), this._denoise = X(t2.denoise, true), this._textureScale = X(t2.textureScale, 1), this._directions = X(t2.directions, 8), this._steps = X(t2.steps, 8), this._outputType = X(t2.outputType, null), this._accurateNormalReconstruction = true, this._normalExponent = X(t2.normalExponent, 5), this._depthExponent = X(t2.depthExponent, 1), this.init();
  }
  get stage() {
    return this._hbaoEffect;
  }
  get ready() {
    return this._hbaoEffect.ready;
  }
  get name() {
    return this._hbaoEffect.name;
  }
  get enabled() {
    return this._show;
  }
  set enabled(e3) {
    this._show = e3, this._hbaoEffect && (this._hbaoEffect.enabled = e3);
  }
  init() {
    let e3 = this._scene, t2 = e3.camera.frustum;
    this._focalLength.x = t2.projectionMatrix[0], this._focalLength.y = t2.projectionMatrix[5], this._pixelDatatype = e3.highDynamicRange ? S.HALF_FLOAT : S.UNSIGNED_BYTE;
    let n2 = new K({
      name: `${Gi}_ambient_occlusion_generate`,
      fragmentShader: `
            ${this._directions === null ? "" : `#define NUM_DIRECTIONS (${this._directions})`}
            ${this._steps === null ? "" : `#define NUM_STEPS (${this._steps})`}
            ${this._accurateNormalReconstruction ? "#define USE_ACCURATE_NORMAL" : ""}
            ${this._outputType === null ? "" : `#define OUTPUT_TYPE (${this._outputType})`}
            ${Je}
            ${this._useGlobeDepth ? zi : Ri}
            ${Vi}
            ${Bi}
            ${Ui}
            ${Hi}
            ${Fi}
            `,
      timeSlicingEnabled: true,
      uniforms: {
        betterSkyLinearDepth: () => this.sceneDepth?.linear ?? false,
        textureScale: () => this._textureScale,
        intensity: () => this._intensity,
        maxRadius: () => this._maxRadius,
        bias: () => this._bias,
        frustumLength: () => this._frustumLength,
        focalLength: () => this._focalLength,
        globeDepthTexture: () => X(e3.context.uniformState.globeDepthTexture, e3.context.defaultTexture)
      },
      pixelDatatype: this._pixelDatatype
    }), r2 = new K({
      name: `${Gi}_ambient_occlusion_modulate`,
      fragmentShader: `
            ${this._outputType === null ? "" : `#define OUTPUT_TYPE (${this._outputType})`}
            ${Je}
            ${this._useGlobeDepth ? zi : Ri}
            ${Vi}
            ${Ui}
            ${Wi}
            ${Ii}
            `,
      timeSlicingEnabled: true,
      uniforms: {
        betterSkyLinearDepth: () => this.sceneDepth?.linear ?? false,
        color: () => this._color,
        frustumLength: () => this._frustumLength,
        blackPoint: () => this._blackPoint,
        whitePoint: () => this._whitePoint,
        gamma: () => this._gamma,
        globeDepthTexture: () => X(e3.context.uniformState.globeDepthTexture, e3.context.defaultTexture)
      },
      pixelDatatype: this._pixelDatatype
    });
    if (qi(n2, this), qi(r2, this), this._denoise) {
      let e4 = Ji(this, n2);
      r2.uniforms.ambientOcclusionTexture = e4.name, this._hbaoEffect = new w({
        name: `${Gi}_ambient_occlusion`,
        stages: [e4, r2],
        inputPreviousStageTexture: false
      });
    } else r2.uniforms.ambientOcclusionTexture = n2.name, this._hbaoEffect = new w({
      name: `${Gi}_ambient_occlusion`,
      stages: [n2, r2],
      inputPreviousStageTexture: false
    });
    this._hbaoEffect.enabled = this._show;
  }
  update(e3, t2) {
    let n2 = this._scene, r2 = n2.camera.frustum, i2 = n2.camera.position;
    if (this._hbaoEffect && this._hbaoEffect.enabled && (this._hbaoEffect.update(e3, t2), this._focalLength.x = r2.projectionMatrix[0], this._focalLength.y = r2.projectionMatrix[5]), Re(n2) && (!this._lastViewPosition.equals(i2) || this._cameraFov !== r2.fov || this._hbaoEffect.enabled)) {
      i2.clone(this._lastViewPosition), this._cameraFov = r2.fov;
      let { globeHeight: e4 } = n2;
      if (e4 == null) return;
      let t3 = n2.camera.positionCartographic.height - e4;
      r2 instanceof te && (n2.camera.frustum.near = v.clamp(t3 - 1, 1, 5) / Math.tan(r2.fov / 2));
    }
  }
  _isSupported(e3) {
    return this._hbaoEffect._isSupported(e3);
  }
  isDestroyed() {
    return this._destroyed;
  }
  destroy() {
    this._destroyed || (this._destroyed = true, this._hbaoEffect && (this._hbaoEffect = (this._hbaoEffect.isDestroyed() || this._hbaoEffect.destroy(), void 0)));
  }
};
function qi(e3, t2) {
  let n2 = e3.execute;
  e3.execute = function(e4, r2, i2, a2) {
    return i2 = t2.sceneDepth?.prepare(e4, i2) ?? i2, n2.call(this, e4, r2, i2, a2);
  };
}
function Ji(e3, t2) {
  let n2 = new K({
    name: `${Gi}_ambient_occlusion_cross_bilateral_filter_x`,
    fragmentShader: `
        #define DIRECTION (0)
        ${e3._outputType === null ? "" : `#define OUTPUT_TYPE (${e3._outputType})`}
        ${Je}
        ${e3._useGlobeDepth ? zi : Ri}
        ${Vi}
        ${Ui}
        ${Li}
      `,
    timeSlicingEnabled: true,
    uniforms: {
      betterSkyLinearDepth: () => e3.sceneDepth?.linear ?? false,
      colorTexture2: t2.name,
      textureScale: () => e3._textureScale,
      frustumLength: () => e3._frustumLength,
      normalExponent: () => e3._normalExponent,
      depthExponent: () => e3._depthExponent,
      globeDepthTexture: () => X(e3._scene.context.uniformState.globeDepthTexture, e3._scene.context.defaultTexture)
    },
    pixelDatatype: e3._pixelDatatype,
    sampleMode: T.LINEAR
  }), r2 = new K({
    name: `${Gi}_ambient_occlusion_cross_bilateral_filter_y`,
    fragmentShader: `
        #define DIRECTION (1)
        ${e3._outputType === null ? "" : `#define OUTPUT_TYPE (${e3._outputType})`}
        ${Je}
        ${e3._useGlobeDepth ? zi : Ri}
        ${Vi}
        ${Ui}
        ${Li}
      `,
    timeSlicingEnabled: true,
    uniforms: {
      betterSkyLinearDepth: () => e3.sceneDepth?.linear ?? false,
      colorTexture2: n2.name,
      textureScale: () => e3._textureScale,
      frustumLength: () => e3._frustumLength,
      normalExponent: () => e3._normalExponent,
      depthExponent: () => e3._depthExponent,
      globeDepthTexture: () => X(e3._scene.context.uniformState.globeDepthTexture, e3._scene.context.defaultTexture)
    },
    pixelDatatype: e3._pixelDatatype,
    sampleMode: T.LINEAR
  });
  return qi(n2, e3), qi(r2, e3), new w({
    name: `${Gi}_ambient_occlusion_cross_bilateral_filter`,
    stages: [
      t2,
      n2,
      r2
    ],
    inputPreviousStageTexture: true
  });
}
Object.defineProperties(Ki.prototype, { show: {
  get: function() {
    return this._show;
  },
  set: function(e3) {
    this._show = e3, this._hbaoEffect && (this._hbaoEffect.enabled = this._show);
  }
} });
var Yi = "precision highp float;\nprecision highp int;\nin vec4 aPosition;\nin vec2 textureCoordinates;\nuniform vec2 u_resolution;\nout vec2 v_textureCoordinates;\nout vec4 fOffset[3];\nvoid SMAAEdgeDetectionVS(vec2 texcoord) {\nfOffset[0] = texcoord.xyxy + u_resolution.xyxy * vec4( -1.0, 0.0, 0.0,  1.0 );\nfOffset[1] = texcoord.xyxy + u_resolution.xyxy * vec4(  1.0, 0.0, 0.0, -1.0 );\nfOffset[2] = texcoord.xyxy + u_resolution.xyxy * vec4( -2.0, 0.0, 0.0,  2.0 );\n}\nvoid main()\n{\ngl_Position = aPosition;\nv_textureCoordinates = textureCoordinates;\nSMAAEdgeDetectionVS(textureCoordinates);\n}\n", Xi = "precision highp float;\nprecision highp int;\n#define SMAA_THRESHOLD 0.05\n#define SMAA_LOCAL_CONTRAST_ADAPTATION_FACTOR 2\n#define SMAA_USE_COLOR_EDGE_DETECTION 1\nuniform sampler2D inputColorTexture;\nin vec2 v_textureCoordinates;\nin vec4 fOffset[3];\nvec4 SMAAColorEdgeDetectionPS( vec2 texcoord, vec4 offset[3]) {\nvec2 threshold = vec2( SMAA_THRESHOLD, SMAA_THRESHOLD );\nvec4 delta;\nvec3 C = texture( inputColorTexture, texcoord ).rgb;\nvec3 Cleft = texture( inputColorTexture, offset[0].xy ).rgb;\nvec3 t = abs( C - Cleft );\ndelta.x = max( max( t.r, t.g ), t.b );\nvec3 Ctop = texture( inputColorTexture, offset[0].zw ).rgb;\nt = abs( C - Ctop );\ndelta.y = max( max( t.r, t.g ), t.b );\nvec2 edges = step( threshold, delta.xy );\nvec3 Cright = texture( inputColorTexture, offset[1].xy ).rgb;\nvec3 Cbottom  = texture( inputColorTexture, offset[1].zw ).rgb;\nvec3 Cleftleft  = texture( inputColorTexture, offset[2].xy ).rgb;\nvec3 Ctoptop = texture( inputColorTexture, offset[2].zw ).rgb;\nif ( dot( edges, vec2( 1.0, 1.0 ) ) == 0.0 )\ndiscard;\nt = abs( C - Cright );\ndelta.z = max( max( t.r, t.g ), t.b );\nt = abs( C - Cbottom );\ndelta.w = max( max( t.r, t.g ), t.b );\nfloat maxDelta = max( max( max( delta.x, delta.y ), delta.z ), delta.w );\nt = abs( C - Cleftleft );\ndelta.z = max( max( t.r, t.g ), t.b );\nt = abs( C - Ctoptop );\ndelta.w = max( max( t.r, t.g ), t.b );\nmaxDelta = max( max( maxDelta, delta.z ), delta.w );\nedges.xy *= step( maxDelta, float(SMAA_LOCAL_CONTRAST_ADAPTATION_FACTOR) * delta.xy );\nreturn vec4( edges, 0.0, 0.0 );\n}\nvoid main()\n{\nout_FragColor = SMAAColorEdgeDetectionPS( v_textureCoordinates, fOffset);\n}\n", Zi = "precision highp float;\nprecision highp int;\n#define SMAA_MAX_SEARCH_STEPS 8\nin vec4 aPosition;\nin vec2 textureCoordinates;\nuniform vec2 u_resolution;\nout vec2 v_textureCoordinates;\nout vec4 fOffset[3];\nout vec2 fPixCoord;\nvoid SMAABlendingWeightCalculationVS( vec2 texcoord ) {\nfPixCoord = texcoord / u_resolution;\nfOffset[ 0 ] = texcoord.xyxy + u_resolution.xyxy * vec4( -0.25, 0.125, 1.25, 0.125 );\nfOffset[ 1 ] = texcoord.xyxy + u_resolution.xyxy * vec4( -0.125, 0.25, -0.125, -1.25 );\nfOffset[ 2 ] = vec4( fOffset[ 0 ].xz, fOffset[ 1 ].yw ) + vec4( -2.0, 2.0, -2.0, 2.0 ) * u_resolution.xxyy * float( SMAA_MAX_SEARCH_STEPS );\n}\nvoid main()\n{\ngl_Position = aPosition;\nv_textureCoordinates = textureCoordinates;\nSMAABlendingWeightCalculationVS( textureCoordinates );\n}\n", Qi = "precision highp float;\nprecision highp int;\n#define SMAA_MAX_SEARCH_STEPS 8\n#define SMAA_AREATEX_MAX_DISTANCE 16\n#define SMAA_AREATEX_PIXEL_SIZE ( 1.0 / vec2( 160.0, 560.0 ) )\n#define SMAA_AREATEX_SUBTEX_SIZE ( 1.0 / 7.0 )\nuniform sampler2D tEdges;\nuniform sampler2D tArea;\nuniform sampler2D tSearch;\nuniform vec2 u_resolution;\nin vec2 v_textureCoordinates;\nin vec4 fOffset[3];\nin vec2 fPixCoord;\nvec4 SMAASampleLevelZeroOffset(vec2 coord, ivec2 offset ){\nreturn texture( tEdges, coord + float( offset ) * u_resolution, 0.0 );\n}\nvec2 myRound( vec2 x ) {\nreturn sign( x ) * floor( abs( x ) + 0.5 );\n}\nfloat SMAASearchLength(vec2 e, float bias, float scale ) {\ne.r = bias + e.r * scale;\nreturn 255.0 * texture( tSearch, e, 0.0 ).r;\n}\nfloat SMAASearchXLeft(vec2 texcoord, float end ) {\nvec2 e = vec2( 0.0, 1.0 );\nbool found = false;\nfor ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) {\nvec2 pixel = texture( tEdges, texcoord, 0.0 ).rg;\nif(!found){\ntexcoord -= vec2( 2.0, 0.0 ) * u_resolution;\ne = pixel;\n}\nif(!found && ! ( texcoord.x > end && e.g > 0.8281 && e.r == 0.0 )){\nfound = true;\n}\n}\ntexcoord.x += 0.25 * u_resolution.x;\ntexcoord.x += u_resolution.x;\ntexcoord.x += 2.0 * u_resolution.x;\ntexcoord.x -= u_resolution.x * SMAASearchLength(e, 0.0, 0.5);\nreturn texcoord.x;\n}\nfloat SMAASearchXRight(vec2 texcoord, float end ) {\nvec2 e = vec2( 0.0, 1.0 );\nbool found = false;\nfor ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) {\nvec2 pixel = texture( tEdges, texcoord, 0.0 ).rg;\nif(!found){\ntexcoord += vec2( 2.0, 0.0 ) * u_resolution;\ne = pixel;\n}\nif (!found && ! ( texcoord.x < end && e.g > 0.8281 && e.r == 0.0 ) )\n{\nfound = true;\n}\n}\ntexcoord.x -= 0.25 * u_resolution.x;\ntexcoord.x -= u_resolution.x;\ntexcoord.x -= 2.0 * u_resolution.x;\ntexcoord.x += u_resolution.x * SMAASearchLength(e, 0.5, 0.5 );\nreturn texcoord.x;\n}\nfloat SMAASearchYUp(vec2 texcoord, float end ) {\nvec2 e = vec2( 1.0, 0.0 );\nbool found = false;\nfor ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) {\nvec2 pixel = texture( tEdges, texcoord, 0.0 ).rg;\nif(!found){\ntexcoord += vec2( 0.0, 2.0 ) * u_resolution;\ne = pixel;\n}\nif (!found && ! ( texcoord.y > end && e.r > 0.8281 && e.g == 0.0 ) ){\nfound = true;\n}\n}\ntexcoord.y -= 0.25 * u_resolution.y;\ntexcoord.y -= u_resolution.y;\ntexcoord.y -= 2.0 * u_resolution.y;\ntexcoord.y += u_resolution.y * SMAASearchLength(e.gr, 0.0, 0.5 );\nreturn texcoord.y;\n}\nfloat SMAASearchYDown(vec2 texcoord, float end ) {\nvec2 e = vec2( 1.0, 0.0 );\nbool found = false;\nfor ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) {\nvec2 pixel = texture( tEdges, texcoord, 0.0 ).rg;\nif(!found){\ntexcoord -= vec2( 0.0, 2.0 ) * u_resolution;\ne = pixel;\n}\nif (!found && ! ( texcoord.y < end && e.r > 0.8281 && e.g == 0.0 ) ) {\nfound = true;\n}\n}\ntexcoord.y += 0.25 * u_resolution.y;\ntexcoord.y += u_resolution.y;\ntexcoord.y += 2.0 * u_resolution.y;\ntexcoord.y -= u_resolution.y * SMAASearchLength(e.gr, 0.5, 0.5 );\nreturn texcoord.y;\n}\nvec2 SMAAArea(vec2 dist, float e1, float e2, float offset ) {\nvec2 texcoord = float( SMAA_AREATEX_MAX_DISTANCE ) * myRound( 4.0 * vec2( e1, e2 ) ) + dist;\ntexcoord = SMAA_AREATEX_PIXEL_SIZE * texcoord + ( 0.5 * SMAA_AREATEX_PIXEL_SIZE );\ntexcoord.y += SMAA_AREATEX_SUBTEX_SIZE * offset;\nreturn texture( tArea, texcoord, 0.0 ).rg;\n}\nvec4 SMAABlendingWeightCalculationPS( vec2 texcoord, vec2 pixcoord, vec4 offset[ 3 ], ivec4 subsampleIndices ) {\nvec4 weights = vec4( 0.0, 0.0, 0.0, 0.0 );\nvec2 e = texture( tEdges, texcoord ).rg;\nvec2 weightRG = vec2(0.0, 0.0);\nvec2 weightBA = vec2(0.0, 0.0);\n{\nvec2 d;\nvec2 coords;\ncoords.x = SMAASearchXLeft(offset[ 0 ].xy, offset[ 2 ].x );\ncoords.y = offset[ 1 ].y;\nd.x = coords.x;\nfloat e1 = texture( tEdges, coords, 0.0 ).r;\ncoords.x = SMAASearchXRight( offset[ 0 ].zw, offset[ 2 ].y );\nd.y = coords.x;\nd = d / u_resolution.x - pixcoord.x;\nvec2 sqrt_d = sqrt( abs( d ) );\ncoords.y -= 1.0 * u_resolution.y;\nfloat e2 = SMAASampleLevelZeroOffset( coords, ivec2( 1, 0 ) ).r;\nweightRG = SMAAArea(sqrt_d, e1, e2, float( subsampleIndices.y ) );\n}\n{\nvec2 d;\nvec2 coords;\ncoords.y = SMAASearchYUp(offset[ 1 ].xy, offset[ 2 ].z );\ncoords.x = offset[ 0 ].x;\nd.x = coords.y;\nfloat e1 = texture( tEdges, coords, 0.0 ).g;\ncoords.y = SMAASearchYDown(offset[ 1 ].zw, offset[ 2 ].w );\nd.y = coords.y;\nd = d / u_resolution.y - pixcoord.y;\nvec2 sqrt_d = sqrt( abs( d ) );\ncoords.y -= 1.0 * u_resolution.y;\nfloat e2 = SMAASampleLevelZeroOffset( coords, ivec2( 0, 1 ) ).g;\nweightBA = SMAAArea(sqrt_d, e1, e2, float( subsampleIndices.x ) );\n}\nif ( e.g > 0.0 ) {\nweights.rg = weightRG;\n}\nif ( e.r > 0.0 ) {\nweights.ba = weightBA;\n}\nreturn weights;\n}\nvoid main()\n{\nout_FragColor = SMAABlendingWeightCalculationPS(v_textureCoordinates, fPixCoord, fOffset, ivec4(0.0));\n}\n", $i = "precision highp float;\nprecision highp int;\nin vec4 aPosition;\nin vec2 textureCoordinates;\nuniform vec2 u_resolution;\nout vec2 v_textureCoordinates;\nout vec4 fOffset[2];\nvoid SMAANeighborhoodBlendingVS( vec2 texcoord ) {\nfOffset[ 0 ] = texcoord.xyxy + u_resolution.xyxy * vec4( -1.0, 0.0, 0.0, 1.0 );\nfOffset[ 1 ] = texcoord.xyxy + u_resolution.xyxy * vec4( 1.0, 0.0, 0.0, -1.0 );\n}\nvoid main()\n{\ngl_Position = aPosition;\nv_textureCoordinates = textureCoordinates;\nSMAANeighborhoodBlendingVS(textureCoordinates);\n}\n", ea = "precision highp float;\nprecision highp int;\n#define SMAA_DEBUG_SPLIT_VIEW 0\nuniform vec2 u_resolution;\nuniform sampler2D tBlendWeights;\nuniform sampler2D tColor;\nin vec2 v_textureCoordinates;\nin vec4 fOffset[2];\nvec4 SMAANeighborhoodBlendingPS( vec2 texcoord, vec4 inOffset[ 2 ] ) {\nvec4 a;\na.xz = texture( tBlendWeights, texcoord ).xz;\na.y = texture( tBlendWeights, inOffset[ 1 ].zw ).g;\na.w = texture( tBlendWeights, inOffset[ 1 ].xy ).a;\nvec4 currentColor =  texture( tColor, texcoord, 0.0 );\nvec2 offset;\noffset.x = a.a > a.b ? a.a : -a.b;\noffset.y = a.g > a.r ? -a.g : a.r;\nif ( abs( offset.x ) > abs( offset.y )) {\noffset.y = 0.0;\n} else {\noffset.x = 0.0;\n}\nvec4 C = currentColor;\ntexcoord += sign( offset ) * u_resolution;\nvec4 Cop = texture( tColor, texcoord, 0.0 );\nfloat s = abs( offset.x ) > abs( offset.y ) ? abs( offset.x ) : abs( offset.y );\nC.xyz = pow(C.xyz, vec3(2.2));\nCop.xyz = pow(Cop.xyz, vec3(2.2));\nvec4 mixed = mix(C, Cop, s);\nmixed.xyz = pow(mixed.xyz, vec3(1.0 / 2.2));\nif ( dot(a, vec4( 1.0, 1.0, 1.0, 1.0 )) < 1e-5 ) {\nreturn currentColor;\n} else {\nreturn mixed;\n}\n}\nvoid main()\n{\nout_FragColor = SMAANeighborhoodBlendingPS( v_textureCoordinates, fOffset);\n}\n";
function Z(e3, t2 = {}) {
  this._scene = e3, this._disposed = false, this._assets = new Xe(), this._id = pe(), this._edgeDetectionCommand = void 0, this._weightCalculationCommand = void 0, this._neighborhoodBlendingCommand = void 0, this._upSamplePassState = new x(), this.enabled = false, this.ready = true, this._inputTexture = void 0, this._edgeDetectionFBO = void 0, this._weightFBO = void 0, this._blendingFBO = void 0, this._searchTexture = void 0, this._areaTexture = void 0, this._searchImage = void 0, this._areaImage = void 0, this._clearCommand = new s({ color: new c(0, 0, 0, 0) }), this._resolution = new n();
}
function ta() {
  return new D({
    wrapS: j.CLAMP_TO_EDGE,
    wrapT: j.CLAMP_TO_EDGE,
    minificationFilter: j.NEAREST,
    magnificationFilter: j.NEAREST
  });
}
function na() {
  return new D({
    wrapS: j.CLAMP_TO_EDGE,
    wrapT: j.CLAMP_TO_EDGE,
    minificationFilter: j.LINEAR,
    magnificationFilter: j.LINEAR
  });
}
function ra(e3, t2, n2, r2, i2, a2, o2) {
  if (M(e3[n2]) || M(e3[r2])) return;
  let s2 = n2 === "_searchTexture" ? "smaa-search" : "smaa-area";
  e3._assets.add({
    id: s2,
    url: "embedded:" + s2,
    load: () => new Promise((c2, l2) => {
      let u2 = new Image();
      e3[r2] = u2;
      let d2 = () => {
        u2.onload = null, u2.onerror = null;
      };
      u2.onload = () => {
        if (d2(), e3._disposed) c2();
        else try {
          e3[n2] = new O({
            context: t2,
            source: u2,
            pixelFormat: a2,
            pixelDatatype: j.UNSIGNED_BYTE,
            flipY: false,
            sampler: o2()
          }), e3[r2] = void 0, c2();
        } catch (e4) {
          l2(e4);
        }
      }, u2.onerror = () => {
        d2(), l2(/* @__PURE__ */ Error("Failed to load " + s2 + " lookup texture"));
      }, u2.src = i2;
    })
  }), e3._assets.start([s2]);
}
Object.defineProperties(Z.prototype, {
  assetStatus: { get() {
    return this._assets.status;
  } },
  assetErrors: { get() {
    return this._assets.errors;
  } },
  assetsReady: { get() {
    return this._assets.success;
  } }
}), Z.prototype.retryAssets = function() {
  return this._assets.retry();
}, Z.prototype.subscribeAssets = function(e3) {
  return this._assets.subscribe(e3);
}, Z.prototype.getAssetState = function() {
  return this._assets.getState(["smaa-search", "smaa-area"]);
}, Z.prototype.captureAssets = function({ start: e3 = false, retry: t2 = false } = {}) {
  if (e3 && !this._disposed) {
    let e4 = this._scene.context;
    ra(this, e4, "_searchTexture", "_searchImage", this.getSearchTexture(), j.RGBA, ta), ra(this, e4, "_areaTexture", "_areaImage", this.getAreaTexture(), j.RGB, na);
  }
  return this._assets.capture(["smaa-search", "smaa-area"], {
    start: e3,
    retry: t2
  });
}, Z.prototype._isSupported = function() {
  return true;
}, Z.prototype.execute = function(e3) {
  var t2 = this._clearCommand;
  t2.framebuffer = this._edgeDetectionFBO, t2.execute(e3), t2.framebuffer = this._weightFBO, t2.execute(e3), t2.framebuffer = this._blendingFBO, t2.execute(e3), this._edgeDetectionCommand.framebuffer = this._edgeDetectionFBO, this._edgeDetectionCommand.execute(e3, this._upSamplePassState), this._weightCalculationCommand.framebuffer = this._weightFBO, this._weightCalculationCommand.execute(e3, this._upSamplePassState), this._neighborhoodBlendingCommand.framebuffer = this._blendingFBO, this._neighborhoodBlendingCommand.execute(e3, this._upSamplePassState);
};
var ia = new e();
Z.prototype.update = function(e3) {
  if (this.enabled) {
    this._context = e3;
    let t2 = e3.drawingBufferWidth, n2 = e3.drawingBufferHeight;
    this._resolution.x = 1 / t2, this._resolution.y = 1 / n2, ra(this, e3, "_searchTexture", "_searchImage", this.getSearchTexture(), j.RGBA, ta), ra(this, e3, "_areaTexture", "_areaImage", this.getAreaTexture(), j.RGB, na), M(this._edgeDetectionCommand) || this.createCommand(e3);
    let r2 = this._edgeDetectionFBO, i2 = M(r2) && r2.getColorTexture(0) || void 0;
    if (!M(i2) || i2.width !== t2 || i2.height !== n2) {
      this.createFBO(t2, n2, e3), ia.width = t2, ia.height = n2;
      let r3 = ne.fromCache({ viewport: ia });
      this._edgeDetectionCommand.renderState = r3, this._weightCalculationCommand.renderState = r3, this._neighborhoodBlendingCommand.renderState = r3;
    }
    this._upSamplePassState.context = e3;
  }
}, Z.prototype.createCommand = function(e3) {
  let t2 = {
    aPosition: 0,
    textureCoordinates: 1
  };
  this._edgeDetectionCommand = e3.createViewportQuadCommand(Xi, {
    shaderProgramName: "SMAAEdgeDetection",
    attributeLocations: t2,
    uniformMap: {},
    owner: this
  }, Yi);
  var n2 = new oe({
    name: "blendingWeightCalculationFS",
    sources: [Qi]
  });
  e3.webgl2 && n2.defines.push("WEBGL2"), this._weightCalculationCommand = e3.createViewportQuadCommand(n2, {
    shaderProgramName: "SMAABlendingWeightCalculation",
    attributeLocations: t2,
    uniformMap: {},
    owner: this
  }, Zi), this._neighborhoodBlendingCommand = e3.createViewportQuadCommand(ea, {
    shaderProgramName: "SMAANeighborhoodBlending",
    attributeLocations: t2,
    uniformMap: {},
    owner: this
  }, $i), this.createUniformMap();
}, Z.prototype.createUniformMap = function() {
  if (M(this._edgeDetectionCommand)) {
    var e3 = this;
    this._edgeDetectionCommand.uniformMap.inputColorTexture = function() {
      return e3._inputTexture;
    }, this._edgeDetectionCommand.uniformMap.u_resolution = function() {
      return e3._resolution;
    }, this._weightCalculationCommand.uniformMap.tEdges = function() {
      return e3._edgeDetectionFBO.getColorTexture(0);
    }, this._weightCalculationCommand.uniformMap.tArea = function() {
      return M(e3._areaTexture) ? e3._areaTexture : e3._context.defaultTexture;
    }, this._weightCalculationCommand.uniformMap.tSearch = function() {
      return M(e3._searchTexture) ? e3._searchTexture : e3._context.defaultTexture;
    }, this._weightCalculationCommand.uniformMap.u_resolution = function() {
      return e3._resolution;
    }, this._neighborhoodBlendingCommand.uniformMap.tColor = function() {
      return e3._inputTexture;
    }, this._neighborhoodBlendingCommand.uniformMap.tBlendWeights = function() {
      return e3._weightFBO.getColorTexture(0);
    }, this._neighborhoodBlendingCommand.uniformMap.u_resolution = function() {
      return e3._resolution;
    };
  }
}, Z.prototype.createFBO = function(e3, t2, n2) {
  this.destroyFBO();
  let r2 = j.UNSIGNED_BYTE;
  this._edgeDetectionFBO = new m({
    context: n2,
    colorTextures: [new O({
      context: n2,
      width: e3,
      height: t2,
      pixelDatatype: r2,
      pixelFormat: j.RGBA
    })]
  }), this._weightFBO = new m({
    context: n2,
    colorTextures: [new O({
      context: n2,
      width: e3,
      height: t2,
      pixelDatatype: r2,
      pixelFormat: j.RGBA
    })]
  }), this._blendingFBO = new m({
    context: n2,
    colorTextures: [new O({
      context: n2,
      width: e3,
      height: t2,
      pixelDatatype: r2,
      pixelFormat: j.RGBA
    })]
  });
}, Z.prototype.setInputTexture = function(e3) {
  this._inputTexture = e3;
}, Z.prototype.getSMAATexture = function() {
  return this._blendingFBO.getColorTexture(0);
}, Z.prototype.isDestroyed = function() {
  return false;
}, Z.prototype.destroyFBO = function() {
  this._edgeDetectionFBO = this._edgeDetectionFBO && !this._edgeDetectionFBO.isDestroyed() && this._edgeDetectionFBO.destroy(), this._weightFBO = this._weightFBO && !this._weightFBO.isDestroyed() && this._weightFBO.destroy(), this._blendingFBO = this._blendingFBO && !this._blendingFBO.isDestroyed() && this._blendingFBO.destroy();
}, Z.prototype.destroy = function() {
  this._disposed = true, this._assets.dispose();
  for (let e3 of ["_searchImage", "_areaImage"]) {
    let t2 = this[e3];
    t2 && (t2.onload = null, t2.onerror = null), this[e3] = void 0;
  }
  return this._areaTexture && this._areaTexture.destroy(), this._searchTexture && this._searchTexture.destroy(), this._areaTexture = void 0, this._searchTexture = void 0, this._inputTexture = void 0, this.destroyFBO(), this._edgeDetectionCommand = this._edgeDetectionCommand && this._edgeDetectionCommand.shaderProgram && this._edgeDetectionCommand.shaderProgram.destroy(), this._weightCalculationCommand = this._weightCalculationCommand && this._weightCalculationCommand.shaderProgram && this._weightCalculationCommand.shaderProgram.destroy(), this._neighborhoodBlendingCommand = this._neighborhoodBlendingCommand && this._neighborhoodBlendingCommand.shaderProgram && this._neighborhoodBlendingCommand.shaderProgram.destroy(), me(this);
}, Z.prototype.getAreaTexture = function() {
  return "data:image/png;base64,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";
}, Z.prototype.getSearchTexture = function() {
  return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEIAAAAhCAAAAABIXyLAAAAAOElEQVRIx2NgGAWjYBSMglEwEICREYRgFBZBqDCSLA2MGPUIVQETE9iNUAqLR5gIeoQKRgwXjwAAGn4AtaFeYLEAAAAASUVORK5CYII=";
};
var aa = "uniform sampler2D colorTexture;\nin vec2 v_textureCoordinates;\nvoid main() {\n    out_FragColor = texture(colorTexture, v_textureCoordinates);\n}\n", oa = class {
  constructor(e3, t2 = {}) {
    this._scene = e3, this._destroyed = false, this._smaa = new Z(e3, t2), this._smaa.enabled = t2.show ?? true;
    let n2 = this;
    this._stage = new K({
      name: "czm_smaa_effect_composite",
      fragmentShader: aa,
      uniforms: { colorTexture: function() {
        return n2._smaa.getSMAATexture && n2._smaa.getSMAATexture() || n2._lastInput || e3.context.defaultTexture;
      } }
    }), this._stage.enabled = this._smaa.enabled, this._lastInput = void 0;
    let r2 = this._stage.execute.bind(this._stage);
    this._stage.execute = function(e4, t3, i2, a2) {
      return n2._smaa.enabled && t3 && (n2._lastInput = t3, n2._smaa.setInputTexture(t3), n2._smaa.execute(e4)), r2(e4, t3, i2, a2);
    };
  }
  get stage() {
    return this._stage;
  }
  get ready() {
    return this._stage.ready;
  }
  get assetStatus() {
    return this._smaa?.assetStatus ?? "disposed";
  }
  get assetErrors() {
    return this._smaa?.assetErrors ?? Object.freeze([]);
  }
  get assetsReady() {
    return this._smaa?.assetsReady ?? this.captureAssets({ start: true });
  }
  retryAssets() {
    return this._smaa?.retryAssets() ?? Promise.reject(Object.assign(/* @__PURE__ */ Error("[BetterSky] SMAA is disposed."), { name: "AbortError" }));
  }
  subscribeAssets(e3) {
    return this._smaa?.subscribeAssets(e3) ?? (() => {
    });
  }
  getAssetState() {
    return this._smaa?.getAssetState() ?? Object.freeze({
      status: "disposed",
      errors: Object.freeze([])
    });
  }
  captureAssets(e3) {
    return this._smaa?.captureAssets(e3) ?? Promise.reject(Object.assign(/* @__PURE__ */ Error("[BetterSky] SMAA is disposed."), { name: "AbortError" }));
  }
  get name() {
    return this._stage.name;
  }
  get enabled() {
    return this._smaa.enabled;
  }
  set enabled(e3) {
    this._smaa.enabled = e3, this._stage.enabled = e3;
  }
  update(e3, t2) {
    this._smaa.update(e3, t2), this._stage && this._stage.enabled && this._stage.update(e3, t2);
  }
  _isSupported(e3) {
    return this._stage._isSupported(e3);
  }
  isDestroyed() {
    return this._destroyed;
  }
  destroy() {
    this._destroyed || (this._destroyed = true, this._smaa && !this._smaa.isDestroyed() && this._smaa.destroy(), this._smaa = void 0, this._stage && !this._stage.isDestroyed() && this._stage.destroy(), this._stage = void 0);
  }
}, sa = Object.freeze([
  "local_weather.png",
  "turbulence.png",
  "shape.bin",
  "shape_detail.bin",
  "stbn.bin",
  "irradiance.exr",
  "scattering.exr",
  "transmittance.exr"
]);
async function ca() {
  let e3 = (await Promise.allSettled(sa.map((e4) => tt(de(`BetterSkyAssets/GeospatialAssets/${e4}`))))).filter((e4) => e4.status === "rejected").map((e4) => e4.reason);
  if (e3.length) throw AggregateError(e3, "[BetterSky] Asset preloading failed; retry to download missing assets.");
}
var Q = {
  enabled: true,
  coverage: 0.34,
  localWeatherVelocity: [3e-4, 1e-4],
  toneMappingMode: 9,
  toneMappingExposure: 2.8,
  irradianceScale: 1,
  aerialPerspectiveStrength: 0.15,
  nightGlowIntensity: 0.5,
  bloomIntensity: 2e-3,
  volumetricLight: {
    mode: "volumetric",
    density: 8e-6,
    intensity: 2,
    layerDepth: 2400,
    maxDistance: 16e3,
    anisotropy: 0.55,
    quality: "balanced"
  },
  cloud: {
    altitudeFadeRange: [3e4, 9e4],
    layerTypes: [
      "cumulus",
      "altocumulus",
      "cirrus"
    ],
    lodRange: [2e5, 5e5],
    altitudes: [
      4e3,
      6e3,
      1e4,
      0
    ],
    heights: [
      1300,
      1800,
      650,
      0
    ],
    densityScales: [
      0.12,
      0.09,
      15e-4,
      0
    ],
    shapeDetailAmounts: [
      0.18,
      0.12,
      0,
      0
    ],
    skyIrradianceScale: 1.8,
    groundIrradianceScale: 1.3,
    hazeDensityScale: 0.08 * 1e-4,
    hazeCloudAttached: true,
    hazeGroundDensityScale: 0,
    hazeViewDistance: 16e3,
    hazeVolumeLength: 1200,
    hazeDirectLightScale: 8,
    hazeQuality: "high",
    hazeHeightFalloff: 1200,
    hazeAnisotropy: 0.55,
    maxShadowLengthRayDistance: 6e3,
    hazeSunColor: [
      1,
      0.78,
      0.42
    ],
    denoise: {
      temporalAlpha: 0.04,
      currentFrameAlpha: 0.08,
      motionAlpha: 0.25,
      varianceGamma: 2,
      spatialFilterStrength: 0.8
    }
  },
  systemLight: true,
  applySceneSettings: true,
  highDynamicRange: false,
  logarithmicDepthBuffer: true,
  gamma: 2.2,
  hbao: {
    enabled: true,
    intensity: 100,
    maxRadius: 30,
    bias: 0.1,
    frustumLength: 1e5,
    blackPoint: 0.05,
    whitePoint: 0.9,
    gamma: 2.5,
    denoise: true
  },
  smaa: true,
  snow: false,
  rain: false,
  time: "2026-05-01T06:00Z"
}, la = [
  "cumulus",
  "altocumulus",
  "cirrus"
], ua = [
  "low",
  "balanced",
  "high"
], da = Object.keys(Q.hbao);
function fa(e3) {
  if (typeof e3 != "object" || !e3 || Array.isArray(e3)) return false;
  let t2 = Object.getPrototypeOf(e3);
  return t2 === null || Object.getPrototypeOf(t2) === null;
}
function pa(e3) {
  return e3 instanceof n ? [e3.x, e3.y] : e3 instanceof i ? [
    e3.x,
    e3.y,
    e3.z,
    e3.w
  ] : Array.isArray(e3) ? e3.map(pa) : fa(e3) ? Object.fromEntries(Object.entries(e3).map(([e4, t2]) => [e4, pa(t2)])) : e3;
}
function ma(e3, t2) {
  let n2 = pa(e3);
  for (let [r2, i2] of Object.entries(t2)) n2[r2] = fa(i2) && fa(e3[r2]) ? ma(e3[r2], i2) : pa(i2);
  return n2;
}
function ha(e3, t2) {
  if (!fa(e3)) throw Error(`[BetterSky] ${t2} \u5FC5\u987B\u662F\u53C2\u6570\u5BF9\u8C61\u3002`);
}
function ga(e3, t2, n2) {
  ha(e3, n2);
  for (let r2 of Object.keys(e3)) if (!t2.includes(r2)) throw Error(`[BetterSky] \u672A\u77E5\u914D\u7F6E\u5B57\u6BB5\uFF1A${n2 ? `${n2}.` : ""}${r2}\u3002`);
}
function $(e3, t2, n2 = -Infinity, r2 = Infinity, i2 = false, a2 = false) {
  if (!Number.isFinite(e3) || (i2 ? e3 <= n2 : e3 < n2) || (a2 ? e3 >= r2 : e3 > r2)) throw Error(`[BetterSky] ${t2} \u5FC5\u987B\u662F\u5408\u6CD5\u8303\u56F4\u5185\u7684\u6709\u9650\u6570\u5B57\uFF08${i2 ? ">" : "\u2265"}${n2}\uFF0C${a2 ? "<" : "\u2264"}${r2}\uFF09\u3002`);
}
function _a2(e3, t2) {
  if (typeof e3 != "boolean") throw Error(`[BetterSky] ${t2} \u5FC5\u987B\u662F\u5E03\u5C14\u503C\u3002`);
}
function va(e3, t2, n2) {
  if (!n2.includes(e3)) throw Error(`[BetterSky] ${t2} \u5FC5\u987B\u662F ${n2.join("\u3001")}\u3002`);
}
function ya(e3, t2, n2, r2 = -Infinity, i2 = Infinity) {
  if (!Array.isArray(e3) || e3.length !== n2) throw Error(`[BetterSky] ${t2} \u5FC5\u987B\u542B ${n2} \u4E2A\u6709\u9650\u6570\u5B57\u3002`);
  for (let a2 = 0; a2 < n2; a2++) $(e3[a2], `${t2}[${a2}]`, r2, i2);
}
function ba(e3, t2) {
  if (e3 !== null && (ya(e3, t2, 2, 0), e3[1] <= e3[0])) throw Error(`[BetterSky] ${t2} \u7684\u7ED3\u675F\u503C\u5FC5\u987B\u5927\u4E8E\u5F00\u59CB\u503C\u3002`);
}
function xa(e3) {
  ga(e3, Object.keys(Q.cloud), "cloud");
  for (let [t2, n2] of Object.entries(e3)) {
    let e4 = `cloud.${t2}`;
    if (["altitudeFadeRange", "lodRange"].includes(t2)) ba(n2, e4);
    else if (t2 === "layerTypes") {
      if (n2 !== null) {
        if (!Array.isArray(n2) || n2.length !== 3) throw Error(`[BetterSky] ${e4} \u5FC5\u987B\u662F\u4E09\u4E2A\u4E91\u578B\uFF0C\u6216 null\u3002`);
        for (let t3 of n2) va(t3, e4, la);
      }
    } else if (t2 === "altitudes") ya(n2, e4, 4);
    else if (["heights", "densityScales"].includes(t2)) ya(n2, e4, 4, 0);
    else if (t2 === "shapeDetailAmounts") ya(n2, e4, 4, 0, 1);
    else if (t2 === "hazeSunColor") ya(n2, e4, 3, 0);
    else if (t2 === "hazeCloudAttached") _a2(n2, e4);
    else if (t2 === "hazeQuality") va(n2, e4, ua);
    else if (t2 === "hazeGroundDensityScale") $(n2, e4, 0, 1);
    else if (t2 === "hazeAnisotropy") $(n2, e4, 0, 0.9);
    else if ([
      "hazeViewDistance",
      "hazeVolumeLength",
      "hazeHeightFalloff",
      "maxShadowLengthRayDistance"
    ].includes(t2)) $(n2, e4, 0, Infinity, true);
    else if (t2 === "denoise") {
      ga(n2, Object.keys(Q.cloud.denoise), e4);
      for (let [t3, r2] of Object.entries(n2)) $(r2, `${e4}.${t3}`, 0, t3 === "varianceGamma" ? Infinity : 1, t3 === "varianceGamma");
    } else $(n2, e4, 0);
  }
}
function Sa(e3) {
  ga(e3, Object.keys(Q.volumetricLight), "volumetricLight");
  for (let [t2, n2] of Object.entries(e3)) {
    let e4 = `volumetricLight.${t2}`;
    t2 === "mode" ? va(n2, e4, [
      "volumetric",
      "legacy",
      "off"
    ]) : t2 === "quality" ? va(n2, e4, ua) : t2 === "anisotropy" ? $(n2, e4, 0, 0.9) : $(n2, e4, 0, Infinity, ["layerDepth", "maxDistance"].includes(t2));
  }
}
function Ca(e3) {
  ga(e3, da, "hbao");
  for (let [t2, n2] of Object.entries(e3)) {
    let e4 = `hbao.${t2}`;
    t2 === "enabled" || t2 === "denoise" ? _a2(n2, e4) : t2 === "blackPoint" ? $(n2, e4, 0, 1, false, true) : t2 === "whitePoint" ? $(n2, e4, 0) : t2 === "bias" ? $(n2, e4) : $(n2, e4, 0, Infinity, ["gamma", "frustumLength"].includes(t2));
  }
}
function wa(e3) {
  ga(e3, Object.keys(Q), ""), fa(e3.cloud) && (ga(e3.cloud, Object.keys(Q.cloud), "cloud"), fa(e3.cloud.denoise) && ga(e3.cloud.denoise, Object.keys(Q.cloud.denoise), "cloud.denoise")), fa(e3.hbao) && ga(e3.hbao, da, "hbao"), fa(e3.volumetricLight) && ga(e3.volumetricLight, Object.keys(Q.volumetricLight), "volumetricLight");
  let t2 = pa(e3), n2 = (e4) => {
    for (let r3 of Object.keys(e4)) e4[r3] === void 0 && (e4 !== t2 || r3 !== "time") ? delete e4[r3] : fa(e4[r3]) && n2(e4[r3]);
  };
  n2(t2);
  let r2;
  for (let [e4, n3] of Object.entries(t2)) if ([
    "enabled",
    "systemLight",
    "applySceneSettings",
    "highDynamicRange",
    "logarithmicDepthBuffer",
    "smaa",
    "snow",
    "rain"
  ].includes(e4)) _a2(n3, e4);
  else if (["coverage", "aerialPerspectiveStrength"].includes(e4)) $(n3, e4, 0, 1);
  else if (e4 === "nightGlowIntensity") $(n3, e4);
  else if (e4 === "toneMappingMode") va(n3, e4, [
    2,
    4,
    7,
    8,
    9,
    10,
    11,
    12
  ]);
  else if (e4 === "gamma") $(n3, e4, 0, Infinity, true);
  else if (e4 === "localWeatherVelocity") ya(n3, e4, 2);
  else if (e4 === "cloud") xa(n3);
  else if (e4 === "volumetricLight") Sa(n3);
  else if (e4 === "hbao") Ca(n3);
  else if (e4 === "time") {
    if (n3 != null) {
      if (typeof n3 != "string" || !n3.length) throw Error("[BetterSky] time \u5FC5\u987B\u662F ISO 8601 \u5B57\u7B26\u4E32\u3001null \u6216 undefined\u3002");
      try {
        r2 = _.fromIso8601(n3);
      } catch {
        throw Error("[BetterSky] time \u5FC5\u987B\u662F\u6709\u6548\u7684 ISO 8601 \u65F6\u95F4\u3002");
      }
    }
  } else $(n3, e4, 0);
  return {
    options: t2,
    time: r2
  };
}
var Ta = Symbol.for("bettersky-cesium.activeInstance"), Ea = [
  "cumulus",
  "altocumulus",
  "cirrus"
], Da = Object.freeze({
  low: [16, 1],
  balanced: [24, 2],
  high: [32, 4]
});
function Oa(e3) {
  return new n(e3[0], e3[1]);
}
function ka(e3) {
  return new i(e3[0], e3[1], e3[2], e3[3]);
}
function Aa(e3) {
  let t2 = e3.frameState || e3._frameState;
  return t2 && typeof t2.useLogDepth == "boolean" ? t2.useLogDepth : !!e3.logarithmicDepthBuffer;
}
function ja(e3) {
  if (!M(e3.globe)) return "\u9700\u8981\u5177\u6709 globe \u7684 Cesium \u573A\u666F\u3002";
  if (e3.mode !== ie.SCENE3D) return "\u4EC5\u652F\u6301 SceneMode.SCENE3D \u573A\u666F\u3002";
  if (!(e3.camera?.frustum instanceof te)) return "\u4EC5\u652F\u6301 PerspectiveFrustum \u900F\u89C6\u76F8\u673A\u3002";
}
function Ma(e3) {
  let t2 = ja(e3);
  if (t2) throw Error(`[BetterSky] ${t2}`);
  if (typeof globalThis.Float16Array != "function") throw Error("[BetterSky] \u5F53\u524D\u6D4F\u89C8\u5668\u9700\u8981\u652F\u6301 Float16Array\u3002");
  if (typeof globalThis.structuredClone != "function") throw Error("[BetterSky] \u5F53\u524D\u6D4F\u89C8\u5668\u9700\u8981\u652F\u6301 structuredClone\u3002");
  let n2 = e3.context;
  if (!n2.webgl2) throw Error("[BetterSky] \u9700\u8981 WebGL 2\u3002");
  for (let e4 of [
    "floatingPointTexture",
    "halfFloatingPointTexture",
    "colorBufferFloat",
    "colorBufferHalfFloat",
    "textureFloatLinear",
    "textureHalfFloatLinear"
  ]) if (!n2[e4]) throw Error(`[BetterSky] \u5F53\u524D WebGL \u73AF\u5883\u7F3A\u5C11\u6240\u9700\u6D6E\u70B9\u7EB9\u7406\u80FD\u529B\uFF1A${e4}\u3002`);
}
var Na = class {
  static preloadAssets() {
    return ca();
  }
  static getDefaultOptions() {
    return pa(Q);
  }
  constructor(e3, t2 = {}) {
    let n2 = wa(t2);
    if (t2 = n2.options, !M(e3)) throw Error("[BetterSky] \u9700\u8981\u4F20\u5165 Cesium Viewer \u6216 Scene\u3002");
    let r2 = M(e3.scene) ? e3.scene : e3;
    if (!M(r2) || !M(r2.context)) throw Error("[BetterSky] \u65E0\u6CD5\u83B7\u53D6 scene.context\uFF0C\u8BF7\u786E\u8BA4\u4F20\u5165\u7684\u662F Viewer/Scene\u3002");
    if (globalThis[Ta]) throw Error("[BetterSky] \u540C\u9875\u4EC5\u5141\u8BB8\u4E00\u4E2A\u6D3B\u52A8\u5B9E\u4F8B\uFF0C\u8BF7\u5148 dispose() \u73B0\u6709\u5B9E\u4F8B\u3002");
    Ma(r2), this._viewer = M(e3.scene) ? e3 : void 0, this._scene = r2, this._options = ma(Q, t2), this._hbaoOptions = pa(this._options.hbao), this._options.time = Object.hasOwn(t2, "time") ? t2.time ?? null : this._options.time, this._disposed = false, this._assetSubscriptions = /* @__PURE__ */ new Set();
    let i2 = this._viewer?.clock, a2 = M(i2) && M(this._options.time) ? n2.time ?? _.fromIso8601(this._options.time) : void 0, o2 = this._options.applySceneSettings ? [
      [
        r2,
        "highDynamicRange",
        r2.highDynamicRange
      ],
      [
        r2,
        "logarithmicDepthBuffer",
        r2.logarithmicDepthBuffer
      ],
      [
        r2,
        "gamma",
        r2.gamma
      ],
      [
        r2.globe,
        "depthTestAgainstTerrain",
        r2.globe.depthTestAgainstTerrain
      ]
    ] : [];
    M(a2) && o2.push([
      i2,
      "currentTime",
      _.clone(i2.currentTime)
    ]), globalThis[Ta] = this;
    try {
      Qt(r2.context), this._options.applySceneSettings && (M(this._options.highDynamicRange) && (r2.highDynamicRange = !!this._options.highDynamicRange), M(this._options.logarithmicDepthBuffer) && (r2.logarithmicDepthBuffer = !!this._options.logarithmicDepthBuffer), M(this._options.gamma) && (r2.gamma = this._options.gamma), r2.globe.depthTestAgainstTerrain = true), M(a2) && (i2.currentTime = a2);
      let e4 = this._options.hbao.enabled;
      this._hbao = new Ki(r2, {
        show: e4,
        ...this._hbaoOptions
      }), r2.postProcessStages.add(this._hbao.stage), this._geo = new Pi(r2, {
        systemLight: this._options.systemLight,
        showSSR: false,
        showFields: false,
        show: this._options.enabled
      }), this._hbao.sceneDepth = this._geo.sceneDepth, r2.postProcessStages.add(this._geo.stage), this._smaa = void 0, this._options.smaa && (this._smaa = new oa(r2, { show: true }), r2.postProcessStages.add(this._smaa.stage)), this._applyPreset(this._options), this._removePreRender = r2.preRender.addEventListener(() => {
        if (this._disposed || this._runtimeError) return;
        let e5 = ja(r2);
        if (e5) this._runtimeError = /* @__PURE__ */ Error(`[BetterSky] ${e5} \u6548\u679C\u5DF2\u505C\u6B62\uFF0C\u8BF7 dispose() \u540E\u5728\u652F\u6301\u7684\u573A\u666F\u4E2D\u91CD\u5EFA\u3002`), this._options.enabled = false, this._applyEnabled(), console.error(this._runtimeError);
        else try {
          let e6 = Aa(r2);
          this._hbao && this._hbao.update(r2.context, e6), this._geo && this._geo.update(r2.context, e6), this._smaa && this._smaa.update(r2.context, e6);
        } catch (e6) {
          console.error("[BetterSky] update error:", e6);
        }
      });
    } catch (e4) {
      try {
        this.dispose();
      } catch (e5) {
        console.error("[BetterSky] \u521D\u59CB\u5316\u5931\u8D25\u540E\u7684\u8D44\u6E90\u6E05\u7406\u5F02\u5E38\uFF1A", e5);
      }
      globalThis[Ta] === this && delete globalThis[Ta];
      for (let [e5, t3, n3] of o2) e5[t3] = n3;
      throw e4;
    }
  }
  _applyPreset(e3) {
    let t2 = this._geo, n2 = false;
    if (M(e3.systemLight) && (t2._systemLight = !!e3.systemLight), M(e3.coverage) && (t2.coverage = e3.coverage, n2 = true), M(e3.localWeatherVelocity) && (t2.localWeatherVelocity = Oa(e3.localWeatherVelocity)), M(e3.bloomIntensity) && (t2._bloomIntensity = e3.bloomIntensity), M(e3.toneMappingExposure) && (t2.toneMappingExposure = e3.toneMappingExposure), M(e3.irradianceScale) && (t2._irradianceScale = e3.irradianceScale), M(e3.aerialPerspectiveStrength) && (t2.aerialPerspectiveStrength = e3.aerialPerspectiveStrength), M(e3.nightGlowIntensity) && (t2._customDarkParam.y = e3.nightGlowIntensity), M(e3.cloud)) {
      let a2 = e3.cloud;
      if ("hazeCloudAttached" in a2 && (t2.cloudMaterialPass.hazeCloudAttached = a2.hazeCloudAttached, n2 = true), "altitudeFadeRange" in a2 && (t2.cloudAltitudeFadeRange = a2.altitudeFadeRange?.slice() ?? null, n2 = true), "layerTypes" in a2) {
        let e4 = a2.layerTypes?.map((e5) => Ea.indexOf(e5) + 1) ?? [
          0,
          0,
          0
        ];
        t2.cloudMaterialPass.layerTypes = new i(e4[0], e4[1], e4[2], 0), n2 = true;
      }
      if ("lodRange" in a2 && (t2.cloudMaterialPass.lodRange = Oa(a2.lodRange ?? [0, 0]), n2 = true), M(a2.hazeQuality)) {
        let [e4, r2] = Da[a2.hazeQuality];
        t2.cloudMaterialPass.hazeSampleCount = e4, t2.cloudMaterialPass.hazeShadowSampleCount = r2, n2 = true;
      }
      if (M(a2.hazeHeightFalloff) && (t2.cloudMaterialPass.hazeExponent = 1 / a2.hazeHeightFalloff, n2 = true), M(a2.hazeAnisotropy) && (t2.cloudMaterialPass.hazeAnisotropy = a2.hazeAnisotropy, n2 = true), M(a2.altitudes) && (t2.cloudMaterialPass.altitudes = ka(a2.altitudes), n2 = true), M(a2.heights) && (t2.cloudMaterialPass.heights = ka(a2.heights), n2 = true), M(a2.densityScales) && (t2.cloudMaterialPass.densityScales = ka(a2.densityScales), n2 = true), M(a2.shapeDetailAmounts) && (t2.cloudMaterialPass.shapeDetailAmounts = ka(a2.shapeDetailAmounts), n2 = true), M(a2.denoise)) for (let e4 of Object.keys(Q.cloud.denoise)) M(a2.denoise[e4]) && (t2.cloudMaterialPass[`_${e4}`] = a2.denoise[e4]);
      M(a2.hazeSunColor) && (r.fromArray(a2.hazeSunColor, 0, t2.cloudMaterialPass.hazeSunColor), n2 = true);
      for (let e4 of [
        "skyIrradianceScale",
        "groundIrradianceScale",
        "hazeDensityScale",
        "hazeGroundDensityScale",
        "maxShadowLengthRayDistance",
        "hazeViewDistance",
        "hazeVolumeLength",
        "hazeDirectLightScale"
      ]) M(a2[e4]) && (t2.cloudMaterialPass[e4] = a2[e4], n2 = true);
    }
    if (n2 && t2.cloudMaterialPass.invalidateHistory(), M(e3.volumetricLight) && t2.setVolumetricLightOptions(this._options.volumetricLight), "rain" in e3 && (t2.showRain = e3.rain), "snow" in e3 && (t2.showSnow = e3.snow), M(e3.toneMappingMode) && (t2.toneMappingMode = e3.toneMappingMode), M(e3.hbao) && fa(e3.hbao)) for (let t3 of [
      "intensity",
      "maxRadius",
      "bias",
      "frustumLength",
      "blackPoint",
      "whitePoint",
      "gamma"
    ]) M(e3.hbao[t3]) && (this._hbao[`_${t3}`] = e3.hbao[t3]);
    e3.smaa && !this._smaa && (this._smaa = new oa(this._scene, { show: true }), this._scene.postProcessStages.add(this._smaa.stage), this._subscribeSmaaAssets()), ("hbao" in e3 || "smaa" in e3 || "enabled" in e3) && this._applyEnabled();
  }
  _applyEnabled() {
    let e3 = this._options.enabled;
    this._geo && (this._geo.enabled = e3), this._hbao && (this._hbao.enabled = e3 && this._options.hbao.enabled), this._smaa && (this._smaa.enabled = e3 && this._options.smaa);
  }
  _assertMutable() {
    if (this._disposed) throw Error("[BetterSky] \u5B9E\u4F8B\u5DF2\u9500\u6BC1\uFF0C\u8BF7\u91CD\u65B0\u521B\u5EFA\u3002");
    if (this._runtimeError) throw this._runtimeError;
    let e3 = ja(this._scene);
    if (e3) throw Error(`[BetterSky] ${e3} \u8BF7\u5728\u652F\u6301\u7684\u573A\u666F\u4E2D\u66F4\u65B0\u3002`);
  }
  getOptions() {
    return pa(this._options);
  }
  _assetState() {
    if (this._disposed) return Object.freeze({
      status: "disposed",
      errors: Object.freeze([])
    });
    let e3 = [this._geo.getAssetState({ includeSnow: this._options.snow })];
    this._options.smaa && this._smaa && e3.push(this._smaa.getAssetState());
    let t2 = e3.some((e4) => e4.status === "loading") ? "loading" : e3.some((e4) => e4.status === "error") ? "error" : e3.some((e4) => e4.status === "idle") ? "idle" : "ready";
    return Object.freeze({
      status: t2,
      errors: Object.freeze(e3.flatMap((e4) => e4.errors))
    });
  }
  getAssetState() {
    return this._assetState();
  }
  _captureAssets({ start: e3 = false, retry: t2 = false } = {}) {
    if (this._disposed) return Promise.reject(Object.assign(/* @__PURE__ */ Error("[BetterSky] \u5B9E\u4F8B\u5DF2\u9500\u6BC1\u3002"), { name: "AbortError" }));
    this._assertMutable();
    let n2 = [this._geo.captureAssets({
      start: e3,
      retry: t2,
      includeSnow: this._options.snow
    })];
    return this._options.smaa && (this._smaa || (this._smaa = new oa(this._scene, { show: this._options.enabled }), this._scene.postProcessStages.add(this._smaa.stage), this._subscribeSmaaAssets()), n2.push(this._smaa.captureAssets({
      start: e3,
      retry: t2
    }))), Promise.all(n2).then((e4) => {
      if (this._disposed) throw Object.assign(/* @__PURE__ */ Error("[BetterSky] \u5B9E\u4F8B\u5DF2\u9500\u6BC1\u3002"), { name: "AbortError" });
      if ((e4.some((e5) => e5.status === "error") ? "error" : e4.every((e5) => e5.status === "ready") ? "ready" : "idle") == "error") throw AggregateError(e4.flatMap((e5) => e5.errors), "[BetterSky] \u5F53\u524D\u914D\u7F6E\u6240\u9700\u8D44\u6E90\u52A0\u8F7D\u5931\u8D25\u3002");
    });
  }
  loadAssets() {
    return this._captureAssets({ start: true });
  }
  retryAssets() {
    return this._captureAssets({
      start: true,
      retry: true
    });
  }
  subscribeAssets(e3) {
    if (typeof e3 != "function") throw Error("[BetterSky] \u8D44\u6E90\u76D1\u542C\u5668\u5FC5\u987B\u662F\u51FD\u6570\u3002");
    if (this._disposed) return () => {
    };
    let t2 = {
      notify: () => e3(this._assetState()),
      unsubscribeGeo: void 0,
      unsubscribeSmaa: void 0
    };
    return t2.unsubscribeGeo = this._geo.subscribeAssets(t2.notify), this._smaa && (t2.unsubscribeSmaa = this._smaa.subscribeAssets(t2.notify)), this._assetSubscriptions.add(t2), () => {
      this._assetSubscriptions.delete(t2) && (t2.unsubscribeGeo(), t2.unsubscribeSmaa?.());
    };
  }
  _subscribeSmaaAssets() {
    for (let e3 of this._assetSubscriptions) e3.unsubscribeSmaa ?? (e3.unsubscribeSmaa = this._smaa.subscribeAssets(e3.notify));
  }
  get stage() {
    return this._geo ? this._geo.stage : void 0;
  }
  update(e3 = {}) {
    this._updateOptions(e3);
  }
  _updateOptions(e3) {
    this._assertMutable();
    let { options: t2, time: n2 } = wa(e3), r2 = fa(t2.hbao) ? ma(this._hbaoOptions, t2.hbao) : this._hbaoOptions;
    if (r2.denoise !== this._hbaoOptions.denoise) throw Error("[BetterSky] hbao.denoise \u4EC5\u652F\u6301\u6784\u9020\u65F6\u914D\u7F6E\uFF0C\u8BF7 dispose() \u540E\u91CD\u5EFA\u5B9E\u4F8B\u3002");
    let i2 = this._options.applySceneSettings, a2 = ma(this._options, t2);
    if ("hbao" in t2 && (a2.hbao = pa(r2)), "time" in t2 && (a2.time = n2 ? t2.time : null), this._options = a2, this._hbaoOptions = pa(r2), a2.applySceneSettings) {
      let e4 = i2 ? t2 : {
        highDynamicRange: a2.highDynamicRange,
        logarithmicDepthBuffer: a2.logarithmicDepthBuffer,
        gamma: a2.gamma
      };
      M(e4.highDynamicRange) && (this._scene.highDynamicRange = !!e4.highDynamicRange), M(e4.logarithmicDepthBuffer) && (this._scene.logarithmicDepthBuffer = !!e4.logarithmicDepthBuffer), M(e4.gamma) && (this._scene.gamma = e4.gamma), i2 || (this._scene.globe.depthTestAgainstTerrain = true);
    }
    M(n2) && M(this._viewer?.clock) && (this._viewer.clock.currentTime = n2), this._applyPreset(t2);
  }
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    let e3 = [], t2 = (t3) => {
      try {
        t3();
      } catch (t4) {
        e3.push(t4);
      }
    };
    M(this._removePreRender) && t2(() => this._removePreRender()), this._removePreRender = void 0;
    let n2 = this._scene.postProcessStages;
    this._geo && t2(() => this._geo.restoreScene());
    let r2 = (e4) => {
      if (!M(e4)) return;
      let r3 = e4.stage;
      t2(() => {
        M(r3) && M(n2) && typeof n2.contains == "function" && n2.contains(r3) && n2.remove(r3);
      }), typeof e4.isDestroyed == "function" && !e4.isDestroyed() && t2(() => e4.destroy());
    };
    t2(() => r2(this._geo)), t2(() => r2(this._hbao)), t2(() => r2(this._smaa));
    for (let e4 of this._assetSubscriptions) t2(e4.unsubscribeGeo), e4.unsubscribeSmaa && t2(e4.unsubscribeSmaa);
    if (this._assetSubscriptions.clear(), this._geo = void 0, this._hbao = void 0, this._smaa = void 0, globalThis[Ta] === this && delete globalThis[Ta], e3.length) throw AggregateError(e3, "[BetterSky] \u90E8\u5206\u8D44\u6E90\u91CA\u653E\u5931\u8D25\u3002");
  }
};
export {
  Na as BetterSky
};
