export interface TopGameLocalAsset {
  animation?: string
  atlasUrl?: string
  posterUrl?: string
  skeletonUrl?: string
}

export type TopGameLocalAssetManifest = Record<string, TopGameLocalAsset>
