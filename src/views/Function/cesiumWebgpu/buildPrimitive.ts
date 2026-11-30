import * as Cesium from "cesium";

export interface BuildingItem {
  id: string | number;
  name: string;

  /** 建筑高度 */
  height: number;

  /** 底部高度，默认 0 */
  baseHeight?: number;

  /** [[lng,lat],[lng,lat]] */
  positions: [number, number][];

  color?: Cesium.Color;
}

export default class PrimitiveBuildingManager {
  private viewer: Cesium.Viewer;
  private primitive: Cesium.Primitive | null = null;

  constructor(viewer: Cesium.Viewer) {
    this.viewer = viewer;
  }

  addBuildings(buildings: BuildingItem[]) {
    this.clear();

    const instances: Cesium.GeometryInstance[] = [];

    buildings.forEach((build) => {
      if (
        !build.positions ||
        build.positions.length < 3
      ) {
        return;
      }

      const hierarchy =
        Cesium.Cartesian3.fromDegreesArray(
          build.positions.flat()
        );

      const geometry =
        new Cesium.PolygonGeometry({
          polygonHierarchy:
            new Cesium.PolygonHierarchy(
              hierarchy
            ),

          extrudedHeight:
            (build.baseHeight ?? 0) +
            build.height,

          height:
            build.baseHeight ?? 0,

          vertexFormat:
            Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
        });

      instances.push(
        new Cesium.GeometryInstance({
          id: {
            id: build.id,
            name: build.name,
            height: build.height,
          },

          geometry,

          attributes: {
            color:
              Cesium.ColorGeometryInstanceAttribute.fromColor(
                build.color ??
                  Cesium.Color.ALICEBLUE.withAlpha(
                    0.7
                  )
              ),
          },
        })
      );
    });

    this.primitive =
      this.viewer.scene.primitives.add(
        new Cesium.Primitive({
          geometryInstances: instances,

          appearance:
            new Cesium.PerInstanceColorAppearance({
              translucent: true,
              closed: true,
            }),

          asynchronous: true,
        })
      );
  }

  clear() {
    if (this.primitive) {
      this.viewer.scene.primitives.remove(
        this.primitive
      );
      this.primitive = null;
    }
  }

  destroy() {
    this.clear();
  }
}