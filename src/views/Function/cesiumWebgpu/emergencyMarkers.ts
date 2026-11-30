import * as Cesium from "cesium";

type EmergencyMarkerType = "fire-station" | "government";

type PixelOffset = [number, number];

type EmergencyMarker = {
  id: string;
  type: EmergencyMarkerType;
  name: string;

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
};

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
const FIRE_STATION_SIGN_SCALE = 0.6
const FIRE_STATION_SIGN_IMAGE_URL = `${globelvar.projectUrl}/tezhong.png`;

let fireStationSignImagePromise: Promise<HTMLImageElement> | null = null;
let emergencyMarkerRenderToken = 0;

export const emergencyMarkers: EmergencyMarker[] = [
  {
    id: "fire-station-duanbenbu1",
    type: "fire-station",
    name: "八里庄中队",
    name2: '公安消防支队八里庄中队',
    lng: 104.1136890171044,
    lat: 30.6914613745405,
    groundHeight: 456,
    markerHeight: 500,
    sourceNote: "",
    url: `${globelvar.projectUrl}/xiaofang.png`,
    lineFlag: true,
    popupImageUrl: `${globelvar.projectUrl}/img/119.jpg`,
    resourceType: "消防机关",
    contact: "119",
    address: "成华区府青路街道八里庄路73号",
    distance: "0.8km",
    estimatedTime: "3分钟",
    rescueStatus: "时刻准备中",
    icon: `${globelvar.projectUrl}/img/fireicon.png`,
    minute: 3,
    stationName: '段本部'

  },
  {
    id: "fire-station-duanbenbu2",
    type: "fire-station",
    name: "消防救援大队",
    name2: '成华区消防救援大队',
    lng: 104.11416558813738,
    lat: 30.678238404458217,
    groundHeight: 456,
    markerHeight: 500,
    sourceNote: "",
     lineFlag: true,
    url: `${globelvar.projectUrl}/xiaofang.png`,
    popupImageUrl: `${globelvar.projectUrl}/img/119.jpg`,
    resourceType: "消防机关",
    contact: "119",
    address: "成华区建功路119号",
    distance: "3.2km",
    estimatedTime: "11分钟",
    rescueStatus: "时刻准备中",
    icon: `${globelvar.projectUrl}/img/fireicon.png`,
    minute: 11,
    stationName: '段本部'
  },


  {
    id: "fire-station-duanbenbu3",
    type: "fire-station",
    name: "消防救援大队",
    name2: '青羊区消防救援大队',
    lng: 104.06266311756913,
    lat: 30.675873955795794,
    groundHeight: 456,
    markerHeight: 500,
    sourceNote: "",
     lineFlag: true,
    url: `${globelvar.projectUrl}/xiaofang.png`,
    popupImageUrl: `${globelvar.projectUrl}/img/119.jpg`,
    resourceType: "消防机关",
    contact: "119",
    address: "青羊区江汉路150号",
    distance: "7.2km",
    estimatedTime: "22分钟",
    rescueStatus: "时刻准备中",
    icon: `${globelvar.projectUrl}/img/fireicon.png`,
    minute: 22,
    stationName: '段本部'
  },
  // {
  //   id: "pujiang-government",
  //   type: "government",
  //   name: "县政府",
  //   name2: '蒲江县人民政府',
  //   lng: 103.504133,
  //   lat: 30.20016,
  //   groundHeight: 456,
  //   markerHeight: 500,
  //   sourceNote: "",
  //   url: `${globelvar.projectUrl}/gongan.png`,
  //   popupImageUrl: `${globelvar.projectUrl}/img/rmzf.png`,
  //   resourceType: "行政管理机关",
  //   contact: "028-88522340",
  //   address: "蒲江县政府街31号",
  //   distance: "1.2km",
  //   estimatedTime: "3分钟",
  //   rescueStatus: "时刻准备中",
  //   minute: 3
  // },

  {
    id: "hospital-station1",
    type: "government",
    name: "甲状腺医院",
    name2: "成都医附大甲状腺医院",
    lng: 104.08811558185053,
    lat: 30.693276846333635,
    startlng: 104.08811558185053,
    startlat: 30.693276846333635,
    groundHeight: 456,
    markerHeight: 500,
    sourceNote: "",
    url: `${globelvar.projectUrl}/hispoty.png`,
    lineFlag: true,
    popupImageUrl: `${globelvar.projectUrl}/img/120.jpg`,
    resourceType: "综合医院",
    contact: "028-65718669",
    address: "金牛区二环路北四段72号",
    distance: "3.2km",
    estimatedTime: "9分钟",
    rescueStatus: "时刻准备中",
    icon: `${globelvar.projectUrl}/img/historyion.png`,
    minute: 9,
    stationName: '段本部'
  },
  {
    id: "hospital-station2",
    type: "government",
    name: "成大医院",
    name2: "成都大学附属医院",
    lng:  104.06468092308997,
    lat: 30.69629590632644,
    startlng:  104.06468092308997,
    startlat: 30.69629590632644,
    groundHeight: 456,
    markerHeight: 500,
    sourceNote: "",
    url: `${globelvar.projectUrl}/hispoty.png`,
    lineFlag: true,
    popupImageUrl: `${globelvar.projectUrl}/img/120.jpg`,
    resourceType: "三甲医院",
    contact: "028-60868888",
    address: "金牛区二环路北二段82号",
    distance: "5.5km",
    estimatedTime: "15分钟",
    rescueStatus: "时刻准备中",
    icon: `${globelvar.projectUrl}/img/historyion.png`,
    minute: 15,
    stationName: '段本部'
  },


   {
    id: "hospital-station3",
    type: "government",
    name: "416医院",
    name2: "416医院",
    lng: 104.09111215244701,
    lat:30.69140925657553,
    startlng: 104.09111215244701,
    startlat: 30.69140925657553,
    groundHeight: 456,
    markerHeight: 500,
    sourceNote: "",
    url: `${globelvar.projectUrl}/hispoty.png`,
    lineFlag: true,
    popupImageUrl: `${globelvar.projectUrl}/img/120.jpg`,
    resourceType: "三甲医院",
    contact: "028-83434576",
    address: "成华区二环路北四段4号",
    distance: "3.5km",
    estimatedTime: "10分钟",
    rescueStatus: "时刻准备中",
    icon: `${globelvar.projectUrl}/img/historyion.png`,
    minute: 10,
    stationName: '段本部'
  },
  {
    id: "pujiang-police",
    type: "government",
    name: "公安局",
    name2: '公安局成华区分局',
    lng: 104.09521695848632,
    lat: 30.681495487988613,
    groundHeight: 456,
    markerHeight: 500,
    sourceNote: "",
    url: `${globelvar.projectUrl}/gongan.png`,
    popupImageUrl: `${globelvar.projectUrl}/img/110.jpeg`,
    resourceType: "公安局",
    contact: "028-86406409",
    address: "成华区府青路二段17号",
    distance: "3km",
    estimatedTime: "9分钟",
    rescueStatus: "时刻准备中",
  },
];

let emergencyPopupDom: HTMLDivElement | null = null;
let emergencyPopupPostRender: (() => void) | null = null;
// 弹窗创建过程里有图片 await，期间用户可能又点了别的点位；
// 用 token 保证只有最后一次点击能真正落地，避免 DOM 和监听残留。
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

  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  // 文字真实可用区域：避开底图内部图标和分隔线，并给右侧装饰边框留空间。
  const textAreaLeft = Math.min(FIRE_STATION_SIGN_TEXT_AREA_LEFT, imageWidth);
  const textAreaRight = Math.max(
    textAreaLeft + 1,
    imageWidth - FIRE_STATION_SIGN_TEXT_AREA_RIGHT_INSET,
  );
  const maxTextWidth = textAreaRight - textAreaLeft;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(signImage, 0, 0);

  // 所有标签使用统一字号，不随文字长短变化。
  ctx.font = `bold ${FIRE_STATION_SIGN_FONT_SIZE}px Microsoft YaHei`;
  // 传入的 x 坐标作为文字水平中心。
  ctx.textAlign = "center";
  // 传入的 y 坐标作为文字垂直中心。
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 4;

  // 使用真实文字框的水平中心，确保文字在标签左右居中。
  const textCenterX = (textAreaLeft + textAreaRight) / 2;
  // 使用标签背景的垂直中心，确保文字上下居中。
  const textCenterY = FIRE_STATION_SIGN_TEXT_CENTER_Y;

  ctx.fillText(marker.name, textCenterX - 15, textCenterY - 15);

  return canvas;
};
const getGovernmentMarkerColor = () => {
  return Cesium.Color.fromCssColorString(GOV_BLUE);
};

const createEmergencyMarkerEntityId = (marker: EmergencyMarker, part: string) => {
  return `${EMERGENCY_MARKER_PREFIX}${marker.id}-${part}`;
};

const hasAbsoluteHeight = (marker: EmergencyMarker) => {
  return typeof marker.groundHeight === "number" && typeof marker.markerHeight === "number";
};

const createGroundPosition = (marker: EmergencyMarker) => {
  return Cesium.Cartesian3.fromDegrees(
    marker.lng,
    marker.lat,
    hasAbsoluteHeight(marker) ? marker.groundHeight ?? 0 : 0,
  );
};

const createMarkerPosition = (marker: EmergencyMarker) => {
  return Cesium.Cartesian3.fromDegrees(
    marker.lng,
    marker.lat,
    hasAbsoluteHeight(marker) ? marker.markerHeight ?? 0 : marker.heightOffset ?? DEFAULT_MARKER_HEIGHT_OFFSET,
  );
};

const createPixelOffset = (offset: PixelOffset | undefined, fallback: PixelOffset) => {
  const [x, y] = offset ?? fallback;

  return new Cesium.Cartesian2(x, y);
};

let emergencyPopupEntity: Cesium.Entity | null = null;
let emergencyClickHandler: Cesium.ScreenSpaceEventHandler | null = null;

const drawRoundRect = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) => {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
};

const createEmergencyPopupCanvas = (
  marker: EmergencyMarker,
  popupImage?: HTMLImageElement,
  popupBackgroundImage?: HTMLImageElement,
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

  ctx.font = "bold 28px Microsoft YaHei";

  ctx.textBaseline = "middle";

  ctx.fillText(
    marker.name2 || marker.name || "医院",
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
  // 当前距离
  // =========================

  ctx.font = "23px Microsoft YaHei";

  // 文字阴影
  ctx.shadowColor = "rgba(7, 215, 255, 1)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetX = 3;
  ctx.shadowOffsetY = 5;


  ctx.fillStyle = textColor;


  ctx.fillText(
    "当前距离 ：",
    34,
    108,
  );

  ctx.fillStyle = "#b8efff";
  // ctx.font = "20px Microsoft YaHei";

  ctx.fillText(
    marker.distance || "9.8km",
    165,
    108,
  );


  // =========================
  // 预计用时
  // =========================

  ctx.fillStyle = textColor;

  ctx.fillText(
    "预估用时：",
    370,
    108,
  );
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.font = "23px Microsoft YaHei";
  // 时间框
  const timeText = marker.estimatedTime || "12分钟";

  const timeBoxX = 500;
  const timeBoxY = 88;
  const timeBoxWidth = 91;
  const timeBoxHeight = 35;

  // 边框
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;

  drawRoundRect(
    ctx,
    timeBoxX,
    timeBoxY,
    timeBoxWidth,
    timeBoxHeight,
    4,
  );

  // 背景
  ctx.fillStyle = "rgba(13, 92, 122, 0.75)";
  ctx.fill();

  // 边框
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // 时间文字
  ctx.fillStyle = "#d8f6ff";
  ctx.font = "20px Microsoft YaHei";

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillText(
    timeText,
    timeBoxX + timeBoxWidth / 2,
    timeBoxY + timeBoxHeight / 2 + 2,
  );

  // 恢复 Canvas 默认状态
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // =========================
  // 左侧图片
  // =========================

  const imageX = 34;
  const imageY = 145;
  const imageWidth = 120;
  const imageHeight = 120;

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

  ctx.strokeStyle = "rgba(95, 190, 220, 0.5)";
  ctx.lineWidth = 1;

  ctx.strokeRect(
    imageX,
    imageY,
    imageWidth,
    imageHeight,
  );

  // =========================
  // 右侧信息
  // =========================

  const infoX = 190;

  ctx.font = "22px Microsoft YaHei";

  ctx.fillStyle = textColor;

  ctx.fillText(
    `资源类型：${marker.resourceType || "医疗救援医院"}`,
    infoX,
    163,
  );

  ctx.fillText(
    `联系方式：${marker.contact || "急救中心"}`,
    infoX,
    205,
  );

  ctx.fillText(
    `单位地址：${marker.address || "浦江县人民医院"}`,
    infoX,
    247,
  );

  // =========================
  // 正在救援按钮
  // =========================

  const buttonWidth = 140;
  const buttonHeight = 50;

  const buttonX = width - buttonWidth - 35;
  const buttonY = 290;

  drawRoundRect(
    ctx,
    buttonX,
    buttonY,
    buttonWidth,
    buttonHeight,
    5,
  );

  const buttonGradient = ctx.createLinearGradient(
    buttonX,
    buttonY,
    buttonX,
    buttonY + buttonHeight,
  );

  buttonGradient.addColorStop(
    0,
    "#127BC0",
  );

  buttonGradient.addColorStop(
    1,
    "#06B2BE",
  );

  ctx.fillStyle = buttonGradient;

  ctx.fill();

  ctx.strokeStyle = "#20d1f2";
  ctx.lineWidth = 1;

  ctx.stroke();

  ctx.fillStyle = "#ffffff";

  ctx.font = "bold 22px Microsoft YaHei";

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillText(
    marker.rescueStatus || "正在救援",
    buttonX + buttonWidth / 2,
    buttonY + buttonHeight / 2,
  );

  // 恢复
  ctx.textAlign = "left";

  // =========================
  // 底部装饰
  // =========================

  // ctx.beginPath();

  // ctx.moveTo(0, height - 65);

  // ctx.lineTo(70, height - 65);

  // ctx.lineTo(95, height - 20);

  // ctx.lineTo(125, height - 20);

  // ctx.lineTo(145, height - 65);

  // ctx.lineTo(270, height - 65);

  // ctx.lineTo(290, height - 35);

  // ctx.strokeStyle = "rgba(15, 145, 181, 0.28)";

  // ctx.lineWidth = 10;

  // ctx.stroke();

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

  popup.style.transform = "translate(-84%, -132%) ";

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

  // 关闭旧弹窗时会自增 token，这里取当前值作为本次创建的身份，
  // 后续每个 await 之后都要校验，过期就整体放弃。
  const renderToken = emergencyPopupRenderToken;


  // =========================
  // 加载弹窗图片
  // =========================

  let popupImage: HTMLImageElement | undefined;
  let popupBackgroundImage: HTMLImageElement | undefined;

  const imageUrl =
    marker.popupImageUrl ||
    marker.url;

  if (imageUrl) {
    try {
      popupImage = await loadFireStationSignImage(imageUrl);
    } catch (error) {
      console.warn(
        "弹窗图片加载失败：",
        imageUrl,
        error,
      );
    }
  }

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

  const popupCanvas = createEmergencyPopupCanvas(
    marker,
    popupImage,
    popupBackgroundImage,
  );


  // 点击 Canvas 关闭
  popupCanvas.style.pointerEvents = "auto";
  popupCanvas.style.cursor = "pointer";

  popupCanvas.addEventListener("click", (event) => {
    const rect = popupCanvas.getBoundingClientRect();

    const x = (event.clientX - rect.left) / 0.574;
    const y = event.clientY - rect.top;

    if (
      x >= 520 &&
      x <= 620 &&
      y >= 0 &&
      y <= 60
    ) {
      removeEmergencyPopup(viewer);
    }
  });
  // emergencyPopupEntity = viewer.entities.add({
  //   id: EMERGENCY_MARKER_POPUP_ID,

  //   position: createMarkerPosition(marker),

  //   billboard: {
  //     image: popupCanvas,

  //     // Canvas 实际尺寸
  //     width: 620,
  //     height: 421,
  //     scale: 0.6,
  //     verticalOrigin:
  //       Cesium.VerticalOrigin.BOTTOM,

  //     horizontalOrigin:
  //       Cesium.HorizontalOrigin.CENTER,

  //     // 弹窗向上抬高
  //     pixelOffset:
  //       new Cesium.Cartesian2(0, -35),

  //     heightReference:
  //       Cesium.HeightReference.NONE,

  //     // 不被建筑物遮挡
  //     disableDepthTestDistance:
  //       Number.POSITIVE_INFINITY,

  //     // 防止距离远的时候突然缩小
  //     scaleByDistance: undefined,
  //   },
  // });
  const popup = createEmergencyPopupDom(
    viewer,
    marker,
    popupCanvas,
  );

  bindEmergencyPopupPosition(
    viewer,
    marker,
  );

  viewer.scene.requestRender();
};

const setupEmergencyMarkerClick = (viewer: Cesium.Viewer) => {
  if (emergencyClickHandler && !emergencyClickHandler.isDestroyed()) {
    emergencyClickHandler.destroy();
  }

  emergencyClickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
  emergencyClickHandler.setInputAction(
    (event: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {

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

      const entityId = entity.id;
      if (typeof entityId !== "string" || !entityId.startsWith(EMERGENCY_MARKER_PREFIX)) {
        return;
      }

      const marker = emergencyMarkers.find(
        (item) => entityId === createEmergencyMarkerEntityId(item, "billboard"),
      );
      if (!marker) {
        return;
      }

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

  // scene.pick 接收的是 CSS 像素（内部会再乘 pixelRatio），
  // 所以这里用 clientWidth/clientHeight，不能用受设备像素比影响的 canvas.width。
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

export const addEmergencyMarkers = async (viewer: Cesium.Viewer) => {
  if (!viewer || viewer.isDestroyed()) return;

  const renderToken = ++emergencyMarkerRenderToken;
  removeExistingEmergencyMarkers(viewer);



  if (renderToken !== emergencyMarkerRenderToken || viewer.isDestroyed()) return;

  // 先并行把图标加载完：原来在 for 里逐个 await，点位数一多会明显变慢；
  // 单张失败只跳过该点位，不再让后面的点位一起消失。
  const signImages = await Promise.all(
    emergencyMarkers.map(async (marker) => {
      try {
        return await loadFireStationSignImage(marker.url);
      } catch (error) {
        console.error(`应急点位图标加载失败：${marker.id}`, error);
        return null;
      }
    }),
  );

  if (renderToken !== emergencyMarkerRenderToken || viewer.isDestroyed()) return;

  emergencyMarkers.forEach((marker, index) => {
    const fireStationSignImage = signImages[index];
    if (!fireStationSignImage) return;

    const useAbsoluteHeight = hasAbsoluteHeight(marker);
    const groundPosition = createGroundPosition(marker);
    const markerPosition = createMarkerPosition(marker);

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
        // 默认不偏移，让图片中心正对 markerPosition。
        pixelOffset: createPixelOffset(marker.billboardPixelOffset, [0, 0]),
        // 以图片垂直中心作为锚点。
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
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


    const color = getGovernmentMarkerColor();

    // if (useAbsoluteHeight) {
    //   viewer.entities.add({
    //     id: createEmergencyMarkerEntityId(marker, "line"),
    //     name: `${marker.name}引导线`,
    //     polyline: {
    //       positions: [groundPosition, markerPosition],
    //       width: 2,
    //       material: color.withAlpha(0.9),
    //       clampToGround: false,
    //     },
    //   });
    // }

    // viewer.entities.add({
    //   id: createEmergencyMarkerEntityId(marker, "point"),
    //   name: `${marker.name}底点`,
    //   position: groundPosition,
    //   point: {
    //     pixelSize: 10,
    //     color,
    //     outlineColor: Cesium.Color.WHITE,
    //     outlineWidth: 2,
    //     heightReference: useAbsoluteHeight ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
    //     disableDepthTestDistance: Number.POSITIVE_INFINITY,
    //   },
    // });

    // viewer.entities.add({
    //   id: createEmergencyMarkerEntityId(marker, "label"),
    //   name: marker.name,
    //   position: markerPosition,
    //   properties: {
    //     address: marker.address ?? "",
    //     sourceNote: marker.sourceNote,
    //     type: marker.type,
    //   },
    //   label: {
    //     text: marker.name,
    //     font: "bold 18px Microsoft YaHei",
    //     fillColor: Cesium.Color.WHITE,
    //     outlineColor: Cesium.Color.fromCssColorString(MARKER_DARK),
    //     outlineWidth: 3,
    //     style: Cesium.LabelStyle.FILL_AND_OUTLINE,
    //     showBackground: true,
    //     backgroundColor: Cesium.Color.fromCssColorString(MARKER_DARK).withAlpha(0.82),
    //     backgroundPadding: new Cesium.Cartesian2(10, 7),
    //     pixelOffset: createPixelOffset(marker.labelPixelOffset, [0, 0]),
    //     verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
    //     horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
    //     heightReference: useAbsoluteHeight ? Cesium.HeightReference.NONE : Cesium.HeightReference.RELATIVE_TO_GROUND,
    //     scaleByDistance: MARKER_SCALE_BY_DISTANCE,
    //     disableDepthTestDistance: Number.POSITIVE_INFINITY,
    //   },
    // });
  });

  setupEmergencyMarkerClick(viewer);
  viewer.scene.requestRender();
};

export const changeEmergenStatus = (viewer: Cesium.Viewer, status: boolean, statusName: string) => {

  removeEmergencyPopup(viewer);

  emergencyMarkers.forEach(e => {
    if (e.stationName == statusName) {
      e.rescueStatus = status ? '正在救援' : '时刻准备中'
    }
  })

}

export const clearEmergencyMarkers = (viewer: Cesium.Viewer) => {
  if (!viewer || viewer.isDestroyed()) return;

  emergencyMarkerRenderToken += 1;
  removeExistingEmergencyMarkers(viewer);
  removeEmergencyPopup(viewer);
  destroyEmergencyMarkerClick();
  viewer.scene.requestRender();
};
