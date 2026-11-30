import { removeDeviceLabel, updateDeviceLabelStatus, createDeviceLabel, flyToDevice,removeEmergencyPopup } from '../zhoujie/device'
import { queryDevicePointList } from "@/components/basiceCompent/map/_compat/api";
import * as Cesium from "cesium";
import { getUgerading } from "@/components/basiceCompent/map/_compat/utils";
import { getImgUrlByType } from '@/components/basiceCompent/map/_compat/utils'
export interface PerimeterStatus {
    zonename: string;
    isAlarm: boolean;
    alarmIconUrl?: string;
}
const perimeterStatuses = new Map<string, PerimeterStatus>();

export const addDevicePoint = async (map: Cesium.Viewer) => {
    const rs = await queryDevicePointList({
        page: 1,
        size: 1000,
        idType: 1,
        domainUnid: '60027746b0494ed0952f31b376380eaf'
    })
    let list = rs.data.list
    if (rs.code == 200) {
        list = list.map(e => {
            return {
                ...e,
                lat: e.lat,
                long: e.long || e.lng,
                image:getUgerading(e.idType,e.alias),
                deviceImg:getImgUrlByType(e.idType),

            }
        }).filter(e => e.lat && e.long)
    }
    // console.log(list,'地图设备点位', getUgerading)

    await createDeviceLabel(map, list, perimeterStatuses);

}

export{ flyToDevice,removeDeviceLabel,removeEmergencyPopup}