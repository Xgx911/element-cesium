import * as Cesium from 'cesium'

export type TreeTilesetPoint = {
  id: string
  lng: number
  lat: number
  height?: number
  heading?: number
  pitch?: number
  roll?: number
  scale?: number
}

export type TreeTilesetManagerOptions = {
  url: string
  points: TreeTilesetPoint[]
  scale?: number
  loadDistance?: number
  unloadDistance?: number
  maxLoaded?: number
  maximumMemoryUsage?: number
}

const DEFAULT_LOAD_DISTANCE = 2000
const DEFAULT_UNLOAD_DISTANCE = 2800
const DEFAULT_MAX_LOADED = 80
const MAX_CONCURRENT_LOADS = 4

/**
 * 以相机距离管理重复的 3D Tiles 树资源。
 * 同一 tileset.json 不能像 glTF 一样做 GPU 实例化，因此最多只保留附近的有限数量实例。
 */
export class TreeTilesetManager {
  private readonly viewer: Cesium.Viewer
  private readonly options: Required<TreeTilesetManagerOptions>
  private readonly points: Array<TreeTilesetPoint & { position: Cesium.Cartesian3 }>
  private readonly pointById = new Map<string, TreeTilesetPoint & { position: Cesium.Cartesian3 }>()
  private readonly tilesets = new Map<string, Cesium.Cesium3DTileset>()
  private readonly loadingIds = new Set<string>()
  private readonly pendingPoints: Array<TreeTilesetPoint & { position: Cesium.Cartesian3 }> = []
  private removeCameraListener: (() => void) | null = null
  private updateQueued = false
  private activeLoads = 0
  private destroyed = false

  constructor(viewer: Cesium.Viewer, options: TreeTilesetManagerOptions) {
    this.viewer = viewer
    this.options = {
      scale: 1,
      loadDistance: DEFAULT_LOAD_DISTANCE,
      unloadDistance: DEFAULT_UNLOAD_DISTANCE,
      maxLoaded: DEFAULT_MAX_LOADED,
      maximumMemoryUsage: 32,
      ...options,
    }
    this.options.unloadDistance = Math.max(
      this.options.unloadDistance,
      this.options.loadDistance,
    )
    this.points = options.points.map((point, index) => ({
      ...point,
      id: point.id || `tree-${index}`,
      position: Cesium.Cartesian3.fromDegrees(point.lng, point.lat, point.height ?? 0),
    }))
    this.points.forEach((point) => this.pointById.set(point.id, point))
  }

  start() {
    if (this.destroyed || this.removeCameraListener) return
    this.removeCameraListener = this.viewer.camera.changed.addEventListener(() => {
      this.scheduleUpdate()
    })
    this.scheduleUpdate()
  }

  private scheduleUpdate() {
    if (this.updateQueued || this.destroyed) return
    this.updateQueued = true
    requestAnimationFrame(() => {
      this.updateQueued = false
      this.update()
    })
  }

  private update() {
    if (this.destroyed || this.viewer.isDestroyed()) return

    const cameraPosition = this.viewer.camera.positionWC
    const nearbyPoints = this.points
      .map((point) => ({
        point,
        distance: Cesium.Cartesian3.distance(cameraPosition, point.position),
      }))
      .filter(({ distance }) => distance <= this.options.loadDistance)
      .sort((left, right) => left.distance - right.distance)
      .slice(0, this.options.maxLoaded)

    const wantedIds = new Set(nearbyPoints.map(({ point }) => point.id))
    this.tilesets.forEach((tileset, id) => {
      const point = this.pointById.get(id)
      if (!point) return
      const distance = Cesium.Cartesian3.distance(cameraPosition, point.position)
      if (!wantedIds.has(id) && distance > this.options.unloadDistance) {
        this.removeTileset(id, tileset)
      }
    })

    this.pendingPoints.length = 0
    nearbyPoints.forEach(({ point }) => {
      if (!this.tilesets.has(point.id) && !this.loadingIds.has(point.id)) {
        this.pendingPoints.push(point)
      }
    })
    this.processLoadQueue()
  }

  private processLoadQueue() {
    while (
      !this.destroyed &&
      this.activeLoads < MAX_CONCURRENT_LOADS &&
      this.pendingPoints.length > 0
    ) {
      const point = this.pendingPoints.shift()
      if (!point || this.tilesets.has(point.id) || this.loadingIds.has(point.id)) continue
      this.activeLoads++
      void this.loadTileset(point).finally(() => {
        this.activeLoads--
        this.processLoadQueue()
      })
    }
  }

  private async loadTileset(point: TreeTilesetPoint & { position: Cesium.Cartesian3 }) {
    this.loadingIds.add(point.id)
    try {
      const tileset = await Cesium.Cesium3DTileset.fromUrl(this.options.url, {
        cacheBytes: this.options.maximumMemoryUsage * 1024 * 1024,
        maximumCacheOverflowBytes: 0,
        maximumScreenSpaceError: 16,
        dynamicScreenSpaceError: true,
        cullWithChildrenBounds: true,
      })
      if (this.destroyed || this.viewer.isDestroyed()) {
        tileset.destroy()
        return
      }

      const hpr = new Cesium.HeadingPitchRoll(
        Cesium.Math.toRadians(point.heading ?? 0),
        Cesium.Math.toRadians(point.pitch ?? 0),
        Cesium.Math.toRadians(point.roll ?? 0),
      )
      const transform = Cesium.Transforms.headingPitchRollToFixedFrame(point.position, hpr)
      const scale = this.options.scale * (point.scale ?? 1)
      tileset.modelMatrix = Cesium.Matrix4.multiplyByScale(
        transform,
        new Cesium.Cartesian3(scale, scale, scale),
        new Cesium.Matrix4(),
      )
      this.viewer.scene.primitives.add(tileset)
      this.tilesets.set(point.id, tileset)
      this.viewer.scene.requestRender()
    } catch (error) {
      console.error(`Failed to load tree tileset: ${point.id}`, error)
    } finally {
      this.loadingIds.delete(point.id)
    }
  }

  private removeTileset(id: string, tileset: Cesium.Cesium3DTileset) {
    this.viewer.scene.primitives.remove(tileset)
    if (!tileset.isDestroyed()) tileset.destroy()
    this.tilesets.delete(id)
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    this.removeCameraListener?.()
    this.removeCameraListener = null
    this.tilesets.forEach((tileset, id) => this.removeTileset(id, tileset))
    this.tilesets.clear()
    this.loadingIds.clear()
    this.pendingPoints.length = 0
  }
}

export const createPujiangTreeTilesetManager = (
  viewer: Cesium.Viewer,
  points: TreeTilesetPoint[],
  options: Omit<Partial<TreeTilesetManagerOptions>, 'url' | 'points'> = {},
) => new TreeTilesetManager(viewer, {
  url: `${globelvar.projectUrl}/modal/pj-tree/tileset.json`,
  points,
  ...options,
})