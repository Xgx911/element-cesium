import * as Cesium from "cesium";
import { emitCesiumClick } from '@/components/basiceCompent/map/clickDispatcher'
import { registerHoverPredicate } from '@/components/basiceCompent/map/hoverCursor'

export interface ZhoujieStatus {
    zone: string;
    isAlarm: boolean;
    alarmIconUrl?: string;
}

interface ZhoujieItem {
    zone: string;
    unid: string;
    pointCesiumList?: Array<{ long: number; lat: number }>;
}

let labelDoubleClickHandler: Cesium.ScreenSpaceEventHandler | null = null;
let billboardCollection: Cesium.BillboardCollection | null = null;
let zonePopupCollection: Cesium.BillboardCollection | null = null;
let zonePopupBillboard: Cesium.Billboard | null = null;
let zonePopupZonename: string | null = null;
const zoneBillboards = new Map<string, Cesium.Billboard>();
const zoneStatuses = new Map<string, ZhoujieStatus>();
const zoneStatusVersions = new Map<string, number>();
let labelVersion = 0;
let zhoujiePointList: any = []
const NORMAL_ICON_URL = `${globelvar.projectUrl}/img/c-nomarl/c-zhoujie.svg`;
const ALARM_ICON_URL = `${globelvar.projectUrl}/img/c-nomarl/a-zhoujie.svg`;
const ZHOUJIE_POPUP_PICK_TYPE = 'zhoujie-popup';

let zoneLabelCollection: Cesium.LabelCollection | null = null;
const zoneLabels = new Map<string, Cesium.Label>();

const getIconUrl = (status?: ZhoujieStatus) =>
    status?.isAlarm ? ALARM_ICON_URL : NORMAL_ICON_URL;

const loadSvgImage = (url: string, width = 40, height = 46): Promise<HTMLImageElement | string> => {
    return new Promise((resolve) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.width = width;
        image.height = height;
        image.onload = () => resolve(image);
        image.onerror = () => resolve(url);
        image.src = url;
    });
};

const loadCesiumImage = (
    url: string,
    width = 30,
    height = 36,
): Promise<HTMLCanvasElement> => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
            // 用 devicePixelRatio 放大画布物理像素，配合 Cesium Billboard 的
            // scale/scaleByDistance 二次放大时不再出现锯齿；clamp 到 2~3 避免过大。
            const pixelRatio = Math.max(
                1,
                Math.min(window.devicePixelRatio || 1),
            );

            const canvas = document.createElement('canvas');
            canvas.width = Math.round(width * pixelRatio);
            canvas.height = Math.round(height * pixelRatio);

            const ctx = canvas.getContext('2d');

            if (!ctx) {
                reject(new Error('无法创建 Canvas 2D 上下文'));
                return;
            }

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            resolve(canvas);
        };

        img.onerror = () => {
            reject(new Error(`图片加载失败：${url}`));
        };

        img.src = url;
    });
};


const asBillboardImage = (image: HTMLImageElement | string) =>
    image as unknown as string;

const getCanvasPickPosition = (
    map: Cesium.Viewer,
    position: Cesium.Cartesian2,
) => {
    const canvas = map.scene.canvas;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
        return Cesium.Cartesian2.clone(position);
    }

    return new Cesium.Cartesian2(
        position.x * (canvas.clientWidth / rect.width),
        position.y * (canvas.clientHeight / rect.height),
    );
};

const isPopupNameClicked = (
    map: Cesium.Viewer,
    position: Cesium.Cartesian2,
) => {
    if (!zonePopupBillboard) {
        return false;
    }

    const popupPosition = zonePopupBillboard.computeScreenSpacePosition(
        map.scene,
        new Cesium.Cartesian2(),
    );
    if (!popupPosition) {
        return false;
    }

    const nameAreaTop = popupPosition.y - 72;
    const nameAreaBottom = popupPosition.y - 48;
    return position.x >= popupPosition.x - 85
        && position.x <= popupPosition.x + 85
        && position.y >= nameAreaTop
        && position.y <= nameAreaBottom;
};

// ===== 悬浮手型光标 =====
// createPopupCanvas 返回的 canvas 只是 Billboard 的离屏贴图，没有挂到 DOM 上，
// 直接给 canvas.style.cursor 赋值不会生效；真正的悬浮判定要在 Cesium 的
// scene.canvas 上做。这里统一交给 hoverCursor 管理：多个模块共用一个 MOUSE_MOVE，
// 避免各自写 cursor 造成手型和箭头来回切换。
let unregisterHover: (() => void) | null = null;

// 命中周界图标：点击会打开弹窗，属于可点击区域。
// picked 由 hoverCursor 统一拾取后传入，避免每个模块各自触发一次 scene.pick。
const isZoneBillboardHovered = (picked: any) => {
    if (!picked) {
        return false;
    }

    // 弹窗本身不参与图标判定，它只有文字热区可点（由 isPopupNameClicked 判断）。
    if (picked.id === ZHOUJIE_POPUP_PICK_TYPE) {
        return false;
    }

    const pickedId = typeof picked.id === "string" ? picked.id : undefined;
    return pickedId ? zoneBillboards.has(pickedId) : false;
};

const setupHoverCursor = (map: Cesium.Viewer) => {
    unregisterHover?.();
    unregisterHover = registerHoverPredicate(
        map,
        ({ viewer, canvasPosition, pick }) =>
            isPopupNameClicked(viewer, canvasPosition) ||
            isZoneBillboardHovered(pick()),
    );
};

const destroyHoverCursor = () => {
    unregisterHover?.();
    unregisterHover = null;
};

const drawRoundRect = (
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
) => {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
};

const createPopupCanvas = (zone: string, isAlarm: boolean) => {
    const width = 200;
    const height = 80;
    const pointerHeight = 10;
    const pixelRatio = Math.max(
        2,
        Math.min(window.devicePixelRatio || 1, 3)
    );
    const canvas = document.createElement('canvas');
    canvas.width = width * pixelRatio;
    canvas.height = (height + pointerHeight) * pixelRatio;
    const context = canvas.getContext('2d');
    if (!context) {
        return canvas;
    }
    context.scale(pixelRatio, pixelRatio);

    const accentColor = "rgba(17,129,195,0.9)"
    const backgroundColor = "rgba(22, 64, 93, 0.9)"
    drawRoundRect(context, 2, 2, width - 4, height - 2, 5);
    context.fillStyle = backgroundColor;
    context.fill();
    context.strokeStyle = accentColor;
    context.lineWidth = 2;
    context.stroke();

    context.beginPath();
    context.moveTo(width / 2 - 12, height - 1);
    context.lineTo(width / 2, height + pointerHeight - 1);
    context.lineTo(width / 2 + 12, height - 1);
    context.fillStyle = backgroundColor;
    context.fill();
    context.strokeStyle = accentColor;
    context.stroke();

    let name = zhoujiePointList.filter(e => e.unid == zone)[0].zonename
    context.fillStyle = '#ffffff';
    context.font = '14px Microsoft YaHei';
    context.textBaseline = 'middle';
    context.fillText(name || zone, 15, 25);
    context.fillStyle = accentColor;
    context.fillStyle = isAlarm ? '#ffffff' : '#ffffff';
    context.fillText(`状态：${isAlarm ? '报警' : '正常'}`, 15, 50);

    return canvas;
};

const closeZhoujiePopup = (map: Cesium.Viewer) => {
    if (zonePopupCollection && !zonePopupCollection.isDestroyed()) {
        map.scene.primitives.remove(zonePopupCollection);
    }
    zonePopupCollection = null;
    zonePopupBillboard = null;
    zonePopupZonename = null;
};

const openZhoujiePopup = (map: Cesium.Viewer, zone: string, billboard: Cesium.Billboard) => {
    closeZhoujiePopup(map);

    // const status = zoneStatuses.get(zone);

    let item = zhoujiePointList.filter(e => e.unid == zone)[0]


    const collection = map.scene.primitives.add(new Cesium.BillboardCollection());
    zonePopupCollection = collection;
    zonePopupZonename = zone;
    zonePopupBillboard = collection.add({
        position: billboard.position,
        id: ZHOUJIE_POPUP_PICK_TYPE,
        image: createPopupCanvas(zone, item?.isAlarm ?? false),
        width: 200,
        height: 90,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        pixelOffset: new Cesium.Cartesian2(0, -45),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
    });
};

export const createZhoujieLabel = async (
    map: Cesium.Viewer,
    zhoujieList: ZhoujieItem[],
    // statuses = new Map<string, ZhoujieStatus>(),
) => {
    removeZhoujieLabel(map);
    const currentLabelVersion = labelVersion;

    // statuses.forEach((status) => zoneStatuses.set(status.zone, status));

    const collection = map.scene.primitives.add(
        new Cesium.BillboardCollection()
    );
    billboardCollection = collection;
    zhoujiePointList = zhoujieList
    await Promise.all(zhoujieList.map(async (item) => {
        const firstPoint = item?.pointCesiumList[0];
        if (!firstPoint) {
            return;
        }
        // const status = statuses.get(item.zone);
        const image = await loadSvgImage(getIconUrl(item));
        if (labelVersion !== currentLabelVersion || billboardCollection !== collection) {
            return;
        }
        const billboard = collection.add({
            scaleByDistance: new Cesium.NearFarScalar(3000, 1, 80000, 0.1),
            id: item.unid,
            position: Cesium.Cartesian3.fromDegrees(firstPoint.long, firstPoint.lat, 480),
            image: asBillboardImage(image),
            scale: 1,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            eyeOffset: new Cesium.Cartesian3(0.0, 0.0, -3.0),
        });
        zoneBillboards.set(item.unid, billboard);



        // 只新增这部分：名称固定在图标上方
        // zoneLabelCollection ??= map.scene.primitives.add(
        //     new Cesium.LabelCollection()
        // );

        // const label = zoneLabelCollection.add({
        //     text: item.zonename,
        //     position: billboard.position,

        //     font: '16px Microsoft YaHei',
        //     fillColor: Cesium.Color.WHITE,

        //     horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        //     verticalOrigin: Cesium.VerticalOrigin.BOTTOM,

        //     // 水平居中，垂直向上偏移
        //     pixelOffset: new Cesium.Cartesian2(0, -55),

        //     // 与图标一样随距离缩放，可按需删除
        //     scaleByDistance: new Cesium.NearFarScalar(3000, 1, 80000, 0.1),

        //     // 防止被地形遮挡
        //     disableDepthTestDistance: Number.POSITIVE_INFINITY,
        // });

        // zoneLabels.set(item.zonename, label);


    }));

    if (labelDoubleClickHandler) {
        labelDoubleClickHandler.destroy();
    }
    labelDoubleClickHandler = new Cesium.ScreenSpaceEventHandler(
        map.scene.canvas,
    );

    labelDoubleClickHandler.setInputAction(
        (event: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
            const canvasPosition = getCanvasPickPosition(map, event.position);
            const picked = map.scene.pick(canvasPosition);
            if (picked?.id === ZHOUJIE_POPUP_PICK_TYPE && isPopupNameClicked(map, canvasPosition)) {

                const zone = zonePopupZonename;
                // const status = zonename ? zoneStatuses.get(zonename) : undefined;

                // window.dispatchEvent(new CustomEvent('zhoujie-name-click', {
                //     detail: { zonename, status },
                // }));
                let data = zhoujiePointList.filter(e => e.unid == zone)[0]
                emitCesiumClick({
                    type: 'zhoujie',
                    data: {
                        ...data,
                        zone: data.unid
                    }
                })

                return;
            }
            const zone = typeof picked?.id === 'string' ? picked.id : undefined;
            const billboard = zone ? zoneBillboards.get(zone) : undefined;
            if (zone && billboard) {
                openZhoujiePopup(map, zone, billboard);
                return;
            }
            closeZhoujiePopup(map);
        },
        Cesium.ScreenSpaceEventType.LEFT_CLICK,
    );

    // 悬浮到可点击区域时切换为手型光标。
    setupHoverCursor(map);
}

//调用全局接口，直接替换所有点位的状态
export const updateZhoujieLabelStatus = async (
    _map: Cesium.Viewer,
    statuses: ZhoujieStatus[],
) => {
    await Promise.all(statuses.map(async (status) => {
        zoneStatuses.set(status.unid, status);
        const billboard = zoneBillboards.get(status.unid);
        if (!billboard) {
            return;
        }
        const statusVersion = (zoneStatusVersions.get(status.unid) ?? 0) + 1;
        zoneStatusVersions.set(status.unid, statusVersion);
        const image = await loadSvgImage(getIconUrl(status));
        if (zoneStatusVersions.get(status.unid) !== statusVersion || !zoneBillboards.has(status.unid)) {
            return;
        }
        billboard.image = asBillboardImage(image);
        if (zonePopupZonename === status.unid && zonePopupBillboard) {
            zonePopupBillboard.image = createPopupCanvas(
                status.unid,
                status.isAlarm,
            ) as unknown as string;
        }
    }));
    zhoujiePointList.forEach(element => {
        const point = zoneStatuses.get(element.unid)
        if (point !== undefined) {
            element.isAlarm = point.isAlarm
        }
    });
};

/**
 * 飞行定位到指定周界，并在飞行完成后打开弹窗
 */
export const flyToZhoujie = (
    map: Cesium.Viewer,
    zone: string
) => {
    const billboard = zoneBillboards.get(zone);

    if (!billboard || !billboard.position) {
        console.warn(`未找到周界图标：${zone}`);
        return;
    }

    // 使用图标的实际位置，确保相机目标与弹窗位置一致
    const target = billboard.position;

    const heading = Cesium.Math.toRadians(0);
    const pitch = Cesium.Math.toRadians(-50);
    const range = 500;

    const horizontal = range * Math.cos(Math.abs(pitch));
    const vertical = range * Math.sin(Math.abs(pitch));

    const localOffset = new Cesium.Cartesian3(
        -horizontal * Math.sin(heading),
        -horizontal * Math.cos(heading),
        vertical
    );

    const enu = Cesium.Transforms.eastNorthUpToFixedFrame(target);

    const destination = Cesium.Matrix4.multiplyByPoint(
        enu,
        localOffset,
        new Cesium.Cartesian3()
    );

    map.camera.flyTo({
        duration: 1.5,
        destination,
        orientation: {
            heading,
            pitch,
            roll: 0
        },
        easingFunction: Cesium.EasingFunction.QUADRATIC_IN_OUT,

        // 飞行结束后打开周界弹窗
        complete: () => {
            openZhoujiePopup(map, zone, billboard);
        }
    });
};

export const removeZhoujieLabel = (map: Cesium.Viewer) => {
    labelVersion += 1;
    closeZhoujiePopup(map);
    destroyHoverCursor();
    if (billboardCollection && !billboardCollection.isDestroyed()) {
        map.scene.primitives.remove(billboardCollection);
    }
    billboardCollection = null;
    zoneBillboards.clear();
    zoneStatuses.clear();
    zoneStatusVersions.clear();
    doubleClickDest();
    zhoujiePointList = null
    zhoujiePointList = []
};

export const doubleClickDest = () => {
    if (labelDoubleClickHandler) {
        labelDoubleClickHandler.destroy();
        labelDoubleClickHandler = null;
    }
    // viewer 可能已经销毁，这里只清理监听和定时器。
    destroyHoverCursor();
}

