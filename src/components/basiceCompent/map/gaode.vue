<template>
  <div style="width: 100%; height: 100%">
    <div ref="map" id="container" style="height: 100%"></div>
  </div>
</template>
                  <script lang="ts" setup>
import {
  ref,
  reactive,
  onMounted,
  nextTick,
  watch,
  onBeforeMount,
  computed,
  getCurrentInstance,
} from "vue";
// 源项目这几个包名依赖其全局/别名注入，搬到本项目后统一指向 compat 层
import { MapLoader, require, getCookiesValueByKey } from "@/components/basiceCompent/map/_compat/utils";
import { request } from "@/components/basiceCompent/map/_compat/http";
import { useRoute, useRouter } from "vue-router";
import globelvar from "@/components/basiceCompent/map/_compat/globelvar";
const { proxy } = getCurrentInstance();
const route = useRoute();
const router = useRouter();
const props = defineProps({
  pageId: {
    type: String,
    default: "gaodeDefault",
  },
  // 地图中心坐标
  center: {
    type: Array,
    default: [],
  },
  // 点位
  points: {
    type: Array,
    default: [],
  },
});
let domainUnid = ref("");
let alltotal = ref(0);
let total1 = ref(0);
let total2 = ref(0);
let alltotal2 = ref(0);
let total3 = ref(0);
let total4 = ref(0);
let showIndex = ref(2);
let status = ref(7);
let normalCount = ref(0);
let alarmCount = ref(0);
let warningCount = ref(0);
let faultCount = ref(0);
let moveCount = ref(0);
let normalEquit = ref(0);
let yellowWarning = ref(0);
let redWarning = ref(0);
let overdueCount = ref(0);
let scrapCount = ref(0);
const dynamicData = reactive({
  markers: [],
  map: [],
  marker: [],
  ready: [],
  info: {},
  infoPoint: {},
  pointMark: [],
  cluster: null,
  CurrentPoint: null,
  AMapObj: null,
  infoWindow: null,
  stationData: [],
  equieData: {},
  tempMark: [],
  currentInfo: {},
});
const AMap = reactive(null);
onBeforeMount(() => {
  window.linkToPage = (index) => {
    linkToPage(index);
  };
  window.linkToEquitment = (index) => {
    linkToEquitment(index);
  };
  dynamicData.ready[props.pageId] = false;
});
onMounted(() => {
  domainUnid.value = getCookiesValueByKey("DOMAIN_UNID");
  //   domainUnid.value = "4ae4d6fa3b2040a0a5c8d7e6fd338588";
  proxy.$eventMitt.on("clickTreeEvent" + route.meta.iViewId, (data) => {
    domainUnid.value = data.domainUnid;
    getStationData();
  });
  initMap();
});
// 获取站点数据
const getStationData = () => {
  request({
    url: "fengniao/terata/api/getAll",
    method: "get",
    params: {
      page: 1,
      size: 10000,
      unid: domainUnid.value,
    },
  }).then((res) => {
    if (res.code == 200) {
      console.log("ressssd", res);
      dynamicData.stationData = res.data.list || [];
      createMakers();
    }
  });
};
//   nextTick(() => {

//   });

// 初始化地图
const initMap = () => {
  MapLoader().then(
    (AMap) => {
      dynamicData.AMapObj = AMap;
      console.log("amap", AMap, dynamicData.AMapObj);
      //dynamicData.AMapObj = AMap
      /*
       *初始化地图对象，加载地图
       */
      dynamicData.map[props.pageId] = new AMap.Map("container", {
        resizeEnable: true,
        // center:this.center
        // viewMode: '3D',
        //   pitch: 45
        zoom: 8,
        center: [118.764628, 32.097371], //中心点坐标
      });

      //   markers.forEach((item, index) => {
      //     return;
      //     var marker2 = new AMap.Marker({
      //       position: [item.position[0], item.position[1]],
      //       offset: new AMap.Pixel(-15, -15),
      //     });

      //     marker2.on("click", markerClick);
      //     dynamicData.marker.push(marker2);
      //     marker2.setMap(dynamicData.map[props.pageId]);
      //   });

      if (props.center.length == 2) {
        dynamicData.map[props.pageId].setCenter([118.764628, 32.097371]);
      }
      //dynamicData.map[props.pageId].on("click", mapClick);
      /*
       *加载地图组件
       */
      AMap.plugin(
        [
          "AMap.ToolBar",
          "AMap.Scale",
          "AMap.OverView",
          "AMap.MapType",
          "AMap.Geolocation",
          "AMap.MarkerClusterer",
          "AMap.TileLayer",
          "AMap.Geocoder",
          "AMap.Autocomplete",
          "AMap.PlaceSearch",
        ],
        function () {
          // 在图面添加工具条控件，工具条控件集成了缩放、平移、定位等功能按钮在内的组合控件
          // that.map[that.pageId].addControl(new AMap.ToolBar())
          // 在图面添加比例尺控件，展示地图在当前层级和纬度下的比例尺
          dynamicData.map[props.pageId].addControl(
            new AMap.Scale({
              position: "LB",
            })
          );
        }
      );

      dynamicData.map[props.pageId].on("complete", mapComplete);
    },
    (e) => {
      console.log("地图加载失败", e);
    }
  );
};
const handleClear = () => {
  if (dynamicData.map[props.pageId]) {
    dynamicData.map[props.pageId].remove(dynamicData.tempMark);
    dynamicData.tempMark = [];
  }
};
const createMakers = () => {
  handleClear();
  console.log("dynamicData.stationDatamarkers", dynamicData.stationData);
  dynamicData.markers = [];
  if (dynamicData.stationData.length == 0) {
  } else {
    dynamicData.stationData.forEach((element) => {
      const { equipmentsStatus, facilityStatus } = element;
      let imgPath = "";
      if (facilityStatus == "ALARM") {
        imgPath = "@/assets/images/d.svg";
      } else if (facilityStatus == "ALARM_WAINING") {
        imgPath = "@/assets/images/c.svg";
      } else if (facilityStatus == "FAULT") {
        imgPath = "@/assets/images/b.svg";
      } else if (facilityStatus == "MOVEMENT") {
        imgPath = "@/assets/images/a.svg";
      } else if (facilityStatus == null) {
        if (equipmentsStatus == "OVERDUE") {
          imgPath = "@/assets/images/c.svg";
        } else if (equipmentsStatus == "RED_WAINING") {
          imgPath = "@/assets/images/d.svg";
        } else if (equipmentsStatus == "YELLOW_WAINING") {
          imgPath = "@/assets/images/b.svg";
        } else {
          imgPath = "@/assets/images/icon-zhandian.svg";
        }
      } else {
        imgPath = "@/assets/images/icon-zhandian.svg";
      }
      dynamicData.markers.push({
        alias: element.alias,
        bits: element.bits,
        docName: element.docName,
        imageUrl: element.imageUrl,
        isImage: element.isImage,
        status: element.status,
        id: element.machineUnid,
        lnglat: [element.lng, element.lat],
        name: element.name,
        pointImage: imgPath,
        productImage: globelvar.IMAGE_PATH + element.image,
        unidEntity: element.unid,
        x: element.lng,
        y: element.lat,
      });
    });
    console.log("markers", dynamicData.markers);
    dynamicData.markers.forEach((item, index) => {
      var marker2 = new dynamicData.AMapObj.Marker({
        position: item.lnglat,
        offset: new dynamicData.AMapObj.Pixel(-15, -15),
        icon: new dynamicData.AMapObj.Icon({
          size: new dynamicData.AMapObj.Size(44, 44),
          image: item.pointImage
            ? require(`${item.pointImage}`)
            : require("@/assets/images/posisze.png"),
          imageSize: new dynamicData.AMapObj.Size(44, 44),
        }),
      });
      dynamicData.tempMark.push(marker2);
      marker2.setzIndex(item["z-index"] ? item["z-index"] : 99999);
      marker2.setExtData(item);
      marker2.on("click", (e) => {
        var info = marker2.getExtData();
        console.log("inof", info);
        markerClick(e, info);
      });
      // dynamicData.marker.push(marker2);
      marker2.setMap(dynamicData.map[props.pageId]);
    });
  }
};
const markerClick = async (e, info) => {
  dynamicData.currentInfo = info;
  let res = await request({
    url: "magic/dev/equipment/count",
    params: {
      domainUnid: info.unidEntity,
    },
    method: "get",
  });
  if (res.code == 200) {
    res.data.forEach((element) => {
      // alltotal += element.total;
      // 正常
      if (element.type == 1) {
        normalEquit.value = element.total;
      }
      // 逾期
      if (element.type == 5) {
        overdueCount.value = element.total;
      }
      // 红色预警
      if (element.type == 6) {
        redWarning.value = element.total;
      }
      // 黄色预警
      if (element.type == 7) {
        yellowWarning.value = element.total;
      }
      // 报废
      if (element.type == 3) {
        scrapCount.value = element.total;
      }
    });
  }

  // 获取状态数量
  let res2 = await request({
    url: "magic/dev/facility/alarm/counts",
    method: "get",
    params: {
      domainUnid: info.unidEntity,
    },
  });
  if (res2.code == 200) {
    Object.entries(res2.data.facList).forEach((item) => {
      if (item[0] == "all") {
        normalCount.value = item[1];
      } else if (item[0] == "alarm") {
        alarmCount.value = item[1];
      } else if (item[0] == "fault") {
        faultCount.value = item[1];
      } else if (item[0] == "waining") {
        warningCount.value = item[1];
      } else if (item[0] == "movement") {
        moveCount.value = item[1];
      } else if (item[0] == "shield") {
        moveCount.value = moveCount.value + item[1];
      }
    });
  }

  //实例化信息窗体
  var title = `${info.name}`;
  var content = `<div class="info-middle-site" >
                      <div><img class='siteimg' src='${info.productImage}'/></div>
                      <div class='siteborder' >
                        <div class='sitnum' >
                        <div class='num-cont'  onclick="linkToPage(1)">
                        <div class='normal num' >${normalCount.value}</div>
                        <div class='fontcor' >正常</div>
                        </div>
                        <div class='num-cont'  onclick="linkToPage(2)">
                        <div class='alarm num' >${alarmCount.value}</div>
                        <div class='fontcor'>报警</div>
                        </div>
                        <div class='num-cont'  onclick="linkToPage(3)">
                        <div class='warning num'>${warningCount.value}</div>
                        <div class='fontcor'>预警</div>
                        </div>
                        <div class='num-cont'  onclick="linkToPage(4)">
                        <div class='fault num'>${faultCount.value}</div>
                        <div class='fontcor'>故障</div>
                        </div>
                        <div class='num-cont'  onclick="linkToPage(5)">
                        <div class='movement num'>${moveCount.value}</div>
                        <div class='fontcor'>动作</div>
                        </div>
                        </div>
            
                        <div class='sitnum' >
                        <div class='num-cont' onclick="linkToEquitment(1)">
                        <div class='normal num'>${normalEquit.value}</div>
                        <div class='fontcor'>正常</div>
                        </div>
                        <div class='num-cont' onclick="linkToEquitment(2)">
                        <div class='yellowwaring num' >${yellowWarning.value}</div>
                        <div class='fontcor'>黄色预警</div>
                        </div>
                        <div class='num-cont' onclick="linkToEquitment(3)">
                        <div class='redwarning num' >${redWarning.value}</div>
                        <div class='fontcor'>红色预警</div>
                        </div>
                        <div class='num-cont' onclick="linkToEquitment(4)">
                        <div class='overdue num' >${overdueCount.value}</div>
                        <div class='fontcor'>逾期</div>
                        </div>
                        <div class='num-cont' onclick="linkToEquitment(5)">
                        <div class='scrap num' >${scrapCount.value}</div>
                        <div class='fontcor'>报废</div>
                        </div>
                        </div>
            
                      </div>
                    </div>`;

  dynamicData.infoWindow = new dynamicData.AMapObj.InfoWindow({
    isCustom: true, //使用自定义窗体
    content: createInfoWindow(title, content),
    offset: new dynamicData.AMapObj.Pixel(16, -45),
  });

  dynamicData.infoWindow.open(
    dynamicData.map[props.pageId],
    e.target.getPosition()
  );
};
const linkToEquitment = (index) => {
  router.push({
    name: "management222",
    query: {
      domainUnid: dynamicData.currentInfo.unidEntity,
      index,
    },
  });
};
const linkToPage = (index) => {
  router.push({
    name: "monitoring222",
    query: {
      domainUnid: dynamicData.currentInfo.unidEntity,
      index,
    },
  });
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
  titleD.onclick = clickTitle;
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
const clickTitle = () => {
  if (dynamicData.currentInfo.id) {
    router.push({
      name: "basiceManage",
      query: {
        name: dynamicData.currentInfo.name,
        domainUnid: dynamicData.currentInfo.unidEntity,
        pageId: "5f4efc35b55b4d1db63d24c38e7853bc",
        deviceId: dynamicData.currentInfo.id,
        type: 1,
      },
    });
  }
};
const mapComplete = () => {
  getStationData();
  //   if (dynamicData.map[props.pageId].cluster) {
  //     dynamicData.map[props.pageId].cluster.setMap(null);
  //   }
  //   dynamicData.cluster = new dynamicData.AMapObj.MarkerClusterer(
  //     dynamicData.map[props.pageId],
  //     dynamicData.marker,
  //     { gridSize: 80 }
  //   );
  //   dynamicData.ready[props.pageId] = true;
};
const closeInfoWindow = () => {
  dynamicData.map[props.pageId].clearInfoWindow();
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
.siteborder {
  width: 350px;
}
.sitnum {
  display: flex;
  justify-content: space-around;

  box-sizing: border-box;
}
.num-cont {
  width: 64px;
  padding: 0.3rem 0;
  /* background: #ccc; */
}
.num-cont:nth-child(1),
.num-cont:nth-child(2),
.num-cont:nth-child(3),
.num-cont:nth-child(4) {
}
.sitnum:nth-child(1) {
  margin-bottom: 0.4rem;
}
.fontcor {
  color: #000;
  font-size: 14px;
}
.device {
  color: #54cc95;
}
.alarm {
  color: #c03647;
}
.fault {
  color: #f8bf1e;
}
.waring {
  color: #ff773a;
}
.yuqi {
  color: #e27479;
}
.num {
  font-size: 20px;
}
.normal {
  color: #b3f4f6;
}
.movement {
  color: #02abfb;
}
.normal {
  color: #3eeeaa;
}
.warning {
  color: #ff7837;
}
.yellowwaring {
  color: #f8bf1e;
}
.redwarning {
  color: #c03647;
}
.overdue {
  color: #e27479;
}
.scrap {
  color: #f37f2d;
}
</style>