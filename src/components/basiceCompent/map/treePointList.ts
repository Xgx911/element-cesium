
import * as Cesium from 'cesium';
export type TreeLngLatPoint = {
    id: string;
    lng: number;
    lat: number;
    height?: number;
};

export type ForestPatchPoint = {
    id: string;
    centerLng: number;
    centerLat: number;
    centerHeight?: number;
};

// ─── 配置常量 ────────────────────────────────────────────────────────────────

// 树模型地址
const TREE_GEOJSON_URL = `${globelvar.projectUrl}/LowPolyTrees.glb`;

const mockTreeData: TreeData[] = [
    {
        id: "11",
        centerLng: 103.49258718582088,
        centerLat: 30.19132872853492,
        centerHeight: 465,
        scale: 15 // 这一棵树放大 1.5 倍
    },
    {
        id: "12",
        centerLng: 103.49286129282504,
        centerLat: 30.191134680553105,
        centerHeight: 465,
        scale: 15 // 这一棵树缩小
    },
    {
        id: "13",
        centerLng: 103.49317494179284,
        centerLat: 30.190929310306938,
        centerHeight: 465,
        scale: 15 // 这一棵树缩小
    },
    {
        id: "14",
        centerLng: 103.49333447679392,
        centerLat: 30.190790447132212,
        centerHeight: 465,
        scale: 15 // 这一棵树缩小
    },
    {
        id: "15",
        centerLng: 103.4938244422672,
        centerLat: 30.19040727609121,
        centerHeight: 465,
        scale: 15 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49309054256877,
        centerLat: 30.195616385317912,
        centerHeight: 500,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49306075697244,
        centerLat: 30.195756896444436,
        centerHeight: 502,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49281177203567,
        centerLat: 30.19586289310996,
        centerHeight: 507,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49306348616261,
        centerLat: 30.19616871494866,
        centerHeight: 515,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49265436417336,
        centerLat: 30.19599462258549,
        centerHeight: 513,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49215042551351,
        centerLat: 30.196351912876167,
        centerHeight: 525,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.4922527738924,
        centerLat: 30.19665838086038,
        centerHeight: 530,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49403898237264,
        centerLat: 30.19630728253703,
        centerHeight: 497,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49363745663123,
        centerLat: 30.19584597036362,
        centerHeight: 500,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49392125340532,
        centerLat:
            30.195947676340012,
        centerHeight: 497,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49389085471431,
        centerLat:
            30.195477271392814,
        centerHeight: 487,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49436075312288,
        centerLat:
            30.19581120257459,
        centerHeight: 472,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49381079418143,
        centerLat:
            30.196538520192636,
        centerHeight: 507,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49375853825687,
        centerLat: 30.19670697174355,
        centerHeight: 510,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.4942709557777,
        centerLat: 30.1963512475646,
        centerHeight: 495,
        scale: 10 // 这一棵树缩小
    },
    {
        id: "16",
        centerLng: 103.49432622772122,
        centerLat: 30.19689236504585,
        centerHeight: 497,
        scale: 10 // 这一棵树缩小
    },


];

// 定义树木数据的类型接口
export interface TreeData {
    id: string;
    centerLng: number;
    centerLat: number;
    centerHeight: number;
    scale?: number; // 单独的缩放比例（可选）
}

export interface LoadBillboardTreesOptions {
    viewer: Cesium.Viewer;
    // imageUrl: string;       // 树木的透明底图片路径 (PNG)
    // treeList: TreeData[];   // 树木数据数组
    // baseScale?: number;     // 基础缩放大小，默认 1.0
    // flyTo?: boolean;        // 加载完是否自动飞过去
}


export const loadTreesNormal = async (viewer: Cesium.Viewer) => {

    // 为了不阻塞 UI，建议分帧加载或直接利用 Promise.all
    const promises = mockTreeData.map(async (tree) => {
        const position = Cesium.Cartesian3.fromDegrees(
            tree.centerLng,
            tree.centerLat,
            tree.centerHeight
        );

        // 计算带有随机旋转的矩阵
        const randomHeading = Math.random() * Cesium.Math.TWO_PI;
        const hpr = new Cesium.HeadingPitchRoll(0, 0, 0);
        const modelMatrix = Cesium.Transforms.headingPitchRollToFixedFrame(position, hpr);

        // Cesium 1.104+ 新架构加载模型的方式
        const model = await Cesium.Model.fromGltfAsync({
            url: TREE_GEOJSON_URL,
            modelMatrix: modelMatrix,
            scale: tree.scale || 1.0, // 支持缩放控制
            id: tree.centerLng
        });
        viewer.scene.primitives.add(model);
        return model;
    });

    // await Promise.all(promises);
}