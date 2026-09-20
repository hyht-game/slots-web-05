export type ExternalBrowserOS = 'Android' | 'iOS' | 'Unknown'
export type InAppBrowserApp = 'Facebook' | 'Instagram' | 'Other'
export type ExternalBrowserCapability = 'unknown' | 'supported' | 'unsupported'
type ExternalBrowserWindow = Window & {
  __hyhtInitialPageUrl?: string
}
type ActiveRedirectAttempt = {
  addUnsupportedCallback: (callback?: () => void) => void
  cancel: () => void
}

const IN_APP_BROWSER_PATTERN = /micromessenger|qq|dingtalk|alipay|weibo|douyin|toutiao|fban|fbav|fbrv|fb_iab|fbios|lark|feishu|instagram|telegram|snapchat|tiktok|twitter|messenger|discord/i
const EXTERNAL_BROWSER_TARGET_URL_STATE_KEY = 'spinbison-external-browser-target-url'
const EXTERNAL_BROWSER_CAPABILITY_SESSION_KEY = 'spinbison-external-browser-capability-v3'
const REDIRECT_HANDOFF_TIMEOUT_MS = 2500
let runtimeExternalBrowserCapability: ExternalBrowserCapability = 'unknown'
let activeRedirectAttempt: ActiveRedirectAttempt | null = null

function isStandalonePwaContext() {
  if (!import.meta.client) return false

  return window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
}

function getExternalBrowserOS(): ExternalBrowserOS {
  if (!import.meta.client) return 'Unknown'

  const windowWithLegacyFlags = window as Window & { MSStream?: unknown; opera?: unknown }
  const userAgent = navigator.userAgent || navigator.vendor || String(windowWithLegacyFlags.opera || '')

  if (/android/i.test(userAgent)) return 'Android'
  if (/iPad|iPhone|iPod/.test(userAgent) && !windowWithLegacyFlags.MSStream) return 'iOS'
  return 'Unknown'
}

function isInAppBrowser() {
  if (!import.meta.client) return false
  if (isStandalonePwaContext()) return false

  return IN_APP_BROWSER_PATTERN.test(navigator.userAgent.toLowerCase()) || window.self !== window.top
}

export function detectInAppBrowserApp(userAgent: string): InAppBrowserApp {
  if (/instagram/i.test(userAgent)) return 'Instagram'
  if (/fban|fbav|fbrv|fb_iab|fbios/i.test(userAgent)) return 'Facebook'
  return 'Other'
}

function getInAppBrowserApp(): InAppBrowserApp {
  if (!import.meta.client) return 'Other'
  return detectInAppBrowserApp(navigator.userAgent)
}

export function canUseSystemExternalBrowserPrompt(os: ExternalBrowserOS, app: InAppBrowserApp) {
  if (os === 'Android') return app === 'Facebook' || app === 'Instagram'
  if (os === 'iOS') return app === 'Facebook'
  return false
}

function readExternalBrowserCapability(): ExternalBrowserCapability {
  try {
    const storedCapability = sessionStorage.getItem(EXTERNAL_BROWSER_CAPABILITY_SESSION_KEY)
    if (storedCapability === 'supported' || storedCapability === 'unsupported') return storedCapability
  }
  catch {
    // Fall back to memory when storage is unavailable in an in-app browser.
  }

  return runtimeExternalBrowserCapability
}

function writeExternalBrowserCapability(capability: Exclude<ExternalBrowserCapability, 'unknown'>) {
  runtimeExternalBrowserCapability = capability
  try {
    sessionStorage.setItem(EXTERNAL_BROWSER_CAPABILITY_SESSION_KEY, capability)
  }
  catch {
    // The in-memory value still keeps the current page session consistent.
  }
}

function getSystemExternalBrowserCapability(): ExternalBrowserCapability {
  if (!import.meta.client || !isInAppBrowser()) return 'unsupported'
  if (!canUseSystemExternalBrowserPrompt(getExternalBrowserOS(), getInAppBrowserApp())) return 'unsupported'

  return readExternalBrowserCapability()
}

function getInitialPageUrl() {
  if (!import.meta.client) return ''

  return (window as ExternalBrowserWindow).__hyhtInitialPageUrl || window.location.href
}

function buildExternalTargetUrl(url?: string) {
  if (!import.meta.client) return url || ''

  const targetUrl = url || getInitialPageUrl() || window.location.href
  return new URL(targetUrl, window.location.href).href
}

function buildExternalHomepageUrl() {
  if (!import.meta.client) return '/'

  const initialUrl = new URL(getInitialPageUrl() || window.location.href, window.location.href)
  const homepageUrl = new URL('/', initialUrl.origin)
  homepageUrl.search = initialUrl.search
  homepageUrl.hash = initialUrl.hash
  return homepageUrl.href
}

function useExternalBrowserTargetUrlState() {
  return useState<string>(EXTERNAL_BROWSER_TARGET_URL_STATE_KEY, () => '')
}

function rememberExternalBrowserTargetUrl(url?: string) {
  const targetUrl = buildExternalTargetUrl(url)
  useExternalBrowserTargetUrlState().value = targetUrl
  return targetUrl
}

function getRememberedExternalBrowserTargetUrl() {
  return useExternalBrowserTargetUrlState().value || buildExternalTargetUrl()
}

function buildAndroidIntentUrl(url: string) {
  const targetUrl = new URL(buildExternalTargetUrl(url))
  const scheme = targetUrl.protocol === 'http:' ? 'http' : 'https'
  const intentTarget = `${targetUrl.host}${targetUrl.pathname}${targetUrl.search}${targetUrl.hash ? `%23${targetUrl.hash.slice(1)}` : ''}`
  const fallbackUrl = encodeURIComponent(targetUrl.href)

  return `intent://${intentTarget}#Intent;scheme=${scheme};action=android.intent.action.VIEW;package=com.android.chrome;S.browser_fallback_url=${fallbackUrl};end`
}

function buildExternalBrowserUrl(url?: string) {
  const os = getExternalBrowserOS()
  const targetUrl = buildExternalTargetUrl(url)

  if (os === 'iOS') {
    return `x-safari-${targetUrl}`
  }

  if (os === 'Android') {
    return buildAndroidIntentUrl(targetUrl)
  }

  return ''
}

function startRedirectHandoffMonitor(onUnsupported?: () => void) {
  if (activeRedirectAttempt) {
    activeRedirectAttempt.addUnsupportedCallback(onUnsupported)
    return activeRedirectAttempt
  }

  const unsupportedCallbacks = new Set<() => void>()
  if (onUnsupported) unsupportedCallbacks.add(onUnsupported)
  let settled = false
  let timeoutId = 0
  let focusProbeTimers: number[] = []

  const cleanup = () => {
    window.removeEventListener('blur', markSupported)
    window.removeEventListener('focus', markSupported)
    window.removeEventListener('pagehide', markSupported)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.clearTimeout(timeoutId)
    focusProbeTimers.forEach(timer => window.clearTimeout(timer))
    focusProbeTimers = []
    activeRedirectAttempt = null
  }
  const settle = (capability: Exclude<ExternalBrowserCapability, 'unknown'>, notifyUnsupported = true) => {
    if (settled) return
    settled = true
    cleanup()
    writeExternalBrowserCapability(capability)
    if (capability === 'unsupported' && notifyUnsupported) {
      unsupportedCallbacks.forEach(callback => callback())
    }
  }
  function markSupported() {
    settle('supported')
  }
  function handleVisibilityChange() {
    if (document.visibilityState === 'hidden') markSupported()
  }

  window.addEventListener('blur', markSupported, { once: true })
  window.addEventListener('focus', markSupported, { once: true })
  window.addEventListener('pagehide', markSupported, { once: true })
  document.addEventListener('visibilitychange', handleVisibilityChange)
  focusProbeTimers = [80, 240, 600, 1000].map(delay => window.setTimeout(() => {
    if (!document.hasFocus()) markSupported()
  }, delay))
  timeoutId = window.setTimeout(() => {
    if (document.visibilityState === 'hidden' || !document.hasFocus()) {
      markSupported()
      return
    }
    settle('unsupported')
  }, REDIRECT_HANDOFF_TIMEOUT_MS)

  activeRedirectAttempt = {
    addUnsupportedCallback(callback) {
      if (callback) unsupportedCallbacks.add(callback)
    },
    cancel() {
      settle('unsupported', false)
    },
  }
  return activeRedirectAttempt
}

function redirectToExternalBrowser(url?: string, onUnsupported?: () => void) {
  if (!import.meta.client || getSystemExternalBrowserCapability() === 'unsupported') return false

  const externalUrl = buildExternalBrowserUrl(url)
  if (!externalUrl) return false

  if (activeRedirectAttempt) {
    activeRedirectAttempt.addUnsupportedCallback(onUnsupported)
    return true
  }

  const redirectAttempt = startRedirectHandoffMonitor(onUnsupported)
  try {
    window.location.href = externalUrl
  }
  catch {
    redirectAttempt.cancel()
    return false
  }
  return true
}

function canRedirectToExternalBrowser(url?: string) {
  if (!import.meta.client || getSystemExternalBrowserCapability() === 'unsupported') return false
  return Boolean(buildExternalBrowserUrl(url))
}

export function useExternalBrowser() {
  return {
    buildExternalHomepageUrl,
    buildExternalBrowserUrl,
    buildExternalTargetUrl,
    canRedirectToExternalBrowser,
    getInAppBrowserApp,
    getRememberedExternalBrowserTargetUrl,
    getExternalBrowserOS,
    getSystemExternalBrowserCapability,
    isInAppBrowser,
    rememberExternalBrowserTargetUrl,
    redirectToExternalBrowser,
  }
}
