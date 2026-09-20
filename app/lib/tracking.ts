import { stripEventSourceUrlParams } from '~/utils/eventSourceUrl'

type ApiRecord = Record<string, unknown>

interface LandingTrackingContext {
  eventSourceUrl: string
  fbclid: string
  platform: string
  promotionLinkId: string
  trackingCode: string
  utmCampaign: string
  utmContent: string
  utmMedium: string
  utmSource: string
  utmTerm: string
}

interface AdTrackingContext {
  params?: ApiRecord
  platform: string
  trackingCode: string
}

type FbqFunction = (...args: unknown[]) => void
type TrackingWindow = Window & {
  _fbq?: FbqFunction
  fbq?: FbqFunction & {
    callMethod?: (...args: unknown[]) => void
    loaded?: boolean
    push?: (...args: unknown[]) => void
    queue?: unknown[]
    version?: string
  }
}

const LANDING_TRACKING_STORAGE_KEY = 'spinbison:landing-tracking-context'
const AD_TRACKING_STORAGE_KEY = 'spinbison:ad-tracking-context'
const FACEBOOK_PIXEL_SRC = 'https://connect.facebook.net/en_US/fbevents.js'
const TRACKING_URL_KEYS = ['tp', 'tid', 'plid', 'fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']

const initializedFacebookPixels = new Set<string>()
let facebookPixelLoadPromise: Promise<FbqFunction> | null = null
let facebookPixelPageViewInitialized = false

function getRecord(value: unknown): ApiRecord | null {
  return typeof value === 'object' && value && !Array.isArray(value) ? value as ApiRecord : null
}

function getString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function readJson<T>(key: string): T | null {
  if (!import.meta.client) return null

  try {
    const rawValue = window.localStorage.getItem(key)
    return rawValue ? JSON.parse(rawValue) as T : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  if (!import.meta.client) return

  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Tracking 不能影响主业务流程。
  }
}

function removeStorageItem(key: string) {
  if (!import.meta.client) return

  try {
    window.localStorage.removeItem(key)
  } catch {
    // Tracking 不能影响主业务流程。
  }
}

function readCookie(name: string) {
  if (!import.meta.client) return ''

  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = document.cookie.match(new RegExp(`(?:^|; )${escapedName}=([^;]*)`))
  return match?.[1] ? decodeURIComponent(match[1]) : ''
}

function writeCookie(name: string, value: string, maxAgeSeconds = 90 * 24 * 60 * 60) {
  if (!import.meta.client) return

  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`
}

function ensureFacebookClickCookie(fbclid: string) {
  if (!fbclid || readCookie('_fbc')) return
  writeCookie('_fbc', `fb.1.${Date.now()}.${fbclid}`)
}

function createRandomCookieId() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const values = new Uint32Array(2)
    crypto.getRandomValues(values)
    return Array.from(values, value => value.toString()).join('')
  }

  return `${Math.floor(Math.random() * 1_000_000_000)}${Date.now()}`
}

function ensureFacebookBrowserCookie() {
  const existingFbp = readCookie('_fbp')
  if (existingFbp) return existingFbp

  const nextFbp = `fb.1.${Date.now()}.${createRandomCookieId()}`
  writeCookie('_fbp', nextFbp)
  return nextFbp
}

function normalizeAdTrackingContext(value: unknown): AdTrackingContext | null {
  const record = getRecord(value)
  if (!record) return null

  const platform = getString(record.tp) || getString(record.platform) || getString(record.tracking_platform) || getString(record.trackingPlatform)
  const trackingCode = getString(record.tid)
    || getString(record.tracking_code)
    || getString(record.trackingCode)
    || getString(record.pixel_id)
    || getString(record.pixelId)
  const params = getRecord(record.params) || undefined
  if (platform.toLowerCase() !== 'facebook' || !trackingCode) return null

  return { params, platform: platform.toLowerCase(), trackingCode }
}

function getFacebookTrackingCode(context: { platform?: string; trackingCode?: string } | null) {
  if (!context?.trackingCode) return ''
  return context.platform?.toLowerCase() === 'facebook' ? context.trackingCode : ''
}

function hasTrackingUrlParams(params: URLSearchParams) {
  return TRACKING_URL_KEYS.some(key => params.has(key))
}

function createLandingTrackingContextFromUrl(params: URLSearchParams): LandingTrackingContext {
  return {
    eventSourceUrl: window.location.href,
    fbclid: params.get('fbclid') || '',
    platform: params.get('tp') || '',
    promotionLinkId: params.get('plid') || '',
    trackingCode: params.get('tid') || '',
    utmCampaign: params.get('utm_campaign') || '',
    utmContent: params.get('utm_content') || '',
    utmMedium: params.get('utm_medium') || '',
    utmSource: params.get('utm_source') || '',
    utmTerm: params.get('utm_term') || '',
  }
}

function getCurrentUrlTrackingContext() {
  if (!import.meta.client) return null

  const params = new URLSearchParams(window.location.search)
  if (!hasTrackingUrlParams(params)) return null
  return createLandingTrackingContextFromUrl(params)
}

function getCurrentUrlFacebookTrackingContext() {
  const context = getCurrentUrlTrackingContext()
  return getFacebookTrackingCode(context) ? context : null
}

function getStoredLandingFacebookTrackingContext() {
  const context = readJson<LandingTrackingContext>(LANDING_TRACKING_STORAGE_KEY)
  return getFacebookTrackingCode(context) ? context : null
}

function getFacebookEventTrackingContext() {
  const currentContext = getCurrentUrlTrackingContext()
  if (currentContext) return getFacebookTrackingCode(currentContext) ? currentContext : null

  return getStoredLandingFacebookTrackingContext() || loadTrackingContext()
}

function hasTrackingFields(record: ApiRecord) {
  return [
    'tid',
    'tracking_code',
    'trackingCode',
    'pixel_id',
    'pixelId',
  ].some(key => record[key] !== undefined)
}

function findTrackingRecord(value: unknown): ApiRecord | null {
  const record = getRecord(value)
  if (!record) return null

  if (hasTrackingFields(record)) return record

  const trackingRecord = getRecord(record.tracking)
  if (trackingRecord) return trackingRecord

  for (const key of ['data', 'info', 'result', 'session', 'auth', 'token_info', 'tokenInfo']) {
    const nestedRecord = findTrackingRecord(record[key])
    if (nestedRecord) return nestedRecord
  }

  return null
}

function ensureFacebookPixel() {
  if (!import.meta.client) return Promise.reject(new Error('Facebook Pixel only works in the browser.'))

  const trackingWindow = window as TrackingWindow
  if (trackingWindow.fbq) return Promise.resolve(trackingWindow.fbq)
  if (facebookPixelLoadPromise) return facebookPixelLoadPromise

  facebookPixelLoadPromise = new Promise((resolve, reject) => {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args)
      else fbq.queue?.push(args)
    } as NonNullable<TrackingWindow['fbq']>

    trackingWindow.fbq = fbq
    trackingWindow._fbq = fbq
    fbq.push = fbq
    fbq.loaded = true
    fbq.version = '2.0'
    fbq.queue = []

    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${FACEBOOK_PIXEL_SRC}"]`)
    if (existingScript) {
      resolve(fbq)
      return
    }

    const script = document.createElement('script')
    script.async = true
    script.src = FACEBOOK_PIXEL_SRC
    script.onload = () => resolve(fbq)
    script.onerror = () => reject(new Error('Failed to load Facebook Pixel.'))
    document.head.appendChild(script)
    resolve(fbq)
  })

  return facebookPixelLoadPromise
}

function initAdSdk(context: AdTrackingContext) {
  if (context.platform !== 'facebook' || !context.trackingCode) return

  void ensureFacebookPixel()
    .then((fbq) => {
      if (initializedFacebookPixels.has(context.trackingCode)) return
      fbq('init', context.trackingCode)
      initializedFacebookPixels.add(context.trackingCode)
    })
    .catch(() => {})
}

function trackFacebookPageView(context: AdTrackingContext | LandingTrackingContext | null) {
  const trackingCode = getFacebookTrackingCode(context)
  if (!trackingCode || facebookPixelPageViewInitialized) return

  void ensureFacebookPixel()
    .then((fbq) => {
      if (!initializedFacebookPixels.has(trackingCode)) {
        fbq('init', trackingCode)
        initializedFacebookPixels.add(trackingCode)
      }

      fbq('trackSingle', trackingCode, 'PageView')
      facebookPixelPageViewInitialized = true
    })
    .catch(() => {})
}

export function captureTrackingFromUrl() {
  if (!import.meta.client) return null

  const context = getCurrentUrlTrackingContext()
  if (!context) {
    return readJson<LandingTrackingContext>(LANDING_TRACKING_STORAGE_KEY)
  }

  ensureFacebookClickCookie(context.fbclid)
  if (context.platform.toLowerCase() === 'facebook') {
    ensureFacebookBrowserCookie()
  }

  writeJson(LANDING_TRACKING_STORAGE_KEY, context)
  trackFacebookPageView(context)
  return context
}

export function buildRegisterAttribution() {
  if (!import.meta.client) return null

  const context = captureTrackingFromUrl()
  if (!context) return null

  if (context.platform.toLowerCase() === 'facebook') {
    ensureFacebookBrowserCookie()
  }

  const isFacebookTracking = context.platform.toLowerCase() === 'facebook'
  const fbc = readCookie('_fbc')
  const fbp = readCookie('_fbp')
  const adParams = isFacebookTracking ? {
    ...(fbc ? { fb_fbc: fbc } : {}),
    ...(fbp ? { fb_fbp: fbp } : {}),
  } : {}
  const attribution = {
    ...(context.promotionLinkId ? { promotion_link_id: context.promotionLinkId } : {}),
    ...(context.utmSource ? { utm_source: context.utmSource } : {}),
    ...(context.utmMedium ? { utm_medium: context.utmMedium } : {}),
    ...(context.utmCampaign ? { utm_campaign: context.utmCampaign } : {}),
    ...(context.utmContent ? { utm_content: context.utmContent } : {}),
    ...(context.utmTerm ? { utm_term: context.utmTerm } : {}),
    ...(isFacebookTracking && context.fbclid ? { click_id: `fbclid:${context.fbclid}` } : {}),
    ...(Object.keys(adParams).length ? { ad_params: adParams } : {}),
    event_source_url: stripEventSourceUrlParams(context.eventSourceUrl || window.location.href),
  }

  return Object.keys(attribution).length ? attribution : null
}

export function saveTrackingContext(value: unknown) {
  const context = normalizeAdTrackingContext(findTrackingRecord(value) || value)
  if (!context) {
    removeStorageItem(AD_TRACKING_STORAGE_KEY)
    return null
  }

  writeJson(AD_TRACKING_STORAGE_KEY, context)
  const trackingForEvent = getFacebookEventTrackingContext()
  if (trackingForEvent) {
    initAdSdk(trackingForEvent)
    trackFacebookPageView(trackingForEvent)
  }

  return context
}

export function loadTrackingContext() {
  return normalizeAdTrackingContext(readJson<unknown>(AD_TRACKING_STORAGE_KEY))
}

export function clearTrackingContext() {
  removeStorageItem(AD_TRACKING_STORAGE_KEY)
}

export function extractAuthTracking(data: unknown, authData?: unknown) {
  return findTrackingRecord(authData) || findTrackingRecord(data)
}

export function handleAuthTrackingSuccess(session: unknown, responseData: unknown) {
  if (!import.meta.client) return

  const sessionRecord = getRecord(session)
  const responseRecord = getRecord(responseData)
  const responseTracking = normalizeAdTrackingContext(findTrackingRecord(sessionRecord) || findTrackingRecord(responseRecord))
  if (responseTracking) saveTrackingContext(responseTracking)
}
