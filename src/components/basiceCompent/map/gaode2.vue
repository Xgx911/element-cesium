<template>
  <div style="width: 100%; height: 100%">
    <div
      ref="map"
      id="container"
      style="height: 100%; position: relative"
    ></div>
    <div style="position: absolute; top: 10px; right: 10px; cursor: pointer">
      <el-icon :size="18" style="cursor: pointer" @click="handleSetLocate">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>
      </el-icon>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { ElIcon } from "element-plus";
import {
  ref,
  reactive,
  onMounted,
  nextTick,
  watch,
  onBeforeMount,
  computed,
} from "vue";
import { useRouter, useRoute } from "vue-router";
import { MapLoader, require, getUgerading, require2 } from "@/components/basiceCompent/map/_compat/utils";
import { getDataByData } from "@/components/basiceCompent/map/_compat/api";
import AMapLoader from "@amap/amap-jsapi-loader";
const route = useRoute();
const router = useRouter();
const props = defineProps({
  gaodeFlag: {
    type: Boolean,
    default: false,
  },
  pageId: {
    type: String,
    default: "gaodeDefault",
  },
  center: {
    type: Array,
    default: [],
  },
  points: {
    type: Array,
    default: [],
  },
});
const emit = defineEmits([
  "mapClick",
  "getAddress",
  "linkToPage",
  "changeFloor",
  "sendInfo",
  "layerPoint",
  "selectedNode",
]);
let num = ref(0);
const dynamicData = reactive({
  markers: [],
  mapObj: null,
  map: [],
  ready: [],
  info: {},
  infoPoint: {},
  pointMark: [],
  cluster: null,
  CurrentPoint: null,
  markerClusterer: null,
  currentInfo: {},
  infoWindow: null,
});
let bottom = ref("");
onBeforeMount(() => {
  window.linkToPage2 = () => {
    linkToPage2();
  };
  dynamicData.ready[props.pageId] = false;
});
nextTick(() => {
  bottom.value = document.getElementById("container").offsetHeight + 40 + "px";
  initMap();
});
watch(
  () => props.center,
  (newVal, oldVal) => {
    if (newVal && newVal.length == 2) {
      window.map2.setCenter(newVal);
      window.map2.setZoom(18);
    }
  },
  { deep: true }
);
//
const handleSetLocate = () => {
  let CurrentPoint = props.points.find((item) => item.isCurrent);
  window.map2.setZoomAndCenter(25, [CurrentPoint.x, CurrentPoint.y]);
};
// 初始化地图
const initMap = () => {
  console.log("props.points", props.points);
  AMapLoader.reset();
  AMapLoader.load({
    key: "f7619996178779441be9a4424e28b94d", // 申请好的Web端开发者Key，首次调用 load 时必填
    version: "2.0", // 指定要加载的 JSAPI 的版本，缺省时默认为 1.4.15
    plugins: [
      "AMap.IndexCluster",
      "AMap.ToolBar",
      "AMap.Scale",
      "AMap.OverView",
      "AMap.MapType",
      "AMap.Geolocation",
      "AMap.MarkerCluster",
      "AMap.TileLayer",
      "AMap.Geocoder",
      "AMap.Autocomplete",
      "AMap.PlaceSearch",
    ], // 需要使用的的插件列表，如比例尺'AMap.Scale'等
  }).then((AMap) => {
    dynamicData.mapObj = AMap;
    window.map2 = new AMap.Map("container", {
      resizeEnable: true,
    });

    if (props.center.length == 2) {
      window.map2.setCenter(props.center);
    }
    // addCulter(0);
    createMarkers();
  });
};
const createMarkers = () => {
  console.log("props.points", props.points);
  let tempMark = [];
  props.points.forEach((item, index) => {
    var marker = new dynamicData.mapObj.Marker({
      position: item.lnglat,
      offset: new dynamicData.mapObj.Pixel(-15, -25),
      icon: new dynamicData.mapObj.Icon({
        size: new dynamicData.mapObj.Size(30, 30),
        image:
          item.type2 == 0
            ? require2(`@assets/` + getUgerading(item.type, item.alias))
            : require2("@assets/images/qicai/XHS.svg"),
        imageSize: new dynamicData.mapObj.Size(30, 30),
      }),
    });
    marker.setExtData(item);
    marker.on("click", (e) => {
      markerClick(e, item);
    });
    marker.setMap(window.map2);
    window.map2.add(marker);
    tempMark.push(marker);
  });
  window.map2.setFitView(tempMark);
  renderCicle();
};
const addCulter = (tag) => {
  var sts = [
    {
      url: require("@/assets/images/m1.png"),
      size: new AMap.Size(50, 50),
      offset: new AMap.Pixel(-25, -25),
      imageOffset: new AMap.Pixel(-1, -1),
    },
    {
      url: require("@/assets/images/m1.png"),
      size: new AMap.Size(50, 50),
      offset: new AMap.Pixel(-25, -25),
      imageOffset: new AMap.Pixel(-1, -1),
    },
    {
      url: require("@/assets/images/m1.png"),
      size: new AMap.Size(50, 50),
      offset: new AMap.Pixel(-25, -25),
      imageOffset: new AMap.Pixel(-1, -1),
    },
    {
      url: require("@/assets/images/m1.png"),
      size: new AMap.Size(50, 50),
      offset: new AMap.Pixel(-25, -25),
      imageOffset: new AMap.Pixel(-1, -1),
    },
    {
      url: require("@/assets/images/m1.png"),
      size: new AMap.Size(50, 50),
      offset: new AMap.Pixel(-25, -25),
      imageOffset: new AMap.Pixel(-1, -1),
    },
  ];
  window.map2.plugin(["AMap.MarkerCluster"], () => {
    dynamicData.cluster = new dynamicData.mapObj.MarkerClusterer(
      window.map2, // 地图实例
      props.points, // 海量点数据，数据中需包含经纬度信息字段 lnglat
      {
        styles: sts,
        gridSize: 10,
        maxZoom: 12,
        // renderClusterMarker: _renderClusterMarker, // 自定义聚合点样式
        renderMarker: _renderMarker, // 自定义非聚合点样式
      }
    );

    handleOnClick();
    renderCicle();
  });
};
const renderCicle = () => {
  let CurrentPoint = props.points.find((item) => item.isCurrent);
  window.map2.setZoomAndCenter(25, [CurrentPoint.x, CurrentPoint.y]);
  var circle = new dynamicData.mapObj.Circle({
    center: new dynamicData.mapObj.LngLat(CurrentPoint.x, CurrentPoint.y), // 圆心位置
    radius: 1, //半径
    strokeColor: "#F33", //线颜色
    strokeOpacity: 1, //线透明度
    strokeWeight: 3, //线粗细度
    fillColor: "#ee2200", //填充颜色
    fillOpacity: 0.35, //填充透明度
  });
  window.map2.add(circle);
  //   window.map2.setFitView();
};
const handleOnClick = () => {
  dynamicData.cluster.on("click", (item) => {
    //此处是通过包含点的数量判断是否是聚合点，不是聚合点就执行上方单个点的点击方式
    // if (num.value == 0) {
    //   num.value++;
    // } else {
    //   if (item.clusterData.length == 1) {
    //     return;
    //   }
    // }
    if (item.clusterData.length <= 1) {
      return;
    }
    //这里是计算所有聚合点的中心点
    let alllng = 0,
      alllat = 0;
    for (const mo of item.clusterData) {
      alllng += mo.lnglat.lng;
      alllat += mo.lnglat.lat;
    }
    // const lat = alllat / item.clusterData.length;
    // const lng = alllng / item.clusterData.length;
    const lat = item.clusterData[0].lnglat.lat;
    const lng = item.clusterData[0].lnglat.lng;
    //这里是放大地图，此处写死了每次点击放大的级别，可以根据点的数量和当前大小适应放大，体验更佳
    // window.map2.setZoomAndCenter(window.map2.getZoom() + 9, [lng, lat]);
    let tempMark = [];
    item.clusterData.forEach((item2) => {
      tempMark.push(
        new dynamicData.mapObj.Marker({
          position: [item2.x, item2.y],
        })
      );
    });
    //   console.log("tempMark", tempMark);
    window.map2.setFitView(tempMark);
  });
};
const _renderMarker = (context) => {
  var content;
  var imgSrc;
  if (context.data[0].type2 == 0) {
    imgSrc = context.data[0].type
      ? getUgerading(context.data[0].type, context.data[0].alias)
      : "";
  } else {
    imgSrc = "images/qicai/XHS.svg";
  }
  content = `<div style=" width: 30px; "> <img style="width:100%;height:100%" src="${require2(
    "@/assets/" + imgSrc
  )}" />  </div>`;
  //   var content;
  //   if (context.data[0] && context.data[0].isCurrent) {
  //     content = `<div style=" width: 30px; "> <img style="width:100%;height:100%" src="${require("@/assets/images/zise.png")}" />  </div>`;
  //   } else {
  //     content = `<div style=" width: 30px; "> <img style="width:100%;height:100%" src="${require("@/assets/images/gaode_blue.png")}" />  </div>`;
  //   }

  var offset = new dynamicData.mapObj.Pixel(-15, -25);
  context.marker.setContent(content);
  context.marker.setOffset(offset);

  context.marker.on("click", (ev) => {
    //当前标记居中
    markerClick(ev, context.data[0]);
    // window.map2.setZoomAndCenter(16, ev.target.getPosition());
    //获取标记携带的数据
  });
};
// 点位点击事件
const markerClick = (e, info) => {
  dynamicData.currentInfo = info;
  console.log("infodasdsadsadsad", info);
  console.log("info", info);
  var title = `${info.name}`;
  var content = `<div class="info-middle-site" >
         <div><img class='siteimg' src='${info.productImage}'/></div>
         <div class='siteborder' >
          <div class="siteItem">
           设备名称:${info.name}
           </div>
           <div class="siteItem">
           设备类型:${info.typeName}
           </div>
           <div class="siteItem">
           注册时间:${info.datimeSys}
           </div>
       <a  onclick="linkToPage2()">详细信息</a>
      </div>
     </div>`;
  dynamicData.infoWindow = new dynamicData.mapObj.InfoWindow({
    isCustom: true, //使用自定义窗体
    content: createInfoWindow(title, content),
    offset: new dynamicData.mapObj.Pixel(16, -45),
  });
  dynamicData.infoWindow.open(window.map2, e.target.getPosition());
};
const linkToPage2 = () => {
  if (dynamicData.currentInfo.type2 == 0) {
    router.push({
      name: "basiceManage",
      query: {
        name: dynamicData.currentInfo.name,
        pageId: "5f4efc35b55b4d1db63d24c38e7853bc",
        deviceId: dynamicData.currentInfo.id,
        domainUnid: dynamicData.currentInfo.domainUnid,
      },
    });
  } else {
    router.push({
      name: "basiceManage",
      query: {
        type: 2,
        name: dynamicData.currentInfo.name,
        pageId: "5f4efc35b55b4d1db63d24c38e7853bc",
        deviceId: dynamicData.currentInfo.id,
        domainUnid: dynamicData.currentInfo.domainUnid,
      },
    });
  }
};
//构建自定义信息窗体
function createInfoWindow(title, content) {
  var info = document.createElement("div");
  info.className = "custom-info input-card content-window-card";
  //可以通过下面的方式修改自定义窗体的宽高
  //info.style.width = "400px";
  // 定义顶部标题
  var top = document.createElement("div");
  var titleD = document.createElement("div");
  var closeX = document.createElement("img");
  top.className = "info-top";
  titleD.innerHTML = title;
  //   titleD.onclick = clickTitle;
  closeX.src = "https://webapi.amap.com/images/close2.gif";
  closeX.onclick = closeInfoWindow;
  top.appendChild(titleD);
  top.appendChild(closeX);
  info.appendChild(top);
  // 定义中部内容
  var middle = document.createElement("div");
  middle.className = "info-middle";
  middle.style.backgroundColor = "white";
  middle.innerHTML = content;
  info.appendChild(middle);
  // 定义底部内容
  var bottom = document.createElement("div");
  bottom.className = "info-bottom";
  bottom.style.position = "relative";
  bottom.style.top = "0px";
  bottom.style.margin = "0 auto";
  var sharp = document.createElement("img");
  sharp.src = "https://webapi.amap.com/images/sharp.png";
  bottom.appendChild(sharp);
  info.appendChild(bottom);
  return info;
}
const closeInfoWindow = () => {
  window.map2.clearInfoWindow();
};
var _renderClusterMarker = (context) => {
  var factor = Math.pow(context.count / props.points.length, 1 / 18);
  var div = document.createElement("div");
  var Hue = 180 - factor * 180;
  var bgColor = "hsla(" + Hue + ",100%,40%,0.7)";
  var fontColor = "hsla(" + Hue + ",100%,90%,1)";
  var borderColor = "hsla(" + Hue + ",100%,40%,1)";
  var shadowColor = "hsla(" + Hue + ",100%,90%,1)";
  div.style.backgroundColor = bgColor;
  var size = Math.round(
    30 + Math.pow(context.count / props.points.length, 1 / 5) * 20
  );
  div.style.width = div.style.height = size + "px";
  div.style.border = "solid 1px " + borderColor;
  div.style.borderRadius = size / 2 + "px";
  div.style.boxShadow = "0 0 5px " + shadowColor;
  div.innerHTML = context.count;
  div.style.lineHeight = size + "px";
  div.style.color = fontColor;
  div.style.fontSize = "14px";
  div.style.textAlign = "center";
  context.marker.setOffset(new dynamicData.mapObj.Pixel(-size / 2, -size / 2));

  context.marker.setContent(div);
  context.marker.on("click", (e) => {
    var curZoom = window.map2.getZoom();
    console.log("curZoom", curZoom);
    if (curZoom < 20) {
      curZoom += 1;
    }
    window.map2.setZoomAndCenter(curZoom, e.lnglat);
  });
  context.marker.setAnchor("center");
};
</script>
<style>
.content-window-card {
  position: relative;
  box-shadow: none;
  bottom: 0;
  left: 0;
  width: auto;
  padding: 0;
}

.content-window-card p {
  height: 2rem;
}

.custom-info {
  border: solid 1px silver;
}

div.info-top {
  position: relative;
  background: none repeat scroll 0 0 #f9f9f9;
  border-bottom: 1px solid #ccc;
  border-radius: 5px 5px 0 0;
}

div.info-top div {
  display: inline-block;
  color: #333333;
  font-size: 14px;
  font-weight: bold;
  line-height: 31px;
  padding: 0 10px;
}

div.info-top img {
  position: absolute;
  top: 10px;
  right: 10px;
  transition-duration: 0.25s;
}

div.info-top img:hover {
  box-shadow: 0px 0px 5px #000;
}

div.info-middle {
  font-size: 12px;
  padding: 10px 6px;
  line-height: 20px;
}

div.info-bottom {
  height: 0px;
  width: 100%;
  clear: both;
  text-align: center;
}

div.info-bottom img {
  position: relative;
  z-index: 104;
}

.info-middle img {
  float: left;
  margin-right: 6px;
}
.info-middle-site {
  display: flex;
  height: 11rem;
  padding: 1rem 0 0.6rem 0.5rem;
  box-sizing: border-box;
  cursor: pointer;
}
.siteimg {
  width: 90px;
  margin-right: 10px;
  height: 90px;
}
.siteItem {
  margin-bottom: 5px;
}
.siteborder {
  width: 250px;
}
.sitnum {
  display: flex;
  justify-content: space-around;

  box-sizing: border-box;
}
</style>