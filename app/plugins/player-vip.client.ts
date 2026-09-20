export default defineNuxtPlugin(() => {
  const route = useRoute()
  const { authUserKey } = useAuth()
  const { clearPlayerVip, playerVipLoadingUserKey, playerVipUserKey, refreshPlayerVip } = usePlayerHall()
  let initialVipTimer: number | null = null

  function isStandalonePwaLaunch() {
    return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  }

  async function syncPlayerVip(userKey: string) {
    if (route.path.startsWith('/play/')) return

    if (playerVipUserKey.value && playerVipUserKey.value !== userKey) {
      clearPlayerVip()
    }

    if (playerVipUserKey.value === userKey || playerVipLoadingUserKey.value === userKey) return

    await refreshPlayerVip(userKey).catch(() => {})
  }

  watch(() => authUserKey.value, async (userKey) => {
    if (initialVipTimer) {
      window.clearTimeout(initialVipTimer)
      initialVipTimer = null
    }

    if (!userKey) {
      clearPlayerVip()
      return
    }

    const delay = isStandalonePwaLaunch() ? 1600 : 0
    initialVipTimer = window.setTimeout(() => {
      initialVipTimer = null
      void syncPlayerVip(userKey)
    }, delay)
  }, { immediate: true })

  watch(() => route.path, async (path, previousPath) => {
    if (path.startsWith('/play/') || path === previousPath || !authUserKey.value) return
    await syncPlayerVip(authUserKey.value)
  })
})
