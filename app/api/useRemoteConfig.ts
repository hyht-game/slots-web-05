import { mergeVipTierConfig, normalizeVipTierRemoteConfigList, type VipTierCard, type VipTierRemoteConfig } from '~/config/vip'

interface RemoteConfigState {
  error: string | null
  loadedAt: number | null
  loading: boolean
  vipList: VipTierRemoteConfig[]
  vipTierList: VipTierCard[]
}

function createEmptyRemoteConfig(): RemoteConfigState {
  return {
    error: null,
    loadedAt: null,
    loading: false,
    vipList: [],
    vipTierList: mergeVipTierConfig(),
  }
}

function applyVipTierConfig(vipList: VipTierRemoteConfig[]) {
  return {
    error: null,
    loadedAt: Date.now(),
    loading: false,
    vipList,
    vipTierList: mergeVipTierConfig(vipList),
  }
}

export function useRemoteConfig() {
  const remoteConfig = useState<RemoteConfigState>('remote-config', createEmptyRemoteConfig)
  const { buildPackageVersionedConfigFile, packageConfig, refreshPackageConfig } = useGameConfig()

  function hydrateRemoteConfigCache() {
    return remoteConfig.value
  }

  async function refreshRemoteConfig() {
    remoteConfig.value = {
      ...remoteConfig.value,
      error: null,
      loading: true,
    }

    try {
      const nextPackageConfig = await refreshPackageConfig()
      // VIP 等级定义来自静态配置，用户当前等级和经验仍然来自玩家接口。
      const vipConfigFile = buildPackageVersionedConfigFile(nextPackageConfig, 'tbvip', 'vip')
        || buildPackageVersionedConfigFile(packageConfig.value, 'tbvip', 'vip')

      if (!vipConfigFile) {
        throw new Error('VIP package configuration is missing.')
      }

      const vipList = await $fetch<unknown>('/api/config/asset', {
        query: { path: vipConfigFile },
      })

      remoteConfig.value = applyVipTierConfig(normalizeVipTierRemoteConfigList(vipList))
      return remoteConfig.value
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load VIP configuration.'
      remoteConfig.value = {
        ...remoteConfig.value,
        error: message,
        loading: false,
      }
      throw new Error(message)
    }
  }

  return {
    hydrateRemoteConfigCache,
    refreshRemoteConfig,
    remoteConfig,
  }
}
