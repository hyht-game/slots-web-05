// Old bookmarks and inbound auth links now open the shared dialog on the lobby.
export default defineNuxtRouteMiddleware((to) => {
  if (to.path !== '/auth/login' && to.path !== '/auth/register') return
  return navigateTo({
    path: '/',
    query: { ...to.query, auth: to.path.endsWith('/login') ? 'login' : 'register' },
  }, { replace: true })
})
