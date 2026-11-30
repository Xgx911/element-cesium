import * as Cesium from "cesium";
// 1. 在全局或组件外部声明一个变量，用来保存当前铁轨的 Primitive 集合
let currentRailCollection: Cesium.PrimitiveCollection | null = null;
const railRouteIds = new Set<string>();
const RAIL_ROUTE_WIDTH = 4.0;
const RAIL_ROUTE_COLOR = "#CDD0D4";
const RAIL_ROUTE_GAP_COLOR = "#646668";
const RAIL_ROUTE_DASH_LENGTH = 50.0;

const clearRailRoutes = (viewer: Cesium.Viewer) => {
  // --- 旧的 Entity 清理逻辑保留 ---
  if (typeof railRouteIds !== 'undefined' && railRouteIds.forEach) {
    railRouteIds.forEach((id) => {
      viewer.entities.removeById(id);
    });
    railRouteIds.clear();
  }

  // --- 【完善】针对底层 Primitive 集合的彻底销毁与显存释放 ---
  if (currentRailCollection && !viewer.isDestroyed()) {
    // 从场景中移除该集合
    viewer.scene.primitives.remove(currentRailCollection);
    
    // 显式销毁集合，通知 WebGL 释放底层显存，防止多次来回加载导致浏览器爆显存
    if (!currentRailCollection.isDestroyed()) {
      currentRailCollection.destroy();
    }
    
    // 置空引用
    currentRailCollection = null;
    // console.log("🧹 铁轨底层 Primitive 资源已彻底销毁释放！");
  }
};

const drawRailRoute = async (viewer: Cesium.Viewer, lineList: any[]) => {
  // 每次进入先执行完善后的清除函数
  clearRailRoutes(viewer);
  
  let startTime = performance.now();
  // console.log(`🚀 开始异步加载大数据线段...${startTime}`);
  
  const rawRouteList = lineList; // 2000条原始数据
  const chunkSize = 30;          // 每批次处理的线段数量
  let currentIndex = 0;

  // 2. 将新创建的集合赋值给外部变量
  currentRailCollection = viewer.scene.primitives.add(new Cesium.PrimitiveCollection());

  // 镜像记录当前分片的集合引用，用于在异步计算中做熔断安全保护
  const thisCollection = currentRailCollection;

  function processNextChunk() {
    // 【异步安全熔断】：如果用户在 2000 条线还没加载完时就点了清除/刷新，
    // 此时 thisCollection 会被销毁，下面这行判断能立刻掐断后续未执行的 setTimeout，防止脏数据继续渲染
    if (!currentRailCollection || currentRailCollection !== thisCollection || thisCollection.isDestroyed()) {
      // console.log("🛑 检测到铁轨已被清理，终止后续异步切片渲染。");
      return;
    }

    if (currentIndex >= rawRouteList.length) {
      // console.log("🚀 所有大数据线段异步加载完成！");
      return;
    }

    const instances = [];
    const endIndex = Math.min(currentIndex + chunkSize, rawRouteList.length);

    // 只处理当前批次的数据
    for (let i = currentIndex; i < endIndex; i++) {
      const route = rawRouteList[i];
      const degreesArray = [];

      route.forEach(point => {
        if (typeof point?.lng === "number" && typeof point?.lat === "number") {
          degreesArray.push(point.lng, point.lat);
        }
      });

      if (degreesArray.length >= 4) {
        const positions = Cesium.Cartesian3.fromDegreesArray(degreesArray);
        instances.push(new Cesium.GeometryInstance({
          geometry: new Cesium.GroundPolylineGeometry({
            positions: positions,
            width: RAIL_ROUTE_WIDTH
          }),
          id: `rail-${i}`
        }));
      }
    }

    // 将这一批次的线打包塞进底层
    if (instances.length > 0) {
      const chunkPrimitive = new Cesium.GroundPolylinePrimitive({
        geometryInstances: instances,
        appearance: new Cesium.PolylineMaterialAppearance({
          material: Cesium.Material.fromType(Cesium.Material.PolylineDashType, {
            color: Cesium.Color.fromCssColorString(RAIL_ROUTE_COLOR),
            gapColor: Cesium.Color.fromCssColorString(RAIL_ROUTE_GAP_COLOR),
            dashLength: RAIL_ROUTE_DASH_LENGTH
          })
        }),
        asynchronous: true,
        allowPicking: false,
        releaseGeometryInstances: true,
      });
      
      thisCollection.add(chunkPrimitive);
    }

    // 递增索引
    currentIndex = endIndex;

    // 将下一批的操作丢到下一个事件循环，让出主线程给浏览器画地图
    setTimeout(processNextChunk, 0);
  }

  // 启动异步链条
  processNextChunk();

  let endTime = performance.now();
  // console.log(`🚀 异步加载大数据线段耗时: ${endTime - startTime} ms,${endTime}`);
};

export { drawRailRoute, clearRailRoutes };
