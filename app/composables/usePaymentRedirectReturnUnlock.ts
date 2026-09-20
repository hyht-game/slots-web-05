import type { Ref } from 'vue'

type PaymentRedirectReturnUnlockOptions = {
  maxLockMs?: number
  onUnlock?: () => void
}

export function usePaymentRedirectReturnUnlock(
  isRedirecting: Ref<boolean>,
  options: PaymentRedirectReturnUnlockOptions = {},
) {
  let unlockTimer: number | null = null
  const maxLockMs = options.maxLockMs ?? 3000

  function clearUnlockTimer() {
    if (!unlockTimer) return
    window.clearTimeout(unlockTimer)
    unlockTimer = null
  }

  function scheduleUnlockTimer() {
    if (!import.meta.client || !isRedirecting.value || maxLockMs <= 0) return
    clearUnlockTimer()
    unlockTimer = window.setTimeout(unlockPaymentRedirect, maxLockMs)
  }

  function unlockPaymentRedirect() {
    if (!isRedirecting.value) return
    isRedirecting.value = false
    clearUnlockTimer()
    options.onUnlock?.()
  }

  function handlePageShow() {
    unlockPaymentRedirect()
  }

  function handleVisibilityChange() {
    if (document.visibilityState !== 'visible') return
    unlockPaymentRedirect()
  }

  function handleWindowFocus() {
    unlockPaymentRedirect()
  }

  onMounted(() => {
    if (!import.meta.client) return
    window.addEventListener('pageshow', handlePageShow)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleWindowFocus)
    scheduleUnlockTimer()
  })

  onBeforeUnmount(() => {
    if (!import.meta.client) return
    clearUnlockTimer()
    window.removeEventListener('pageshow', handlePageShow)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('focus', handleWindowFocus)
  })

  watch(isRedirecting, redirecting => {
    if (redirecting) {
      scheduleUnlockTimer()
      return
    }

    clearUnlockTimer()
  })

  return {
    unlockPaymentRedirect,
  }
}
