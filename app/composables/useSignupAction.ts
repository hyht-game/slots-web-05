const AUTH_EXTERNAL_GUIDE_ATTEMPTED_SESSION_KEY = 'spinbison-auth-external-guide-attempted-v1'
const AUTH_EXTERNAL_GUIDE_ATTEMPTED_STATE_KEY = 'spinbison-auth-external-guide-attempted-fallback-v1'
const AUTH_CLICK_DEBOUNCE_MS = 500
let authClickLockedUntil = 0

function hasAttemptedAuthExternalGuide(fallbackAttempted: boolean) {
  try {
    return sessionStorage.getItem(AUTH_EXTERNAL_GUIDE_ATTEMPTED_SESSION_KEY) === '1'
      || fallbackAttempted
  }
  catch {
    return fallbackAttempted
  }
}

function markAuthExternalGuideAttempted(fallbackAttempted: Ref<boolean>) {
  fallbackAttempted.value = true
  try {
    sessionStorage.setItem(AUTH_EXTERNAL_GUIDE_ATTEMPTED_SESSION_KEY, '1')
  }
  catch {
    // Keep the Nuxt state so the current page session still follows the flow.
  }
}

export function useSignupAction() {
  const fallbackAttempted = useState<boolean>(AUTH_EXTERNAL_GUIDE_ATTEMPTED_STATE_KEY, () => false)
  const { openInstallGuide } = useInstallGuide()
  const {
    buildExternalHomepageUrl,
    canRedirectToExternalBrowser,
    isInAppBrowser,
    redirectToExternalBrowser,
    rememberExternalBrowserTargetUrl,
  } = useExternalBrowser()

  function requestAuth(openAuthModal: () => void) {
    if (!import.meta.client || !isInAppBrowser()) {
      openAuthModal()
      return true
    }

    const now = Date.now()
    if (now < authClickLockedUntil) return false
    authClickLockedUntil = now + AUTH_CLICK_DEBOUNCE_MS

    if (hasAttemptedAuthExternalGuide(fallbackAttempted.value)) {
      openAuthModal()
      return true
    }

    // The auth flow is intentionally click-based: the first click is reserved
    // for the external-browser guidance, and every later click opens auth.
    markAuthExternalGuideAttempted(fallbackAttempted)

    const homepageUrl = rememberExternalBrowserTargetUrl(buildExternalHomepageUrl())
    if (canRedirectToExternalBrowser(homepageUrl)) {
      if (redirectToExternalBrowser(homepageUrl)) return false
    }

    openInstallGuide('external-browser-default')
    return false
  }

  return { requestAuth }
}
