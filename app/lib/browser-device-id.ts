const DEVICE_ID_STORAGE_KEY = 'browser-device-id:v1'
const FINGERPRINT_PATTERN = /^[a-f0-9]{32}$/
const DEVICE_ID_PATTERN = /^(?:fallback_)?[a-f0-9]{32}$/
const FINGERPRINT_TIMEOUT_MS = 4000
const FINGERPRINT_RETRY_MS = 60_000

let deviceId: string | undefined
let fingerprintPromise: Promise<string> | undefined
let retryAfter = 0
let retryTimer: ReturnType<typeof setTimeout> | undefined

function isFingerprint(value: string | undefined): boolean {
  return Boolean(value && FINGERPRINT_PATTERN.test(value))
}

function readDeviceId() {
  try {
    const stored = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY)
    // Prefer a real fingerprint from another tab, and never downgrade one in memory.
    if (stored && DEVICE_ID_PATTERN.test(stored) && (!isFingerprint(deviceId) || isFingerprint(stored))) {
      deviceId = stored
    }
  } catch {
    // Storage can be disabled in private browsing or embedded web views.
  }
  return deviceId
}

function storeDeviceId(value: string) {
  deviceId = value
  try {
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, value)
  } catch {
    // Keep the same ID in memory even when persistent storage is unavailable.
  }
  return value
}

function getFallbackDeviceId() {
  const existing = readDeviceId()
  if (existing) return existing

  const bytes = new Uint8Array(16)
  window.crypto.getRandomValues(bytes)
  return storeDeviceId(`fallback_${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`)
}

function scheduleFingerprintRetry() {
  if (retryTimer !== undefined) clearTimeout(retryTimer)
  retryTimer = setTimeout(() => {
    retryTimer = undefined
    // The visibility listener resumes collection when the user returns.
    if (!document.hidden) void getBrowserDeviceId().catch(() => undefined)
  }, FINGERPRINT_RETRY_MS)
}

async function collectFingerprint() {
  const { load } = await import('@fingerprintjs/fingerprintjs')
  const agent = await load({ monitoring: false })
  const { visitorId } = await agent.get()
  if (!isFingerprint(visitorId)) throw new Error('Invalid browser fingerprint.')

  if (retryTimer !== undefined) clearTimeout(retryTimer)
  retryTimer = undefined
  const existing = readDeviceId()
  return existing && isFingerprint(existing) ? existing : storeDeviceId(visitorId)
}

function startFingerprintCollection() {
  retryAfter = Date.now() + FINGERPRINT_RETRY_MS
  let timeout: ReturnType<typeof setTimeout> | undefined
  const attempt: Promise<string> = Promise.race([
    // A result arriving after the timeout still upgrades the cached fallback ID.
    collectFingerprint(),
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error('Browser fingerprint timed out.')), FINGERPRINT_TIMEOUT_MS)
    }),
  ]).catch(() => {
    const fallback = getFallbackDeviceId()
    if (!isFingerprint(fallback)) scheduleFingerprintRetry()
    return fallback
  }).finally(() => {
    if (timeout !== undefined) clearTimeout(timeout)
    if (fingerprintPromise === attempt) fingerprintPromise = undefined
  })
  fingerprintPromise = attempt
  return attempt
}

export function getBrowserDeviceId(): Promise<string> {
  if (!import.meta.client) {
    return Promise.reject(new Error('Browser identification is only available in the browser.'))
  }

  const existing = readDeviceId()
  if (existing && isFingerprint(existing)) return Promise.resolve(existing)

  if (!existing) return fingerprintPromise ?? startFingerprintCollection()

  // Cached fallback IDs keep submissions immediate while a later attempt runs.
  if (!fingerprintPromise && Date.now() >= retryAfter) {
    void startFingerprintCollection().catch(() => undefined)
  }
  return Promise.resolve(existing)
}
