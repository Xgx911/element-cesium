import {
    addRescueRoute,
    addRescueRouteRunner,
    type RescueRouteResult,
    type RescueRouteRunnerController,
} from "./emergencyLine";
import { lineList, hospital,lineList2,hospital2 } from "../line";

let fireLine = globelvar.projectName == '寿安站' ?lineList2 :lineList
let firehospitalLine = globelvar.projectName == '寿安站' ?hospital2 :hospital

declare const globelvar: any;

type EmergencyRoadResource = {
    destroy: () => void;
};

let emergencyRoadResources: EmergencyRoadResource[] = [];
let emergencyRoadGeneration = 0;
let emergencyRoadViewer: any = null;

const getIconUrl = (fileName: string) => {
    return `${String(globelvar.projectUrl).replace(/\/+$/, "")}/${fileName}`;
};

const clearEmergencyRoadResources = () => {
    const resources = emergencyRoadResources;
    emergencyRoadResources = [];
    resources.forEach((resource) => resource.destroy());
};

const registerEmergencyRoadResource = (
    generation: number,
    resource: RescueRouteResult | RescueRouteRunnerController | null,
) => {
    if (!resource) {
        return;
    }

    // 异步计算期间如果已经执行过销毁或重新打开，则直接销毁迟到的资源。
    if (generation !== emergencyRoadGeneration) {
        resource.destroy();
        return;
    }

    emergencyRoadResources.push(resource);
};

export const addEmergencyRoad = async (map: any) => {
    if (!map || map.isDestroyed?.()) {
        return;
    }

    // 先让旧的路线、动画和监听全部失效，再生成新路线。
    emergencyRoadGeneration += 1;
    const generation = emergencyRoadGeneration;
    clearEmergencyRoadResources();

    const redStatic = addRescueRoute(map, fireLine, "red");
    registerEmergencyRoadResource(generation, redStatic);

    const greenStatic = addRescueRoute(map, firehospitalLine, "green");
    registerEmergencyRoadResource(generation, greenStatic);

    try {
        const redRunner = await addRescueRouteRunner(map, fireLine, "red","fireche.png");
        registerEmergencyRoadResource(generation, redRunner);
        if (generation !== emergencyRoadGeneration) {
            return;
        }

        const greenRunner = await addRescueRouteRunner(map, firehospitalLine, "green", "hospital1.png");
        registerEmergencyRoadResource(generation, greenRunner);
    } catch (error) {
        console.error("应急路线创建失败：", error);
    }
};

export const destroyEmergencyRoad = () => {
    // 递增 generation，让尚未完成的异步结果失效。
    emergencyRoadGeneration += 1;
    clearEmergencyRoadResources();

    // 兜底清理带 runner 前缀的实体，避免异常情况下遗漏。
    const viewer = emergencyRoadViewer;
    if (viewer && !viewer.isDestroyed?.()) {
        const runnerIds = viewer.entities.values
            .map((entity: any) => entity.id)
            .filter((id: any) =>
                typeof id === "string" && id.startsWith("rescue-route-runner-")
            );

        runnerIds.forEach((id: string) => viewer.entities.removeById(id));
        viewer.scene.requestRender();
    }

    emergencyRoadViewer = null;
};
