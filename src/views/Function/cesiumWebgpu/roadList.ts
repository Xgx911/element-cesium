import * as Cesium from 'cesium';

// `turf` 在 index.html 中通过 <script> 注入为全局变量，这里声明其类型为 any。
declare const turf: any;
// `viewer` 在外部环境中存在，声明为 Cesium.Viewer 以获得类型支持


export const initRoad = (arr: Cesium.Cartesian3[], viewer: Cesium.Viewer) => {

    var luKuan: number = 10;
    var nArr2: number[][] = [];
    var ellipsoid = viewer.scene.globe.ellipsoid;
    arr.forEach((element) => {

        var catographic = Cesium.Cartographic.fromCartesian(element);
        var height = Number(catographic.height.toFixed(2));

        var cartographic = ellipsoid.cartesianToCartographic({
            x: element.x,
            y: element.y,
            z: element.z,
        });
        var lat = Cesium.Math.toDegrees(cartographic.latitude);
        var lng = Cesium.Math.toDegrees(cartographic.longitude);
        nArr2.push(
            [
                lng,
                lat
            ]
        );
    });
    var linestring1 = turf.lineString(nArr2);


    // 路最宽
    var buffered = turf.buffer(linestring1, luKuan / 15 * 15, {
        units: 'meters'
    });
    var bbb1 = buffered["geometry"]["coordinates"][0]
    var kkk1 = [];
    bbb1.forEach((v) => {
        kkk1.push(v[0])
        kkk1.push(v[1])
    })
    viewer.entities.add({
        polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(kkk1),
            material: new Cesium.Color(81 / 255, 81 / 255, 81 / 255, 1)
        },
    });

    var buffered1 = turf.buffer(linestring1, luKuan / 15 * 14.3, {
        units: 'meters'
    });
    var buffered2 = turf.buffer(linestring1, luKuan / 15 * 14, {
        units: 'meters'
    });
    var bbbb1 = buffered1["geometry"]["coordinates"][0]
    var bbbb2 = buffered2["geometry"]["coordinates"][0]
    var kkkk1 = [];
    bbbb1.forEach((v) => {
        kkkk1.push(v[0])
        kkkk1.push(v[1])
    })
    var kkkk2 = [];
    bbbb2.forEach((v) => {
        kkkk2.push(v[0])
        kkkk2.push(v[1])
    })
    viewer.entities.add({
        polygon: {
            hierarchy: {
                positions: Cesium.Cartesian3.fromDegreesArray(kkkk1),
                holes: [{
                    positions: Cesium.Cartesian3.fromDegreesArray(kkkk2)
                },],
            },
            material: new Cesium.ImageMaterialProperty({
                image: `${globelvar.projectUrl}/qqq.png`,
                repeat: new Cesium.Cartesian2(50 / luKuan * 15, 50 / luKuan * 15)
            }),
        },
    });


    // 黑白虚线
    var buffered3 = turf.buffer(linestring1, luKuan / 15 * 7.5, {
        units: 'meters'
    });
    var buffered4 = turf.buffer(linestring1, luKuan / 15 * 6.8, {
        units: 'meters'
    });
    var bbbb3 = buffered3["geometry"]["coordinates"][0]
    var bbbb4 = buffered4["geometry"]["coordinates"][0]
    var kkkk3 = [];
    var kkkk4 = [];
    bbbb3.forEach((v) => {
        kkkk3.push(v[0])
        kkkk3.push(v[1])
    })
    bbbb4.forEach((v) => {
        kkkk4.push(v[0])
        kkkk4.push(v[1])
    })
    viewer.entities.add({
        polygon: {
            hierarchy: {
                positions: Cesium.Cartesian3.fromDegreesArray(kkkk3),
                holes: [{
                    positions: Cesium.Cartesian3.fromDegreesArray(kkkk4)
                },],
            },
            material: new Cesium.ImageMaterialProperty({
                image: `${globelvar.projectUrl}/3333.jpg`,
                repeat: new Cesium.Cartesian2(50 / luKuan * 15, 50 / luKuan * 15)
            }),
            outline: false,
        },
    });

    // // 路黄色
    var buffered1 = turf.buffer(linestring1, luKuan / 15 * 1, {
        units: 'meters'
    });
    var bbbb1 = buffered1["geometry"]["coordinates"][0]
    var kkkk1 = [];
    bbbb1.forEach((v) => {
        kkkk1.push(v[0])
        kkkk1.push(v[1])
    })
    viewer.entities.add({
        polygon: {
            hierarchy: Cesium.Cartesian3.fromDegreesArray(kkkk1),
            material: new Cesium.ImageMaterialProperty({
                image: `${globelvar.projectUrl}/1211.png`,
                repeat: new Cesium.Cartesian2(50, 50)
            }),
        },
    });
}


/*
{
    "type": "FeatureCollection",
    "name": "合肥主干道",
    "crs": {
        "type": "name",
        "properties": {
            "name": "urn:ogc:def:crs:OGC:1.3:CRS84"
        }
    },
    "features": [
        {
            "type": "Feature",
            "properties": {
                "NAME": "合作化南路",
                "address": "0402",
                "Length": 0
            },
            "geometry": {
                "type": "MultiLineString",
                "coordinates": [ [ 104.187153, 30.7939768 ], [ 104.187917, 30.7951 ], [ 104.189317, 30.796833 ], [ 104.190167, 30.797783 ], [ 104.1981927, 30.8058612 ] ]
                // "coordinates": [
                //     [
                //         [
                //             117.245258279999973,
                //             31.856469075
                //         ],
                //         [
                //             117.245268360000011,
                //             31.85595891
                //         ],
                       
                //         [
                //             117.24668406,
                //             31.81989555
                //         ],
                //         [
                //             117.246724200000017,
                //             31.819985595
                //         ]
                //     ]
     
                // ]
            }
        }
    
    ]
}

{
  "type": "FeatureCollection",
  "name": "合肥主干道",
  "crs": {
    "type": "name",
    "properties": {
      "name": "urn:ogc:def:crs:OGC:1.3:CRS84"
    }
  },
  "features": [
    {
      "type": "Feature",
      "properties": {
        "NAME": "合作化南路",
        "address": "0402",
        "Length": 0
      },
      "geometry": {
        "type": "MultiLineString",

        "coordinates": [
          [
            [103.598674, 30.27291],
            [103.843004, 30.36135],
            [104.141014, 30.403372],
            [117.246724200000017, 31.819985595]
          ]
        ]
        
      }
    }
  ]
}


*/