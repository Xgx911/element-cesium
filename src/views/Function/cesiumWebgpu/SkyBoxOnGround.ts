import * as Cesium from "cesium";

type SkyBoxSources = {
  positiveX: string;
  negativeX: string;
  positiveY: string;
  negativeY: string;
  positiveZ: string;
  negativeZ: string;
};

type SkyBoxOnGroundOptions = {
  sources: SkyBoxSources;
  show?: boolean;
};

type FrameState = {
  mode: Cesium.SceneMode;
  passes: {
    render: boolean;
  };
  context: unknown;
  camera: {
    _positionWC: Cesium.Cartesian3;
  };
};

const cesiumAny = Cesium as any;

// 参考开源 SkyBoxOnGround：
// https://github.com/tingyuxuan2302/cesium-vue3-vite/blob/master/src/utils/cesiumCtrl/skyBoxOnGround.js
const SkyBoxFS = `
  uniform samplerCube u_cubeMap;

  in vec3 v_texCoord;

  void main()
  {
    vec4 color = czm_textureCube(u_cubeMap, normalize(v_texCoord));
    out_FragColor = vec4(czm_gammaCorrect(color).rgb, czm_morphTime);
  }
`;

// 近地天空盒需要跟随相机所在位置的局部坐标旋转，避免默认天空盒的地心坐标朝向。
const SkyBoxVS = `
  in vec3 position;
  out vec3 v_texCoord;
  uniform mat3 u_rotateMatrix;

  void main()
  {
    vec3 p = czm_viewRotation * u_rotateMatrix * (czm_temeToPseudoFixed * (czm_entireFrustum.y * position));
    gl_Position = czm_projection * vec4(p, 1.0);
    v_texCoord = position.xyz;
  }
`;

const skyboxMatrix3 = new Cesium.Matrix3();

export default class SkyBoxOnGround {
  sources: SkyBoxSources;
  show: boolean;

  private _sources: SkyBoxSources | undefined;
  private _command: any;
  private _cubeMap: any;
  private _attributeLocations: any;
  private _useHdr: boolean | undefined;
  private _hasError = false;
  private _error: unknown;

  constructor(options: SkyBoxOnGroundOptions) {
    this.sources = options.sources;
    this.show = options.show ?? true;
    this._command = new cesiumAny.DrawCommand({
      modelMatrix: Cesium.Matrix4.clone(Cesium.Matrix4.IDENTITY),
      owner: this,
    });
  }

  update(frameState: FrameState, useHdr: boolean) {
    const that = this;

    if (!this.show) {
      return undefined;
    }

    if (frameState.mode !== Cesium.SceneMode.SCENE3D && frameState.mode !== Cesium.SceneMode.MORPHING) {
      return undefined;
    }

    if (!frameState.passes.render) {
      return undefined;
    }

    if (this._hasError) {
      const error = this._error;
      this._hasError = false;
      this._error = undefined;
      throw error;
    }

    const context = frameState.context;

    if (this._sources !== this.sources) {
      this._sources = this.sources;
      const { sources } = this;

      if (
        !Cesium.defined(sources.positiveX) ||
        !Cesium.defined(sources.negativeX) ||
        !Cesium.defined(sources.positiveY) ||
        !Cesium.defined(sources.negativeY) ||
        !Cesium.defined(sources.positiveZ) ||
        !Cesium.defined(sources.negativeZ)
      ) {
        throw new Cesium.DeveloperError(
          "this.sources is required and must have positiveX, negativeX, positiveY, negativeY, positiveZ, and negativeZ properties.",
        );
      }

      if (
        typeof sources.positiveX !== typeof sources.negativeX ||
        typeof sources.positiveX !== typeof sources.positiveY ||
        typeof sources.positiveX !== typeof sources.negativeY ||
        typeof sources.positiveX !== typeof sources.positiveZ ||
        typeof sources.positiveX !== typeof sources.negativeZ
      ) {
        throw new Cesium.DeveloperError("this.sources properties must all be the same type.");
      }

      if (typeof sources.positiveX === "string") {
        cesiumAny.loadCubeMap(context, this._sources)
          .then((cubeMap: any) => {
            that._cubeMap = that._cubeMap && that._cubeMap.destroy();
            that._cubeMap = cubeMap;
          })
          .catch((error: unknown) => {
            that._hasError = true;
            that._error = error;
          });
      } else {
        this._cubeMap = this._cubeMap && this._cubeMap.destroy();
        this._cubeMap = new cesiumAny.CubeMap({
          context,
          source: sources,
        });
      }
    }

    const command = this._command;
    command.modelMatrix = Cesium.Transforms.eastNorthUpToFixedFrame(frameState.camera._positionWC);

    if (!Cesium.defined(command.vertexArray)) {
      command.uniformMap = {
        u_cubeMap() {
          return that._cubeMap;
        },
        u_rotateMatrix() {
          return Cesium.Matrix4.getRotation(command.modelMatrix, skyboxMatrix3);
        },
      };

      const geometry = Cesium.BoxGeometry.createGeometry(
        Cesium.BoxGeometry.fromDimensions({
          dimensions: new Cesium.Cartesian3(2.0, 2.0, 2.0),
          vertexFormat: Cesium.VertexFormat.POSITION_ONLY,
        }),
      );
      const attributeLocations = this._attributeLocations = cesiumAny.GeometryPipeline.createAttributeLocations(geometry);

      command.vertexArray = cesiumAny.VertexArray.fromGeometry({
        context,
        geometry,
        attributeLocations,
        bufferUsage: Cesium.BufferUsage.STATIC_DRAW,
      });

      command.renderState = cesiumAny.RenderState.fromCache({
        blending: Cesium.BlendingState.ALPHA_BLEND,
      });
    }

    if (!Cesium.defined(command.shaderProgram) || this._useHdr !== useHdr) {
      const fs = new cesiumAny.ShaderSource({
        defines: [useHdr ? "HDR" : ""],
        sources: [SkyBoxFS],
      });
      command.shaderProgram = cesiumAny.ShaderProgram.fromCache({
        context,
        vertexShaderSource: SkyBoxVS,
        fragmentShaderSource: fs,
        attributeLocations: this._attributeLocations,
      });
      this._useHdr = useHdr;
    }

    if (!Cesium.defined(this._cubeMap)) {
      return undefined;
    }

    return command;
  }

  isDestroyed() {
    return false;
  }

  destroy() {
    const command = this._command;
    command.vertexArray = command.vertexArray && command.vertexArray.destroy();
    command.shaderProgram = command.shaderProgram && command.shaderProgram.destroy();
    this._cubeMap = this._cubeMap && this._cubeMap.destroy();
    return Cesium.destroyObject(this);
  }
}
