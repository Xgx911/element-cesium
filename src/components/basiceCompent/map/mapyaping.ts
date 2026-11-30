import * as Cesium from "cesium";

export interface FlattenPoint {
  lng: number;
  lat: number;
}

export interface FlattenOptions {
  lineList: FlattenPoint[];
  targetHeight: number;
}

// 扩展 Cesium 内部未公开的私有属性 TS 声明
interface TerrainDataExt extends Cesium.TerrainData {
  _quantizedVertices?: Uint16Array;
  _minimumHeight: number;
  _maximumHeight: number;
  _boundingSphere3D?: unknown;
  _orientedBoundingBox?: unknown;
  _cachedMesh?: unknown;
  _occluderVertexCount?: number;
  // 内存备份属性
  _backupVertices?: Uint16Array;
  _backupMinH?: number;
  _backupMaxH?: number;
}

// 射线法判断点是否在多边形内部
function isPointInPolygon(lng: number, lat: number, polygon: FlattenPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng, yi = polygon[i].lat;
    const xj = polygon[j].lng, yj = polygon[j].lat;

    const intersect = ((yi > lat) !== (yj > lat))
      && (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export const useTerrainFlatten = async (
  viewer: Cesium.Viewer,
  terrainProvider: Cesium.TerrainProvider,
  lineList: FlattenPoint[],
  targetHeight: number
) => {
  // 1. 强制提升地形网格分辨率（核心：防止边缘模糊和范围过大）
  viewer.scene.globe.maximumScreenSpaceError = 1.0;

  // 2. 计算多边形外包围盒
  let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
  const polygonHierarchy: number[] = [];
  for (const pt of lineList) {
    if (pt.lng < minLng) minLng = pt.lng;
    if (pt.lng > maxLng) maxLng = pt.lng;
    if (pt.lat < minLat) minLat = pt.lat;
    if (pt.lat > maxLat) maxLat = pt.lat;
    polygonHierarchy.push(pt.lng, pt.lat);
  }

  // // 3. 动态绘制红色边界线框
  // viewer.entities.add({
  //   polygon: {
  //     hierarchy: Cesium.Cartesian3.fromDegreesArray(polygonHierarchy),
  //     height: targetHeight,
  //     outline: true,
  //     outlineColor: Cesium.Color.RED,
  //     outlineWidth: 3.0,
  //     fill: false
  //   }
  // });

  // ================== CPU 物理网格高度拦截与重写 ==================
  // 同一个 provider 只允许包装一次：反复调用会形成层层嵌套的 requestTileGeometry，
  // 每个瓦片请求都要重复跑一遍压平计算，而且无法还原原始实现。
  const patchableProvider = terrainProvider as Cesium.TerrainProvider & {
    __flattenPatched?: boolean;
  };
  if (patchableProvider.__flattenPatched) {
    viewer.scene.requestRender();
    return;
  }
  patchableProvider.__flattenPatched = true;

  const originalRequestTileGeometry = terrainProvider.requestTileGeometry;

  // 🛠️ 修复 1：默认开启压平控制
  const isFlattenEnabled = true;

  // 🛠️ 修复 2：建立局域网/自建地形内存高速缓存，防止多次强制刷新时请求死循环
  const terrainMemoryCache = new Map<string, TerrainDataExt>();
  terrainProvider.requestTileGeometry = async function (x, y, level, request) {
    const promise = originalRequestTileGeometry.call(this, x, y, level, request);
    if (!promise) return promise;
    const terrainData = await promise;

    // 2. 如果开启了压平，无论相机视野在哪，都执行计算
    if (!terrainData || !isFlattenEnabled) return terrainData;

    // 3. 只有在瓦片完全落在边界盒范围内时才处理（这是必要的性能优化）
    // 注意：这里移除了“视野过滤”，改为“空间范围过滤”
    const rectangle = this.tilingScheme.tileXYToRectangle(x, y, level);
    const w = Cesium.Math.toDegrees(rectangle.west);
    const e = Cesium.Math.toDegrees(rectangle.east);
    const s = Cesium.Math.toDegrees(rectangle.south);
    const n = Cesium.Math.toDegrees(rectangle.north);

    // 如果瓦片完全在我们要压平的区域外，直接返回，避免浪费计算
    if (w > maxLng || e < minLng || s > maxLat || n < minLat) {
      return terrainData;
    }
    if (terrainData._quantizedVertices) {
      const qVertices = terrainData._quantizedVertices;
      const vertexCount = qVertices.length / 3;

      const uBuffer = qVertices.subarray(0, vertexCount);
      const vBuffer = qVertices.subarray(vertexCount, 2 * vertexCount);
      const hBuffer = qVertices.subarray(2 * vertexCount, 3 * vertexCount);

      let minH = terrainData._minimumHeight;
      let maxH = terrainData._maximumHeight;

      const newMinH = Math.min(minH, targetHeight);
      const newMaxH = Math.max(maxH, targetHeight);

      if (newMinH !== minH || newMaxH !== maxH) {
        for (let i = 0; i < vertexCount; i++) {
          const absH = minH + (hBuffer[i] / 32767) * (maxH - minH);
          hBuffer[i] = Math.round((absH - newMinH) / (newMaxH - newMinH) * 32767);
        }
        terrainData._minimumHeight = newMinH;
        terrainData._maximumHeight = newMaxH;
        minH = newMinH;
        maxH = newMaxH;
      }

      let modifiedCount = 0;
      const targetUint16 = Math.round((targetHeight - minH) / (maxH - minH) * 32767);

      // 过滤掉瓦片边缘的“裙边”顶点，保证地形下凹时边缘齐整
      const occluderVertexCount = terrainData._occluderVertexCount || vertexCount;

      for (let i = 0; i < occluderVertexCount; i++) {
        const u = uBuffer[i];
        const v = vBuffer[i];

        const lng = w + (u / 32767) * (e - w);
        const lat = s + (v / 32767) * (n - s);

        // 快速 BBox 过滤
        if (lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat) {
          // 精准多边形包含判断
          if (isPointInPolygon(lng, lat, lineList)) {
            hBuffer[i] = targetUint16;
            modifiedCount++;
          }
        }
      }

      if (modifiedCount > 0) {
        // console.log(`[物理压平成功] 瓦片层级L:${level} 修改了 ${modifiedCount} 个内部网格顶点。`);
        terrainData._boundingSphere3D = undefined;
        terrainData._orientedBoundingBox = undefined;
        terrainData._cachedMesh = undefined;
      }
    }
    return terrainData;
  };

  // 强刷管线函数
  function forceRefresh() {
    // const surface = (viewer.scene.globe as any)._surface;
    // if (surface) {
    //   surface._tilesToRender.forEach((tile: any) => {
    //     if (typeof tile.freeResources === 'function') tile.freeResources();
    //   });
    //   if (surface._tileLoadSchedulingQueue) {
    //     surface._tileLoadSchedulingQueue.clear();
    //   }
    // }
    // viewer.scene.globe.shapeDirty = true;

    // // 微调相机诱发LOD网格重算
    // viewer.camera.moveUp(0.01);
    // viewer.camera.moveDown(0.01);
    // viewer.scene.requestRender();

    // 1. 这种方法会清除 Globe 的所有缓存，强制重新请求瓦片
    // viewer.scene.globe.reload();

    // 2. 强制请求一次重绘
    viewer.scene.requestRender();
  }

  // 触发刷新
  forceRefresh();
};