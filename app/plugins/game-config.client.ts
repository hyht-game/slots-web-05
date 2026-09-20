export default defineNuxtPlugin(() => {
  const { authReady } = useAuth()
  const { hydrateGameConfigCache, refreshGameConfig, targetConfigFile } = useGameConfig()

  const restoredCachedConfig = Boolean(hydrateGameConfigCache())
  let hasForcedCacheRefresh = false

  function loadGameConfig() {
    const shouldForceRefresh = restoredCachedConfig && !hasForcedCacheRefresh
    hasForcedCacheRefresh = true

    void refreshGameConfig({ force: shouldForceRefresh }).catch(() => {
      // 游戏配置失败时保留缓存或本地兜底数据，避免首页直接空白。
    })
  }

  watch([authReady, targetConfigFile], () => {
    if (!authReady.value) return
    loadGameConfig()
  }, { immediate: true })
})
