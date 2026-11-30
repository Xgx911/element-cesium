import { createApp, type App } from "vue";
import * as Cesium from "cesium";
import { getColorName } from "@/components/basiceCompent/map/_compat/colorname";
import { createEmergencyVideoPlayer } from "./emergencyVideoPlayer";
import { request } from "@/components/basiceCompent/map/_compat/http";
import { emitCesiumClick } from '@/components/basiceCompent/map/clickDispatcher'

let emergencyVideoPlayer: null = null;

interface TitleClickArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

let emergencyTitleClickArea: TitleClickArea | null = null;

export interface ZhoujieStatus {
  unid: string;
  isAlarm: boolean;
  alarmIconUrl?: string;
}

interface ZhoujieItem {
  unid: string;
  pointList: Array<{ long: number; lat: number }>;
}


// 定义设备点击回调类型
type DeviceClickCallback = (marker: any) => void;

// 保存回调
let onDeviceNameClick: DeviceClickCallback | null = null;


type EmergencyMarkerType = "fire-station" | "government";
let labelDoubleClickHandler: Cesium.ScreenSpaceEventHandler | null = null;
let billboardCollection: Cesium.BillboardCollection | null = null;
let zonePopupCollection: Cesium.BillboardCollection | null = null;
let zonePopupBillboard: Cesium.Billboard | null = null;
let zonePopupZonename: string | null = null;
const zoneBillboards = new Map<string, Cesium.Billboard>();
const zoneStatuses = new Map<string, ZhoujieStatus>();
const zoneStatusVersions = new Map<string, number>();
let labelVersion = 0;
const DEFAULT_MARKER_HEIGHT_OFFSET = 72;
const NORMAL_ICON_URL = `${globelvar.projectUrl}/img/c-nomarl/A-xfq.svg`;
const ALARM_ICON_URL = `${globelvar.projectUrl}/img/c-nomarl/A-xfq.svg`;
let emergencyClickHandler: Cesium.ScreenSpaceEventHandler | null = null;
let deviceList = new Map<string, ZhoujieStatus>();
let zoneLabelCollection: Cesium.LabelCollection | null = null;
let zoneLabels:any = [];
let emergencyPopupEntity: Cesium.Entity | null = null;
let emergencyPopupDom: HTMLDivElement | null = null;
let emergencyPopupPostRender: (() => void) | null = null;

const EMERGENCY_MARKER_PREFIX = "emergency-map-marker-";
const EMERGENCY_MARKER_POPUP_ID = "emergency-map-marker-popup";

const getIconUrl = (status?: ZhoujieStatus) =>
  status?.isAlarm ? (status.alarmIconUrl ?? ALARM_ICON_URL) : NORMAL_ICON_URL;

const loadSvgImage = (url: string, width = 48, height = 48): Promise<HTMLImageElement | string> => {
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

const loadCesiumImage = (
  url: string,
  width = 35,
  height = 46,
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

const createMarkerPosition = (marker: any) => {
  return Cesium.Cartesian3.fromDegrees(
    marker.long || marker.lng,
    marker.lat,
    hasAbsoluteHeight(marker) ? marker.markerHeight ?? 0 : marker.heightOffset ?? DEFAULT_MARKER_HEIGHT_OFFSET,
  );
};

const createEmergencyMarkerEntityId = (marker: any, part: string) => {
  return `${EMERGENCY_MARKER_PREFIX}${marker.id}-${part}`;
};

const hasAbsoluteHeight = (marker: any) => {
  return typeof marker.groundHeight === "number" && typeof marker.markerHeight === "number";
};

const createGroundPosition = (marker: any) => {
  return Cesium.Cartesian3.fromDegrees(
    marker.lng,
    marker.lat,
    hasAbsoluteHeight(marker) ? marker.groundHeight ?? 0 : 0,
  );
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

const createPopupCanvas = (unid: string, isAlarm: boolean) => {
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

  context.fillStyle = '#ffffff';
  context.font = '14px Microsoft YaHei';
  context.textBaseline = 'middle';
  context.fillText(unid, 15, 25);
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


export const createDeviceLabel = async (
  map: Cesium.Viewer,
  zhoujieList: ZhoujieItem[],

) => {
  removeDeviceLabel(map);
  const currentLabelVersion = labelVersion;



  const collection = map.scene.primitives.add(
    new Cesium.BillboardCollection()
  );
  billboardCollection = collection;
  zoneLabels = zhoujieList
  await Promise.all(zhoujieList.map(async (item) => {

    const firstPoint = item//.pointList[0];
    if (!firstPoint) {
      return;
    }

    // const image = await loadSvgImage(getIconUrl(status));
    const imageUrl = item.image;
    const image = imageUrl.includes('.png') ? await loadCesiumImage(imageUrl) : await loadSvgImage(imageUrl);

    if (labelVersion !== currentLabelVersion || billboardCollection !== collection) {
      return;
    }
    const billboard = collection.add({
      scaleByDistance: new Cesium.NearFarScalar(3000, 1, 80000, 0.1),
      id: item.unid,
      position: Cesium.Cartesian3.fromDegrees(firstPoint.long, firstPoint.lat, 480),
      image: image,
      scale: 1,
      verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
      eyeOffset: new Cesium.Cartesian3(0.0, 0.0, -3.0),
    });
    zoneBillboards.set(item.unid, billboard);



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
      // if ( isPopupNameClicked(map, canvasPosition)) {
      //     const zonename = zonePopupZonename;
      //     // const status = zonename ? zoneStatuses.get(zonename) : undefined;
      //     console.log('触发周界名称点击事件', { zonename });
      //     // window.dispatchEvent(new CustomEvent('zhoujie-name-click', {
      //     //     detail: { zonename, status },
      //     // }));

      //     return;
      // }




      const zonename = typeof picked?.id === 'string' ? picked.id : undefined;
      const billboard = zonename ? zoneBillboards.get(zonename) : undefined;
      if (!zonename || !billboard) return;
      // 直接打开应急大气泡弹窗
      setupEmergencyMarkerClick(map, zonename, billboard);
    },
    Cesium.ScreenSpaceEventType.LEFT_CLICK,
  );



}




const setupEmergencyMarkerClick = (
  viewer: Cesium.Viewer,
  unid: string,
  billboard: Cesium.Billboard,
) => {
  if (viewer.isDestroyed()) return;

  const marker = zoneLabels.find(
    (item) => item.id === unid || item.unid === unid,
  );

  if (!marker) {
    console.warn("未找到对应的应急标记数据：", unid);
    return;
  }

  // 直接使用被点击的周界标签位置
  void showEmergencyMarkerPopup(viewer, marker, billboard.position);

  viewer.scene.requestRender();
};


const showEmergencyMarkerPopup = async (
  viewer: Cesium.Viewer,
  marker: any,
  anchorPosition: Cesium.Cartesian3,
) => {
  if (!viewer || viewer.isDestroyed()) return;

  removeEmergencyPopup(viewer);

  let popupImage: HTMLImageElement | undefined;
  let popupBackgroundImage: HTMLImageElement | undefined;

  const imageUrl = marker.deviceImg || marker.url;

  if (imageUrl) {
    try {
      popupImage = await loadFireStationSignImage(imageUrl);
    } catch (error) {
      console.warn("弹窗图片加载失败：", imageUrl, error);
    }
  }

  const popupBackgroundUrl = `${globelvar.projectUrl}/sitePopul.png`;

  try {
    popupBackgroundImage =
      await loadFireStationSignImage(popupBackgroundUrl);
  } catch (error) {
    console.warn("弹窗背景图加载失败：", popupBackgroundUrl, error);
  }

  if (viewer.isDestroyed()) return;

  const popupCanvas = createEmergencyPopupCanvas(
    marker,
    popupImage,
    popupBackgroundImage,
  );

  popupCanvas.style.pointerEvents = "auto";
  popupCanvas.style.cursor = "pointer";

  popupCanvas.addEventListener("click", (event: MouseEvent) => {
    const rect = popupCanvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    // 转换为 Canvas 的逻辑设计坐标：580 × 350
    const x = (event.clientX - rect.left) * (580 / rect.width);
    const y = (event.clientY - rect.top) * (350 / rect.height);

    // 1. 点击设备名称
    const area = emergencyTitleClickArea;

    if (
      area &&
      x >= area.x &&
      x <= area.x + area.width &&
      y >= area.y &&
      y <= area.y + area.height
    ) {
      handleDeviceNameClick(marker)

      return;
    }

    // 2. 点击右上角关闭按钮
    // 覆盖关闭图标和“关闭”文字
    const closeArea = {
      left: 580 - 95,
      right: 580 - 8,
      top: 8,
      bottom: 48,
    };

    if (
      x >= closeArea.left &&
      x <= closeArea.right &&
      y >= closeArea.top &&
      y <= closeArea.bottom
    ) {
      removeEmergencyPopup(viewer);
    }
  });

  createEmergencyPopupDom(viewer, marker, popupCanvas);

  // 使用点击位置作为锚点，而不是重新根据 marker 计算经纬度
  bindEmergencyPopupPosition(viewer, anchorPosition);

  viewer.scene.requestRender();
};

// 注册回调
// export const setDeviceNameClickCallback = (
//   callback: DeviceClickCallback
// ) => {
//   onDeviceNameClick = callback;
// };
const handleDeviceNameClick = (marker: any) => {
  emitCesiumClick({
    type: 'device',
    data:marker,

  })

  // onDeviceNameClick?.(marker);



};

const createEmergencyPopupCanvas = (
  marker: any,
  popupImage?: HTMLImageElement,
  popupBackgroundImage?: HTMLImageElement,
) => {
  // =========================
  // 整体尺寸
  // =========================
  // 与 Billboard 展示尺寸保持一致，避免 Canvas 被拉伸导致内容过大。
  const width = 580;
  const height = 350;
  const pointerHeight = 0;

  const borderColor = "#28bde8";
  const backgroundColor = "rgba(7, 52, 76, 0.96)";
  const titleColor = "#ffffff";
  const textColor = "#d8f3ff";
  const cyanColor = "#16c7ed";

      const pixelRatio = Math.max(
        2,
        Math.min(window.devicePixelRatio || 1, 3)
    );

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
  // 标题
  // =========================

  // ctx.fillStyle = titleColor;

  // ctx.font = "bold 22px Microsoft YaHei";

  // ctx.textBaseline = "middle";

  // ctx.fillText(
  //   marker.name,
  //   34,
  //   30,
  // );


  // =========================
  // 标题：设备名称 + 状态标签
  // =========================
  ctx.font = "bold 24px Microsoft YaHei";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  // 设备名称
  const title = marker.name;
  const titleX = 34;
  const titleY = 30;

  ctx.fillStyle = titleColor;
  ctx.fillText(title, titleX, titleY);

  // 记录可点击区域
  emergencyTitleClickArea = {
    x: titleX,
    y: titleY - 15,
    width: ctx.measureText(title).width,
    height: 30,
  };

  // 计算名称实际宽度，让状态标签紧跟名称
  const titleWidth = ctx.measureText(title).width;

  // 状态文本
  const statusText = getColorName(marker.alias).name || "正常";
  ctx.font = "16px Microsoft YaHei";

  const statusTextWidth = ctx.measureText(statusText).width;
  const paddingX = 6;
  const statusBoxWidth = statusTextWidth + paddingX * 2;
  const statusBoxHeight = 30;

  const statusX = titleX + titleWidth + 8;
  const statusY = titleY - statusBoxHeight / 2 - 2;

  ctx.fillStyle = getColorName(marker.alias).color || "#22b8a5";

  // 圆角矩形背景
  drawRoundRect(
    ctx,
    statusX,
    statusY,
    statusBoxWidth,
    statusBoxHeight,
    3,
  );
  ctx.fill();

  // 状态文字
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.fillText(
    statusText,
    statusX + paddingX,
    titleY,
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
  // 左侧图片
  // =========================

  const imageX = 34;
  const imageY = 108;
  const imageWidth = 140;
  const imageHeight = 140;

  if (popupImage) {
    ctx.save();

    // 图片裁剪成矩形
    ctx.beginPath();

    ctx.rect(
      imageX,
      imageY,
      imageWidth,
      imageHeight,
    );

    ctx.clip();

    ctx.drawImage(
      popupImage,
      imageX,
      imageY,
      imageWidth,
      imageHeight,
    );

    ctx.restore();

  } else {

    // 没有图片时显示占位
    ctx.fillStyle = "rgba(255,255,255,0.08)";

    ctx.fillRect(
      imageX,
      imageY,
      imageWidth,
      imageHeight,
    );
  }

  // 图片边框

  ctx.strokeStyle = "rgba(95, 190, 220, 0)";
  ctx.lineWidth = 0;

  ctx.strokeRect(
    imageX,
    imageY,
    imageWidth,
    imageHeight,
  );

  // =========================
  // 右侧信息
  // =========================

  const infoX = 200;

  ctx.font = "22px Microsoft YaHei";

  ctx.fillStyle = textColor;

  ctx.fillText(
    `设备地点：${marker.location || ""}`,
    infoX,
    125,
  );

  ctx.fillText(
    `设备类型：${marker.typeName || ""}`,
    infoX,
    180,
  );

  ctx.fillText(
    `所属区域：${marker.domainName || "段本部"}`,
    infoX,
    230,
  );

  // 恢复
  ctx.textAlign = "left";


  return canvas;
};

// const createEmergencyPopupDom = async (
//   viewer: Cesium.Viewer,
//   marker: any,
//   popupCanvas: HTMLCanvasElement,
// ) => {
//   const videoType = [203, 204, 1, 2, 3, 4, 7, 8, 9, 10, 11, 12, 13];

//   const container = viewer.container;
//   const popup = document.createElement("div");

//   popup.id = String(
//     marker.unid || marker.id || marker.Facilityunid || "emergency-popup"
//   );

//   popup.style.position = "absolute";
//   popup.style.zIndex = "999999";
//   popup.style.pointerEvents = "auto";
//   popup.style.width = "580px";
//   popup.style.height = "350px";
//   popup.style.scale = "0.574";
//   popup.style.transform = "translate(-89%, -60%)";
//   popup.style.overflow = "hidden";

//   // 1. 先添加原有气泡背景
//   popupCanvas.style.position = "absolute";
//   popupCanvas.style.left = "0";
//   popupCanvas.style.top = "0";
//   popupCanvas.style.width = "580px";
//   popupCanvas.style.height = "350px";
//   popupCanvas.style.zIndex = "0";

//   popup.appendChild(popupCanvas);

//   if (videoType.includes(Number(marker.idType))) {

//     let videoPath = ''

//     const { idModel, idHost } = marker
//     if (idModel && idModel == 480) {
//       const rs = await request({
//         url: idHost,
//         method: "get",
//       });
//       console.log('输出地址', rs)
//       videoPath = rs?.data?.ws_flv
//     } else {
//       videoPath = idHost
//     }


//     // 2. 视频叠加在背景之上
//     const videoContainer = document.createElement("div");

//     videoContainer.style.position = "absolute";

//     // 视频区域坐标：相对于气泡左上角
//     videoContainer.style.left = "3px";
//     videoContainer.style.top = "58px";
//     videoContainer.style.width = "574px";
//     videoContainer.style.height = "260px";

//     videoContainer.style.zIndex = "2";
//     videoContainer.style.overflow = "hidden";
//     videoContainer.style.background = "#000";

//     popup.appendChild(videoContainer);

//     emergencyVideoPlayer = createApp(mpegtsVideo, {
//       videoUrl: videoPath,
//       videoId: String(marker.unid || marker.id || "") + 'cesium',//id不能和气泡pop使用同一个
//     });

//     emergencyVideoPlayer.mount(videoContainer);
//   }

//   // 普通设备不额外挂视频，保留原来的 Canvas 背景和内容
//   container.appendChild(popup);
//   emergencyPopupDom = popup;

//   return popup;
// };



const createEmergencyPopupDom = async (
  viewer: Cesium.Viewer,
  marker: any,
  popupCanvas: HTMLCanvasElement,
) => {
  const videoType = [203, 204, 1, 2, 3, 4, 7, 8, 9, 10, 11, 12, 13];

  const container = viewer.container;
  const popup = document.createElement("div");

  popup.id = `emergency-popup-${String(
    marker.unid || marker.id || marker.Facilityunid || Date.now()
  )}`;

  Object.assign(popup.style, {
    position: "absolute",
    zIndex: "999999",
    pointerEvents: "auto",
    width: "580px",
    height: "350px",
    scale: "0.574",
    transform: "translate(-89%, -60%)",
    overflow: "hidden",
  });

  // 1. 立即添加气泡背景，不等待接口
  Object.assign(popupCanvas.style, {
    position: "absolute",
    left: "0",
    top: "0",
    width: "580px",
    height: "350px",
    zIndex: "0",
  });

  popup.appendChild(popupCanvas);

  // 2. 先把弹窗挂到页面，用户立即看到气泡
  container.appendChild(popup);
  emergencyPopupDom = popup;

  // 3. 非视频类型直接返回
  if (!videoType.includes(Number(marker.idType))) {
    return popup;
  }

  // 4. 先创建视频区域，并显示加载提示
  const videoContainer = document.createElement("div");

  Object.assign(videoContainer.style, {
    position: "absolute",
    left: "3px",
    top: "58px",
    width: "574px",
    height: "260px",
    zIndex: "2",
    overflow: "hidden",
    background: "#000",
    color: "#fff",
  });

  videoContainer.textContent = "正在连接视频…";
  popup.appendChild(videoContainer);

  // 5. 异步请求地址，不阻塞气泡显示
  try {
    let videoPath = "";
    const { idModel, idHost } = marker;

    if (idModel && Number(idModel) === 480) {
      const rs = await request({
        url: idHost,
        method: "get",
      });

      videoPath = rs?.data?.ws_flv || "";
    } else {
      videoPath = idHost || "";
    }

    // 等待接口期间，弹窗可能已经被关闭或替换
    if (
      viewer.isDestroyed() ||
      !popup.isConnected ||
      emergencyPopupDom !== popup
    ) {
      return popup;
    }

    if (!videoPath) {
      videoContainer.textContent = "视频地址获取失败";
      return popup;
    }

    // 6. 地址返回后，再创建播放器
    videoContainer.textContent = "";
    emergencyVideoPlayer?.destroy();
    emergencyVideoPlayer = null;

    videoContainer.textContent = "";

    emergencyVideoPlayer = createEmergencyVideoPlayer(
      videoContainer,
      {
        videoUrl: videoPath,
        videoId: `emergency-video-${String(
          marker.unid || marker.id || marker.Facilityunid || Date.now()
        )}`,
        hasAudio: false,
        hasVideo: true,
        maxRetryCount: 5,
        onError: (error) => {
          console.error("应急视频异常：", error);
        },
      }
    );

  } catch (error) {
    console.error("获取视频地址失败：", error);

    if (popup.isConnected) {
      videoContainer.textContent = "视频连接失败，请稍后重试";
    }
  }

  return popup;
};


const bindEmergencyPopupPosition = (
  viewer: Cesium.Viewer,
  anchorPosition: Cesium.Cartesian3,
) => {
  // 复制锚点，避免外部对象后续变化影响定位
  const position = Cesium.Cartesian3.clone(anchorPosition);

  const updatePosition = () => {
    if (!emergencyPopupDom || viewer.isDestroyed()) return;

    const scene = viewer.scene;

    // 转换成浏览器 Canvas 上的屏幕坐标
    const windowPosition =
      Cesium.SceneTransforms.worldToWindowCoordinates(
        scene,
        position,
      );

    if (!windowPosition) {
      emergencyPopupDom.style.display = "none";
      return;
    }

    // 仰视、旋转时，如果锚点已经在地球背面或相机后方，
    // 不显示错误位置的弹窗
    if (
      !Cesium.Cartesian3.equals(
        position,
        scene.camera.positionWC,
      ) &&
      Cesium.Cartesian3.dot(
        Cesium.Cartesian3.subtract(
          position,
          scene.camera.positionWC,
          new Cesium.Cartesian3(),
        ),
        scene.camera.directionWC,
      ) <= 0
    ) {
      emergencyPopupDom.style.display = "none";
      return;
    }

    emergencyPopupDom.style.display = "block";

    // 这里使用 DOM 的实际显示尺寸，兼容 scale: 0.574
    const popupHeight = emergencyPopupDom.getBoundingClientRect().height;


    // 弹窗底部与锚点之间的间距，可微调
    const gap = 8;

    emergencyPopupDom.style.left = `${windowPosition.x}px`;
    emergencyPopupDom.style.top =
      `${windowPosition.y - popupHeight - gap}px`;
  };

  // 避免重复监听
  if (emergencyPopupPostRender) {
    viewer.scene.postRender.removeEventListener(emergencyPopupPostRender);
  }

  emergencyPopupPostRender = updatePosition;
  viewer.scene.postRender.addEventListener(updatePosition);

  updatePosition();
};


export const removeEmergencyPopup = (viewer: Cesium.Viewer) => {
  if (emergencyPopupPostRender) {
    viewer.scene.postRender.removeEventListener(
      emergencyPopupPostRender,
    );

    emergencyPopupPostRender = null;
  }

  // 先卸载 Vue 视频组件，释放播放资源
  if (emergencyVideoPlayer) {
    destroyEmergencyPopup()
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

//暂时没用，直接整个替换所有标签
export const updateDeviceLabelStatus = async (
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
};

/**
 * 飞行定位到指定周界，并在飞行完成后打开弹窗
 */
export const flyToDevice = (
  map: Cesium.Viewer,
  unid: string
): void => {
  const billboard = zoneBillboards.get(unid);

  if (!billboard?.position) {
    console.warn(`[flyToDevice] 未找到设备点位，unid: ${unid}`);
    return;
  }

  const target = billboard.position;

  map.camera.flyToBoundingSphere(
    new Cesium.BoundingSphere(target, 1),
    {
      duration: 1.5,
      offset: new Cesium.HeadingPitchRange(
        Cesium.Math.toRadians(0),
        Cesium.Math.toRadians(-50),
        200
      ),
      easingFunction: Cesium.EasingFunction.QUADRATIC_IN_OUT,
      complete: () => {
        setupEmergencyMarkerClick(map, unid, billboard);
      },
    }
  );

};

const destroyEmergencyPopup = () => {
  emergencyVideoPlayer?.destroy();
  emergencyVideoPlayer = null;

  emergencyPopupDom?.remove();
  emergencyPopupDom = null;
};
export const removeDeviceLabel = (map: Cesium.Viewer) => {
  labelVersion += 1;
  closeZhoujiePopup(map);
  if (billboardCollection && !billboardCollection.isDestroyed()) {
    map.scene.primitives.remove(billboardCollection);
  }
  billboardCollection = null;
  zoneBillboards.clear();
  zoneStatuses.clear();
  zoneStatusVersions.clear();
  doubleClickDest();
  zoneLabels = null
  zoneLabels = []
  removeEmergencyPopup(map)  //直接一把清除所有数据
};

export const doubleClickDest = () => {
  if (labelDoubleClickHandler) {
    labelDoubleClickHandler.destroy();
    labelDoubleClickHandler = null;
  }
}

