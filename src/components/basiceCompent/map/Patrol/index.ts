import * as Cesium from "cesium";
import { queryPatrolPoint, patrolPointDetail } from './patrolList'
import useTableCounter from "@/components/basiceCompent/map/_compat/store-table";
import dayjs from "dayjs";
const tableApi = useTableCounter();
type EmergencyMarkerType = "fire-station" | "government";

type PixelOffset = [number, number];

export type EmergencyMarker = {
    id: string;
    type: EmergencyMarkerType;
    name: string;
    pointUnid: string,

    // 弹窗信息
    address?: string;
    resourceType?: string;
    contact?: string;
    distance?: string;
    estimatedTime?: string;
    rescueStatus?: string;

    // 弹窗左侧图片，没有配置时使用 url
    popupImageUrl?: string;

    lng: number;
    lat: number;
    groundHeight?: number;
    markerHeight?: number;
    heightOffset?: number;
    billboardPixelOffset?: PixelOffset;
    labelPixelOffset?: PixelOffset;
    sourceNote: string;
    url: string;
    lineFlag?: boolean;
    startlng?: number;
    startlat?: number;
    patrolData?: any
};
type PatrolPoint = {
    nameFirst?: string;
    pointUnid?: string;
    pointName?: string;
    taskUnid?: string;
    pointStartTime?: string;
    startTime?: string;
    taskName?: string;
    endTime?: string;
};


type PatrolCategory = {
    pointList: PatrolPoint[];
    status: number;
    [key: string]: any;
};
type PatrolData = {
    abnormal: PatrolCategory;
    overdue: PatrolCategory;
    forChecking: PatrolCategory;
    hasInspection: PatrolCategory;
    imgPath?: string | null;
};
let patrolPointList: any = []
const EMERGENCY_MARKER_PREFIX = "emergency-map-marker-";
const EMERGENCY_MARKER_POPUP_ID = "emergency-map-marker-popup";
const GOV_BLUE = "#2f80ed";
const MARKER_DARK = "#1f2933";
const DEFAULT_MARKER_HEIGHT_OFFSET = 72;
const MARKER_SCALE_BY_DISTANCE = new Cesium.NearFarScalar(800, 1, 120000, 0.45);
const FIRE_STATION_SIGN_FONT_SIZE = 25;
const FIRE_STATION_SIGN_TEXT_AREA_LEFT = 126;
const FIRE_STATION_SIGN_TEXT_AREA_RIGHT_INSET = 14;
const FIRE_STATION_SIGN_BLACK_TOP = 14;
const FIRE_STATION_SIGN_BLACK_HEIGHT = 62;
const FIRE_STATION_SIGN_TEXT_CENTER_Y =
    FIRE_STATION_SIGN_BLACK_TOP + FIRE_STATION_SIGN_BLACK_HEIGHT / 2;
const FIRE_STATION_SIGN_BLACK_COLOR = "#00131a";
const FIRE_STATION_SIGN_SCALE = 1
const FIRE_STATION_SIGN_IMAGE_URL = `${globelvar.projectUrl}/tezhong.png`;
import patrolImg from '@/assets/pujiang/patrol.png'

let fireStationSignImagePromise: Promise<HTMLImageElement> | null = null;
let emergencyMarkerRenderToken = 0;



let emergencyPopupDom: HTMLDivElement | null = null;
let emergencyPopupPostRender: (() => void) | null = null;
// 弹窗创建过程里有图片 await，期间可能又点了别的点位；
// 用 token 保证只有最后一次点击能落地，避免 DOM 和 postRender 监听残留。
let emergencyPopupRenderToken = 0;

const markerSignImagePromises = new Map<string, Promise<HTMLImageElement>>();
const loadFireStationSignImage = (url: string) => {
    const cached = markerSignImagePromises.get(url);
    if (cached) return cached;

    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error(`Failed to load image: ${url}`));
        image.src = url;
    });

    promise.catch(() => markerSignImagePromises.delete(url));
    markerSignImagePromises.set(url, promise);
    return promise;
};

const createFireStationSign = (marker: EmergencyMarker, signImage: HTMLImageElement) => {
    const imageWidth = signImage.naturalWidth || signImage.width;
    const imageHeight = signImage.naturalHeight || signImage.height;
    const canvas = document.createElement("canvas");

    // 保持底图原始尺寸，避免扩展画布后越过标签右侧边框。
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    // console.log('巡检标签大小',imageWidth,imageHeight)
    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;

    // 文字真实可用区域：避开底图内部图标和分隔线，并给右侧装饰边框留空间。
    //   const textAreaLeft = Math.min(FIRE_STATION_SIGN_TEXT_AREA_LEFT, imageWidth);
    //   const textAreaRight = Math.max(
    //     textAreaLeft + 1,
    //     imageWidth - FIRE_STATION_SIGN_TEXT_AREA_RIGHT_INSET,
    //   );
    //   const maxTextWidth = textAreaRight - textAreaLeft;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(signImage, 0, 0);



    return canvas;
};
const getGovernmentMarkerColor = () => {
    return Cesium.Color.fromCssColorString(GOV_BLUE);
};

const createEmergencyMarkerEntityId = (marker: EmergencyMarker, part: string) => {
    return `${EMERGENCY_MARKER_PREFIX}${marker.pointUnid}`;
};

const hasAbsoluteHeight = (marker: EmergencyMarker) => {
    return typeof marker.groundHeight === "number" && typeof marker.markerHeight === "number";
};

// const createGroundPosition = (marker: EmergencyMarker) => {
//     return Cesium.Cartesian3.fromDegrees(
//         marker.lng || marker.long,
//         marker.lat,
//         hasAbsoluteHeight(marker) ? marker.groundHeight ?? 0 : 0,
//     );
// };

const createMarkerPosition = (marker: EmergencyMarker) => {
    return Cesium.Cartesian3.fromDegrees(
        marker.lng || marker.long,
        marker.lat,
        hasAbsoluteHeight(marker) ? marker.markerHeight ?? 0 : marker.heightOffset ?? DEFAULT_MARKER_HEIGHT_OFFSET,
    );
};


/**
 * 飞行到巡检点位，并打开巡检信息弹窗
 */
/**
 * 根据巡检点位 ID 飞行，并打开巡检信息弹窗
 */
export const flyToPatrolPoint = (
    viewer: Cesium.Viewer,
    marker: EmergencyMarker
) => {
    if (!viewer || viewer.isDestroyed()) return
    const entityId = "emergency-map-marker-" + marker.patrolPointUnid
    // 2. 查询已创建的巡检图标
    const entity = viewer.entities.getById(entityId)
    if (!entity?.billboard || !entity.position) {
        console.warn("未找到巡检图标或点位位置：", {
            entityId,
            marker: marker.patrolPointUnid
        })
        return
    }

    // 3. 获取图标实际位置
    const target = entity.position.getValue(
        viewer.clock.currentTime
    )

    if (!target) {
        console.warn("巡检点位位置为空：", entityId)
        return
    }

    // 4. 相机参数：保持与周界飞行一致
    const heading = Cesium.Math.toRadians(0)
    const pitch = Cesium.Math.toRadians(-50)
    const range = 500

    const horizontal = range * Math.cos(Math.abs(pitch))
    const vertical = range * Math.sin(Math.abs(pitch))

    const localOffset = new Cesium.Cartesian3(
        -horizontal * Math.sin(heading),
        -horizontal * Math.cos(heading),
        vertical
    )

    // 5. 计算相机位置
    const enu = Cesium.Transforms.eastNorthUpToFixedFrame(target)

    const destination = Cesium.Matrix4.multiplyByPoint(
        enu,
        localOffset,
        new Cesium.Cartesian3()
    )

    // 6. 飞行完成后打开弹窗
    viewer.camera.flyTo({
        destination,
        orientation: {
            heading,
            pitch,
            roll: 0
        },
        duration: 1.5,
        easingFunction: Cesium.EasingFunction.QUADRATIC_IN_OUT,

        complete: async () => {
            if (viewer.isDestroyed()) return
            let data = patrolPointList.filter(e => e.pointUnid == marker.patrolPointUnid)[0]

            const rs = await patrolPointDetail({
                datimeFrom: tableApi.$state.patrolTime?.datimeFrom || dayjs().format("YYYY-MM-DD") + ' 00:00:00',
                datimeTo: tableApi.$state.patrolTime?.datimeTo || dayjs().format("YYYY-MM-DD") + ' 23:59:59',
                unid: data.pointUnid,
                idType: 1
            })
            // console.log('rs返回详情',rs)
            data.patrolData = rs.data[0]

            void showEmergencyMarkerPopup(viewer, data)
        }
    })
}

const createPixelOffset = (offset: PixelOffset | undefined, fallback: PixelOffset) => {
    const [x, y] = offset ?? fallback;

    return new Cesium.Cartesian2(x, y);
};

let emergencyPopupEntity: Cesium.Entity | null = null;
let emergencyClickHandler: Cesium.ScreenSpaceEventHandler | null = null;


const createEmergencyPopupCanvas = (
    marker: EmergencyMarker,
    popupImage?: HTMLImageElement,
    popupBackgroundImage?: HTMLImageElement,
    selectedCategory: keyof PatrolData = "forChecking",
) => {
    // =========================
    // 整体尺寸
    // =========================
    // 与 Billboard 展示尺寸保持一致，避免 Canvas 被拉伸导致内容过大。
    const width = 620;
    const height = 421;
    const pointerHeight = 0;

    const borderColor = "#28bde8";
    const backgroundColor = "rgba(7, 52, 76, 0.96)";
    const titleColor = "#ffffff";
    const textColor = "#d8f3ff";
    const cyanColor = "#16c7ed";

    const pixelRatio = Math.min(window.devicePixelRatio, 1);

    const canvas = document.createElement("canvas");

    canvas.width = width * pixelRatio;
    canvas.height = (height + pointerHeight) * pixelRatio;

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height + pointerHeight}px`;

    const ctx = canvas.getContext("2d");

    if (!ctx) {
        return canvas;
    }

    ctx.scale(pixelRatio, pixelRatio);

    // =========================
    // 弹窗背景图
    // =========================

    if (popupBackgroundImage) {
        ctx.drawImage(
            popupBackgroundImage,
            0,
            0,
            width,
            height,
        );
    }

    // =========================
    // 左上角蓝色装饰线
    // =========================

    // ctx.beginPath();

    // ctx.moveTo(10, 60);
    // ctx.lineTo(120, 60);
    // ctx.lineTo(105, 72);
    // ctx.lineTo(0, 72);

    // ctx.closePath();

    // ctx.fillStyle = "#12a8d5";
    // ctx.fill();

    // =========================
    // 标题
    // =========================

    ctx.fillStyle = titleColor;

    ctx.font = "bold 25px Microsoft YaHei";

    ctx.textBaseline = "middle";

    ctx.fillText(
        marker.name2 || marker.name,
        34,
        32,
    );

    // =========================
    // 右上角关闭
    // =========================

    ctx.strokeStyle = "#9ec5d5";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";

    ctx.beginPath();

    ctx.moveTo(width - 82, 21);
    ctx.lineTo(width - 65, 38);

    ctx.moveTo(width - 65, 21);
    ctx.lineTo(width - 82, 38);

    ctx.stroke();

    ctx.fillStyle = "#b9d6df";
    ctx.font = "20px Microsoft YaHei";

    ctx.fillText(
        "关闭",
        width - 53,
        30,
    );


    // =========================
    // 统计数据：待巡检、正常、异常、逾期
    // =========================

    // 清除文字阴影，避免影响统计文字
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;

    const patrolData = marker.patrolData;

    const statistics = [
        {
            key: "forChecking",
            value: patrolData?.forChecking?.["待巡检"] ?? 0,
            label: "待巡检",
            color: "#FFD52E",
        },
        {
            key: "hasInspection",
            value: patrolData?.hasInspection?.["已巡检"] ?? 0,
            label: "正常",
            color: "#00E6D5",
        },
        {
            key: "abnormal",
            value: patrolData?.abnormal?.["异常"] ?? 0,
            label: "异常",
            color: "#FF4654",
        },
        {
            key: "overdue",
            value: patrolData?.overdue?.["逾期"] ?? 0,
            label: "逾期",
            color: "#F2A5D0",
        },
    ];

    const columnWidth = (width - 40) / 4;
    const startX = 20;
    const valueY = 110;
    const labelY = 150;

    statistics.forEach((item, index) => {
        const centerX =
            startX + columnWidth * index + columnWidth / 2;

        // 统计数字
        // ctx.fillStyle = item.color;
        // ctx.font = "bold 28px Microsoft YaHei";


        // 统计数字
        ctx.fillStyle = item.color;
        ctx.font = "bold 28px Microsoft YaHei";

        if (item.key === selectedCategory) {
            // ctx.shadowColor = item.color;
            // ctx.shadowBlur = 8;
        } else {
            ctx.shadowColor = "transparent";
            ctx.shadowBlur = 0;
        }
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        ctx.fillText(
            item.value,
            centerX,
            valueY,
        );

        // 统计名称
        ctx.fillStyle = textColor;
        ctx.font = "20px Microsoft YaHei";

        ctx.fillText(
            item.label,
            centerX,
            labelY,
        );
    });

    // =========================
    // 底部巡检信息
    // =========================

    const selectedData = marker.patrolData?.[selectedCategory];

    const pointList = selectedData?.pointList ?? [];

    // 底部列表标题
    // ctx.textAlign = "left";
    // ctx.textBaseline = "middle";
    // ctx.font = "15px Microsoft YaHei";
    // ctx.fillStyle = "#B9D7E8";

    // ctx.fillText(
    //     `巡检记录（${pointList.length}）`,
    //     18,
    //     181,
    // );

    const information = [
        {
            title: "开始时间",
            x: 40,
            width: 200,
        },
        {
            title: "结束时间",
            x: 270,
            width: 200,
        },
        {
            title: "结果",
            x: 500,
            width: 100,
        },
    ];

    information.forEach((item, index) => {
        // 字段标题
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#B9D7E8";
        ctx.font = "22px Microsoft YaHei";

        ctx.fillText(
            item.title,
            item.x,
            195,
        );
    })

    // 列表区域：每条记录显示巡检点名称、开始时间、结束时间
    const rowHeight = 36;
    const startY = 240;
    const maxRows = Math.floor((height - startY - 12) / rowHeight);

    if (pointList.length === 0) {
        // ctx.fillStyle = "#B9D7E8";
        // ctx.font = "15px Microsoft YaHei";
        // ctx.fillText("暂无巡检记录", 18, startY);
    } else {
        pointList.slice(0, maxRows).forEach((point, index) => {
            const y = startY + index * rowHeight;

            // 开始时间
            ctx.fillStyle = "#D8F3FF";
            ctx.font = "22px Microsoft YaHei";

            ctx.fillText(
                point.startTime || "--",
                40,
                y,
                200,
            );

            // 结束时间
            ctx.fillStyle = "#D8F3FF";
            ctx.font = "22px Microsoft YaHei";

            ctx.fillText(
                point.endTime || "--",
                270,
                y,
                200,
            );
            let colorName = {
                '逾期': '#F2A5D0',
                '已逾期': '#F2A5D0',
                '待巡检': '#FFD52E',
                '已巡检': '#00E6D5',
                '正常': '#00E6D5',
                '异常': '#FF4654',
            }
            ctx.fillStyle = colorName[point.name] || "#17C9F7";
            ctx.font = "22px Microsoft YaHei";
            // 


            ctx.fillText(
                point.name ? point.name : "正常",
                500,
                y,
                100,
            );

        });
    }

    // 恢复 Canvas 状态
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    // 恢复
    ctx.textAlign = "left";


    return canvas;
};

// const removeEmergencyPopup = (viewer: Cesium.Viewer) => {
//   if (emergencyPopupEntity && !viewer.isDestroyed()) {
//     viewer.entities.remove(emergencyPopupEntity);
//   }
//   emergencyPopupEntity = null;
// };
const removeEmergencyPopup = (viewer: Cesium.Viewer) => {
    // 同时取消还在 await 中的弹窗创建流程。
    emergencyPopupRenderToken++;

    if (emergencyPopupPostRender) {
        viewer.scene.postRender.removeEventListener(
            emergencyPopupPostRender,
        );

        emergencyPopupPostRender = null;
    }

    if (emergencyPopupDom) {
        emergencyPopupDom.remove();
        emergencyPopupDom = null;
    }

    emergencyPopupEntity = null;

    if (!viewer.isDestroyed()) {
        viewer.scene.requestRender();
    }
};

const resolvePickedEmergencyEntity = (
    viewer: Cesium.Viewer,
    pickedObject: any,
): Cesium.Entity | undefined => {
    const candidateIds = [pickedObject?.id, pickedObject?.primitive?.id];
    for (const candidateId of candidateIds) {
        if (typeof candidateId === "string") {
            const entity = viewer.entities.getById(candidateId);
            if (entity) return entity;
        }

        if (candidateId && typeof candidateId === "object") {
            if (typeof candidateId.id === "string") {
                const entity = viewer.entities.getById(candidateId.id);
                if (entity) return entity;
            }
            if (candidateId.primitive && candidateId.primitive.id) {
                return resolvePickedEmergencyEntity(viewer, candidateId.primitive);
            }
        }
    }

    return undefined;
};

const pickEmergencyEntity = (
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2,
): Cesium.Entity | undefined => {
    const directPicked = resolvePickedEmergencyEntity(viewer, viewer.scene.pick(position));
    if (directPicked) {
        return directPicked;
    }

    const pickedList = viewer.scene.drillPick(position, 10);
    for (const picked of pickedList) {
        const entity = resolvePickedEmergencyEntity(viewer, picked);
        if (entity) return entity;
    }

    return undefined;
};

const createEmergencyPopupDom = (
    viewer: Cesium.Viewer,
    marker: EmergencyMarker,
    popupCanvas: HTMLCanvasElement,
) => {
    const container = viewer.container;

    const popup = document.createElement("div");

    popup.id = EMERGENCY_MARKER_POPUP_ID;

    popup.style.position = "absolute";
    popup.style.zIndex = "999999";
    popup.style.pointerEvents = "auto";

    popup.style.width = "620px";
    popup.style.height = "421px";
    popup.style.scale = "0.574";
    // 非常重要：完全不透明
    // popup.style.background = "#07344c";

    popup.style.transform = "translate(-88%, -130%) ";

    popup.appendChild(popupCanvas);

    container.appendChild(popup);

    emergencyPopupDom = popup;

    return popup;
};

const bindEmergencyPopupPosition = (
    viewer: Cesium.Viewer,
    marker: EmergencyMarker,
) => {
    const position = createMarkerPosition(marker);

    const updatePosition = () => {
        if (!emergencyPopupDom || viewer.isDestroyed()) {
            return;
        }

        const windowPosition =
            Cesium.SceneTransforms.worldToWindowCoordinates(
                viewer.scene,
                position,
            );

        if (!windowPosition) {
            emergencyPopupDom.style.display = "none";
            return;
        }

        emergencyPopupDom.style.display = "block";

        emergencyPopupDom.style.left =
            `${windowPosition.x}px`;

        emergencyPopupDom.style.top =
            `${windowPosition.y - 45}px`;
    };

    viewer.scene.postRender.addEventListener(updatePosition);

    emergencyPopupPostRender = updatePosition;

    updatePosition();
};
const showEmergencyMarkerPopup = async (
    viewer: Cesium.Viewer,
    marker: EmergencyMarker,
) => {
    if (!viewer || viewer.isDestroyed()) return;

    try {
        // 先关闭旧弹窗
        removeEmergencyPopup(viewer);
    } catch (error) {

    }

    // 关闭旧弹窗时会自增 token，这里取当前值作为本次创建的身份。
    const renderToken = emergencyPopupRenderToken;


    // =========================
    // 加载弹窗图片
    // =========================

    let popupImage: HTMLImageElement | undefined;
    let popupBackgroundImage: HTMLImageElement | undefined;

    // const imageUrl =
    //     marker.popupImageUrl ||
    //     marker.url;

    // if (imageUrl) {
    //     try {
    //         popupImage = await loadFireStationSignImage(imageUrl);
    //     } catch (error) {
    //         console.warn(
    //             "弹窗图片加载失败：",
    //             imageUrl,
    //             error,
    //         );
    //     }
    // }

    // =========================
    // 加载弹窗底图
    // =========================

    const popupBackgroundUrl =
        `${globelvar.projectUrl}/sitePopul.png`;

    try {
        popupBackgroundImage =
            await loadFireStationSignImage(
                popupBackgroundUrl,
            );
    } catch (error) {
        console.warn(
            "弹窗背景图加载失败:",
            popupBackgroundUrl,
            error,
        );
    }


    // 图片加载期间可能已经切到别的点位或关闭了弹窗，过期就直接放弃本次创建。
    if (renderToken !== emergencyPopupRenderToken || viewer.isDestroyed()) return;

    // =========================
    // 创建弹窗
    // =========================

    // const popupCanvas = createEmergencyPopupCanvas(
    //     marker,
    //     popupImage,
    //     popupBackgroundImage,
    // );


    // // 点击 Canvas 关闭
    // popupCanvas.style.pointerEvents = "auto";
    // popupCanvas.style.cursor = "pointer";

    // popupCanvas.addEventListener("click", (event) => {
    //     const rect = popupCanvas.getBoundingClientRect();

    //     const x = (event.clientX - rect.left) / 0.5;
    //     const y = event.clientY - rect.top;

    //     if (
    //         x >= 520 &&
    //         x <= 620 &&
    //         y >= 0 &&
    //         y <= 60
    //     ) {
    //         removeEmergencyPopup(viewer);
    //     }
    // });

    // const popup = createEmergencyPopupDom(
    //     viewer,
    //     marker,
    //     popupCanvas,
    // );



    let selectedCategory: keyof PatrolData = "forChecking";

    let popupCanvas = createEmergencyPopupCanvas(
        marker,
        popupImage,
        popupBackgroundImage,
        selectedCategory,
    );

    const popup = createEmergencyPopupDom(
        viewer,
        marker,
        popupCanvas,
    );

    const bindCanvasClick = (canvas: HTMLCanvasElement) => {
        canvas.style.pointerEvents = "auto";
        canvas.style.cursor = "pointer";

        canvas.addEventListener("click", (event) => {
            if (viewer.isDestroyed()) return;

            const rect = canvas.getBoundingClientRect();

            const x = (event.clientX - rect.left) *
                (canvas.width / rect.width);

            const y = (event.clientY - rect.top) *
                (canvas.height / rect.height);

            // 右上角关闭按钮
            if (
                x >= canvas.width - 100 &&
                y <= 60
            ) {
                removeEmergencyPopup(viewer);
                return;
            }

            // 统计数字和名称区域
            if (y < 75 || y > 170) return;

            const columnWidth = 145;
            const startX = 20;

            const index = Math.floor((x - startX) / columnWidth);

            const categories: (keyof PatrolData)[] = [
                "forChecking",
                "hasInspection",
                "abnormal",
                "overdue",
            ];

            if (index < 0 || index >= categories.length) return;

            selectedCategory = categories[index];

            // 用新 Canvas 替换旧 Canvas，重新绘制底部列表
            const newCanvas = createEmergencyPopupCanvas(
                marker,
                popupImage,
                popupBackgroundImage,
                selectedCategory,
            );

            newCanvas.style.pointerEvents = "auto";
            newCanvas.style.cursor = "pointer";

            canvas.replaceWith(newCanvas);

            // 新 Canvas 也要继续支持点击
            bindCanvasClick(newCanvas);

            viewer.scene.requestRender();
        });
    };

    bindCanvasClick(popupCanvas);



    bindEmergencyPopupPosition(
        viewer,
        marker,
    );

    viewer.scene.requestRender();
};

const setupEmergencyMarkerClick = (viewer: Cesium.Viewer, list: any) => {
    if (emergencyClickHandler && !emergencyClickHandler.isDestroyed()) {
        emergencyClickHandler.destroy();
    }

    emergencyClickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    emergencyClickHandler.setInputAction(
        async (event: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {

            if (viewer.isDestroyed()) return;

            const canvas = viewer.scene.canvas;

            const rawPosition = event.position;

            const pickPosition = getCesiumPickPosition(
                viewer,
                rawPosition,
            );

            const entity = pickEmergencyEntity(viewer, pickPosition);

            if (!entity) {
                removeEmergencyPopup(viewer);
                viewer.scene.requestRender();
                return;
            }
            console.log('巡检点位', entity)
            const entityId = entity.id;
            if (typeof entityId !== "string" || !entityId.startsWith(EMERGENCY_MARKER_PREFIX)) {
                return;
            }

            const marker = list.find(
                (item) => entityId === createEmergencyMarkerEntityId(item, "billboard"),
            );
            if (!marker) {
                return;
            }
            const rs = await patrolPointDetail({
                datimeFrom: tableApi.$state.patrolTime?.datimeFrom || dayjs().format("YYYY-MM-DD") + ' 00:00:00',
                datimeTo: tableApi.$state.patrolTime?.datimeTo || dayjs().format("YYYY-MM-DD") + ' 23:59:59',
                unid: marker.pointUnid,
                idType: 1
            })
            // console.log('rs返回详情',rs)
            marker.patrolData = rs.data[0]

            console.log('点击是什么', marker)
            void showEmergencyMarkerPopup(viewer, marker);
        },
        Cesium.ScreenSpaceEventType.LEFT_CLICK,
    );
};
//位置缩放转化 
const getCesiumPickPosition = (
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2,
) => {

    const canvas = viewer.scene.canvas;
    const rect = canvas.getBoundingClientRect();

    // scene.pick 接收 CSS 像素，使用 clientWidth 才能兼容设备像素比和页面缩放。
    const scaleX = canvas.clientWidth / rect.width;
    const scaleY = canvas.clientHeight / rect.height;

    return new Cesium.Cartesian2(
        position.x * scaleX,
        position.y * scaleY,
    );
};

const destroyEmergencyMarkerClick = () => {
    if (emergencyClickHandler && !emergencyClickHandler.isDestroyed()) {
        emergencyClickHandler.destroy();
    }
    emergencyClickHandler = null;
};

const removeExistingEmergencyMarkers = (viewer: Cesium.Viewer) => {
    const removeIds = viewer.entities.values
        .map((entity) => entity.id)
        .filter((id): id is string => (
            typeof id === "string" && id.startsWith(EMERGENCY_MARKER_PREFIX)
        ));

    for (const id of removeIds) {
        viewer.entities.removeById(id);
    }
};

export const addPatrolMarkers = async (viewer: Cesium.Viewer, list: any) => {
    patrolPointList = list

    if (!viewer || viewer.isDestroyed()) return;

    const renderToken = ++emergencyMarkerRenderToken;
    removeExistingEmergencyMarkers(viewer);
    if (renderToken !== emergencyMarkerRenderToken || viewer.isDestroyed()) return;

    for (const marker of list) {
        const useAbsoluteHeight = hasAbsoluteHeight(marker);
        // const groundPosition = createGroundPosition(marker);
        const markerPosition = createMarkerPosition(marker);

        let fireStationSignImage: HTMLImageElement;

        try {
            fireStationSignImage = await loadFireStationSignImage(marker.url);
            if (renderToken !== emergencyMarkerRenderToken || viewer.isDestroyed()) return;
        } catch (error) {
            console.error(error);
            return;
        }

        viewer.entities.add({
            id: createEmergencyMarkerEntityId(marker, "billboard"),
            name: marker.name,
            position: markerPosition,
            properties: {
                address: marker.address ?? "",
                sourceNote: marker.sourceNote,
                type: marker.type,
            },
            billboard: {
                image: createFireStationSign(marker, fireStationSignImage),
                scale: FIRE_STATION_SIGN_SCALE,
                // 默认不偏移，让图标底座正对 markerPosition。
                pixelOffset: createPixelOffset(marker.billboardPixelOffset, [0, 0]),
                // 以图片底部（立柱底座）作为锚点：
                // patrol.png 是 40x75 的立柱图标，用 CENTER 的话坐标点落在图片中心，
                // 缩放时图片围绕中心放大缩小，底座会跟着上下滑动，看起来就是“随缩放位移”。
                // 改成 BOTTOM 后底座始终钉在坐标点上，和周边点位一致。
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                // 以图片水平中心作为锚点。
                horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                // 控制贴地高度，不影响标签内部文字位置。
                heightReference: useAbsoluteHeight ? Cesium.HeightReference.NONE : Cesium.HeightReference.RELATIVE_TO_GROUND,
                // 按距离均匀缩放，不影响文字居中。
                scaleByDistance: MARKER_SCALE_BY_DISTANCE,
                // 关闭深度遮挡，保证标签可见；不影响文字居中。
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
        });


    }

    setupEmergencyMarkerClick(viewer, list);
    viewer.scene.requestRender();
};



export const clearPatrolMarkers = (viewer: Cesium.Viewer) => {
    if (!viewer || viewer.isDestroyed()) return;

    emergencyMarkerRenderToken += 1;
    removeExistingEmergencyMarkers(viewer);
    removeEmergencyPopup(viewer);
    destroyEmergencyMarkerClick();
    viewer.scene.requestRender();
};

export { queryPatrolPoint }