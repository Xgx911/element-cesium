
<script lang="ts">
/** 接口里的任务结构 */
export interface InspectorTask {
    taskUnid: string;
    pointName: string;
    [key: string]: any;
}

/** 接口里的人员结构 */
export interface InspectorParent {
    userUnid: string;
    userName: string;
    total?: number;
    taskList?: InspectorTask[];
    [key: string]: any;
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, getCurrentInstance } from "vue";
import type { Viewer as CesiumViewer } from "cesium";
import dayjs from "dayjs";
import { getuserGpslist, getpatrolperson } from "@/components/basiceCompent/map/_compat/manageapi";
import {
    clearInspectorTrack,
    drawInspectorTrack,
    type InspectorTrackPoint,
} from "./inspectorTrack";

const props = defineProps<{
    /** 传入后，点击任务会自动把 GPS 轨迹画到地图上 */
    viewer?: CesiumViewer | null;
    /** GPS 查询开始时间，默认今天 00:00:00 */
    datimeFrom?: string;
    /** GPS 查询结束时间，默认今天 23:59:59 */
    datimeTo?: string;
    /** 需要按项目隔离时传入 */
    domainUnid?: string;
}>();
const emit = defineEmits(["addGps"]);
const ins = getCurrentInstance()


const GPS_MOCK: InspectorTrackPoint[] = [
    {
        name: "单身宿舍门禁",
        lat: 30.696984876833387,
        lng: 104.11371935908784,
        unid: "person-dsss",
        type: 2,
        domainUnid: "60027746b0494ed0952f31b376380eaf",
    },
    {
        name: "成绵乐检修库门禁",
        lat: 30.69700241251234,
        lng: 104.11352146355655,
        unid: "person-cmljxk",
        type: 2,
        domainUnid: "60027746b0494ed0952f31b376380eaf",
    },
    {
        name: "成绵乐检修库门禁",
        lat: 30.69717177141695,
        lng: 104.11355428563515,
        unid: "person-cmkkhjxk",
        type: 2,
        domainUnid: "60027746b0494ed0952f31b376380eaf",
    },
    {
        name: "成绵乐检修库门禁",
        lat: 30.69716154942117,
        lng: 104.11255187119625,
        unid: "personuilcmljxk",
        type: 2,
        domainUnid: "60027746b0494ed0952f31b376380eaf",
    },
];

// ==================== 状态 ====================
const parents = ref<InspectorParent[]>([]);
const activeParent = ref<InspectorParent | null>(null);
const activeTaskId = ref("");
const gpsList = ref<InspectorTrackPoint[]>([]);
const gpsLoadingId = ref("");

// 点击过快时，只让最后一次请求的结果落地
let gpsToken = 0;

const tasks = computed(() => activeParent.value?.taskList ?? []);

const getDatimeFrom = () =>
    props.datimeFrom || dayjs().format("YYYY-MM-DD 00:00:00");

const getDatimeTo = () =>
    props.datimeTo || dayjs().format("YYYY-MM-DD 23:59:59");

// ==================== 交互 ====================
const selectParent = (parent: InspectorParent) => {
    if (activeParent.value?.userUnid === parent.userUnid) return;

    activeParent.value = parent;
    activeTaskId.value = "";
    gpsList.value = [];
    gpsLoadingId.value = "";
    gpsToken++;
    clearInspectorTrack();
};

const selectTask = async (task: InspectorTask) => {
    const parent = activeParent.value;
    if (!parent) return;

    const token = ++gpsToken;
    activeTaskId.value = task.taskUnid;
    gpsLoadingId.value = task.taskUnid;
    gpsList.value = [];

    try {
        // const rs = await getuserGpslist({
        //     userUnid: parent.userUnid,
        //     taskUnid: task.taskUnid,
        //     picUnid:0,
        //     page: 1,
        //     size: 1000,
        // });

        // if (token !== gpsToken) return;

        // // request 内部吞异常，失败时返回 code:-1
        // if (rs.code !== 200 && rs.code !== 0) {
        //     throw new Error(rs.message || `接口返回异常：${rs.code}`);
        // }

        // 当前用假数据；接真实接口后改成 const data = rs.data
        const data = GPS_MOCK;

        gpsList.value = data;

        emit("addGps", data);

    } catch (error) {
        if (token !== gpsToken) return;
        console.error("[Inspector] GPS 轨迹加载失败", error);
    } finally {
        if (token === gpsToken) {
            gpsLoadingId.value = "";
        }
    }
};

const closePanel = () => {
    gpsToken++;
    activeParent.value = null;
    activeTaskId.value = "";
    gpsList.value = [];
    gpsLoadingId.value = "";
    clearInspectorTrack();
};

const reload = (data: any) => {
    closePanel();
    // parents.value = PARENT_MOCK.data.list;
    loadParents(data);
};

const loadParents = async (data: any) => {

    try {
        const source1 = await getpatrolperson({
            page: 1,
            size: 1000,
            datimeFrom: '2026-07-23 00:00:00',
            datimeTo: '2026-07-23 23:59:59',
            idType: 1,
            domainUnid: '60027746b0494ed0952f31b376380eaf',
            // ...data
        });
        let source = {
            "code": 200,
            "message": "success",
            "data": {
                "total": 66,
                "list": [
                    {
                        "userUnid": "a8abd6ef421d4931a6a6e8b013638af4",
                        "userName": "李玉琼",
                        "taskList": [
                            {
                                "taskUnid": "63f599237bf544648ece8073148b66cc",
                                "pointName": "成绵乐巡检（9点-12点）"
                            },
                            {
                                "taskUnid": "db66c5a726ec4c7eb6172d100cd41a88",
                                "pointName": "成贵线消防巡检（9点~12点）"
                            }
                        ],
                        "total": 16
                    },
                    {
                        "userUnid": "2d41062c805c4eec9b9d29e8fb05efbf",
                        "userName": "毛朗",
                        "taskList": [
                            {
                                "taskUnid": "7bf67bcd84784b3db2eff19df477888e",
                                "pointName": "成贵线消防巡检（20点~23点）"
                            },
                            {
                                "taskUnid": "9b7cd86508154b8f98172286cadb53a6",
                                "pointName": "成绵乐巡检（20点-23点）"
                            }
                        ],
                        "total": 16
                    },
                    {
                        "userUnid": "b35bbb7a04204204b8a56026c0e32685",
                        "userName": "唐远西",
                        "taskList": [
                            {
                                "taskUnid": "6bd2167924ab4851b36237d329cf4876",
                                "pointName": "高级修消防巡检（20点~23点）"
                            }
                        ],
                        "total": 11
                    },
                    {
                        "userUnid": "bf882f222b80475eb479f8f958bef25d",
                        "userName": "向雷",
                        "taskList": [
                            {
                                "taskUnid": "02d2805415324955885564ae63861520",
                                "pointName": "南大门巡逻组(9点-11点)"
                            },
                            {
                                "taskUnid": "1d774d983a1441c7b07b7911639e5b4c",
                                "pointName": "南大门巡逻组(21点-23点)"
                            }
                        ],
                        "total": 12
                    },
                    {
                        "userUnid": "1ef178f64d1a42f7820609c38d157f54",
                        "userName": "周先勇",
                        "taskList": [
                            {
                                "taskUnid": "68e1be4fc5be41908943d4edec75ecd8",
                                "pointName": "高级修消防巡检（9点~12点）"
                            }
                        ],
                        "total": 11
                    }
                ]
            },
            "timestamp": 1793674682961,
            "executeTime": 56
        }
        console.log("巡检人员列表", source);
        parents.value = (source?.data?.list ?? [])


        // 数据刷新后原来选中的人可能已经不在了
        if (
            activeParent.value &&
            !parents.value.some((item) => item.id === activeParent.value?.id)
        ) {
            closePanel();
        }

    } catch (error) {
        console.error("[Inspector] 巡检人员加载失败", error);
        parents.value = [];

    } finally {

    }
};

onMounted(() => {

    ins?.proxy?.$eventMitt.on("sendPatrolTime", (data: any) => {
        console.log("巡检时间", data)
        reload(data);

    })
       ins?.proxy?.$eventMitt.on("showPatrolFlag", (data:any) => {
        console.log("巡检标志", data)
            // 处理显示巡检标志的逻辑
            if(data?.show ==false){
                closePanel()   
                   parents.value = [];
            }
        });
});

onBeforeUnmount(() => {
    // 组件卸载时把轨迹一起清掉，避免残留在场景里
    gpsToken++;
    clearInspectorTrack();
    ins?.proxy?.$eventMitt.off("sendPatrolTime");
       ins?.proxy?.$eventMitt.off("showPatrolFlag");
});

defineExpose({ gpsList, reload, closePanel });
</script>

<template>
    <div class="inspector-cascader">
        <div class="inspector-cascader__column">
            <button v-for="item in parents" :key="item.userUnid" type="button" class="inspector-card"
                :class="{ 'is-active': activeParent?.userUnid === item.userUnid }"
                :aria-pressed="activeParent?.userUnid === item.userUnid" @click="selectParent(item)">
                <span class="inspector-card__name">{{ item.userName }}</span>

                <span v-if="item.total !== undefined" class="inspector-card__count">
                    <svg class="inspector-card__count-icon" viewBox="0 0 16 16" width="13" height="13"
                        aria-hidden="true">
                        <path
                            d="M8 1.5c-2.2 0-4 1.8-4 4 0 3 4 9 4 9s4-6 4-9c0-2.2-1.8-4-4-4Zm0 5.6a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2Z"
                            fill="currentColor" />
                    </svg>
                    {{ item.total }}
                </span>
            </button>

            <!-- <p v-if="parents.length === 0" class="inspector-hint">
                暂无巡检人员
            </p> -->
        </div>

        <section v-if="activeParent" class="inspector-panel" aria-label="巡检任务">
            <button type="button" class="inspector-panel__close" aria-label="关闭" @click="closePanel">
                ×
            </button>

            <p v-if="tasks.length === 0" class="inspector-hint">暂无巡检任务</p>

            <template v-else>
                <button v-for="task in tasks" :key="task.taskUnid" type="button" class="inspector-task"
                    :class="{ 'is-active': task.taskUnid === activeTaskId }" :disabled="gpsLoadingId === task.taskUnid"
                    @click="selectTask(task)">
                    {{ task.pointName }}
                </button>
            </template>
        </section>
    </div>
</template>

<style scoped>
.inspector-cascader {
    --inspector-panel-bg: rgba(13, 74, 115, 0.78);/* //8, 52, 82, 0.92  */
    --inspector-card-bg: rgba(8, 52, 82, 0.92);  
    /* 13, 74, 115, 0.78 */
    --inspector-card-bg-hover: rgba(18, 92, 138, 0.9);
    --inspector-card-bg-active: rgba(16, 88, 134, 0.95);
    --inspector-border-active: rgba(74, 163, 223, 0.75);
    --inspector-text: #eaf6ff;
    --inspector-text-dim: #b9dcf5;

    display: inline-flex;
    align-items: flex-start;
    color: var(--inspector-text);
    font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
    user-select: none;
}

.inspector-cascader__column {
    width: 200px;
    /* 5 条卡片：5 * (60 + 8) = 340，第 6 条开始滚动 */
    max-height: 270px;
    overflow-y: auto;
    /* 隐藏滚动条但保留滚动能力 */
    scrollbar-width: none;
    /* Firefox */
    -ms-overflow-style: none;
    /* 旧版 Edge / IE */
}

.inspector-cascader__column::-webkit-scrollbar {
    display: none;
    width: 0;
    height: 0;
}

.inspector-card {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    box-sizing: border-box;
    width: 100%;
    /* 固定高度，保证可视区正好放下 5 条 */
    height: 60px;
    margin: 0 0 8px;
    padding: 0 12px;
    border: 1px solid transparent;
    border-radius: 2px;
    background: var(--inspector-card-bg);
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.15s ease, border-color 0.15s ease;
}

.inspector-card:hover {
    background: var(--inspector-card-bg-hover);
}

.inspector-card.is-active {
    background: var(--inspector-card-bg-active);
    border-color: var(--inspector-border-active);
}

.inspector-card__name {
    overflow: hidden;
    font-size: 15px;
    line-height: 1.2;
    white-space: nowrap;
    text-overflow: ellipsis;
}

.inspector-card__count {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--inspector-text-dim);
    font-size: 13px;
    line-height: 1.2;
}

.inspector-card__count-icon {
    flex: none;
}

.inspector-panel {
    position: relative;
    box-sizing: border-box;
    width: 230px;
    min-height: 64px;
    max-height: 340px;
    margin-left: 2px;
    padding: 10px 26px 10px 12px;
    overflow-y: auto;
    background: var(--inspector-panel-bg);
    border: 1px solid rgba(74, 163, 223, 0.28);
    border-radius: 2px;
}

.inspector-panel__close {
    position: absolute;
    top: 2px;
    right: 6px;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--inspector-text);
    font-size: 18px;
    line-height: 18px;
    cursor: pointer;
    opacity: 0.85;
}

.inspector-panel__close:hover {
    opacity: 1;
}

.inspector-task {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--inspector-text);
    font: inherit;
    font-size: 14px;
    line-height: 1.5;
    text-align: left;
    cursor: pointer;
    transition: color 0.15s ease;
}

.inspector-task:hover,
.inspector-task.is-active {
    color: #8fd0ff;
}

.inspector-task:disabled {
    cursor: default;
    opacity: 0.75;
}

.inspector-task__loading {
    margin-left: 4px;
    color: var(--inspector-text-dim);
    font-size: 12px;
}

.inspector-hint {
    margin: 6px 0;
    color: var(--inspector-text-dim);
    font-size: 12px;
    line-height: 1.5;
}

.inspector-panel::-webkit-scrollbar {
    width: 4px;
}

.inspector-panel::-webkit-scrollbar-thumb {
    border-radius: 2px;
    background: rgba(74, 163, 223, 0.45);
}
</style>
