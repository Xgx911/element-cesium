
import { request } from '@/components/basiceCompent/map/_compat/http'
import patrolImg from '@/assets/pujiang/patrol.png'
const list1 = [
  {
    pointUnid: "1310ea57844a11eea564000c29e7c475",
    pointName: "消防巡查-成贵检查库A02柱",
    unid: "32ba15f58fa94df695ace41294fd4667",
    lat: 30.69777766753878,
    lng: 104.10867130058428,
  },
  {
    pointUnid: "133e4904844a11eea564000c29e7c475",
    pointName: "消防巡查-成贵边跨二层(249号门)",
    unid: "1a4e911e474c4a03994f0a1f204f63ee",
    lat: 30.69721095352491,
    lng: 104.10888899937723,
  },
  {
    pointUnid: "13187e83844a11eea564000c29e7c475",
    pointName: "消防巡查-成贵检查库C28柱",
    unid: "67c1ec29d6c24ba79b1fac8afb52d2b8",

    lat: 30.697632621943907,
    lng: 104.11073283772296,
  },
  {
    pointUnid: "f8da15fb844911eea564000c29e7c475",
    pointName: "消防巡查-成贵消防水泵房",
    unid: "b7b30ec2e2a146c39dbdf1ad1b2c48d8",

    lat: 30.697226554021974,
    lng: 104.11248222362407,
  },
  {
    pointUnid: "13333979844a11eea564000c29e7c475",
    pointName: "消防巡查-成贵边跨二层(南01门)",
    unid: "6a931831ef2b4e6aab2bba5bc5c40d15",

    lat: 30.697248101727492,
    lng: 104.11302892313022,
  },
  {
    pointUnid: "132448d7844a11eea564000c29e7c475",
    pointName: "消防巡查-成贵检查库D56柱",
    unid: "b91a534c1669463884eca862e5a6a870",
    lat: 30.696983654114334,
    lng: 104.11369150116975,
  },
  {
    pointUnid: "1307c30b844a11eea564000c29e7c475",
    pointName: "消防巡查-成贵临修库",
    unid: "be919e80a4e747799ea63064fc3a0951",
    lat: 30.696801857790657,
    lng: 104.11405936430235,
  },

  {
    pointUnid: "1347dff5844a11eea564000c29e7c475",
    pointName: "消防巡查-成贵LU库东",
    unid: "9dae90a5b10543ad93369f881c3fb6ab",
    lat: 30.696918508675676,
    lng: 104.11491395391141,
  },
  {
    pointUnid: "05c3f60ddc4a4ce49dbe1d0b9bdc6442",
    pointName: "消防巡查-成绵乐水泵房",
    unid: "ff28687450984cfe9cea55a6776f0bc6",
    lat: 30.698159837803917,
    lng: 104.12379405460119,
  },
  {
    pointUnid: "13503a54844a11eea564000c29e7c475",
    pointName: "消防巡查-转向架库东头",
    unid: "2d6a51a5098d466fbfea8552971a6061",
    lat: 30.70003443144215,
    lng: 104.13315506506103,
  },
  {
    pointUnid: "13b6c2cf844a11eea564000c29e7c475",
    pointName: "消防巡查-静调库西门",
    unid: "fd1072b00f434cf893dee022678dcfef",
    lat: 30.701397110014025,
    lng: 104.13311850060916,
  },
  {
    pointUnid: "138aee7d844a11eea564000c29e7c475",
    pointName: "消防巡查-二食堂",
    unid: "1dbce66d85634f488464409c9482c267",
    lat: 30.698842405884527,
    lng: 104.13587812173628,
  },
  {
    pointUnid: "1382dc74844a11eea564000c29e7c475",
    pointName: "消防巡查-危险品后门",
    unid: "09890d28dc2447aabca038ccc9ab6fd9",
    lat: 30.698866083868324,
    lng: 104.139189274209,
  },
  {
    pointUnid: "1379ae45844a11eea564000c29e7c475",
    pointName: "消防巡查-危险品前门",
    unid: "6a1b39975e9b4704bebae5e0d4cba539",
    lat: 30.698866910777937,
    lng: 104.1394670025075,
  },
  {
    pointUnid: "13a3a8fe844a11eea564000c29e7c475",
    pointName: "消防巡查-转向架西门",
    unid: "54e993a5525f406ba49063f787150399",
    lat: 30.700070530657122,
    lng: 104.13790625144358,
  },
  {
    pointUnid: "1358e8d3844a11eea564000c29e7c475",
    pointName: "消防巡查-材料库2号门",
    unid: "81431ecffaa143dfba40f6e23571e353",
    lat: 30.700305272873248,
    lng: 104.13820799646038,
  },
  {
    pointUnid: "13ad8ec3844a11eea564000c29e7c475",
    pointName: "消防巡查-材料库水泵房",
    unid: "fd81cba85c7c45d6b12fc6e5df36a54b",
    lat: 30.700322586114975,
    lng: 104.13863610022581,
  },
  {
    pointUnid: "1393a84e844a11eea564000c29e7c475",
    pointName: "消防巡查-三级修东门",
    unid: "6989a5a109c74cabbc76cd19f6852b22",
    lat: 30.700996470816115,
    lng: 104.13795247390995,
  },

  {
    pointUnid: "136bad04844a11eea564000c29e7c475",
    pointName: "消防巡查-材料库5号门",
    unid: "86ab43513fe643f0b8593811b99a6049",
    lat: 30.700837279144615,
    lng: 104.1382336248178,
  },
  {
    pointUnid: "1360f716844a11eea564000c29e7c475",
    pointName: "消防巡查-静调库东门",
    unid: "693c5c461ee4471186008ec709b5a562",
    lat: 30.70138533745124,
    lng: 104.1379847171094,
  },
  {
    pointUnid: "da1e76113a0c482fb2af30c88b205356",
    pointName: "安防巡查-西门边跨围墙",
    unid: "d3d7ed928a354a55a758467352604d89",
    lat: 30.69663180829689,
    lng: 104.1090393805886,
    idType: 2
  },
  {
    pointUnid: "0a998f9bdc4c408b9b72bee60b30c959",
    pointName: "安防巡查-西门电瓶车棚",
    unid: "b5a1bb52d0174427924566fda0353d7f",
    lat: 30.696700069571985,
    lng: 104.11033203162634,
    idType: 2
  },
  {
    pointUnid: "d6cda0efc7a24fb990124f51ff7f8fb4",
    pointName: "安防巡查-西门停车场",
    unid: "acf27b780a934835a11426cfc7c1fbf8",
    lat: 30.696634836781605,
    lng: 104.11152926392805,
    idType: 2
  },
  {
    pointUnid: "26bb7f168f264b69ab5eec02b1513f42",
    pointName: "安防巡查-西大门",
    unid: "87886667f8524023b06bd7036f49da7f",
    lat: 30.696612231890697,
    lng: 104.11341552027689,
    idType: 2
  },

  {
    pointUnid: "e4982ef4d38d4e6d912f4db415f9a1d3",
    pointName: "安防巡查-临修库平过道",
    unid: "480a36ec461b4ea8a42653d9caa23d6f",
    lat: 30.696921759332533,
    lng:104.11374703239949,
    idType: 2
  },
  {
    pointUnid: "01af053ac6ee482c8f8ab30555e34db2",
    pointName: "安防巡查-一场西头岗点",
    unid: "cad02037b07846a8957cdaf3c4a17529",
    lat: 30.698479171190375,
    lng: 104.12347566843125,
    idType: 2
  },
  {
    pointUnid: "00ec377304dd44bb994992cc305f4ed6",
    pointName: "污水处理厂",
    unid: "550e5741995b4503b6048106ffa43cd7",
    lat: 30.69854303419723,
    lng: 104.13911105307888,
    idType: 2
  },

];

export const queryPatrolPoint = async (params?: any) => {
  const rs = await request({
    url: 'magic/dev/patrol/inode/list_down',
    method: 'GET',
    params: {
      page: 1,
      size: 500,
      domainUnid: params?.domainUnid || '60027746b0494ed0952f31b376380eaf',
      idType: params?.idType || 1,
      type: 1, //已经绑定
    }
  })
  const { code, data: { list } } = rs

  const pointMap = new Map(
    list1.map(item => [item.pointUnid, item])
  )

  const result = list
    .filter(item => pointMap.has(item.pointUnid))
    .map(item => {
      const point = pointMap.get(item.pointUnid)!

      return {
        ...item,
        lng: point.lng,
        lat: point.lat
      }
    })

  if (code == 200 && list.length > 0) {
    let lt = result.map(e => {
      return {
        ...e,
        id: e.unid,
        type: "fire-station",
        name: e.pointName,
        groundHeight: 456,
        markerHeight: 480,
        sourceNote: "",
        url: patrolImg,
        icon: `${globelvar.projectUrl}/img/fireicon.png`,
        stationName: '段本部',
        patrolData: {
          "abnormal": {
            "pointList": [],
            "异常": 0,
            "status": 5
          },
          "overdue": {
            "逾期": 0,
            "pointList": [],
            "status": 8
          },
          "forChecking": {
            "pointList": [],
            "待巡检": 0,
            "status": 7
          },
          "imgPath": null,
          "hasInspection": {  //pointList 超过五条截取
            "pointList": [
            ],
            "已巡检": 2,
            "status": 1
          }
        }
      }
    })

    return lt
  } else {
    return []
  }

}


export const patrolPointDetail = async (params: any) => {
  const rs = await request({
    url: 'magic/dev/patrol/point/List',
    method: 'GET',
    params: {
      ...params
      // datimeFrom: '2026-07-10 00:00:00',
      // datimeTo: '2026-07-10 23:59:59',
      // unid: '',
      // idType: 1
    }
  })
  return rs
}





export { list };
