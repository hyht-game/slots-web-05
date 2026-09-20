export default defineNuxtPlugin(() => {
  const route = useRoute()
  const { authReady, authUserKey } = useAuth()
  const { clearPlayerHallState, enterHall, enterHallSyncedUserKey } = usePlayerHall()
  const { resetWalletBalances } = useHeaderWallet()

  function isPlayRoute() {
    return route.path.startsWith('/play/')
  }

  async function syncEnterHall(userKey: string) {
    if (!authReady.value || !userKey || isPlayRoute()) return
    if (enterHallSyncedUserKey.value === userKey) return

    await enterHall({ silent: true, userKey }).catch(() => {
      // 请求封装已经负责展示错误提示；这里避免全局插件产生未处理异常。
    })
  }

  watch([authReady, authUserKey], async ([ready, userKey]) => {
    if (!ready) return

    if (!userKey) {
      clearPlayerHallState()
      resetWalletBalances()
      return
    }

    await syncEnterHall(userKey)
  }, { immediate: true })

  watch(() => route.path, async (path, previousPath) => {
    if (path === previousPath || path.startsWith('/play/') || !authUserKey.value) return
    await syncEnterHall(authUserKey.value)
  })
})
