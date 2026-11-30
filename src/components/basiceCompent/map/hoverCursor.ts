import * as Cesium from "cesium";

/**
 * 统一的画布悬浮光标管理。
 *
 * 背景：道闸、周界等模块各自监听 MOUSE_MOVE 并直接写 canvas.style.cursor，
 * 多个模块同时存在时，一个判“手型”、另一个判“箭头”，会互相覆盖，
 * 表现为光标在手型和箭头之间高频闪烁。
 *
 * 这里收敛成：一个 viewer 只挂一个 MOUSE_MOVE 监听，汇总所有模块的可点击判定，
 * 每次只写一次 cursor。业务模块只负责注册自己的判定函数。
 * 同一次判定内 scene.pick 只执行一次，避免多个模块重复触发拾取渲染。
 */

type HoverContext = {
    viewer: Cesium.Viewer;
    /** 已按 client 尺寸换算过的画布坐标，可直接传给 scene.pick */
    canvasPosition: Cesium.Cartesian2;
    /** 本轮判定共享的拾取结果，最多触发一次 scene.pick */
    pick: () => any;
};

export type HoverPredicate = (context: HoverContext) => boolean;

type HoverEntry = {
    handler: Cesium.ScreenSpaceEventHandler | null;
    predicates: Set<HoverPredicate>;
    timer: number | null;
    /** 待处理的鼠标位置（未经换算的原始事件坐标） */
    pendingPosition: Cesium.Cartesian2 | null;
    /** 最近一次处理的鼠标位置，用于注销判定后重算光标 */
    lastWindowPosition: Cesium.Cartesian2 | null;
    lastCheckTime: number;
};

// 50ms 节流：scene.pick 每次都是一次渲染 pass，不能跟着 mousemove 全量跑。
const HOVER_CHECK_INTERVAL = 50;
const entries = new WeakMap<Cesium.Viewer, HoverEntry>();

// v-scale-screen 会用 CSS transform 缩放画布，事件坐标需要按 client 尺寸换算，
// 与 scene.pick 要求的 CSS 像素基准保持一致。
const getCanvasPosition = (
    viewer: Cesium.Viewer,
    position: Cesium.Cartesian2,
) => {
    const canvas = viewer.scene.canvas;
    const rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) {
        return Cesium.Cartesian2.clone(position);
    }

    return new Cesium.Cartesian2(
        position.x * (canvas.clientWidth / rect.width),
        position.y * (canvas.clientHeight / rect.height),
    );
};

const writeCursor = (viewer: Cesium.Viewer, pointer: boolean) => {
    if (viewer.isDestroyed()) return;

    const canvas = viewer.scene.canvas;
    const cursor = pointer ? "pointer" : "";

    if (canvas.style.cursor !== cursor) {
        canvas.style.cursor = cursor;
    }
};

const evaluate = (
    viewer: Cesium.Viewer,
    entry: HoverEntry,
    position: Cesium.Cartesian2,
) => {
    if (viewer.isDestroyed()) return;

    entry.lastWindowPosition = Cesium.Cartesian2.clone(position);

    const canvasPosition = getCanvasPosition(viewer, position);

    // 多个判定共享同一次拾取，避免在 4K 画布上重复渲染拾取帧。
    let picked: any;
    let hasPicked = false;
    const pick = () => {
        if (!hasPicked) {
            picked = viewer.scene.pick(canvasPosition);
            hasPicked = true;
        }
        return picked;
    };

    let clickable = false;

    for (const predicate of entry.predicates) {
        if (predicate({ viewer, canvasPosition, pick })) {
            clickable = true;
            break;
        }
    }

    writeCursor(viewer, clickable);
};

const destroyEntry = (viewer: Cesium.Viewer, entry: HoverEntry) => {
    if (entry.handler && !entry.handler.isDestroyed()) {
        entry.handler.destroy();
    }
    entry.handler = null;

    if (entry.timer !== null) {
        clearTimeout(entry.timer);
        entry.timer = null;
    }

    entry.pendingPosition = null;
    entry.lastWindowPosition = null;

    entries.delete(viewer);
    writeCursor(viewer, false);
};

const createEntry = (viewer: Cesium.Viewer): HoverEntry => {
    const entry: HoverEntry = {
        handler: null,
        predicates: new Set(),
        timer: null,
        pendingPosition: null,
        lastWindowPosition: null,
        lastCheckTime: 0,
    };

    entry.handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    entry.handler.setInputAction(
        (movement: Cesium.ScreenSpaceEventHandler.MotionEvent) => {
            entry.pendingPosition = Cesium.Cartesian2.clone(movement.endPosition);

            if (entry.timer !== null) return;

            // 尾触发：即使鼠标停住不动，最后一次移动也会在节流结束后生效。
            const delay = Math.max(
                0,
                HOVER_CHECK_INTERVAL - (performance.now() - entry.lastCheckTime),
            );

            entry.timer = window.setTimeout(() => {
                entry.timer = null;
                entry.lastCheckTime = performance.now();

                const pending = entry.pendingPosition;
                entry.pendingPosition = null;

                if (!pending) return;
                evaluate(viewer, entry, pending);
            }, delay);
        },
        Cesium.ScreenSpaceEventType.MOUSE_MOVE,
    );

    return entry;
};

/**
 * 注册一个可点击判定，返回注销函数。
 * 同一 viewer 上的所有判定会合并计算，只有全部命中失败才会恢复箭头光标。
 */
export const registerHoverPredicate = (
    viewer: Cesium.Viewer,
    predicate: HoverPredicate,
) => {
    let entry = entries.get(viewer);

    if (!entry) {
        entry = createEntry(viewer);
        entries.set(viewer, entry);
    }

    entry.predicates.add(predicate);
    const currentEntry = entry;

    return () => {
        const current = entries.get(viewer);
        if (!current || current !== currentEntry) return;

        current.predicates.delete(predicate);

        if (current.predicates.size > 0) {
            // 还有其它模块在用：按最后一次鼠标位置重算，避免光标停留在旧状态。
            if (current.lastWindowPosition) {
                evaluate(viewer, current, current.lastWindowPosition);
            }
            return;
        }

        destroyEntry(viewer, current);
    };
};
