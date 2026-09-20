export default defineNuxtPlugin(() => {
  const { hydrateRemoteConfigCache, refreshRemoteConfig } = useRemoteConfig()

  hydrateRemoteConfigCache()

  void refreshRemoteConfig().catch(() => {
    // VIP 列表配置失败时保留本地默认配置，当前用户 VIP 信息仍由 /player/vip 提供。
  })
})
