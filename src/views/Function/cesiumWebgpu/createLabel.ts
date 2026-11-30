import * as Cesium from "cesium";

let labelDoubleClickHandler: Cesium.ScreenSpaceEventHandler | null = null;
// 持有标注集合的引用，重复调用 createMapLabel 时才能把上一批回收掉。
let labelBillboardCollection: Cesium.BillboardCollection | null = null;
const labelEntities = new Map<string, Cesium.Entity>();

// beforeModalShow 为 true 的标注：初始隐藏，相机放大到一定高度才显示，缩小回去则隐藏
let beforeShowBillboards: Cesium.Billboard[] = [];

const createLabelCanvas = (text: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 140;

    const ctx = canvas.getContext("2d");
    if (!ctx) return canvas;

    const x = 40;
    const y = 30;
    const w = 280;
    const h = 70;

    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const skew = -Math.tan((20 * Math.PI) / 180);

    ctx.save();
    ctx.transform(1, 0, skew, 1, 25, 0);

    // =========================
    // 🎯 背景渐变（上 → 下）
    // =========================
    const gradient = ctx.createLinearGradient(x, y, x, y + h);
    gradient.addColorStop(0, ['段本部', '天府所'].includes(text) ? "rgba(22, 64, 93, 0.9)" : "rgba(90, 107, 120, 0.9)");
    gradient.addColorStop(0.4, ['段本部', '天府所'].includes(text) ? "rgba(22, 63, 90, 0.9)" : "rgba(90, 107, 120, 0.9)");
    gradient.addColorStop(0.8, ['段本部', '天府所'].includes(text) ? "rgba(20, 87, 124, 0.9)" : "rgba(90, 107, 120, 0.9)");
    gradient.addColorStop(1, ['段本部', '天府所'].includes(text) ? "rgba(19, 92, 133, 0.9)" : "rgba(90, 107, 120, 0.9)");
    const strokeGradient = ctx.createLinearGradient(
        x,
        y,
        x,
        y + h
    );
    strokeGradient.addColorStop(0, "rgba(104,186,240,0.9)");
    strokeGradient.addColorStop(1, "rgba(17,129,195,0.9)");
    roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = gradient;
    ctx.fill();
    // =========================
    // 边框
    // =========================
    ctx.strokeStyle = strokeGradient;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
    ctx.font = "bold 32px Microsoft YaHei";
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, 65);
    return canvas;
};


const roundRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
) => {

    ctx.moveTo(x + radius, y);

    ctx.lineTo(x + width - radius, y);

    ctx.quadraticCurveTo(
        x + width,
        y,
        x + width,
        y + radius
    );

    ctx.lineTo(
        x + width,
        y + height - radius
    );

    ctx.quadraticCurveTo(
        x + width,
        y + height,
        x + width - radius,
        y + height
    );

    ctx.lineTo(x + radius, y + height);

    ctx.quadraticCurveTo(
        x,
        y + height,
        x,
        y + height - radius
    );

    ctx.lineTo(x, y + radius);

    ctx.quadraticCurveTo(
        x,
        y,
        x + radius,
        y
    );

    ctx.closePath();
};



const getClickCoordinates = (
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2,
) => {
    const canvasPosition = getCanvasPickPosition(viewer, position);
    let cartesian: Cesium.Cartesian3 | undefined;

    if (viewer.scene.pickPositionSupported) {
        cartesian = viewer.scene.pickPosition(canvasPosition);
    }

    if (!cartesian) {
        const pickRay = viewer.camera.getPickRay(canvasPosition);
        if (pickRay) {
            cartesian = viewer.scene.globe.pick(pickRay, viewer.scene);
        }
    }

    if (!cartesian) {
        cartesian = viewer.camera.pickEllipsoid(
            canvasPosition,
            viewer.scene.globe.ellipsoid,
        );
    }

    if (!cartesian) return null;

    const cartographic = Cesium.Cartographic.fromCartesian(cartesian);
    return {
        lng: Cesium.Math.toDegrees(cartographic.longitude),
        lat: Cesium.Math.toDegrees(cartographic.latitude),
        height: cartographic.height,
    };
};

const getCanvasPickPosition = (
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2,
) => {
    const canvas = viewer.scene.canvas;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
        return Cesium.Cartesian2.clone(position);
    }

    // Cesium 的拾取接口接收窗口坐标；canvas.width/height 是绘图缓冲区尺寸，
    // 会随设备像素比和浏览器缩放变化，跨设备使用会造成点击位置偏移。
    const scaleX = canvas.clientWidth / rect.width;
    const scaleY = canvas.clientHeight / rect.height;

    return new Cesium.Cartesian2(position.x * scaleX, position.y * scaleY);
};

const getRoutePositionsList = (): Cesium.Cartesian3[][] => {
    return lineList1
        .map((line) => {
            const degrees = line.flatMap((point) => {
                if (
                    typeof point?.lng !== "number" ||
                    typeof point?.lat !== "number"
                ) {
                    return [];
                }

                return [point.lng, point.lat];
            });

            if (degrees.length < 4) {
                return null;
            }

            return Cesium.Cartesian3.fromDegreesArray(degrees);
        })
        .filter(
            (
                positions,
            ): positions is Cesium.Cartesian3[] =>
                positions !== null
        );
};




export const createMapLabel = async (
    viewer: Cesium.Viewer,
    buildList: any[],
    onLabelClick?: (build: any) => void
) => {
    if (!viewer || viewer.isDestroyed()) return;

    labelEntities.clear();
    beforeShowBillboards = [];

    // 上一次创建的标注集合要先从场景移除，否则重复调用会不断堆积 billboard。
    if (labelBillboardCollection && !viewer.isDestroyed()) {
        viewer.scene.primitives.remove(labelBillboardCollection);
    }

    const billboardCollection = viewer.scene.primitives.add(
        new Cesium.BillboardCollection()
    );
    labelBillboardCollection = billboardCollection;

    // 保存标签对应的建筑数据
    const buildMap = new Map<string, any>();

    for (const build of buildList) {
        if (build.labelShow === false) {
            continue;
        }

        const beforeHidden = build.beforeModalShow === true;

        // 只保存需要响应点击的标签
        if (beforeHidden) {
            buildMap.set(String(build.id), build);
        }

        const position = Cesium.Cartesian3.fromDegrees(
            build.marklng,
            build.marklat,
            build.height + 50
        );

        // 点位
        const pointBillboard = billboardCollection.add({
            id: build.id,
            position,
            image: `${globelvar.projectUrl}/markPoint1.png`,
            scale: 0.4,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            show: !beforeHidden,
        });

        // 文字标签
        const labelBillboard = billboardCollection.add({
            id: build.id,
            position,
            image: createLabelCanvas(build.name),
            width: 220,
            height: 90,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, -20),
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(
                400,
                1.25,
                4000,
                0.65
            ),
            show: !beforeHidden,
        });

        if (beforeHidden) {
            beforeShowBillboards.push(
                pointBillboard,
                labelBillboard
            );
        }
    }

    // 清理旧的点击事件，避免重复监听
    if (labelDoubleClickHandler) {
        labelDoubleClickHandler.destroy();
        labelDoubleClickHandler = null;
    }

    labelDoubleClickHandler = new Cesium.ScreenSpaceEventHandler(
        viewer.scene.canvas
    );

    // 点击标签事件
    labelDoubleClickHandler.setInputAction(
        (event: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {

            const canvasPosition = getCanvasPickPosition(viewer, event.position);


            try {
                const coordinates = getClickCoordinates(viewer, event.position);
                if (!coordinates) return;

                console.log(coordinates, "地图点击坐标", {
                    lng: Number(coordinates.lng.toFixed(6)),
                    lat: Number(coordinates.lat.toFixed(6)),
                    height: Number(coordinates.height.toFixed(2)),
                });
            } catch (error) {

            }

            const picked = viewer.scene.pick(canvasPosition);
            if (!Cesium.defined(picked)) return;

            // 只处理本次创建的 BillboardCollection
            // if (picked.primitive !== billboardCollection) return;

            const pickedId = picked.id;

            if (pickedId === undefined || pickedId === null) return;

            const build = buildMap.get(String(pickedId));

            // 只响应 beforeModalShow: true 的标签
            if (!build) return;

            // 抛出点击事件，返回完整建筑数据
            onLabelClick?.(build);

        },
        Cesium.ScreenSpaceEventType.LEFT_CLICK
    );
};

// 显示/隐藏 beforeModalShow 为 true 的标注
export const setBeforeModalLabelsVisible = (visible: boolean) => {
    beforeShowBillboards.forEach((billboard) => {
        billboard.show = visible;
    });
}

export const doubleClickDest = () => {
    if (labelDoubleClickHandler) {
        labelDoubleClickHandler.destroy();
        labelDoubleClickHandler = null;
    }
    // viewer 销毁时 primitive 已随场景释放，这里只清引用，避免下次挂载误用旧集合。
    labelBillboardCollection = null;
    beforeShowBillboards = [];
}

