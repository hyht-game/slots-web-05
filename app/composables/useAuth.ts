import { ref } from 'vue'
import { createApiUrl } from '~/api/apiBase'
import { resolveBrandByHostname, resolveBrandPackageByHostname } from '~/config/brands'
import { buildRegisterAttribution, clearTrackingContext, extractAuthTracking, handleAuthTrackingSuccess } from '~/lib/tracking'
import { normalizeApiCurrencyAmount } from '~/lib/utils'
import type { User } from '~/mock/user'

const AUTH_SESSION_STORAGE_KEY = 'hyht-auth-session'
const AUTH_SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365
const GOOGLE_IDENTITY_SCRIPT_SRC = 'https://accounts.google.com/gsi/client'
const GOOGLE_SIGN_IN_HANDLER_TTL_MS = 5 * 60 * 1000
const GOOGLE_REDIRECT_STATE_KEY = 'spinbison:google-redirect-state'
const GOOGLE_REDIRECT_EMAIL_KEY = 'spinbison:google-redirect-email'
const GOOGLE_REDIRECT_NONCE_KEY = 'spinbison:google-redirect-nonce'
const USER_SCOPED_LOCAL_STORAGE_KEYS = [
  'hyht-pwa-install-reward-claim-lock',
  'hyht-pwa-install-reward-pending',
  'hyht-savings-safari-payment-locked-until',
]
// Home popup history is partitioned by account and must survive logout so the
// same account cannot retrigger its daily automatic activity popups.
const USER_SCOPED_SESSION_STORAGE_KEYS = [
  'hyht-activity-payment-return-sync',
  GOOGLE_REDIRECT_EMAIL_KEY,
  GOOGLE_REDIRECT_NONCE_KEY,
  GOOGLE_REDIRECT_STATE_KEY,
]
const USER_SCOPED_STATE_RESETS: Array<{ key: string; value: () => unknown }> = [
  { key: 'favorite-game-ids', value: () => [] },
  { key: 'game-history-ids', value: () => [] },
  { key: 'pending-favorite-game-ids', value: () => [] },
  { key: 'favorite-games-pending', value: () => false },
  { key: 'recent-games-pending', value: () => false },
  { key: 'favorite-games-error', value: () => null },
  { key: 'recent-games-error', value: () => null },
  { key: 'player-activity-info', value: () => null },
  { key: 'player-activity-info-loaded', value: () => false },
  { key: 'player-activity-info-pending', value: () => false },
  { key: 'player-activity-info-error', value: () => null },
  { key: 'player-shop-info', value: () => null },
  { key: 'player-shop-info-pending', value: () => false },
  { key: 'player-shop-info-error', value: () => null },
  { key: 'player-reward-box-pending', value: () => false },
  { key: 'player-reward-box-error', value: () => null },
  { key: 'player-reward-box-snapshot', value: () => null },
  { key: 'player-enter-hall-pending', value: () => false },
  { key: 'player-enter-hall-error', value: () => null },
  { key: 'player-vip-pending', value: () => false },
  { key: 'player-vip-error', value: () => null },
  { key: 'player-vip-info', value: () => null },
  { key: 'player-vip-user-key', value: () => '' },
  { key: 'player-vip-loading-user-key', value: () => '' },
  { key: 'player-hall-games-config-file', value: () => '' },
  { key: 'player-claimed-reward-types', value: () => [] },
  { key: 'player-enter-hall-synced-user-key', value: () => '' },
  { key: 'header-active-wallet', value: () => 'SC' },
  { key: 'header-wallet-balances', value: () => ({ GC: 0, SC: 0 }) },
  { key: 'header-wallet-updated-at', value: () => ({ GC: 0, SC: 0 }) },
  { key: 'payment-methods', value: () => [] },
  { key: 'payment-methods-error', value: () => null },
  { key: 'payment-methods-pending', value: () => false },
  { key: 'create-payment-order-pending-key', value: () => null },
  { key: 'create-payment-order-pending-id', value: () => null },
  { key: 'create-payment-order-error', value: () => null },
  { key: 'payment-order-list', value: () => [] },
  { key: 'payment-order-list-cursor', value: () => '' },
  { key: 'payment-order-list-pending', value: () => false },
  { key: 'payment-order-list-error', value: () => null },
  { key: 'payout-order-list', value: () => [] },
  { key: 'payout-order-list-cursor', value: () => '' },
  { key: 'payout-order-list-pending', value: () => false },
  { key: 'payout-order-list-error', value: () => null },
  { key: 'payout-methods', value: () => [] },
  { key: 'payout-methods-error', value: () => null },
  { key: 'payout-methods-pending', value: () => false },
  { key: 'create-payout-order-pending', value: () => false },
  { key: 'create-payout-order-error', value: () => null },
  { key: 'cancel-payout-order-pending-id', value: () => null },
  { key: 'cancel-payout-order-error', value: () => null },
  { key: 'player-profile-bind-pending', value: () => false },
  { key: 'player-profile-bind-error', value: () => null },
  { key: 'payout-profile-update-pending', value: () => false },
  { key: 'payout-profile-update-error', value: () => null },
  { key: 'game-launch-pending', value: () => false },
  { key: 'game-launch-error', value: () => null },
  { key: 'support-chat-unread-count', value: () => 0 },
  { key: 'install-reward-claimed-modal-open', value: () => false },
  { key: 'install-reward-claimed-modal-rewards', value: () => [] },
  { key: 'new-user-reward-staged-user-key', value: () => '' },
  { key: 'new-user-reward-staged-wallet', value: () => ({ GC: 0, SC: 0 }) },
  { key: 'new-user-reward-modal-open', value: () => false },
  { key: 'new-user-currency-tutorial-open', value: () => false },
  { key: 'new-user-currency-tutorial-user-key', value: () => '' },
  { key: 'new-user-install-prompt-ready-user-key', value: () => '' },
  { key: 'new-user-reward-claiming', value: () => false },
]

const user = ref<User | null>(null)
const authReady = ref(false)
const authPending = ref(false)
const authError = ref<string | null>(null)
const authToken = ref<string | null>(null)
const authMethod = ref<string | null>(null)
const authState = ref<string | null>(null)
const authTokenType = ref<string | null>(null)
const authExpiresIn = ref<string | null>(null)
const authRefreshToken = ref<string | null>(null)
const authAccessExpiresAt = ref<number | null>(null)
const authRefreshExpiresAt = ref<number | null>(null)
const authIsNewAccount = ref<boolean | null>(null)
const changePasswordPending = ref(false)
const authUserKey = computed(() => user.value?.accountId || user.value?.id || (authToken.value ? `session:${authToken.value.slice(0, 12)}` : ''))

let googleIdentityScriptPromise: Promise<void> | null = null

function getGoogleClientId(configuredClientId: unknown) {
  const fallbackClientId = typeof configuredClientId === 'string' ? configuredClientId.trim() : ''
  const hostname = import.meta.client ? window.location.hostname : ''
  return resolveBrandByHostname(hostname).googleClientId || fallbackClientId
}

const googleSignInHandlers = new Map<string, GoogleSignInHandler>()
const googleSignInElementStates = new WeakMap<HTMLElement, string>()
let latestGoogleSignInState = ''
let authRefreshPromise: Promise<AuthSession> | null = null
let playerProfileLoadedToken: string | null = null
let playerProfilePromise: Promise<User | null> | null = null
let authRestoreStarted = false

const LEGACY_MOCK_USER_DEFAULTS = {
  avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Player123',
  balance: 12584.50,
  country: 'US',
  email: 'player@spinbison.com',
  id: 'user-1',
  joinedAt: '2024-01-15',
  username: 'Player123',
}
const DATE_OF_BIRTH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

interface AuthSession {
  accessExpiresAt?: number | string | null
  authMethod?: string | null
  expiresIn?: number | string | null
  isNewAccount?: boolean | null
  refreshExpiresAt?: number | string | null
  refreshToken?: string | null
  state?: string | null
  token: string
  tokenType?: string | null
  tracking?: unknown
  user: User
}

interface StoredAuthSession {
  accessExpiresAt?: number | string | null
  authMethod?: string | null
  expiresIn?: number | string | null
  isNewAccount?: boolean | null
  refreshExpiresAt?: number | string | null
  refreshToken?: string | null
  state?: string | null
  token: string
  tokenType?: string | null
  user?: Partial<User> | null
}

interface LegacyExternalAuthSession {
  authMethod?: string | null
  expiresIn?: string | null
  idToken: string
  state?: string | null
  tokenType?: string | null
}

interface PasswordLoginParams {
  email: string
  password: string
}

interface RegisterParams {
  code: string
  displayName?: string
  email: string
  password: string
}

interface EmailCodeParams {
  email: string
  purpose?: EmailCodePurpose
}

interface ForgotPasswordResetParams {
  code: string
  email: string
  newPassword: string
}

interface ChangePasswordParams {
  newPassword: string
  oldPassword: string
}

type ApiRecord = Record<string, unknown>
type AuthMethod = 'google' | 'password' | 'register'
type EmailCodePurpose = 0 | 1 | 2

const EMAIL_CODE_PURPOSE = {
  FORGOT_PASSWORD: 2,
  REGISTER: 1,
  UNSPECIFIED: 0,
} as const satisfies Record<string, EmailCodePurpose>

interface GoogleCredentialResponse {
  credential?: string
  select_by?: string
  state?: string
}

interface GoogleButtonConfiguration {
  click_listener?: () => void
  locale?: string
  logo_alignment?: 'center' | 'left'
  shape?: 'circle' | 'pill' | 'rectangular' | 'square'
  size?: 'large' | 'medium' | 'small'
  state?: string
  text?: 'continue_with' | 'signin' | 'signin_with' | 'signup_with'
  theme?: 'filled_black' | 'filled_blue' | 'filled_white' | 'outline'
  type?: 'icon' | 'standard'
  width?: number | string
}

interface GoogleSignInButtonOptions {
  button?: Omit<GoogleButtonConfiguration, 'state'>
  fallbackEmail?: string | (() => string)
  onCredential?: (response: GoogleCredentialResponse, fallbackEmail: string) => Promise<AuthSession | null | void>
  onError?: (error: Error) => void
  onSuccess?: (session: AuthSession) => void
  useFedcmForButton?: boolean
  uxMode?: 'popup' | 'redirect'
}

interface GoogleSignInHandler {
  fallbackEmail: () => string
  onCredential?: (response: GoogleCredentialResponse, fallbackEmail: string) => Promise<AuthSession | null | void>
  onError?: (error: Error) => void
  onSuccess?: (session: AuthSession) => void
  timeout?: ReturnType<typeof setTimeout>
}

type LegacyVipUser = User & {
  currentExp?: unknown
  lv?: unknown
  vipLevel?: unknown
  vipPoints?: unknown
  vipProgressLabel?: unknown
  vipProgressPercent?: unknown
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          cancel: () => void
          initialize: (config: {
            auto_select?: boolean
            callback: (response: GoogleCredentialResponse) => void
          cancel_on_tap_outside?: boolean
          client_id: string
          login_uri?: string
          login_hint?: string
          state?: string
          use_fedcm_for_button?: boolean
          ux_mode?: 'popup' | 'redirect'
          }) => void
          disableAutoSelect?: () => void
          prompt: (callback?: (notification: {
            getDismissedReason?: () => string
            getNotDisplayedReason?: () => string
            getSkippedReason?: () => string
            isDismissedMoment?: () => boolean
            isNotDisplayed?: () => boolean
            isSkippedMoment?: () => boolean
          }) => void) => void
          renderButton: (parent: HTMLElement, options: GoogleButtonConfiguration) => void
        }
      }
    }
  }
}

function applyAuthSession(session: AuthSession) {
  authToken.value = session.token
  authMethod.value = session.authMethod ?? null
  authState.value = session.state ?? null
  authTokenType.value = session.tokenType ?? null
  authExpiresIn.value = session.expiresIn == null ? null : String(session.expiresIn)
  authRefreshToken.value = session.refreshToken ?? null
  authAccessExpiresAt.value = normalizeExpirySeconds(session.accessExpiresAt)
  authRefreshExpiresAt.value = normalizeExpirySeconds(session.refreshExpiresAt)
  authIsNewAccount.value = session.isNewAccount ?? null
  authError.value = null
  authPending.value = false
  user.value = normalizeAuthUser(session.user)
  authReady.value = true
}

function normalizeStoredSession(session: StoredAuthSession | AuthSession | LegacyExternalAuthSession): AuthSession {
  if ('token' in session) {
    return {
      ...session,
      user: normalizeAuthUserInput(session.user ?? null),
    }
  }

  return {
    authMethod: session.authMethod,
    expiresIn: session.expiresIn,
    state: session.state,
    token: session.idToken,
    tokenType: session.tokenType,
    user: createEmptyAuthUser({
      id: session.state || '',
    }),
  }
}

function createEmptyAuthUser(patch: Partial<User> = {}): User {
  const merged = {
    accountId: '',
    avatar: '',
    balance: 0,
    country: '',
    email: '',
    id: '',
    joinedAt: '',
    scBalance: 0,
    username: '',
    ...patch,
  }

  return normalizeAuthUser({
    ...merged,
    avatar: merged.avatar || '',
    balance: typeof merged.balance === 'number' && Number.isFinite(merged.balance) ? merged.balance : 0,
    country: merged.country || '',
    email: merged.email || '',
    id: merged.id || '',
    joinedAt: merged.joinedAt || '',
    scBalance: typeof merged.scBalance === 'number' && Number.isFinite(merged.scBalance) ? merged.scBalance : 0,
    username: merged.username || '',
  })
}

function normalizeAuthUserInput(value: Partial<User> | null | undefined): User {
  return createEmptyAuthUser(value ?? {})
}

function normalizeAuthUser(nextUser: User): User {
  return stripLegacyMockUserDefaults(stripLegacyVipFields(nextUser))
}

function stripLegacyMockUserDefaults(nextUser: User): User {
  const cleanUser = { ...nextUser }
  const looksLikeLegacyMockUser = cleanUser.id === LEGACY_MOCK_USER_DEFAULTS.id
    || cleanUser.username === LEGACY_MOCK_USER_DEFAULTS.username
    || cleanUser.email === LEGACY_MOCK_USER_DEFAULTS.email

  if (!looksLikeLegacyMockUser) return cleanUser

  if (cleanUser.accountId === LEGACY_MOCK_USER_DEFAULTS.id) cleanUser.accountId = ''
  if (cleanUser.id === LEGACY_MOCK_USER_DEFAULTS.id) cleanUser.id = ''
  if (cleanUser.username === LEGACY_MOCK_USER_DEFAULTS.username) cleanUser.username = ''
  if (cleanUser.email === LEGACY_MOCK_USER_DEFAULTS.email) cleanUser.email = ''
  if (cleanUser.avatar === LEGACY_MOCK_USER_DEFAULTS.avatar) cleanUser.avatar = ''
  if (cleanUser.country === LEGACY_MOCK_USER_DEFAULTS.country) cleanUser.country = ''
  if (cleanUser.joinedAt === LEGACY_MOCK_USER_DEFAULTS.joinedAt) cleanUser.joinedAt = ''
  if (cleanUser.balance === LEGACY_MOCK_USER_DEFAULTS.balance) cleanUser.balance = 0

  return cleanUser
}

function stripLegacyVipFields(nextUser: User): User {
  const legacyUser = nextUser as LegacyVipUser
  const {
    currentExp: _currentExp,
    lv: _lv,
    vipLevel: _vipLevel,
    vipPoints: _vipPoints,
    vipProgressLabel: _vipProgressLabel,
    vipProgressPercent: _vipProgressPercent,
    ...cleanUser
  } = legacyUser

  return cleanUser
}

function createStoredAuthSession(session: AuthSession): StoredAuthSession {
  return {
    accessExpiresAt: session.accessExpiresAt,
    authMethod: session.authMethod,
    expiresIn: session.expiresIn,
    isNewAccount: session.isNewAccount,
    refreshExpiresAt: session.refreshExpiresAt,
    refreshToken: session.refreshToken,
    state: session.state,
    token: session.token,
    tokenType: session.tokenType,
    user: session.user
      ? {
          accountId: session.user.accountId,
          avatar: session.user.avatar,
          email: session.user.email,
          id: session.user.id,
          username: session.user.username,
        }
      : null,
  }
}

function getAuthSessionCookie() {
  if (!import.meta.client) return ''

  return document.cookie
    .split('; ')
    .find(cookie => cookie.startsWith(`${AUTH_SESSION_STORAGE_KEY}=`))
    ?.slice(AUTH_SESSION_STORAGE_KEY.length + 1) || ''
}

function decodeAuthSessionCookie() {
  try {
    const encodedCookieSession = getAuthSessionCookie()
    return encodedCookieSession ? decodeURIComponent(encodedCookieSession) : ''
  } catch {
    return ''
  }
}

function getAuthStorageItem(storage: Storage) {
  try {
    return storage.getItem(AUTH_SESSION_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

function setAuthSessionCookie(session: AuthSession) {
  if (!import.meta.client) return

  const encodedSession = encodeURIComponent(JSON.stringify(createStoredAuthSession(session)))
  document.cookie = `${AUTH_SESSION_STORAGE_KEY}=${encodedSession}; Max-Age=${AUTH_SESSION_COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Strict`
}

function removeAuthSessionCookie() {
  if (!import.meta.client) return

  document.cookie = `${AUTH_SESSION_STORAGE_KEY}=; Max-Age=0; Path=/; SameSite=Strict`
}

function removeStorageItems(storage: Storage, keys: readonly string[]) {
  keys.forEach(key => {
    try {
      storage.removeItem(key)
    } catch {
      // 部分内嵌浏览器会限制 storage，退出流程不能因此中断。
    }
  })
}

function resetUserScopedState(key: string, createValue: () => unknown) {
  try {
    const nextValue = createValue()
    useState<unknown>(key, () => nextValue).value = nextValue
  } catch {
    // 未处于 Nuxt 上下文或状态不可写时，继续清理其它缓存。
  }
}

function clearUserScopedCaches() {
  if (import.meta.client) {
    removeStorageItems(window.localStorage, USER_SCOPED_LOCAL_STORAGE_KEYS)
    removeStorageItems(window.sessionStorage, USER_SCOPED_SESSION_STORAGE_KEYS)
  }

  USER_SCOPED_STATE_RESETS.forEach(({ key, value }) => resetUserScopedState(key, value))
}

function persistAuthSession(session: AuthSession) {
  if (!import.meta.client) return

  const serializedSession = JSON.stringify({
    ...session,
    user: normalizeAuthUser(session.user),
  })

  try {
    // 同时持久化 access token 和 refresh token，刷新浏览器后可以恢复登录态。
    localStorage.setItem(AUTH_SESSION_STORAGE_KEY, serializedSession)
  } catch {
    // 无痕模式或浏览器策略禁用存储时，仅保留当前内存登录态。
  }

  try {
    setAuthSessionCookie(session)
  } catch {
    // Cookie 写入失败时仍保留 localStorage 登录态。
  }
}

function clearLocalAuthSession() {
  const { resetPlayerDataRefreshGate } = usePlayerDataRefreshGate()

  if (import.meta.client) {
    window.dispatchEvent(new Event('phiboss:support-before-logout'))
    try {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY)
    } catch {
      // 浏览器存储不可用时，内存态清理仍然继续。
    }

    clearTrackingContext()
    clearUserScopedCaches()

    try {
      resetPlayerDataRefreshGate()
    } catch {
      // 支付回流标记清理失败时，不影响退出登录。
    }

    try {
      removeAuthSessionCookie()
    } catch {
      // Cookie 清理失败时仍继续清理内存态。
    }
  }

  user.value = null
  authToken.value = null
  authMethod.value = null
  authState.value = null
  authTokenType.value = null
  authExpiresIn.value = null
  authRefreshToken.value = null
  authAccessExpiresAt.value = null
  authRefreshExpiresAt.value = null
  authIsNewAccount.value = null
  authError.value = null
  authPending.value = false
  authReady.value = true
  playerProfileLoadedToken = null
  playerProfilePromise = null
}

function restoreAuthSession() {
  if (!import.meta.client || user.value || authToken.value) return false

  // 优先读 localStorage，iOS 桌面 PWA 场景下再用同源 cookie 兜底恢复登录。
  const rawSessions = [
    getAuthStorageItem(localStorage),
    decodeAuthSessionCookie(),
  ].filter((rawSession): rawSession is string => Boolean(rawSession))

  for (const rawSession of rawSessions) {
    try {
      const session = normalizeStoredSession(JSON.parse(rawSession) as AuthSession | StoredAuthSession | LegacyExternalAuthSession)
      const refreshExpiresAt = normalizeExpirySeconds(session.refreshExpiresAt)
      if (refreshExpiresAt && isExpirySoon(refreshExpiresAt, 0)) {
        continue
      }

      if (session.token) {
        applyAuthSession(session)
        persistAuthSession(session)
        return true
      }
    } catch {
      // 继续尝试下一个来源，比如 localStorage 损坏时仍可尝试 cookie。
    }
  }

  if (rawSessions.length) {
    try {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY)
    } catch {
      // 浏览器存储不可用时忽略，用户会保持未登录态。
    }

    try {
      removeAuthSessionCookie()
    } catch {
      // Cookie 清理失败时忽略。
    }
  }

  return false
}

function getRecord(value: unknown): ApiRecord | null {
  return typeof value === 'object' && value ? value as ApiRecord : null
}

function getString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function getScalarString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function normalizeExpirySeconds(value: unknown) {
  const timestamp = getNumber(value)
  if (!timestamp) return null
  return timestamp > 1_000_000_000_000 ? Math.floor(timestamp / 1000) : timestamp
}

function parseDateOfBirthParts(value: unknown) {
  const rawValue = getScalarString(value)
  if (!rawValue) return null

  const normalizedValue = rawValue.trim()
  const dateMatch = normalizedValue.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  const compactDateMatch = normalizedValue.match(/^(\d{4})(\d{2})(\d{2})$/)
  const timestamp = getNumber(value)
  const date = dateMatch
    ? {
        day: Number(dateMatch[3]),
        month: Number(dateMatch[2]),
        year: dateMatch[1],
      }
    : compactDateMatch
      ? {
          day: Number(compactDateMatch[3]),
          month: Number(compactDateMatch[2]),
          year: compactDateMatch[1],
        }
      : timestamp
        ? (() => {
            const timestampMs = timestamp > 1_000_000_000_000 ? timestamp : timestamp * 1000
            const parsedDate = new Date(timestampMs)
            if (Number.isNaN(parsedDate.getTime())) return null

            return {
              day: parsedDate.getUTCDate(),
              month: parsedDate.getUTCMonth() + 1,
              year: String(parsedDate.getUTCFullYear()),
            }
          })()
        : null

  if (!date || date.month < 1 || date.month > 12 || date.day < 1 || date.day > 31 || !date.year) {
    return null
  }

  return {
    birthDay: String(date.day).padStart(2, '0'),
    birthMonth: DATE_OF_BIRTH_MONTHS[date.month - 1] || '',
    birthYear: date.year,
  }
}

function getBoolean(value: unknown) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value === 1) return true
    if (value === 0) return false
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (['1', 'true', 'yes', 'y'].includes(normalized)) return true
    if (['0', 'false', 'no', 'n'].includes(normalized)) return false
  }
  return null
}

function getStatusBoolean(value: unknown) {
  const booleanValue = getBoolean(value)
  if (booleanValue !== null) return booleanValue

  if (typeof value !== 'string') return null

  const normalized = value.trim().toLowerCase()
  if (['active', 'bind', 'bound', 'connected', 'set', 'verified'].includes(normalized)) return true
  if (['inactive', 'not_bound', 'not_connected', 'not_set', 'unbound', 'unverified'].includes(normalized)) return false
  return null
}

function getStringList(value: unknown) {
  if (Array.isArray(value)) {
    return value
      .map(item => getScalarString(item).toLowerCase())
      .filter(Boolean)
  }

  if (typeof value === 'string') {
    return value
      .split(',')
      .map(item => item.trim().toLowerCase())
      .filter(Boolean)
  }

  return []
}

function normalizeAuthProviderList(...values: unknown[]) {
  return Array.from(new Set(values.flatMap((value) => {
    if (Array.isArray(value)) return getStringList(value)
    const provider = getScalarString(value).trim().toLowerCase()
    if (!provider) return []
    if (provider.includes('google')) return ['google']
    if (provider.includes('facebook')) return ['facebook']
    if (provider.includes('password') || provider.includes('email')) return ['password']
    return [provider]
  })))
}

function hasProvider(providers: string[], provider: string) {
  return providers.some(item => item.includes(provider))
}

function isGoogleAuthMethod(method: unknown) {
  return typeof method === 'string' && method.toLowerCase() === 'google'
}

function getPublicAuthPkg() {
  const config = useRuntimeConfig()
  const fallbackPkg = typeof config.public.authPkg === 'string' ? config.public.authPkg.trim() : ''
  if (import.meta.dev) return fallbackPkg || 'test.com'

  const hostname = import.meta.client ? window.location.hostname : ''
  return resolveBrandPackageByHostname(hostname) || fallbackPkg || 'test.com'
}

function getBrowserLanguage() {
  if (!import.meta.client) return 'en-US'
  return navigator.language || 'en-US'
}

function getBrowserTimeZone() {
  if (!import.meta.client) return 'UTC'

  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

function createAuthorizationHeader(token: string, tokenType: string | null) {
  const type = tokenType?.trim()
  return type ? `${type} ${token}` : token
}

function getNowSeconds() {
  return Math.floor(Date.now() / 1000)
}

function isExpirySoon(expiresAt: number | null, bufferSeconds: number) {
  return Boolean(expiresAt && expiresAt - getNowSeconds() <= bufferSeconds)
}

function resolveAccessExpiresAt(accessExpiresAt: unknown, expiresIn: number | null) {
  const explicitExpiresAt = normalizeExpirySeconds(accessExpiresAt)
  if (explicitExpiresAt) return explicitExpiresAt
  return expiresIn && expiresIn > 0 ? getNowSeconds() + expiresIn : null
}

function isAuthFailure(error: unknown) {
  return isApiAuthError(error)
}

function normalizeAuthMethod(method: string | null): AuthMethod {
  if (method === 'google' || method === 'register' || method === 'password') return method
  return 'password'
}

function assertApiSuccess(response: ApiEnvelope, fallback: string) {
  assertApiSuccessResponse(response, fallback)
}

function unwrapAuthDataRecord(data: unknown) {
  const dataRecord = getRecord(data)
  if (!dataRecord) return null

  if (hasAuthTokenField(dataRecord)) return dataRecord

  for (const key of ['info', 'result', 'session', 'auth', 'token_info', 'tokenInfo', 'tokens', 'credential', 'credentials']) {
    const nestedRecord = getRecord(dataRecord[key])
    if (nestedRecord && hasAuthTokenField(nestedRecord)) return nestedRecord
  }

  return dataRecord
}

function hasAuthTokenField(dataRecord: ApiRecord) {
  return Boolean(
    getString(dataRecord.access_token)
    || getString(dataRecord.accessToken)
    || getString(dataRecord.token)
    || getString(dataRecord.id_token)
    || getString(dataRecord.idToken),
  )
}

function createSessionFromApiData(data: unknown, fallback: { authMethod: AuthMethod, displayName?: string, email: string, user?: User | null }): AuthSession | null {
  const responseDataRecord = getRecord(data)
  const dataRecord = unwrapAuthDataRecord(data)
  if (!dataRecord) return null

  const token = getString(dataRecord.access_token)
    || getString(dataRecord.accessToken)
    || getString(dataRecord.token)
    || getString(dataRecord.id_token)
    || getString(dataRecord.idToken)
  if (!token) return null

  const userRecord = getRecord(dataRecord.user) || dataRecord
  const userId = getScalarString(userRecord.player_id)
    || getScalarString(userRecord.playerId)
    || getScalarString(userRecord.user_id)
    || getScalarString(userRecord.userId)
    || getScalarString(userRecord.id)
    || getScalarString(userRecord.uid)
  const returnedEmail = getString(userRecord.email)
  const email = returnedEmail || fallback.email || fallback.user?.email || ''
  const username = getString(userRecord.username)
    || getString(userRecord.display_name)
    || fallback.displayName
    || fallback.user?.username
    || ''
  const id = userId
    || fallback.user?.id
    || (email ? `user-${email.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : '')
  const avatar = getString(userRecord.avatar) || fallback.user?.avatar || ''
  const firstPurchaseAt = getScalarString(userRecord.first_purchase_at)
    || getScalarString(userRecord.firstPurchaseAt)
    || getScalarString(userRecord.first_purchase_time)
    || getScalarString(userRecord.firstPurchaseTime)
    || fallback.user?.firstPurchaseAt
  const parsedPurchaseCount = getNumber(userRecord.purchase_count ?? userRecord.purchaseCount)
  const purchaseCount = parsedPurchaseCount !== null
    ? Math.max(0, Math.trunc(parsedPurchaseCount))
    : fallback.user?.purchaseCount
  const authProviders = normalizeAuthProviderList(userRecord.auth_providers, userRecord.authProviders, userRecord.auth_provider, userRecord.authProvider)
  const expiresIn = getNumber(dataRecord.expires_in) ?? getNumber(dataRecord.expiresIn) ?? 3600
  const tokenType = getString(dataRecord.token_type) || getString(dataRecord.tokenType) || 'Bearer'
  const refreshToken = getString(dataRecord.refresh_token) || getString(dataRecord.refreshToken)
  const accessExpiresAt = resolveAccessExpiresAt(dataRecord.access_expires_at ?? dataRecord.accessExpiresAt ?? dataRecord.expires_at ?? dataRecord.expiresAt, expiresIn)
  const refreshExpiresAt = normalizeExpirySeconds(dataRecord.refresh_expires_at) ?? normalizeExpirySeconds(dataRecord.refreshExpiresAt)
  const isNewAccount = getBoolean(responseDataRecord?.is_new_account)
    ?? getBoolean(responseDataRecord?.isNewAccount)
    ?? getBoolean(dataRecord.is_new_account)
    ?? getBoolean(dataRecord.isNewAccount)
  const tracking = extractAuthTracking(data, dataRecord)

  return {
    accessExpiresAt,
    authMethod: fallback.authMethod,
    expiresIn,
    isNewAccount,
    refreshExpiresAt,
    refreshToken,
    token,
    tokenType,
    tracking,
    user: createEmptyAuthUser({
      ...normalizeAuthUserInput(fallback.user),
      id,
      username,
      email,
      avatar,
      firstPurchaseAt,
      purchaseCount,
      authProviders: authProviders.length ? authProviders : fallback.user?.authProviders,
      emailVerified: returnedEmail
        ? true
        : getStatusBoolean(userRecord.email_verified)
        ?? getStatusBoolean(userRecord.emailVerified)
        ?? getStatusBoolean(userRecord.is_email_verified)
        ?? fallback.user?.emailVerified,
      facebookConnected: getStatusBoolean(userRecord.facebook_connected)
        ?? getStatusBoolean(userRecord.facebookConnected)
        ?? getStatusBoolean(userRecord.facebook_bound)
        ?? fallback.user?.facebookConnected,
      googleConnected: getStatusBoolean(userRecord.google_connected)
        ?? getStatusBoolean(userRecord.googleConnected)
        ?? getStatusBoolean(userRecord.google_bound)
        ?? (isGoogleAuthMethod(fallback.authMethod) ? true : undefined)
        ?? (authProviders.length ? hasProvider(authProviders, 'google') : fallback.user?.googleConnected),
      passwordSet: getStatusBoolean(userRecord.password_set)
        ?? getStatusBoolean(userRecord.passwordSet)
        ?? getStatusBoolean(userRecord.has_password)
        ?? (authProviders.length ? hasProvider(authProviders, 'password') || hasProvider(authProviders, 'email') : fallback.user?.passwordSet),
    }),
  }
}

function createUserFromProfileData(data: unknown, fallback: User): User | null {
  const dataRecord = getRecord(data)
  if (!dataRecord) return null

  const profileRecord = getRecord(dataRecord.profile)
    || getRecord(dataRecord.user)
    || getRecord(dataRecord.player)
    || getRecord(dataRecord.account)
    || getRecord(dataRecord.user_info)
    || getRecord(dataRecord.userInfo)
    || dataRecord
  const payoutProfileRecord = getRecord(profileRecord.payout_profile)
    || getRecord(profileRecord.payoutProfile)
    || getRecord(dataRecord.payout_profile)
    || getRecord(dataRecord.payoutProfile)
    || {}
  const id = getScalarString(profileRecord.user_id)
    || getScalarString(profileRecord.userId)
    || getScalarString(profileRecord.player_id)
    || getScalarString(profileRecord.playerId)
    || getScalarString(profileRecord.id)
    || fallback.id
  const accountId = getScalarString(profileRecord.account_id)
    || getScalarString(profileRecord.accountId)
    || getScalarString(profileRecord.player_id)
    || getScalarString(profileRecord.playerId)
    || getScalarString(profileRecord.uid)
    || fallback.accountId
    || id
  const returnedEmail = getString(profileRecord.email) || getString(payoutProfileRecord.email)
  const email = returnedEmail || fallback.email
  const username = getString(profileRecord.username)
    || getString(profileRecord.display_name)
    || getString(profileRecord.nickname)
    || getString(profileRecord.name)
    || fallback.username
  const avatar = getString(profileRecord.avatar)
    || getString(profileRecord.avatar_url)
    || getString(profileRecord.photo_url)
    || fallback.avatar
  const profileGcBalance = getNumber(profileRecord.balance)
    ?? getNumber(profileRecord.coin_balance)
    ?? getNumber(profileRecord.gc_balance)
    ?? getNumber(profileRecord.gold_coin)
  const profileScBalance = getNumber(profileRecord.sc_balance)
    ?? getNumber(profileRecord.sweep_coin)
    ?? getNumber(profileRecord.sweep_coins)
  const balance = profileGcBalance !== null ? normalizeApiCurrencyAmount(profileGcBalance) : fallback.balance
  const scBalance = profileScBalance !== null ? normalizeApiCurrencyAmount(profileScBalance) : fallback.scBalance
  const country = getString(payoutProfileRecord.country) || getString(profileRecord.country) || fallback.country
  const state = getString(payoutProfileRecord.state) || getString(profileRecord.state) || getString(profileRecord.province) || fallback.state
  const zipCode = getString(payoutProfileRecord.zip_code) || getString(payoutProfileRecord.zipCode) || getString(profileRecord.zip_code) || getString(profileRecord.zipCode) || getString(profileRecord.postal_code) || fallback.zipCode
  const address = getString(payoutProfileRecord.address) || getString(profileRecord.address) || fallback.address
  const city = getString(payoutProfileRecord.city) || getString(profileRecord.city) || fallback.city
  const firstName = getString(payoutProfileRecord.first_name) || getString(payoutProfileRecord.firstName) || getString(profileRecord.first_name) || getString(profileRecord.firstName) || fallback.firstName
  const lastName = getString(payoutProfileRecord.last_name) || getString(payoutProfileRecord.lastName) || getString(profileRecord.last_name) || getString(profileRecord.lastName) || fallback.lastName
  const dateOfBirthParts = parseDateOfBirthParts(
    payoutProfileRecord.date_of_birth
    ?? payoutProfileRecord.dateOfBirth
    ?? profileRecord.date_of_birth
    ?? profileRecord.dateOfBirth,
  )
  const birthMonth = getString(payoutProfileRecord.birth_month) || getString(payoutProfileRecord.birthMonth) || getString(profileRecord.birth_month) || getString(profileRecord.birthMonth) || dateOfBirthParts?.birthMonth || fallback.birthMonth
  const birthDay = getString(payoutProfileRecord.birth_day) || getString(payoutProfileRecord.birthDay) || getString(profileRecord.birth_day) || getString(profileRecord.birthDay) || dateOfBirthParts?.birthDay || fallback.birthDay
  const birthYear = getString(payoutProfileRecord.birth_year) || getString(payoutProfileRecord.birthYear) || getString(profileRecord.birth_year) || getString(profileRecord.birthYear) || dateOfBirthParts?.birthYear || fallback.birthYear
  const phone = getString(payoutProfileRecord.phone)
    || getString(payoutProfileRecord.phone_number)
    || getString(payoutProfileRecord.phoneNumber)
    || getString(payoutProfileRecord.mobile)
    || getString(profileRecord.phone)
    || getString(profileRecord.phone_number)
    || getString(profileRecord.phoneNumber)
    || getString(profileRecord.mobile)
    || fallback.phone
  const authProviders = normalizeAuthProviderList(profileRecord.auth_providers, profileRecord.authProviders, profileRecord.auth_provider, profileRecord.authProvider)
  const emailVerified = returnedEmail
    ? true
    : getStatusBoolean(profileRecord.email_verified)
    ?? getStatusBoolean(profileRecord.emailVerified)
    ?? getStatusBoolean(profileRecord.is_email_verified)
    ?? getStatusBoolean(profileRecord.email_status)
    ?? fallback.emailVerified
  const phoneVerified = getStatusBoolean(profileRecord.phone_verified)
    ?? getStatusBoolean(profileRecord.phoneVerified)
    ?? getStatusBoolean(profileRecord.is_phone_verified)
    ?? getStatusBoolean(profileRecord.phone_status)
    ?? fallback.phoneVerified
  const passwordSet = getStatusBoolean(profileRecord.password_set)
    ?? getStatusBoolean(profileRecord.passwordSet)
    ?? getStatusBoolean(profileRecord.has_password)
    ?? getStatusBoolean(profileRecord.can_change_password)
    ?? getStatusBoolean(profileRecord.canChangePassword)
    ?? (authProviders.length ? hasProvider(authProviders, 'password') || hasProvider(authProviders, 'email') : fallback.passwordSet)
  const googleConnected = getStatusBoolean(profileRecord.google_connected)
    ?? getStatusBoolean(profileRecord.googleConnected)
    ?? getStatusBoolean(profileRecord.google_bound)
    ?? (isGoogleAuthMethod(authMethod.value) ? true : undefined)
    ?? (authProviders.length ? hasProvider(authProviders, 'google') : fallback.googleConnected)
  const facebookConnected = getStatusBoolean(profileRecord.facebook_connected)
    ?? getStatusBoolean(profileRecord.facebookConnected)
    ?? getStatusBoolean(profileRecord.facebook_bound)
    ?? (authProviders.length ? hasProvider(authProviders, 'facebook') : fallback.facebookConnected)
  const hasFullBasicInfo = Boolean(username && country && state && zipCode && birthMonth && birthDay && birthYear)
  const basicInfoVerified = getStatusBoolean(profileRecord.basic_info_verified)
    ?? getStatusBoolean(profileRecord.basicInfoVerified)
    ?? getStatusBoolean(profileRecord.profile_verified)
    ?? (hasFullBasicInfo ? true : fallback.basicInfoVerified)
  const firstPurchaseAt = getScalarString(profileRecord.first_purchase_at)
    || getScalarString(profileRecord.firstPurchaseAt)
    || getScalarString(profileRecord.first_purchase_time)
    || getScalarString(profileRecord.firstPurchaseTime)
    || fallback.firstPurchaseAt
  const parsedPurchaseCount = getNumber(profileRecord.purchase_count ?? profileRecord.purchaseCount)
  const purchaseCount = parsedPurchaseCount !== null
    ? Math.max(0, Math.trunc(parsedPurchaseCount))
    : fallback.purchaseCount
  const payoutProfileUpdatedAt = getScalarString(payoutProfileRecord.updated_at)
    || getScalarString(payoutProfileRecord.updatedAt)
    || fallback.payoutProfileUpdatedAt
  const joinedAt = getString(profileRecord.joined_at)
    || getString(profileRecord.joinedAt)
    || getString(profileRecord.created_at)
    || getString(profileRecord.createdAt)
    || fallback.joinedAt

  return {
    ...fallback,
    accountId,
    id,
    username,
    email,
    emailVerified,
    avatar,
    balance,
    scBalance,
    country,
    state,
    zipCode,
    address,
    city,
    firstName,
    lastName,
    birthMonth,
    birthDay,
    birthYear,
    phone,
    phoneVerified,
    basicInfoVerified,
    passwordSet,
    googleConnected,
    facebookConnected,
    authProviders: authProviders.length ? authProviders : fallback.authProviders,
    firstPurchaseAt,
    purchaseCount,
    payoutProfileUpdatedAt,
    joinedAt,
  }
}

function persistCurrentAuthSession(nextUser: User) {
  if (!authToken.value) return

  persistAuthSession({
    accessExpiresAt: authAccessExpiresAt.value,
    authMethod: authMethod.value,
    expiresIn: authExpiresIn.value,
    isNewAccount: authIsNewAccount.value,
    refreshExpiresAt: authRefreshExpiresAt.value,
    refreshToken: authRefreshToken.value,
    state: authState.value,
    token: authToken.value,
    tokenType: authTokenType.value,
    user: nextUser,
  })
}

function reloadPageAfterAuthSuccess() {
  if (!import.meta.client) return

  const isStandalonePwa = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  if (isStandalonePwa) {
    window.dispatchEvent(new CustomEvent('spinbison:auth-success'))
    return
  }

  window.location.reload()
}

function mergeAuthUserPatch(patch: Partial<User>) {
  const baseUser = user.value ?? createEmptyAuthUser()
  const nextUser = normalizeAuthUser({
    ...baseUser,
    ...patch,
  })

  user.value = nextUser
  persistCurrentAuthSession(nextUser)
  return nextUser
}

async function refreshAuthToken(options: { silent?: boolean } = {}) {
  const refreshToken = authRefreshToken.value

  if (!refreshToken) {
    clearLocalAuthSession()
    throw new Error('Your session has expired. Please log in again.')
  }

  if (isExpirySoon(authRefreshExpiresAt.value, 0)) {
    clearLocalAuthSession()
    throw new Error('Your session has expired. Please log in again.')
  }

  if (authRefreshPromise) return await authRefreshPromise

  authRefreshPromise = (async () => {
    try {
      // 同一时间只允许一个刷新 token 请求，其他接口会复用上面的 authRefreshPromise。
      const response = await $fetch<ApiEnvelope>(createApiUrl('/auth/v1/refresh'), {
        method: 'POST',
        body: {
          refresh_token: refreshToken,
        },
      })

      assertApiSuccess(response, 'Unable to refresh session.')

      const currentUser = user.value
      const session = createSessionFromApiData(response.data, {
        authMethod: normalizeAuthMethod(authMethod.value),
        email: currentUser?.email || '',
        user: currentUser,
      })

      if (!session) throw new Error('Unable to refresh session.')

      session.refreshToken = session.refreshToken || refreshToken
      session.refreshExpiresAt = session.refreshExpiresAt ?? authRefreshExpiresAt.value
      session.tokenType = session.tokenType || authTokenType.value
      session.isNewAccount = session.isNewAccount ?? authIsNewAccount.value

      applyAuthSession(session)
      persistAuthSession(session)
      playerProfileLoadedToken = null
      void refreshUserProfile({ force: true, silent: true })
      return session
    } catch (error) {
      clearLocalAuthSession()
      const message = options.silent
        ? getApiErrorMessage(error, 'Your session has expired. Please log in again.')
        : toastApiError(error, 'Your session has expired. Please log in again.')
      authError.value = message
      throw new Error(message)
    } finally {
      authRefreshPromise = null
    }
  })()

  return await authRefreshPromise
}

async function ensureFreshAuthToken(bufferSeconds = 60, options: { silent?: boolean } = {}) {
  if (!authToken.value) return null
  if (!isExpirySoon(authAccessExpiresAt.value, bufferSeconds)) return authToken.value

  await refreshAuthToken(options)
  return authToken.value
}

async function fetchUserProfileWithToken(token: string) {
  const response = await $fetch<ApiEnvelope>(createApiUrl('/game/v1/player/profile'), {
    method: 'POST',
    headers: {
      Authorization: createAuthorizationHeader(token, authTokenType.value),
    },
  })

  assertApiSuccess(response, 'Unable to load profile.')
  return response
}

async function refreshUserProfile(options: { force?: boolean, silent?: boolean } = {}) {
  if (playerProfilePromise) return await playerProfilePromise

  playerProfilePromise = (async () => {
    try {
      await ensureFreshAuthToken()

      let token = authToken.value
      if (!token) return null

      if (!options.force && playerProfileLoadedToken === token && user.value) {
        return user.value
      }

      let response: ApiEnvelope

      try {
        response = await fetchUserProfileWithToken(token)
      } catch (error) {
        if (!isAuthFailure(error)) throw error

        await refreshAuthToken()
        token = authToken.value
        if (!token) throw new Error('Your session has expired. Please log in again.')
        response = await fetchUserProfileWithToken(token)
      }

      const nextUser = createUserFromProfileData(response.data, user.value ?? createEmptyAuthUser())
      if (!nextUser) return user.value

      user.value = nextUser
      playerProfileLoadedToken = token
      persistCurrentAuthSession(nextUser)
      return nextUser
    } catch (error) {
      if (!options.silent) {
        const message = toastApiError(error, 'Unable to load profile.')
        throw new Error(message)
      }

      return user.value
    } finally {
      playerProfilePromise = null
    }
  })()

  return await playerProfilePromise
}

async function submitApiAuthRequest(
  endpoint: string,
  body: Record<string, unknown>,
  fallback: { authMethod: AuthMethod, displayName?: string, email: string, user?: User | null },
  fallbackError: string,
  options: { isNewAccount?: boolean, reload?: boolean } = {},
) {
  authPending.value = true
  authError.value = null

  try {
    const response = await $fetch<ApiEnvelope>(createApiUrl(endpoint), {
      method: 'POST',
      body,
    })

    assertApiSuccess(response, fallbackError)

    const session = createSessionFromApiData(response.data, fallback)
    if (!session) throw new Error('Login succeeded, but the server did not return an access token.')
    if (options.isNewAccount !== undefined) session.isNewAccount = options.isNewAccount

    applyAuthSession(session)
    persistAuthSession(session)
    handleAuthTrackingSuccess(session, response.data)
    await refreshUserProfile({ silent: true })
    if (options.reload !== false) reloadPageAfterAuthSuccess()
    return session
  } catch (error) {
    const message = toastApiError(error, fallbackError)
    authError.value = message
    throw new Error(message)
  } finally {
    authPending.value = false
  }
}

async function sendEmailCode(params: EmailCodeParams, fallbackError: string) {
  authPending.value = true
  authError.value = null

  try {
    const response = await $fetch<ApiEnvelope>(createApiUrl('/auth/v1/email/code'), {
      method: 'POST',
      body: {
        email: params.email.trim(),
        pkg: getPublicAuthPkg(),
        purpose: params.purpose ?? EMAIL_CODE_PURPOSE.REGISTER,
      },
    })

    assertApiSuccess(response, fallbackError)
    return response
  } catch (error) {
    const message = toastApiError(error, fallbackError)
    authError.value = message
    throw new Error(message)
  } finally {
    authPending.value = false
  }
}

function createGoogleSignInState() {
  if (import.meta.client && window.crypto?.randomUUID) return window.crypto.randomUUID()
  return `google-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function normalizeFallbackEmailGetter(fallbackEmail: GoogleSignInButtonOptions['fallbackEmail']) {
  return typeof fallbackEmail === 'function' ? fallbackEmail : () => fallbackEmail || ''
}

function clearGoogleSignInHandler(state: string) {
  const handler = googleSignInHandlers.get(state)
  if (handler?.timeout) clearTimeout(handler.timeout)
  googleSignInHandlers.delete(state)
}

function setGoogleSignInHandler(target: HTMLElement, state: string, handler: Omit<GoogleSignInHandler, 'timeout'>) {
  const previousState = googleSignInElementStates.get(target)
  if (previousState) clearGoogleSignInHandler(previousState)

  const timeout = setTimeout(() => {
    clearGoogleSignInHandler(state)
  }, GOOGLE_SIGN_IN_HANDLER_TTL_MS)

  googleSignInElementStates.set(target, state)
  googleSignInHandlers.set(state, {
    ...handler,
    timeout,
  })
  latestGoogleSignInState = state
}

async function submitGoogleIdToken(googleIdToken: string, fallbackEmail = '') {
  const attribution = buildRegisterAttribution()

  return await submitApiAuthRequest('/auth/v1/login/google', {
    google_id_token: googleIdToken,
    ...(attribution ? { attribution } : {}),
    pkg: getPublicAuthPkg(),
  }, {
    authMethod: 'google',
    email: fallbackEmail.trim(),
    user: null,
  }, 'Google login failed. Please try again.', { reload: false })
}

function getGoogleRedirectUri() {
  return `${window.location.origin}/auth/google/callback`
}

async function handleGoogleCredentialResponse(response: GoogleCredentialResponse, fallbackEmail = '') {
  if (!response.credential) {
    throw new Error('Google did not return an ID token.')
  }

  return await submitGoogleIdToken(response.credential, fallbackEmail)
}

function handleRenderedGoogleCredential(response: GoogleCredentialResponse) {
  const state = response.state || ''
  const fallbackState = !state && latestGoogleSignInState ? latestGoogleSignInState : ''
  const handlers = state
    ? googleSignInHandlers.get(state)
    : fallbackState
      ? googleSignInHandlers.get(fallbackState)
      : undefined

  if (state) clearGoogleSignInHandler(state)
  else if (fallbackState) clearGoogleSignInHandler(fallbackState)

  const fallbackEmail = handlers?.fallbackEmail() || ''
  const credentialHandler = handlers?.onCredential
  authPending.value = true
  authError.value = null

  const credentialPromise = credentialHandler
    ? credentialHandler(response, fallbackEmail)
    : handleGoogleCredentialResponse(response, fallbackEmail)

  void credentialPromise
    .then((session) => {
      if (!session) return
      if (handlers?.onSuccess) {
        handlers.onSuccess(session)
        return
      }
      if (import.meta.client) window.dispatchEvent(new CustomEvent('spinbison:auth-success'))
    })
    .catch((error) => {
      const normalizedError = error instanceof Error ? error : new Error('Google login failed. Please try again.')
      authError.value = normalizedError.message
      handlers?.onError?.(normalizedError)
    })
    .finally(() => {
      authPending.value = false
    })
}

function loadGoogleIdentityScript() {
  if (!import.meta.client) return Promise.reject(new Error('Google login only works in the browser.'))
  if (window.google?.accounts?.id) return Promise.resolve()
  if (googleIdentityScriptPromise) return googleIdentityScriptPromise

  googleIdentityScriptPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_IDENTITY_SCRIPT_SRC}"]`)

    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(), { once: true })
      existingScript.addEventListener('error', () => reject(new Error('Failed to load Google login.')), { once: true })
      return
    }

    const script = document.createElement('script')
    script.src = GOOGLE_IDENTITY_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load Google login.'))
    document.head.appendChild(script)
  })

  return googleIdentityScriptPromise
}

async function renderGoogleSignInButton(target: HTMLElement, options: GoogleSignInButtonOptions = {}) {
  const clientId = getGoogleClientId(useRuntimeConfig().public.googleClientId)

  if (typeof clientId !== 'string' || !clientId) {
    const message = 'Google login is not configured. Please set NUXT_PUBLIC_GOOGLE_CLIENT_ID.'
    authError.value = message
    throw new Error(message)
  }

  await loadGoogleIdentityScript()

  const googleIdentity = window.google?.accounts?.id

  if (!googleIdentity) {
    throw new Error('Google login is unavailable.')
  }

  const state = createGoogleSignInState()
  setGoogleSignInHandler(target, state, {
    fallbackEmail: normalizeFallbackEmailGetter(options.fallbackEmail),
    onCredential: options.onCredential,
    onError: options.onError,
    onSuccess: options.onSuccess,
  })

  target.innerHTML = ''
  if (options.uxMode === 'redirect' && import.meta.client) {
    window.sessionStorage.setItem(GOOGLE_REDIRECT_STATE_KEY, state)
    window.sessionStorage.setItem(GOOGLE_REDIRECT_EMAIL_KEY, normalizeFallbackEmailGetter(options.fallbackEmail)())
  }

  googleIdentity.initialize({
    auto_select: false,
    cancel_on_tap_outside: true,
    client_id: clientId,
    callback: handleRenderedGoogleCredential,
    login_uri: options.uxMode === 'redirect' && import.meta.client ? getGoogleRedirectUri() : undefined,
    state,
    use_fedcm_for_button: options.useFedcmForButton ?? false,
    ux_mode: options.uxMode ?? 'popup',
  })
  googleIdentity.disableAutoSelect?.()
  googleIdentity.renderButton(target, {
    logo_alignment: 'left',
    shape: 'pill',
    size: 'large',
    text: 'continue_with',
    theme: 'outline',
    type: 'standard',
    width: '100%',
    ...options.button,
    state,
  })
}

async function requestGoogleIdToken(clientId: string, loginHint = '') {
  await loadGoogleIdentityScript()

  return await new Promise<string>((resolve, reject) => {
    const googleIdentity = window.google?.accounts?.id

    if (!googleIdentity) {
      reject(new Error('Google login is unavailable.'))
      return
    }

    let settled = false
    const timeout = window.setTimeout(() => {
      if (settled) return
      settled = true
      googleIdentity.cancel()
      reject(new Error('Google login was cancelled or blocked. Please try again.'))
    }, 90_000)

    googleIdentity.initialize({
      auto_select: false,
      cancel_on_tap_outside: true,
      client_id: clientId,
      login_hint: loginHint.trim() || undefined,
      callback: (response) => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)

        if (!response.credential) {
          reject(new Error('Google did not return an ID token.'))
          return
        }

        resolve(response.credential)
      },
    })

    googleIdentity.prompt((notification) => {
      if (settled) return

      const reason = notification.getNotDisplayedReason?.()
        || notification.getSkippedReason?.()
        || notification.getDismissedReason?.()

      if (notification.isNotDisplayed?.() || notification.isSkippedMoment?.() || notification.isDismissedMoment?.()) {
        settled = true
        window.clearTimeout(timeout)
        reject(new Error(reason ? `Google login was not completed: ${reason}.` : 'Google login was not completed.'))
      }
    })
  })
}

export function useAuth() {
  const config = useRuntimeConfig()

  async function loginWithPassword(params: PasswordLoginParams, options: { reload?: boolean } = {}) {
    const email = params.email.trim()

    return await submitApiAuthRequest('/auth/v1/login/email', {
      email,
      password: params.password,
      pkg: getPublicAuthPkg(),
    }, {
      authMethod: 'password',
      email,
    }, 'Login failed. Please check your email and password.', options)
  }

  async function registerWithPassword(params: RegisterParams, options: { reload?: boolean } = {}) {
    const email = params.email.trim()
    const displayName = params.displayName?.trim() ?? ''
    const attribution = buildRegisterAttribution()

    return await submitApiAuthRequest('/auth/v1/register/email', {
      ...(attribution ? { attribution } : {}),
      code: params.code.trim(),
      display_name: displayName,
      email,
      password: params.password,
      pkg: getPublicAuthPkg(),
    }, {
      authMethod: 'register',
      displayName,
      email,
    }, 'Registration failed. Please try again.', options)
  }

  async function sendRegisterEmailCode(params: EmailCodeParams) {
    return await sendEmailCode({
      email: params.email,
      purpose: params.purpose ?? EMAIL_CODE_PURPOSE.REGISTER,
    }, 'Unable to send verification code.')
  }

  async function sendForgotPasswordEmailCode(email: string) {
    return await sendEmailCode({
      email,
      purpose: EMAIL_CODE_PURPOSE.FORGOT_PASSWORD,
    }, 'Unable to send password reset code.')
  }

  async function resetForgotPassword(params: ForgotPasswordResetParams) {
    authPending.value = true
    authError.value = null

    try {
      const response = await $fetch<ApiEnvelope>(createApiUrl('/auth/v1/password/forgot/reset'), {
        method: 'POST',
        body: {
          code: params.code.trim(),
          email: params.email.trim(),
          new_password: params.newPassword,
          pkg: getPublicAuthPkg(),
        },
      })

      assertApiSuccess(response, 'Unable to reset password.')
      return response
    } catch (error) {
      const message = toastApiError(error, 'Unable to reset password.')
      authError.value = message
      throw new Error(message)
    } finally {
      authPending.value = false
    }
  }

  async function loginWithGoogle(loginHint = '') {
    const clientId = getGoogleClientId(config.public.googleClientId)

    if (typeof clientId !== 'string' || !clientId) {
      const message = 'Google login is not configured. Please set NUXT_PUBLIC_GOOGLE_CLIENT_ID.'
      authError.value = message
      throw new Error(message)
    }

    authPending.value = true
    authError.value = null

    try {
      const googleIdToken = await requestGoogleIdToken(clientId, loginHint)
      return await submitGoogleIdToken(googleIdToken, loginHint)
    } catch (error) {
      const message = toastApiError(error, 'Google login failed. Please try again.')
      authError.value = message
      throw new Error(message)
    } finally {
      authPending.value = false
    }
  }

  function startGoogleRedirectLogin(loginHint = '') {
    const clientId = getGoogleClientId(config.public.googleClientId)

    if (typeof clientId !== 'string' || !clientId) {
      const message = 'Google login is not configured. Please set NUXT_PUBLIC_GOOGLE_CLIENT_ID.'
      authError.value = message
      throw new Error(message)
    }

    if (!import.meta.client) {
      throw new Error('Google login only works in the browser.')
    }

    const state = createGoogleSignInState()
    const nonce = createGoogleSignInState()
    const normalizedLoginHint = loginHint.trim()

    window.sessionStorage.setItem(GOOGLE_REDIRECT_STATE_KEY, state)
    window.sessionStorage.setItem(GOOGLE_REDIRECT_NONCE_KEY, nonce)
    window.sessionStorage.setItem(GOOGLE_REDIRECT_EMAIL_KEY, normalizedLoginHint)

    const params = new URLSearchParams({
      client_id: clientId,
      nonce,
      prompt: 'select_account',
      redirect_uri: getGoogleRedirectUri(),
      response_type: 'id_token',
      scope: 'openid email profile',
      state,
    })

    if (normalizedLoginHint) params.set('login_hint', normalizedLoginHint)

    window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
  }

  async function completeGoogleRedirectLogin(params: { credential: string; state?: string }) {
    const expectedState = import.meta.client ? window.sessionStorage.getItem(GOOGLE_REDIRECT_STATE_KEY) || '' : ''
    const fallbackEmail = import.meta.client ? window.sessionStorage.getItem(GOOGLE_REDIRECT_EMAIL_KEY) || '' : ''
    const attribution = buildRegisterAttribution()

    if (expectedState && params.state && expectedState !== params.state) {
      throw new Error('Google login state did not match. Please try again.')
    }

    authPending.value = true
    authError.value = null

    try {
      const session = await submitApiAuthRequest('/auth/v1/login/google', {
        google_id_token: params.credential,
        ...(attribution ? { attribution } : {}),
        pkg: getPublicAuthPkg(),
      }, {
        authMethod: 'google',
        email: fallbackEmail,
        user: null,
      }, 'Google login failed. Please try again.', { reload: false })

      if (import.meta.client) {
        window.sessionStorage.removeItem(GOOGLE_REDIRECT_STATE_KEY)
        window.sessionStorage.removeItem(GOOGLE_REDIRECT_EMAIL_KEY)
        window.sessionStorage.removeItem(GOOGLE_REDIRECT_NONCE_KEY)
        window.dispatchEvent(new CustomEvent('spinbison:auth-success'))
      }

      return session
    } catch (error) {
      const message = toastApiError(error, 'Google login failed. Please try again.')
      authError.value = message
      throw new Error(message)
    } finally {
      authPending.value = false
    }
  }

  async function forgotPassword(email: string) {
    return await sendForgotPasswordEmailCode(email)
  }

  async function changePassword(params: ChangePasswordParams) {
    if (!authToken.value) {
      throw new Error('Your session has expired. Please log in again.')
    }

    changePasswordPending.value = true
    authError.value = null

    try {
      await ensureFreshAuthToken()

      const token = authToken.value
      if (!token) throw new Error('Your session has expired. Please log in again.')

      const response = await $fetch<ApiEnvelope>(createApiUrl('/auth/v1/password/change'), {
        method: 'POST',
        headers: {
          Authorization: createAuthorizationHeader(token, authTokenType.value),
        },
        body: {
          new_password: params.newPassword,
          old_password: params.oldPassword,
        },
      })

      assertApiSuccess(response, 'Unable to change password.')
      mergeAuthUserPatch({ passwordSet: true })
      return response
    } catch (error) {
      const message = toastApiError(error, 'Unable to change password.')
      authError.value = message
      throw new Error(message)
    } finally {
      changePasswordPending.value = false
    }
  }

  async function logout() {
    const token = authToken.value

    if (!token) {
      clearLocalAuthSession()
      return
    }

    authPending.value = true
    authError.value = null

    try {
      const response = await $fetch<ApiEnvelope>(createApiUrl('/auth/v1/logout'), {
        method: 'POST',
        headers: {
          Authorization: createAuthorizationHeader(token, authTokenType.value),
        },
      })

      assertApiSuccess(response, 'Logout failed. Please try again.')
      clearLocalAuthSession()
    } catch (error) {
      clearLocalAuthSession()
      const message = getApiErrorMessage(error, 'Signed out locally. The server logout request did not complete.')
      authError.value = message
      return
    } finally {
      authPending.value = false
    }
  }

  function resetAuthState() {
    authPending.value = false
    authError.value = null
  }

  if (import.meta.client && !authRestoreStarted) {
    authRestoreStarted = true
    const initializeClientAuth = () => {
      if (authReady.value) return
      const restoredSession = restoreAuthSession()
      authReady.value = true

      if (restoredSession) {
        void ensureFreshAuthToken(60, { silent: true }).catch(() => {})
        void refreshUserProfile({ silent: true })
      }
    }
    const nuxtApp = useNuxtApp()
    if (nuxtApp.isHydrating) nuxtApp.hook('app:mounted', initializeClientAuth)
    else initializeClientAuth()
  } else if (!import.meta.client) {
    authReady.value = true
  }

  return {
    user,
    authReady,
    authPending,
    authError,
    authToken,
    authMethod,
    authState,
    authTokenType,
    authExpiresIn,
    authRefreshToken,
    authAccessExpiresAt,
    authRefreshExpiresAt,
    authIsNewAccount,
    authUserKey,
    changePassword,
    changePasswordPending,
    completeGoogleRedirectLogin,
    ensureFreshAuthToken,
    forgotPassword,
    loginWithGoogle,
    loginWithPassword,
    logout,
    mergeAuthUserPatch,
    renderGoogleSignInButton,
    refreshAuthToken,
    refreshUserProfile,
    registerWithPassword,
    resetForgotPassword,
    resetAuthState,
    sendForgotPasswordEmailCode,
    sendRegisterEmailCode,
    startGoogleRedirectLogin,
  }
}
