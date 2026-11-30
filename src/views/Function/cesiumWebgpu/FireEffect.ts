import * as Cesium from 'cesium';

// ==========================================
// 1. 自定义水波纹材质属性的 TypeScript 实现
// ==========================================
interface CircleWaveOptions {
    color?: string;
    duration?: number;
    count?: number;
    gradient?: number;
}
let isWaveShaderRegistered = false;
export class CircleWaveMaterialProperty implements Cesium.Property {
    public readonly isConstant = false;
    public readonly definitionChanged = new Cesium.Event();

    private _color: Cesium.Property | undefined;
    private _duration: number;
    private _count: number;
    private _gradient: number;
    private _time: number;

    constructor(options: CircleWaveOptions = {}) {
        const colorVal = options.color ? Cesium.Color.fromCssColorString(options.color) : Cesium.Color.RED;
        this._color = new Cesium.ConstantProperty(colorVal);

        // 🌟 1. 用 JS 的 ?? (空值合并运算符) 代替 Cesium.defaultValue
        this._duration = options.duration ?? 1000;
        this._count = options.count ?? 2;

        if (this._count <= 0) this._count = 1;

        this._gradient = options.gradient ?? 0.1;
        if (this._gradient > 1) this._gradient = 1;
        this._time = new Date().getTime();

        initCircleWaveShader();
    }

    public getType(): string {
        return 'CircleWaveMaterial';
    }

    public getValue(time: Cesium.JulianDate, result?: any): any {
        // 🌟 2. 移除 Cesium.defined()，直接用普通的 if 判断判断对象是否存在
        if (result === undefined || result === null) {
            result = {};
        }

        result.color = Cesium.Property.getValueOrClonedDefault(this._color, time, Cesium.Color.WHITE, result.color);
        result.time = ((new Date().getTime() - this._time) % this._duration) / this._duration;
        result.count = this._count;
        result.gradient = 1 + 10 * (1 - this._gradient);
        return result;
    }

    public equals(other: any): boolean {
        return this === other || (
            other instanceof CircleWaveMaterialProperty &&
            Cesium.Property.equals(this._color, other._color) &&
            this._duration === other._duration &&
            this._count === other._count &&
            this._gradient === other._gradient
        );
    }
}


// 缓存与注入着色器逻辑
function initCircleWaveShader() {
    // 🌟 2. 移除原有的 Cesium.Material._materialCache.hasMaterial 校验
    // 直接使用我们自己定义的标志位来拦截重复注册
    if (isWaveShaderRegistered) return;

    const CircleWaveSource = `
        czm_material czm_getMaterial(czm_materialInput materialInput) {
            czm_material material = czm_getDefaultMaterial(materialInput);
            material.diffuse = 1.5 * color.rgb;
            vec2 st = materialInput.st;
            vec3 str = materialInput.str;
            float dis = distance(st, vec2(0.5, 0.5));
            float per = fract(time);
            if (abs(str.z) > 0.001) {
                discard;
            }
            if (dis > 0.5) {
                discard;
            } else {
                float perDis = 0.5 / count;
                float disNum;
                float bl = 0.0;
                for (int i = 0; i <= 9; i++) {
                    if (float(i) <= count) {
                        disNum = perDis * float(i) - dis + per / count;
                        if (disNum > 0.0) {
                            if (disNum < perDis) {
                                bl = 1.0 - disNum / perDis;
                            } else if(disNum - perDis < perDis) {
                                bl = 1.0 - abs(1.0 - disNum / perDis);
                            }
                            material.alpha = pow(bl, gradient);
                        }
                    }
                }
            }
            return material;
        }
    `;

    // 核心注册逻辑保持不变
    Cesium.Material._materialCache.addMaterial('CircleWaveMaterial', {
        fabric: {
            type: 'CircleWaveMaterial',
            uniforms: {
                color: new Cesium.Color(1, 0, 0, 1),
                time: 1,
                count: 1,
                gradient: 0.1,
            },
            source: CircleWaveSource,
        },
        translucent: () => true,
    });

    // 🌟 3. 注册成功后，将标志位置为 true
    isWaveShaderRegistered = true;
}


// ==========================================
// 2. 核心组合特效类：火粒子 + 水波纹
// ==========================================
export interface FireWithWaveOptions {
    lng: number;
    lat: number;
    height?: number;       // 特效基准高度（米）
    waveRadius?: number;   // 水波纹半径（米）
    fireImage?: string;    // 火焰贴图
}

export class FireWithWaveEffect {
    private viewer: Cesium.Viewer;
    private scene: Cesium.Scene;
    private entity: Cesium.Entity;
    private particleSystem: Cesium.ParticleSystem;
    private removeListener: Cesium.Event.RemoveCallback | null = null;

    // 数学复用变量
    private emitterModelMatrix = new Cesium.Matrix4();
    private translation = new Cesium.Cartesian3();
    private rotation = new Cesium.Quaternion();
    private hpr = new Cesium.HeadingPitchRoll();
    private trs = new Cesium.TranslationRotationScale();

    constructor(viewer: Cesium.Viewer, options: FireWithWaveOptions) {
        this.viewer = viewer;
        this.scene = viewer.scene;
        const baseHeight = options.height || 0;

        // 【优化整合】创建一个 Entity，同时绑定波纹椭圆和坐标锚点
        this.entity = this.viewer.entities.add({
            position: Cesium.Cartesian3.fromDegrees(options.lng, options.lat, baseHeight),
            ellipse: {
                semiMinorAxis: options.waveRadius || 100, // 波纹半径
                semiMajorAxis: options.waveRadius || 100,
                height: baseHeight + 0.2, // 略微浮空，防止和普通地形深度冲突导致闪烁
                // height 已经由外部按地形采样计算，这里不要再 CLAMP_TO_GROUND，否则视角移动时会重新贴地抖动。
                heightReference: Cesium.HeightReference.NONE,
                material: new CircleWaveMaterialProperty({
                    color: '#F00606',
                    duration: 3000,
                    gradient: 0,
                    count: 4,
                }),
            }
        });

        // 初始化火焰粒子
        // this.particleSystem = this.initParticleSystem(options.fireImage || `${globelvar.projectUrl}/fire.png`);

        // 帧刷新同步
        this.initListener();
    }

    private initParticleSystem(imagePath: string): Cesium.ParticleSystem {
        this.viewer.clock.shouldAnimate = true;
        this.viewer.scene.globe.depthTestAgainstTerrain = false;

        const particleSys = new Cesium.ParticleSystem({
            image: imagePath,
            startColor: new Cesium.Color(1, 1, 1, 1),
            endColor: new Cesium.Color(0.5, 0, 0, 0),
            startScale: 0.0,
            endScale: 10.0,
            minimumParticleLife: 1.0,
            maximumParticleLife: 6.0,
            minimumSpeed: 1.0,
            maximumSpeed: 4.0,
            imageSize: new Cesium.Cartesian2(5.0, 5.0), // 粒子大小
            emissionRate: 5.0,
            sizeInMeters: true,
            emitter: new Cesium.ConeEmitter(Cesium.Math.toRadians(45.0)),
            // 🌟 永久运行配置
            loop: true,
            lifetime: 30000.0,
        });

        return this.scene.primitives.add(particleSys);
    }

    private initListener() {
        this.removeListener = this.viewer.scene.preUpdate.addEventListener((_scene, time) => {
            if (!this.particleSystem || !this.entity) return;
            // 同步粒子发射器地理坐标位置
            this.particleSystem.modelMatrix = this.entity.computeModelMatrix(time, new Cesium.Matrix4());

            // 计算粒子发射器局部空间偏移
            this.hpr = Cesium.HeadingPitchRoll.fromDegrees(0.0, 0.0, 0.0, this.hpr);
            this.translation = Cesium.Cartesian3.fromElements(0.0, 0.0, 0.0, this.translation); // 移除了-4.0的强行跑偏，让火心正对波纹中心
            this.rotation = Cesium.Quaternion.fromHeadingPitchRoll(this.hpr, this.rotation);
            this.trs.translation = this.translation;
            this.trs.rotation = this.rotation;

            this.particleSystem.emitterModelMatrix = Cesium.Matrix4.fromTranslationRotationScale(this.trs, this.emitterModelMatrix);
        });
    }

    /**
     * 动态修改火粒子大小
     */
    public updateParticleSize(size: number) {
        if (this.particleSystem) {
            this.particleSystem.imageSize = new Cesium.Cartesian2(size, size);
        }
    }

    /**
     * 优雅销毁，绝不产生内存泄漏
     */
    public destroy() {
        console.log('销毁火粒子 + 水波纹特效',this.entity,this.particleSystem);
        if (this.removeListener) {
            this.removeListener();
            this.removeListener = null;
        }
        if (this.particleSystem) {
            this.scene.primitives.remove(this.particleSystem);
        }
        if (this.entity) {
            this.viewer.entities.remove(this.entity);
        }
    }
}
