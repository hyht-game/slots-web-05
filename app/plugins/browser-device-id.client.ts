import { getBrowserDeviceId } from '~/lib/browser-device-id'

export default defineNuxtPlugin((nuxtApp) => {
  const prepareDeviceId = () => {
    if (!document.hidden) void getBrowserDeviceId().catch(() => undefined)
  }

  nuxtApp.hook('app:mounted', prepareDeviceId)
  window.addEventListener('online', prepareDeviceId)
  document.addEventListener('visibilitychange', prepareDeviceId)

  import.meta.hot?.dispose(() => {
    window.removeEventListener('online', prepareDeviceId)
    document.removeEventListener('visibilitychange', prepareDeviceId)
  })
})
