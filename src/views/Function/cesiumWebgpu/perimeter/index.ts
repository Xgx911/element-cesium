import * as Cesium from "cesium";

interface WallSegment {
    id: string | number; // 唯一标识，方便精准定位
    start: [number, number];
    end: [number, number];
    status: boolean;
}

export const positions: WallSegment[] = [

    {
        id: "wall_01",
        start: [103.49145795501438, 30.192258262063763],
        end: [103.49320934852386, 30.194002806477705],
        status: false  
    },
    {
        id: "wall_02",
        start: [103.49320934852386, 30.194002806477705],
        end: [103.49499158003924, 30.195766764808123],
        status: false  
    },
    {
        id: "wall_03",
        start: [103.49499158003924, 30.195766764808123],
        end: [103.49712519968146, 30.197769620000784],
        status: false  
    },
    {
        id: "wall_04",
        start: [103.49712519968146, 30.197769620000784],
        end: [103.49833443279319, 30.196859254685222],
        status: false  
    },
];

var wallPrimitiveMap = new Map<string | number, Cesium.Primitive>();

// 自定义着色器代码
const mySource = `
czm_material czm_getMaterial(czm_materialInput materialInput)
    {
        czm_material material = czm_getDefaultMaterial(materialInput);
        vec2 st = materialInput.st;
        
        // 动态计算纹理坐标
        vec4 colorImage = texture(image, vec2(fract(st.t * rep - speed * czm_frameNumber * 0.005), st.t * rep));
        
        // 【核心修改1】乘以 color.a 的同时，再乘以一个放大系数（比如 2.0 甚至 3.0），增强亮度
        material.alpha = colorImage.a * color.a * 1.5; 
        
        // 【核心修改2】将纹理颜色乘以一个发光强度系数（如 3.0），使其产生“自发光”的爆表视觉效果
        material.diffuse = colorImage.rgb * 2.0; 
        
        return material;
    }
`;

export const permeterWays = (map: Cesium.Viewer) => {
    removePerimeterWall(map);

    const baseHeight = 470;
    const wallHeight = 10;

    positions.forEach((item) => {
        const lonLatArray = [...item.start, ...item.end];
        const count = lonLatArray.length / 2;
        const imageUrl = item.status ? `${globelvar.projectUrl}/colors.png` : `${globelvar.projectUrl}/blue.png`;

        const wallInstance = new Cesium.GeometryInstance({
            geometry: new Cesium.WallGeometry({
                positions: Cesium.Cartesian3.fromDegreesArray(lonLatArray),
                maximumHeights: new Array(count).fill(baseHeight + wallHeight),
                minimumHeights: new Array(count).fill(baseHeight),
            }),
        });

        const wallAppearance = new Cesium.MaterialAppearance({
            material: new Cesium.Material({
                fabric: {
                    uniforms: {
                        color: new Cesium.Color.fromCssColorString("rgba(255, 255, 255, 1)"),
                        image: imageUrl,
                        speed: 3,
                        rep: 4,
                    },
                    source: mySource,
                },
            }),
            translucent: true,
            renderState: {
                blending: Cesium.BlendingState.ALPHA_BLEND,
                depthMask: false,
            }
        });

        const primitive = new Cesium.Primitive({
            geometryInstances: wallInstance,
            appearance: wallAppearance,
            releaseGeometryInstances: false,
        });

        map.scene.primitives.add(primitive);

        // 【核心改变】以 id 为键，将 primitive 存入 Map
        wallPrimitiveMap.set(item.id, primitive);
    });
};

/**
 * 【核心新增】局部更新某一条线段状态的函数
 * @param {string | number} id - 围墙的唯一标识
 * @param {boolean} newStatus - 新的状态（true 为红，false 为蓝）
 */
export const updateWallStatus = (id: string | number, newStatus: boolean) => {
    // 1. 同步修改原始数据源中的状态
    const targetData = positions.find(item => item.id === id);
    if (targetData) {
        targetData.status = newStatus;
    }

    // 2. 动态修改地图上对应 Primitive 的图片纹理
    const primitive = wallPrimitiveMap.get(id);
    if (primitive && !primitive.isDestroyed()) {
        const imageUrl = newStatus
            ? `${globelvar.projectUrl}/colors.png`
            : `${globelvar.projectUrl}/blue.png`;

        // 直接修改 uniforms 的值，Cesium 会在下一帧自动应用新纹理，不会有任何闪烁或卡顿
        primitive.appearance.material.uniforms.image = imageUrl;
    }
};

/**
 * 清除所有围墙
 */
export const removePerimeterWall = (map: Cesium.Viewer) => {
    if (map && wallPrimitiveMap.size > 0) {
        wallPrimitiveMap.forEach((primitive) => {
            if (primitive && !primitive.isDestroyed()) {
                map.scene.primitives.remove(primitive);
            }
        });
        wallPrimitiveMap.clear();
    }
};