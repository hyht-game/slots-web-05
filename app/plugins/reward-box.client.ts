const REWARD_BOX_POLL_INTERVAL_MS = 10_000
const PWA_COLD_START_REWARD_DELAY_MS = 1800
const VIP_REWARD_SETTLE_RETRY_DELAY_MS = 3_000
const VIP_FALLBACK_REFRESH_INTERVAL_MS = 5 * 60_000

export default defineNuxtPlugin(() => {
  const route = useRoute()
  const { authUserKey } = useAuth()
  const { refreshPlayerVip } = usePlayerHall()
  const { claimRewardBox, clearRewardBoxSnapshot } = useRewardBox()
  const {
    consumePaymentRewardAnimation,
    consumePlayerDataRefresh,
    hasPaymentRewardAnimationPending,
    markPlayerDataMayChangeIfRepeatPending,
    shouldRefreshPlayerData,
  } = usePlayerDataRefreshGate()
  let currentUserKey = ''
  let pollTimer: number | null = null
  let initialRefreshTimer: number | null = null
  let vipSettleRetryTimer: number | null = null
  let vipRefreshUserKey = ''
  let lastVipRefreshAt = 0

  function isStandalonePwaLaunch() {
    return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  }

  function isPlayRoute() {
    return route.path.startsWith('/play/')
  }

  function stopPolling(options: { resetVipState?: boolean } = {}) {
    currentUserKey = ''

    if (pollTimer) {
      window.clearInterval(pollTimer)
      pollTimer = null
    }

    if (initialRefreshTimer) {
      window.clearTimeout(initialRefreshTimer)
      initialRefreshTimer = null
    }

    if (vipSettleRetryTimer) {
      window.clearTimeout(vipSettleRetryTimer)
      vipSettleRetryTimer = null
    }

    if (options.resetVipState) {
      vipRefreshUserKey = ''
      lastVipRefreshAt = 0
    }
  }

  async function refreshVipSnapshot(userKey: string) {
    if (!userKey || userKey !== currentUserKey) return false

    try {
      await refreshPlayerVip({ force: true, silent: true, userKey })
      if (userKey !== currentUserKey) return false
      vipRefreshUserKey = userKey
      lastVipRefreshAt = Date.now()
      consumePlayerDataRefresh('vip')
      return true
    } catch {
      // VIP 同步失败时不消费 dirty 标记，下一轮仍可重试。
      return false
    }
  }

  function scheduleVipSettleRetry(userKey: string) {
    if (vipSettleRetryTimer) window.clearTimeout(vipSettleRetryTimer)

    vipSettleRetryTimer = window.setTimeout(() => {
      vipSettleRetryTimer = null
      if (isPlayRoute() || userKey !== currentUserKey) return
      void refreshVipSnapshot(userKey)
    }, VIP_REWARD_SETTLE_RETRY_DELAY_MS)
  }

  async function refreshRewardBox(options: { force?: boolean } = {}) {
    if (isPlayRoute()) return
    if (!currentUserKey) return

    const refreshUserKey = currentUserKey
    if (!options.force) markPlayerDataMayChangeIfRepeatPending()
    const animatePaymentReward = hasPaymentRewardAnimationPending()
    const snapshot = await claimRewardBox({
      animate: animatePaymentReward,
      force: options.force,
      onAnimatedRewardsClaimed: consumePaymentRewardAnimation,
      silent: true,
      userKey: refreshUserKey,
    }).catch(() => {
      // 奖励箱是后台同步任务，失败时保留现有钱包显示，不做打扰式提示。
      return null
    })

    if (!refreshUserKey || refreshUserKey !== currentUserKey) return

    const hasClaimedRewards = Boolean(snapshot?.rewards.length)
    const vipIsDirty = shouldRefreshPlayerData({ consume: false, scope: 'vip' })
    const fallbackRefreshDue = vipRefreshUserKey === refreshUserKey
      && Date.now() - lastVipRefreshAt >= VIP_FALLBACK_REFRESH_INTERVAL_MS

    if (hasClaimedRewards) scheduleVipSettleRetry(refreshUserKey)
    if (hasClaimedRewards || vipIsDirty || fallbackRefreshDue) {
      await refreshVipSnapshot(refreshUserKey)
    }
  }

  function startPolling(userKey: string) {
    stopPolling()
    if (isPlayRoute()) return

    currentUserKey = userKey
    if (vipRefreshUserKey !== userKey) {
      vipRefreshUserKey = userKey
      // 登录时 player-vip 插件会做首次加载，避免奖励箱初始轮询重复请求。
      lastVipRefreshAt = Date.now()
    }
    const initialDelay = isStandalonePwaLaunch() ? PWA_COLD_START_REWARD_DELAY_MS : 0
    initialRefreshTimer = window.setTimeout(() => {
      initialRefreshTimer = null
      void refreshRewardBox({ force: true })
    }, initialDelay)

    pollTimer = window.setInterval(() => {
      if (document.hidden) return
      void refreshRewardBox()
    }, REWARD_BOX_POLL_INTERVAL_MS)
  }

  function refreshWhenVisible() {
    if (isPlayRoute()) return
    if (document.hidden) return
    void refreshRewardBox()
  }

  watch(() => authUserKey.value, userKey => {
    if (!userKey) {
      stopPolling({ resetVipState: true })
      clearRewardBoxSnapshot()
      return
    }

    startPolling(userKey)
  }, { immediate: true })

  watch(() => route.path, (path) => {
    if (path.startsWith('/play/')) {
      stopPolling()
      return
    }

    if (authUserKey.value) startPolling(authUserKey.value)
  })

  window.addEventListener('visibilitychange', refreshWhenVisible)
  window.addEventListener('focus', refreshWhenVisible)
})
