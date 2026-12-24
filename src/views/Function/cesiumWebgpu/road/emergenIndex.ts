import * as Cesium from "cesium";
import { emergencyMarkers } from "../emergencyMarkers";
import {
  requestSichuanDrivingRoute,
  type SichuanNavigationPoint,
} from "../sichuanNavigation";
import {
  addRescueRoute,
  addRescueRouteRunner,
  type RouteType,
} from "./emergencyLine";

// 所有应急路线的统一终点。
const EMERGENCY_ROUTE_END: SichuanNavigationPoint = {
  lat: 30.696676752498945,
  lng: 104.12577667063908,
};

// 不同点位对应的路线颜色。
const ROUTE_TYPE_BY_MARKER_ID: Record<string, RouteType> = {
  "hospital-station": "green",
  "fire-station": "red",
};

const getRouteType = (markerId: string): RouteType => {
  if (markerId.includes("hospital-station")) {
    return "green";
  }

  if (markerId.includes("fire-station")) {
    return "red";
  }

  return "green";
};

// 记录本次生成的所有路线，再次调用时先清理旧路线。
let activeRescueRouteDestroys: Array<() => void> = [];
// 生成过程是串行 await，再次点击“开启”时用 token 让上一轮循环尽早退出，
// 否则第一轮剩余点位会在清理之后又被加回场景。
let rescueRouteToken = 0;

export const  clearActiveRescueRoutes = () => {
  rescueRouteToken++;
  activeRescueRouteDestroys.forEach((destroy) => destroy());
  activeRescueRouteDestroys = [];
};

/**
 * 应急路线总入口。
 *
 * 根据 emergencyMarkers 中 lineFlag === true 的点位作为起点，
 * 统一使用 EMERGENCY_ROUTE_END 作为终点，逐条调用 requestSichuanDrivingRoute
 * 计算真实路径，再用 addRescueRoute / addRescueRouteRunner 生成路线。
 */
export const emergencyRoute = async (map: Cesium.Viewer | null | undefined) => {
  if (!map || map.isDestroyed()) {
    return;
  }

  clearActiveRescueRoutes();

  // 取清理之后的新 token，后续每次 await 都用它判断本轮是否已被新一轮取代。
  const token = rescueRouteToken;
  const startMarkers = emergencyMarkers.filter((marker) => marker.lineFlag === true);

  for (const marker of startMarkers) {
    const start: SichuanNavigationPoint = {
      lng: marker.startlng ?? marker.lng,
      lat: marker.startlat ?? marker.lat,
      name: marker.name,
    };

    try {
      const route = await requestSichuanDrivingRoute({
        start,
        end: EMERGENCY_ROUTE_END,
      });

      // 等待路网返回期间可能已经点了“销毁”或又点了一次“开启”。
      if (token !== rescueRouteToken || map.isDestroyed()) return;

      if (!route?.coordinates || route.coordinates.length < 2) {
        console.warn("应急路线点位不足，跳过：", marker.id);
        continue;
      }

      const type = getRouteType(marker.id);
      const coordinates = route.coordinates;

      const staticRoute = addRescueRoute(map, coordinates, type);
      if (staticRoute) {
        activeRescueRouteDestroys.push(staticRoute.destroy);
      }

      const runner = await addRescueRouteRunner(map, coordinates, type , type == 'green' ?'hospital1.png' :"fireche.png");
      if (token !== rescueRouteToken || map.isDestroyed()) {
        runner?.destroy?.();
        return;
      }
      if (runner) {
        activeRescueRouteDestroys.push(runner.destroy);
      }
    } catch (error) {
      console.error("应急路线计算失败1：", marker.id, error);
    }
  }
};
