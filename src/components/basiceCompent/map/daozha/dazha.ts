import { createdzDeviceLabel, removedzDeviceLabel, flyTodzDevice } from './index'
import * as Cesium from "cesium";
let daozhelist = [{
    name: '西门入口',
    lat: 30.696584452628816,
    lng: 104.1135543375243,
    videoPath: [{ //默认视频id
        unid: '1a1956b386bc11eea564000c29e7c475'
    }],
    unid: '123',
    type: 1,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},

{
    name: '南门入口',
    lat: 30.696992105412406,
    lng: 104.12579625236363,
    videoPath: [{ //默认视频id
        unid: '19ec248f86bc11eea564000c29e7c475'
    }],
    type: 1,
    unid: '124',
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '东一岗入口2',
    lat: 30.69920402711496,
    lng: 104.11925652047275,
    videoPath: [{ //默认视频id
        unid: '1aa6109586bc11eea564000c29e7c475'
    }],
    type: 1,
    unid: '125',
    domainUnid: '60027746b0494ed0952f31b376380eaf'
}, {
    name: '东一岗入口1',
    lat: 30.699166742301344,
    lng: 104.11925414506504,
    videoPath: [{ //默认视频id
        unid: '1aaf9d5586bc11eea564000c29e7c475'
    }],
    type: 1,
    unid: '126',
    domainUnid: '60027746b0494ed0952f31b376380eaf'
}, {
    name: '东二岗出口',
    lat: 30.69702992535238,
    lng: 104.12074131781908,
    videoPath: [{ //默认视频id
        unid: 'b0391e8986ba11eea564000c29e7c475'
    }],
    type: 1,
    unid: '127',
    domainUnid: '60027746b0494ed0952f31b376380eaf'
}, {
    name: '东二岗入口',
    lat: 30.696992521755543,
    lng: 104.12071411843243,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    type: 1,
    unid: '128',
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '东门入口',
    lat: 30.700456816254885,
    lng: 104.1400797527169,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    type: 1,
    unid: '129',
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '三级修库门禁',
    lat: 30.70103709324797,
    lng: 104.13800855824014,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    unid: 'person-sjx',
    type: 2,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '转向架门禁',
    lat: 30.700839000424306,
    lng: 104.13805003844377,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    unid: 'person-zxj',
    type: 2,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '静调库门禁',
    lat: 30.701451160326805,
    lng: 104.13797706022017,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    unid: 'person-jdk',
    type: 2,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '大门门禁',
    lat: 30.697002732503794,
    lng: 104.12567756171973,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    unid: 'person-dms',
    type: 2,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '单身宿舍门禁',
    lat: 30.700253291266222,
    lng: 104.12706483568739,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    unid: 'person-dsss',
    type: 2,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '成绵乐检修库门禁',
    lat: 30.698461782441527,
    lng: 104.113453859754,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    unid: 'person-cmljxk',
    type: 2,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
{
    name: '成贵检修库门禁',
    lat: 30.697512231078115,
    lng: 104.11345939598662,
    videoPath: [{ //默认视频id
        unid: ''
    }],
    unid: 'person-cgjxk',
    type: 2,
    domainUnid: '60027746b0494ed0952f31b376380eaf'
},
]

export const addDaozhaDevice = (map: Cesium.Viewer) => {
    createdzDeviceLabel(map, daozhelist, '')
}
export { removedzDeviceLabel, flyTodzDevice }