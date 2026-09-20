const REDIRECT_SESSION_KEY = 'spinbison-external-browser-redirect-attempted-v7'

function readSessionValue(key: string) {
  try {
    return sessionStorage.getItem(key) || ''
  }
  catch {
    return ''
  }
}

function writeSessionValue(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value)
  }
  catch {
    // Storage may be blocked in some in-app browsers; startup must still continue.
  }
}

export default defineNuxtPlugin(() => {
  const {
    buildExternalHomepageUrl,
    canRedirectToExternalBrowser,
    isInAppBrowser,
    redirectToExternalBrowser,
    rememberExternalBrowserTargetUrl,
  } = useExternalBrowser()
  const externalHomepageUrl = rememberExternalBrowserTargetUrl(buildExternalHomepageUrl())

  window.setTimeout(() => {
    if (!isInAppBrowser()) return
    if (!canRedirectToExternalBrowser(externalHomepageUrl)) return
    if (readSessionValue(REDIRECT_SESSION_KEY)) return

    writeSessionValue(REDIRECT_SESSION_KEY, '1')
    redirectToExternalBrowser(externalHomepageUrl)
  }, 0)
})
