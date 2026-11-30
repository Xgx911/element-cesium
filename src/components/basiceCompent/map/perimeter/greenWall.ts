import * as Cesium from "cesium";

import { queryZhouJieInfoList } from "@/components/basiceCompent/map/_compat/api";
import { createZhoujieLabel, removeZhoujieLabel, updateZhoujieLabelStatus, flyToZhoujie } from '../zhoujie/index'
interface PerimeterPoint {
    lat: number;
    long: number;
}

interface PerimeterRecord {
    id?: string | number;
    pointList?: PerimeterPoint[];
    pointCesiumList?: PerimeterPoint[];
    zone: string,
    zonename: string;

}

export interface PerimeterStatus {
    zonename: string;
    isAlarm: boolean;
    alarmIconUrl?: string;
    zone: string
}

const BASE_HEIGHT = 470;
const WALL_HEIGHT = 10;
const FENCE_IMAGE_URL = new URL('./fence.png', import.meta.url).href

let greenWallPrimitive: Cesium.PrimitiveCollection | null = null;
const perimeterMaterials = new Map<string, Cesium.Material>();
const perimeterStatuses = new Map<string, PerimeterStatus>();
let zhoujieList = [
    {
        zonename: "成都动车段防区1",
        pointList: [
            {
                lat: 30.6966724576390,
                long: 104.10852244541863
            },
            {
                lat: 30.6965896109800,
                long: 104.1088619863849
            },
            {
                lat: 30.69659167468415,
                long: 104.11006358126133
            },

        ]
    },
    {
        zonename: "成都动车段防区2",
        pointList: [
            {
                lat: 30.69659167468415,
                long: 104.11006358126133
            },
            {
                lat: 30.69659621221885,
                long: 104.1106790964571
            },
        ]
    },
    {
        zonename: "成都动车段防区3",
        pointList: [
            {
                lat: 30.69659621221885,
                long: 104.1106790964571
            },
            {
                lat:
                    30.696591532346008,
                long: 104.1117872803461
            },
        ]
    },
    {
        zonename: "成都动车段防区4",
        pointList: [
            {
                lat:
                    30.696591532346008,
                long: 104.1117872803461
            },
            {
                lat: 30.696566607877797,
                long: 104.11343169941549
            },
        ]
    },
    {
        zonename: "成都动车段防区5",
        pointList: [
            {
                lat: 30.696566607877797,
                long: 104.11363586856825
            },
            {
                lat: 30.69656246482823,
                long: 104.11504195599149
            },
        ]
    }, {
        zonename: "成都动车段防区6",
        pointList: [
            {
                lat: 30.69656246482823,
                long: 104.11504195599149
            },
            {
                lat: 30.696551104575862,
                long: 104.11633730167117
            },
        ]
    },
    {
        zonename: "成都动车段防区7",
        pointList: [
            {
                lat: 30.696551104575862,
                long: 104.11633730167117
            },
            {
                lat: 30.69653564848133,
                long: 104.11717222839324
            },
        ]
    },
    {
        zonename: "成都动车段防区8",
        pointList: [
            {
                lat: 30.69653564848133,
                long: 104.11717222839324
            },
            {
                lat: 30.69653520253559,
                long: 104.11794967594928
            },
        ]
    },

    {
        zonename: "成都动车段防区9",
        pointList: [
            {
                lat: 30.69653520253559,
                long: 104.11794967594928
            },
            {
                lat: 30.696504051195744,
                long: 104.11842555440532
            },
        ]
    },
    {
        zonename: "成都动车段防区10",
        pointList: [
            {
                lat: 30.696504051195744,
                long: 104.11842555440532
            },
            {
                lat: 30.696513505990856,
                long: 104.11971984000841
            },

        ]
    },
    {
        zonename: "成都动车段防区11",
        pointList: [
            {
                lat: 30.696513505990856,
                long: 104.11971984000841
            },

            {
                lat: 30.696594857912017,
                long: 104.12015913274325
            },
        ]
    },
    {
        zonename: "成都动车段防区12",
        pointList: [
            {
                lat: 30.696594857912017,
                long: 104.12015913274325
            },
            {
                lat: 30.696757946515115,
                long: 104.12052710618228
            },
            {
                lat: 30.696933448817914,
                long: 104.12078761802955
            },
            {
                lat: 30.697015280542646,
                long: 104.12110142956857
            },
        ]
    },
    {
        zonename: "成都动车段防区13",
        pointList: [
            {
                lat: 30.697015280542646,
                long: 104.12110142956857
            },
            {
                lat: 30.697009982761133,
                long: 104.12194987377637
            },
        ]
    },
    {
        zonename: "成都动车段防区14",
        pointList: [
            {
                lat: 30.697009982761133,
                long: 104.12194987377637
            },
            {
                lat: 30.697010595231847,
                long: 104.12250382703519
            },
            {
                lat:
                    30.69706374118685,
                long:
                    104.12265149982477
            },
            {
                lat: 30.69701001553905,
                long: 104.12310706345902
            },
        ]
    },
    {
        zonename: "成都动车段防区15",
        pointList: [
            {
                lat: 30.69701001553905,
                long: 104.12310706345902
            },
            {
                lat: 30.696982954207686,
                long: 104.12502737620548
            },
        ]
    },
    {
        zonename: "成都动车段防区16",
        pointList: [
            {
                lat: 30.696982954207686,
                long: 104.12502737620548
            },
            {
                lat: 30.696969956542722,
                long: 104.12624795235804
            },
        ]
    },
    {
        zonename: "成都动车段防区17",
        pointList: [
            {
                lat: 30.696969956542722,
                long: 104.12624795235804
            },
            {
                lat: 30.69697322628531,
                long: 104.12709568299525
            },
        ]
    },
    {
        zonename: "成都动车段防区18",
        pointList: [
            {
                lat: 30.69697322628531,
                long: 104.12709568299525
            },
            {
                lat: 30.69697504852451,
                long: 104.12856529220825
            },
        ]
    },
    {
        zonename: "成都动车段防区19",
        pointList: [
            {
                lat: 30.69697504852451,
                long: 104.12856529220825
            },
            {
                lat: 30.69698156494191,
                long: 104.1298168022183
            },
        ]
    },
    {
        zonename: "成都动车段防区20",
        pointList: [
            {
                lat: 30.69698156494191,
                long: 104.1298168022183
            },
            {
                lat: 30.696925948632528,
                long: 104.13056593330293
            },
        ]
    },
    {
        zonename: "成都动车段防区21",
        pointList: [
            {
                lat: 30.696925948632528,
                long: 104.13056593330293
            },
            {
                lat: 30.696971644731607,
                long: 104.13101768195756
            },
        ]
    },
    {
        zonename: "成都动车段防区22",
        pointList: [
            {
                lat: 30.696971644731607,
                long: 104.13101768195756
            },
            {
                lat: 30.69699811986303,
                long: 104.13148527638016
            },
        ]
    },
    {
        zonename: "成都动车段防区23",
        pointList: [
            {
                lat: 30.69699811986303,
                long: 104.13148527638016
            },
            {
                lat: 30.696969990656962,
                long: 104.13203566612852
            },
        ]
    },
    {
        zonename: "成都动车段防区24",
        pointList: [
            {
                lat: 30.696969990656962,
                long: 104.13203566612852
            },
            {
                lat: 30.696950287513128,
                long: 104.13306850789493
            },
        ]
    },
    {
        zonename: "成都动车段防区25",
        pointList: [
            {
                lat: 30.696950287513128,
                long: 104.13306850789493
            },
            {
                lat: 30.69695398374378,
                long: 104.13392430472913
            },
        ]
    },
    {
        zonename: "成都动车段防区26",
        pointList: [
            {
                lat: 30.69695398374378,
                long: 104.13392430472913
            },
            {
                lat: 30.696941201158515,
                long: 104.13423794207384
            },
            {
                lat: 30.696968536074992,
                long: 104.13462167867269
            },
            {
                lat: 30.697087555471834,
                long: 104.13504179816157
            },
        ]
    },

    {
        zonename: "成都动车段防区27",
        pointList: [
            {
                lat: 30.697087555471834,
                long: 104.13504179816157
            },
            {
                lat: 30.697437417069027,
                long: 104.13595396688837
            },
        ]
    },
    {
        zonename: "成都动车段防区28",
        pointList: [
            {
                lat: 30.697437417069027,
                long: 104.13595396688837
            },
            {
                lat: 30.69790159776612,
                long: 104.13729112458354
            },
        ]
    },
    {
        zonename: "成都动车段防区29",
        pointList: [
            {
                lat: 30.69790159776612,
                long: 104.13729112458354
            },
            {
                lat: 30.69800293307091,
                long: 104.13811098217313
            },
        ]
    },
    {
        zonename: "成都动车段防区30",
        pointList: [
            {
                lat: 30.69800293307091,
                long: 104.13811098217313
            },
            {
                lat: 30.698033412606163,
                long: 104.13958417416114
            },
        ]
    },
    {
        zonename: "成都动车段防区31",
        pointList: [
            {
                lat: 30.698033412606163,
                long: 104.13958417416114
            },
            {
                lat: 30.69801491201035,
                long: 104.14052837494343
            },
        ]
    },
    {
        zonename: "成都动车段防区32",
        pointList: [
            {
                lat: 30.69801491201035,
                long: 104.14052837494343
            },
            {
                lat: 30.6980206175419,
                long: 104.14113918530114
            },
        ]
    },
    {
        zonename: "成都动车段防区33",
        pointList: [
            {
                lat: 30.6980206175419,
                long: 104.14113918530114
            },
            {
                lat: 30.698001013817132,
                long: 104.1415878127536
            },
        ]
    },

]

// Mars3D 3.11.5 运行时注册的 LineFlow 材质 Shader。
const lineFlowSource = `
uniform float globalAlpha;
uniform bool axisY;
uniform bool mixt;

czm_material czm_getMaterial(czm_materialInput materialInput) {
    czm_material material = czm_getDefaultMaterial(materialInput);
    vec2 st = repeat * materialInput.st;

    float currTime = 0.0;
    if (speed != 0.0) {
        if (time < 0.0) {
            currTime = speed * czm_frameNumber / 1000.0;
        } else {
            currTime = time;
        }
    }

    float s = (axisY ? st.t : st.s) - currTime;
    float t = st.t;
    vec4 imageMars3D = texture(image, vec2(fract(s), t));

    if (color.a == 0.0 && imageMars3D.rgb == vec3(1.0)) {
        discard;
    }

    if (hasImage2) {
        vec4 imageBG = texture(image2, st);
        if (imageBG.a != 0.0) {
            if (color2.rgb == vec3(1.0)) {
                material.alpha = imageBG.a * globalAlpha;
                material.diffuse = imageBG.rgb;
            } else {
                material.alpha = imageBG.a * color2.a * globalAlpha;
                if (mixt) {
                    material.diffuse = max(
                        imageBG.rgb * color2.rgb * material.alpha * 3.0,
                        imageBG.rgb * color2.rgb
                    );
                } else {
                    material.diffuse = color2.rgb;
                }
            }
            return material;
        }
    }

    if (color.rgb == vec3(1.0)) {
        material.alpha = imageMars3D.a * globalAlpha;
        material.diffuse = imageMars3D.rgb;
    } else {
        material.alpha = imageMars3D.a * color.a * globalAlpha;
        if (mixt) {
            material.diffuse = max(
                imageMars3D.rgb * color.rgb * material.alpha * 3.0,
                imageMars3D.rgb * color.rgb
            );
        } else {
            material.diffuse = color.rgb;
        }
    }

    if (bgColor.a > 0.0 && material.alpha == 0.0) {
        material.alpha = bgColor.a * globalAlpha;
        material.diffuse = bgColor.rgb;
    }

    return material;
}
`;

const createLineFlowMaterial = (isAlarm: boolean) => new Cesium.Material({
    fabric: {
        uniforms: {
            image: FENCE_IMAGE_URL,
            color: Cesium.Color.fromCssColorString(isAlarm ? "#ff3131" : "#36ff5b").withAlpha(1),
            repeat: new Cesium.Cartesian2(1.0, 1.0),
            axisY: true,
            mixt: false,
            speed: 10.0,
            time: -1.0,
            hasImage2: false,
            image2: Cesium.Material.DefaultImageId,
            color2: Cesium.Color.WHITE,
            bgColor: Cesium.Color.TRANSPARENT,
            globalAlpha: 1.0,
        },
        source: lineFlowSource,
    },
});

export const addGreenPerimeterWall = async (map: Cesium.Viewer) => {
    const data = await queryZhouJieInfoList({ page: 1, size: 1000 });
    // console.log(data, '周界数据')
    const list = (data?.data?.list ?? []) as PerimeterRecord[];

    const pointListMap = new Map(
        zhoujieList.map(item => [item.zonename, item.pointList])
    )

    list.forEach(item => {
        // item.isAlarm = item.unid == 1 ? true : false
        const pointList = pointListMap.get(item.zonename)

        if (pointList !== undefined) {
            item.pointCesiumList = pointList
        } else {
            item.pointCesiumList = []
        }
    })

    // console.log('list最后数据', list)
    removeGreenPerimeterWall(map);

    await createZhoujieLabel(map, list, perimeterStatuses);

    const wallCollection = new Cesium.PrimitiveCollection();
    greenWallPrimitive = map.scene.primitives.add(wallCollection);

    list.forEach((item, index) => {
        const coordinates = (item.pointCesiumList ?? [])
            .filter((point) => Number.isFinite(point.long) && Number.isFinite(point.lat))
            .flatMap((point) => [point.long, point.lat]);
        const pointCount = coordinates.length / 2;

        if (pointCount < 2) {
            return;
        }

        const material = createLineFlowMaterial(item?.isAlarm);
        perimeterMaterials.set(item.unid, material);
        const geometryInstance = new Cesium.GeometryInstance({
            id: `green-perimeter-${index}`,
            geometry: new Cesium.WallGeometry({
                positions: Cesium.Cartesian3.fromDegreesArray(coordinates),
                maximumHeights: new Array(pointCount).fill(BASE_HEIGHT + WALL_HEIGHT),
                minimumHeights: new Array(pointCount).fill(BASE_HEIGHT),
                vertexFormat: Cesium.MaterialAppearance.MaterialSupport.TEXTURED.vertexFormat,
            }),
        });

        wallCollection.add(new Cesium.Primitive({
            geometryInstances: geometryInstance,
            appearance: new Cesium.MaterialAppearance({
                material,
                materialSupport: Cesium.MaterialAppearance.MaterialSupport.TEXTURED,
                flat: true,
                faceForward: true,
                translucent: true,
                closed: false,
                renderState: {
                    blending: Cesium.BlendingState.ALPHA_BLEND,
                    cull: { enabled: false },
                    depthTest: { enabled: true },
                    depthMask: false,
                },
            }),
            asynchronous: false,
            allowPicking: false,
            vertexCacheOptimize: true,
            compressVertices: true,
            releaseGeometryInstances: true,
        }));
    });
};

export const updateGreenPerimeterWallStatus = async (
    map: Cesium.Viewer,
    statuses: PerimeterStatus[],
) => {
    statuses.forEach((status) => {
        perimeterStatuses.set(status.unid, status);
        const material = perimeterMaterials.get(status.unid);
        if (material) {
            material.uniforms.color = Cesium.Color
                .fromCssColorString(status.isAlarm ? "#ff3131" : "#36ff5b")
                .withAlpha(0.8);
        }
    });

    await updateZhoujieLabelStatus(map, statuses);
};

export const removeGreenPerimeterWall = (map: Cesium.Viewer) => {
    removeZhoujieLabel(map);

    if (!greenWallPrimitive) {
        return;
    }

    if (!greenWallPrimitive.isDestroyed()) {
        map.scene.primitives.remove(greenWallPrimitive);
    }

    greenWallPrimitive = null;
    perimeterMaterials.clear();
};
export { flyToZhoujie }