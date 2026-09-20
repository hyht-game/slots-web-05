const PROTECTED_ROUTE_ROOTS = ['/profile', '/purchase-history', '/redeem', '/vip'] as const

function isProtectedRoute(path: string) {
  return PROTECTED_ROUTE_ROOTS.some(root => path === root || path.startsWith(`${root}/`))
}

export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  const { authReady, authUserKey } = useAuth()
  const { openAuthModal } = useAuthModal()
  const clientMounted = ref(!nuxtApp.isHydrating)

  if (nuxtApp.isHydrating) {
    nuxtApp.hook('app:mounted', () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          clientMounted.value = true
        })
      })
    })
  }

  addRouteMiddleware('protected-route-auth', (to) => {
    if (!clientMounted.value || !isProtectedRoute(to.path) || !authReady.value || authUserKey.value) return
    openAuthModal('register', to.fullPath)
    return abortNavigation()
  }, { global: true })

  watch(
    [clientMounted, authReady, authUserKey, () => router.currentRoute.value.fullPath],
    ([mounted, ready, userKey, fullPath]) => {
      if (!mounted || !ready || userKey || !isProtectedRoute(router.currentRoute.value.path)) return
      void navigateTo({ path: '/', query: { auth: 'register', from: fullPath } }, { replace: true })
    },
    { immediate: true },
  )
})
