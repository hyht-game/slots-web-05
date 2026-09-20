import { MAIL_ENABLED } from '~/constants/mail'

export default defineNuxtPlugin(() => {
  if (!MAIL_ENABLED) return
  const route = useRoute()
  const { authReady, authUserKey } = useAuth()
  const { refreshSummary, resetState } = usePlayerMail()
  let timer: ReturnType<typeof setInterval> | undefined

  function stop() {
    if (timer !== undefined) clearInterval(timer)
    timer = undefined
  }

  function refresh() {
    if (!authReady.value || !authUserKey.value || document.hidden || route.path.startsWith('/play/')) return
    void refreshSummary({ silent: true }).catch(() => undefined)
  }

  function resume() {
    stop()
    if (!authReady.value || !authUserKey.value || document.hidden || route.path.startsWith('/play/')) return
    refresh()
    timer = setInterval(refresh, 60_000)
  }

  watch([authReady, authUserKey], ([ready, userKey], previous) => {
    if (userKey !== previous?.[1]) resetState(userKey || '')
    if (!ready) { stop(); return }
    resume()
  }, { immediate: true, flush: 'sync' })
  watch(() => route.path.startsWith('/play/'), resume)
  document.addEventListener('visibilitychange', resume)
  if (import.meta.hot) {
    import.meta.hot.dispose(() => {
      stop()
      document.removeEventListener('visibilitychange', resume)
    })
  }
})
