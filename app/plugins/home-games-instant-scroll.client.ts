export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  let isPopstateNavigation = false
  let shouldResetPageScroll = false
  let releaseTimer: number | null = null
  let restoreScrollBehavior: (() => void) | null = null

  function enableInstantPageScroll() {
    if (releaseTimer !== null) {
      window.clearTimeout(releaseTimer)
      releaseTimer = null
    }
    if (restoreScrollBehavior) return

    const html = document.documentElement
    const body = document.body
    const htmlValue = html.style.getPropertyValue('scroll-behavior')
    const htmlPriority = html.style.getPropertyPriority('scroll-behavior')
    const bodyValue = body.style.getPropertyValue('scroll-behavior')
    const bodyPriority = body.style.getPropertyPriority('scroll-behavior')

    html.style.setProperty('scroll-behavior', 'auto', 'important')
    body.style.setProperty('scroll-behavior', 'auto', 'important')

    restoreScrollBehavior = () => {
      if (htmlValue) html.style.setProperty('scroll-behavior', htmlValue, htmlPriority)
      else html.style.removeProperty('scroll-behavior')
      if (bodyValue) body.style.setProperty('scroll-behavior', bodyValue, bodyPriority)
      else body.style.removeProperty('scroll-behavior')
      restoreScrollBehavior = null
    }
  }

  function scheduleScrollBehaviorRestore() {
    if (!restoreScrollBehavior) return
    if (releaseTimer !== null) window.clearTimeout(releaseTimer)
    releaseTimer = window.setTimeout(() => {
      releaseTimer = null
      restoreScrollBehavior?.()
    }, 180)
  }

  function resetPageScroll() {
    window.scrollTo({ behavior: 'auto', left: 0, top: 0 })
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }

  function handlePopstate() {
    isPopstateNavigation = true
  }

  router.beforeEach((to, from) => {
    shouldResetPageScroll = to.path !== from.path && !to.hash && !isPopstateNavigation
    if (shouldResetPageScroll) enableInstantPageScroll()
  })

  router.afterEach((_to, _from, failure) => {
    if (!failure && shouldResetPageScroll) resetPageScroll()
    shouldResetPageScroll = false
    isPopstateNavigation = false
    scheduleScrollBehaviorRestore()
  })

  window.addEventListener('popstate', handlePopstate)
  nuxtApp.vueApp.onUnmount(() => {
    window.removeEventListener('popstate', handlePopstate)
    if (releaseTimer !== null) window.clearTimeout(releaseTimer)
    restoreScrollBehavior?.()
  })
})
