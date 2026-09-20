import { PAYMENT_RETURN_CLAIMABLE_POPUP_MIN_DELAY_MS, dispatchPaymentReturnPlayerDataRefresh } from '~/utils/paymentReturnEvents'

export default defineNuxtPlugin(() => {
  const route = useRoute()
  const { authReady, authUserKey } = useAuth()
  const { refreshShopInfo, shopInfo } = useShopInfo()
  const { markPlayerDataMayChangeIfRepeatPending } = usePlayerDataRefreshGate()
  let refreshId = 0
  let paymentReturnRefreshId = 0
  let paymentReturnTimers: number[] = []

  function isPlayRoute() {
    return route.path.startsWith('/play/')
  }

  function clearPaymentReturnTimers() {
    paymentReturnTimers.forEach(timer => window.clearTimeout(timer))
    paymentReturnTimers = []
  }

  function refreshShopInfoSilently(requestUserKey: string) {
    if (isPlayRoute()) return Promise.resolve()
    const requestId = ++refreshId

    return refreshShopInfo().catch(() => {
      // Shop 信息是首页和充值页共享数据；失败状态由 useShopInfo 暴露给页面展示。
      if (requestId !== refreshId) return
    }).then(() => {
      if (requestUserKey !== authUserKey.value) return
      // 首充优惠一旦确认已领取，就不再继续为了支付返回重复刷新。
      if (shopInfo.value?.extraRewardClaimed) clearPaymentReturnTimers()
    })
  }

  function schedulePaymentReturnShopRefresh() {
    const userKey = authUserKey.value
    if (!userKey || isPlayRoute()) return

    const syncId = ++paymentReturnRefreshId
    clearPaymentReturnTimers()

    // 支付成功回到站内时，后端的 extra_reward_claimed 可能比页面 focus 晚一点写入。
    // 这里做几次短间隔补刷，让首充优惠视觉能尽快从 featured 切回普通卡片。
    const delays = [0, 1_500, 4_000, 9_000, 18_000]
    paymentReturnTimers = delays.map((delay, index) => window.setTimeout(() => {
      if (syncId !== paymentReturnRefreshId) return
      if (isPlayRoute() || document.hidden || userKey !== authUserKey.value) return

      dispatchPaymentReturnPlayerDataRefresh({
        attempt: index + 1,
        claimablePopupDelayMs: Math.max(0, PAYMENT_RETURN_CLAIMABLE_POPUP_MIN_DELAY_MS - delay),
        reason: 'payment-return',
        source: 'payment',
        userKey,
      })
      void refreshShopInfoSilently(userKey)
    }, delay))
  }

  function refreshShopInfoAfterPaymentReturn() {
    if (!authReady.value || !authUserKey.value || isPlayRoute() || document.hidden) return
    if (!markPlayerDataMayChangeIfRepeatPending()) return

    schedulePaymentReturnShopRefresh()
  }

  watch([authReady, authUserKey], ([ready, userKey]) => {
    if (!ready) return
    if (isPlayRoute()) return

    if (shopInfo.value?.userKey === userKey) {
      return
    }

    void refreshShopInfoSilently(userKey || '')
  }, { immediate: true })

  watch(() => route.path, (path, previousPath) => {
    if (path.startsWith('/play/')) {
      paymentReturnRefreshId += 1
      clearPaymentReturnTimers()
      return
    }

    if (path === previousPath || !authReady.value || !authUserKey.value) return
    if (shopInfo.value?.userKey !== authUserKey.value) {
      void refreshShopInfoSilently(authUserKey.value)
    }
    refreshShopInfoAfterPaymentReturn()
  })

  window.addEventListener('pageshow', refreshShopInfoAfterPaymentReturn)
  window.addEventListener('focus', refreshShopInfoAfterPaymentReturn)
  document.addEventListener('visibilitychange', refreshShopInfoAfterPaymentReturn)
})
