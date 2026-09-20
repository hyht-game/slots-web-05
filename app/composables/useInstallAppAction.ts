export function useInstallAppAction() {
  const { toast } = useToast()
  const { promptInstall, isInstalled, refreshInstalledState } = usePwaInstall()
  const { openInstallGuide } = useInstallGuide()
  const {
    canRedirectToExternalBrowser,
    isInAppBrowser,
    redirectToExternalBrowser,
    rememberExternalBrowserTargetUrl,
  } = useExternalBrowser()

  function getIosInstallGuideMode() {
    if (!import.meta.client) return null

    const userAgent = window.navigator.userAgent
    const isIos = /iPhone|iPod/i.test(userAgent) || (/iPad/i.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
    if (!isIos) return null

    const isIosSafari = /Safari/i.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent)
    if (isIosSafari) return 'ios-safari' as const

    return 'ios-chrome' as const
  }

  function getDesktopInstallGuideMode() {
    if (!import.meta.client) return null

    const userAgent = window.navigator.userAgent
    const isMac = /Macintosh|Mac OS X/i.test(userAgent)
    const isFirefox = /Firefox/i.test(userAgent) && !/Seamonkey/i.test(userAgent)

    if (isMac && isFirefox) return 'mac-firefox' as const
    return null
  }

  function getInstallGuideMode() {
    return getIosInstallGuideMode() ?? getDesktopInstallGuideMode() ?? 'default' as const
  }

  function scrollPageToTopForInstallGuide() {
    if (!import.meta.client) return

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }

  function isStandalonePwa() {
    if (!import.meta.client) return false

    return window.matchMedia('(display-mode: standalone)').matches
      || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  }

  async function installApp() {
    if (isInAppBrowser()) {
      const externalTargetUrl = rememberExternalBrowserTargetUrl()
      const openExternalBrowserFallback = () => openInstallGuide('external-browser-default')
      scrollPageToTopForInstallGuide()
      if (canRedirectToExternalBrowser(externalTargetUrl)) {
        if (redirectToExternalBrowser(externalTargetUrl)) return
      }

      openExternalBrowserFallback()
      return
    }

    const iosGuideMode = getIosInstallGuideMode()
    if (iosGuideMode) {
      if (isStandalonePwa()) {
        toast('App is already installed.', 'info')
        return
      }

      scrollPageToTopForInstallGuide()
      openInstallGuide(iosGuideMode)
      return
    }

    if (await refreshInstalledState()) {
      toast('App is already installed.', 'info')
      return
    }

    const desktopGuideMode = getDesktopInstallGuideMode()
    if (desktopGuideMode) {
      openInstallGuide(desktopGuideMode)
      return
    }

    const result = await promptInstall()

    if (result === 'installed') {
      toast('Install prompt opened.', 'success')
      return
    }

    if (result === 'dismissed') {
      toast('Install was dismissed.', 'info')
      return
    }

    if (result === 'already-installed' || isInstalled.value) {
      toast('App is already installed.', 'info')
      return
    }

    openInstallGuide('default')
  }

  return { getInstallGuideMode, installApp }
}
