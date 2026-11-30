
import danverlist from './danver.json'
import * as Cesium from 'cesium';
import { gcj02towgs84 } from "./resortGps";
/*
地图遮罩层
*/

const toWgs84 = (lng: number, lat: number) => {
  const [wgsLng, wgsLat] = gcj02towgs84(lng, lat);
  return { lng: wgsLng, lat: wgsLat };
};
const fromGaodeDegrees = (lng: number, lat: number, height = 0) => {
  const { lng: wgsLng, lat: wgsLat } = toWgs84(lng, lat);
  return Cesium.Cartesian3.fromDegrees(wgsLng, wgsLat, height);
};

interface ClipOptions {
  viewer: Cesium.Viewer;
  polygons: number[][][];
}

export class TerrainClip {

  private viewer: Cesium.Viewer;

  constructor(options: ClipOptions) {

    this.viewer = options.viewer;

    this.createClip(options.polygons);
  }

  private createClip(polygons: number[][][]) {

    const clippingPolygons: Cesium.ClippingPolygon[] = [];

    polygons.forEach(async item => {

      const positions = item.map(([lng, lat]) => {
        const position = fromGaodeDegrees(lng, lat);
        return Cesium.Cartesian3.fromDegrees(
          lng,
          lat
        );
      });
      // const cartographics = positions.map(p =>
      //   Cesium.Cartographic.fromCartesian(p)
      // );
      // const updated =
      //   await Cesium.sampleTerrainMostDetailed(
      //     viewer.terrainProvider,
      //     cartographics
      //   );

      // const minHeight = Math.min(
      //   ...updated.map(i => i.height)
      // );

      // const pitHeight = minHeight - 20;

      this.viewer.entities.add({
        polygon: {
          hierarchy: positions,
          height: 470,

          material: Cesium.Color.DARKGRAY
        }
      });

      const wallPositions = positions;

      const minimumHeights = new Array(
        wallPositions.length
      ).fill(470);

      const maximumHeights = new Array(
        wallPositions.length
      ).fill(500);

      this.viewer.entities.add({
        wall: {

          positions: wallPositions,

          minimumHeights,

          maximumHeights,

          material:
            Cesium.Color.GRAY.withAlpha(0.8)
        }
      });




      clippingPolygons.push(
        new Cesium.ClippingPolygon({
          positions
        })
      );
    });



    this.viewer.scene.globe.clippingPolygons =
      new Cesium.ClippingPolygonCollection({
        polygons: clippingPolygons,
        edgeColor: Cesium.Color.WHITE,
        edgeWidth: 2
      });
  }


  destroy() {

    this.viewer.scene.globe.clippingPolygons = undefined;
  }


}


export const createTerrainClip = (viewer: Cesium.Viewer) => {
  new TerrainClip({
    viewer,
    polygons: danverlist.coordinates
  });

}