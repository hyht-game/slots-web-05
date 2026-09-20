import { isChooseOneFromThreeActivityOpen } from '~/api/useActivityInfo'

export default defineNuxtPlugin(() => {
  const { authReady, authUserKey } = useAuth()
  const { activityInfo, refreshActivityInfo } = useActivityInfo()
  const { playWalletRewardFlights } = useWalletRewardFly()
  const route = useRoute()
  const router = useRouter()
  let refreshBatchId = 0
  let refreshTimers: number[] = []

  function isPlayRoute() {
    return route.path.startsWith('/play/')
  }

  function clearRefreshTimers() {
    refreshTimers.forEach(timer => window.clearTimeout(timer))
    refreshTimers = []
  }

  async function refreshActivityAfterPaymentReturn(batchId: number) {
    if (batchId !== refreshBatchId || isPlayRoute() || document.hidden || !authUserKey.value) return

    const payload = getActivityPaymentReturnSync()
    if (!payload) {
      clearRefreshTimers()
      return
    }

    const nextPayload = bumpActivityPaymentReturnSyncRefreshCount()
    const nextActivityInfo = await refreshActivityInfo({ force: true, replace: true }).catch(() => activityInfo.value)
    if (batchId !== refreshBatchId) return

    if (payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_CHOOSE_ONE_FROM_THREE) {
      const stillOpen = payload.activityId
        ? isChooseOneFromThreeActivityOpen(nextActivityInfo, payload.activityId)
        : nextActivityInfo?.chooseOneFromThree.some(activity => activity.open) === true

      if (!stillOpen) {
        clearActivityPaymentReturnSync()
        clearRefreshTimers()

        if (route.path === '/promotions/new-player-gift') {
          void router.replace('/')
        }
      }
    }

    if (payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_RECHARGE_REBATE) {
      const rechargeRebate = payload.activityId
        ? nextActivityInfo?.rechargeRebate.find(activity => activity.activityId === payload.activityId)
        : nextActivityInfo?.rechargeRebate.find(activity => activity.open)

      if (rechargeRebate?.activated) {
        void playWalletRewardFlights(['SC'], { showOriginBase: false }).catch(() => undefined)
        clearActivityPaymentReturnSync()
        clearRefreshTimers()
      }
    }

    if (payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_PIGGY) {
      const piggy = payload.activityId
        ? nextActivityInfo?.piggy.find(activity => activity.activityId === payload.activityId)
        : nextActivityInfo?.piggy.find(activity => activity.id === payload.sourceOrderId || activity.open)

      if (piggy && !piggy.canBuy) {
        clearActivityPaymentReturnSync()
        clearRefreshTimers()
      }
    }

    if (
      payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_PREMIUM
      || payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_ULTIMATE
    ) {
      const dailyFortune = payload.activityId
        ? nextActivityInfo?.dailyFortune.find(activity => activity.activityId === payload.activityId)
        : nextActivityInfo?.dailyFortune.find(activity => activity.open)
      const unlocked = payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_PREMIUM
        ? dailyFortune?.premiumOpened
        : dailyFortune?.ultimateOpened

      if (unlocked) {
        void playWalletRewardFlights(['SC'], { showOriginBase: false }).catch(() => undefined)
        clearActivityPaymentReturnSync()
        clearRefreshTimers()
      }
    }

    if (payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_BONUS_LADDER) {
      const bonusLadder = payload.activityId
        ? nextActivityInfo?.bonusLadder.find(activity => activity.activityId === payload.activityId)
        : nextActivityInfo?.bonusLadder.find(activity => activity.open)
      const paidNode = bonusLadder?.nodes.find(node => node.id === payload.sourceOrderId)

      if (paidNode?.paid) {
        clearActivityPaymentReturnSync()
        clearRefreshTimers()
      }
    }

    if (payload.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_CARNIVAL) {
      const carnival = payload.activityId
        ? nextActivityInfo?.carnival.find(activity => activity.activityId === payload.activityId)
        : nextActivityInfo?.carnival.find(activity => activity.open)
      const paidNode = carnival?.nodes.find(node => node.processId === payload.sourceOrderId)

      if (paidNode?.paid) {
        clearActivityPaymentReturnSync()
        clearRefreshTimers()
      }
    }

    if (!nextPayload) {
      clearRefreshTimers()
    }
  }

  function scheduleActivityPaymentReturnRefresh() {
    if (!authReady.value || !authUserKey.value || isPlayRoute() || document.hidden) return
    if (!getActivityPaymentReturnSync()) return

    const batchId = ++refreshBatchId
    clearRefreshTimers()

    // 支付页关闭时后端可能还在写入活动购买结果，短时间补刷能让活动卡片尽快隐藏。
    const delays = [0, 2_000, 5_000, 10_000, 18_000, 30_000, 50_000, 75_000, 110_000, 155_000, 215_000, 285_000]
    refreshTimers = delays.map(delay => window.setTimeout(() => {
      void refreshActivityAfterPaymentReturn(batchId)
    }, delay))
  }

  function handleVisibilityChange() {
    if (document.visibilityState !== 'visible') return
    scheduleActivityPaymentReturnRefresh()
  }

  watch([authReady, authUserKey], ([ready, userKey]) => {
    if (!ready || !userKey) return
    scheduleActivityPaymentReturnRefresh()
  }, { immediate: true })

  watch(() => route.path, (path, previousPath) => {
    if (path.startsWith('/play/')) {
      refreshBatchId += 1
      clearRefreshTimers()
      return
    }

    if (path !== previousPath) scheduleActivityPaymentReturnRefresh()
  })

  window.addEventListener('pageshow', scheduleActivityPaymentReturnRefresh)
  window.addEventListener('focus', scheduleActivityPaymentReturnRefresh)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})
