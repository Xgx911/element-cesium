import * as Cesium from "cesium";

/**
 * 楼层展开/合并动画控制器（完美修复：不管怎么纠偏旋转，均严格垂直地表上下移动）
 * @param floors 加载好的多层 tileset 数组
 * @param isExpand true 为展开，false 为合并
 * @param gap 展开时每层之间的额外间距（米）
 * @param duration 动画持续时间（毫秒）
 */
export const animateFloors = (
  floors: any[],
  isExpand: boolean,
  gap: number = 10,
  duration: number = 1200
) => {
  const startTime = performance.now();
  const scratchOffset = new Cesium.Cartesian3();

  const updateFrame = (currentTime: number) => {
    const elapsed = currentTime - startTime;
    let progress = Math.min(elapsed / duration, 1);
    progress = progress * (2 - progress); // easeOutQuad

    floors.forEach((tileset) => {
      const targetZOffset = tileset.floorIndex * gap;
      const startZ = isExpand ? 0 : targetZOffset;
      const endZ = isExpand ? targetZOffset : 0;
      const currentZ = startZ + (endZ - startZ) * progress;

      const trueNormal = tileset.customUpNormal || Cesium.Cartesian3.UNIT_Z;
      Cesium.Cartesian3.multiplyByScalar(trueNormal, currentZ, scratchOffset);
      const worldTranslationMatrix = Cesium.Matrix4.fromTranslation(scratchOffset);

      // 楼层矩阵更新
      Cesium.Matrix4.multiply(
        worldTranslationMatrix,
        tileset.baseModelMatrix,
        tileset.modelMatrix
      );

      // 摄像头标牌由底部点、虚线、顶部 billboard 组成，楼层展开/合并时三个集合都要同步矩阵。
      if (Array.isArray(tileset.customBuildingLayerMarkerCollections)) {
        tileset.customBuildingLayerMarkerCollections.forEach((collection: { modelMatrix?: Cesium.Matrix4 }) => {
          if (collection?.modelMatrix) {
            Cesium.Matrix4.clone(tileset.modelMatrix, collection.modelMatrix);
          }
        });
      } else if (tileset.customBillboardCollection) {
        // 兼容旧的单 billboard 集合挂载方式。
        Cesium.Matrix4.clone(tileset.modelMatrix, tileset.customBillboardCollection.modelMatrix);
      }
    });

    if (progress < 1) {
      requestAnimationFrame(updateFrame);
    }
  };

  requestAnimationFrame(updateFrame);
};
