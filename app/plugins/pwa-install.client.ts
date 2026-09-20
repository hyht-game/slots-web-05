import { REWARD_TYPE } from '~/constants/reward-types'
import type { ClaimRewardItem } from '~/api/usePlayerHall'

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function formatInstallRewardAmount(value: unknown) {
  const amount = getNumber(value)
  if (amount === null) return ''

  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}

function getInstallRewardMeta(type: unknown) {
  const rewardType = getNumber(type)
  if (rewardType === REWARD_TYPE.GC) return { icon: '/icons/icon-gc.webp', label: 'GC' }
  if (rewardType === REWARD_TYPE.SC) return { icon: '/icons/icon-sc.webp', label: 'SC' }
  return null
}

// 领取接口返回 rewards 时优先展示真实奖励；如果接口没有返回明细，则用 tbpackage.install 作为兜底展示。
function formatInstallRewardModalRewards(rewards: ClaimRewardItem[], fallbackScAmount: number) {
  const formattedRewards = rewards
    .map(reward => {
      const amount = formatInstallRewardAmount(reward.num)
      const meta = getInstallRewardMeta(reward.type)
      if (!amount || !meta) return null

      return {
        amount,
        icon: meta.icon,
        label: meta.label,
      }
    })
    .filter((reward): reward is { amount: string; icon: string; label: string } => Boolean(reward))

  const fallbackAmount = formatInstallRewardAmount(fallbackScAmount)
  return formattedRewards.length
    ? formattedRewards
    : fallbackAmount
      ? [{ amount: fallbackAmount, icon: '/icons/icon-sc.webp', label: 'SC' }]
      : []
}

export default defineNuxtPlugin(() => {
  if (!import.meta.client) return

  const PWA_INSTALLED_STORAGE_KEY = 'hyht-pwa-installed'
  const PWA_INSTALLED_RECORD_VERSION = 2
  const PWA_INSTALL_REWARD_PENDING_STORAGE_KEY = 'hyht-pwa-install-reward-pending'
  const PWA_INSTALL_REWARD_CLAIMED_USERS_STORAGE_KEY = 'hyht-pwa-install-reward-claimed-users'
  // 多个标签页或 PWA/浏览器同时打开时，可能一起发现 pending 并调用领取接口，这里用短锁防止重复领取。
  const PWA_INSTALL_REWARD_CLAIM_LOCK_STORAGE_KEY = 'hyht-pwa-install-reward-claim-lock'
  const PWA_INSTALL_REWARD_CLAIM_LOCK_TTL = 30000
  const appWindow = window as Window & {
    // 提前捕获的 beforeinstallprompt 事件，用户点击下载按钮时会消费它。
    __hyhtDeferredInstallPrompt?: Event | null
    // 防止 head 里的 capture 脚本重复绑定。
    __hyhtPwaCaptureBound?: boolean
    // 防止当前 Nuxt 插件重复绑定事件。
    __hyhtPwaInstallBound?: boolean
    // 当前浏览器维度是否已安装 PWA。
    __hyhtPwaInstalled?: boolean
    // 是否已经捕获到可展示的安装 prompt。
    __hyhtPwaPromptReady?: boolean
  }
  const appNavigator = window.navigator as Navigator & {
    // Web Locks 是浏览器级跨标签页锁；支持时优先使用它，比 localStorage 兜底锁更稳。
    locks?: {
      request: <T>(
        name: string,
        options: { ifAvailable?: boolean; mode?: 'exclusive' | 'shared' },
        callback: (lock: unknown | null) => T | Promise<T>,
      ) => Promise<T>
    }
  }

  const isInstalled = useState<boolean>('pwa-install-installed', () => {
    return appWindow.__hyhtPwaInstalled ?? (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    )
  })
  const isSupported = useState<boolean>('pwa-install-supported', () => Boolean(appWindow.__hyhtPwaPromptReady))
  const isPromptReady = useState<boolean>('pwa-install-ready', () => Boolean(appWindow.__hyhtPwaPromptReady))
  const route = useRoute()
  const { authUserKey } = useAuth()
  const { packageConfig, refreshPackageConfig } = useGameConfig()
  const { claimReward, enterHall, hasClaimedInstallReward } = usePlayerHall()
  const { openInstallRewardClaimedModal } = useInstallRewardClaimedModal()
  const { toast } = useToast()
  if (appWindow.__hyhtPwaInstallBound) return
  appWindow.__hyhtPwaInstallBound = true
  let installRewardClaimPending = false
  let installRewardRetryTimer: number | null = null
  // 当前页面实例的锁 ID，只允许锁拥有者释放锁，避免误删其他标签页正在持有的锁。
  const installRewardClaimLockId = `${Date.now()}-${Math.random().toString(36).slice(2)}`

  function isPlayRoute() {
    return route.path.startsWith('/play/')
  }

  function hasLocalInstalledFlag() {
    const rawValue = window.localStorage.getItem(PWA_INSTALLED_STORAGE_KEY)
    if (!rawValue) return false
    if (rawValue === '1') return false

    try {
      const record = JSON.parse(rawValue) as { installed?: boolean, version?: number }
      return record.version === PWA_INSTALLED_RECORD_VERSION && record.installed === true
    }
    catch {
      return false
    }
  }

  function writeLocalInstalledFlag() {
    window.localStorage.setItem(PWA_INSTALLED_STORAGE_KEY, JSON.stringify({
      installed: true,
      recordedAt: Date.now(),
      version: PWA_INSTALLED_RECORD_VERSION,
    }))
  }

  function getStorageRecord<T>(key: string, fallback: T): T {
    const rawValue = window.localStorage.getItem(key)
    if (!rawValue) return fallback

    try {
      const parsed = JSON.parse(rawValue)
      return parsed && typeof parsed === 'object' ? parsed as T : fallback
    } catch {
      return fallback
    }
  }

  function getInstallRewardClaimedUsers() {
    return getStorageRecord<Record<string, number>>(PWA_INSTALL_REWARD_CLAIMED_USERS_STORAGE_KEY, {})
  }

  function markInstallRewardClaimedForUser(userKey = authUserKey.value) {
    if (!userKey) return
    const claimedUsers = getInstallRewardClaimedUsers()
    claimedUsers[userKey] = Date.now()
    window.localStorage.setItem(PWA_INSTALL_REWARD_CLAIMED_USERS_STORAGE_KEY, JSON.stringify(claimedUsers))
  }

  function hasLocalInstallRewardClaimedForUser(userKey = authUserKey.value) {
    return Boolean(userKey && getInstallRewardClaimedUsers()[userKey])
  }

  function getPendingInstallRewardClaim() {
    const rawValue = window.localStorage.getItem(PWA_INSTALL_REWARD_PENDING_STORAGE_KEY)
    if (!rawValue) return null

    if (rawValue === '1') {
      return { installAt: 0, nextRetryAt: 0, userKey: '' }
    }

    try {
      const pendingClaim = JSON.parse(rawValue) as { installAt?: unknown; nextRetryAt?: unknown; userKey?: unknown }
      return {
        installAt: typeof pendingClaim.installAt === 'number' ? pendingClaim.installAt : 0,
        nextRetryAt: typeof pendingClaim.nextRetryAt === 'number' ? pendingClaim.nextRetryAt : 0,
        userKey: typeof pendingClaim.userKey === 'string' ? pendingClaim.userKey : '',
      }
    } catch {
      return null
    }
  }

  function hasPendingInstallRewardClaim() {
    const pendingClaim = getPendingInstallRewardClaim()
    if (!pendingClaim) return false
    if (pendingClaim.nextRetryAt > Date.now()) return false
    if (!authUserKey.value) return true
    return !pendingClaim.userKey || pendingClaim.userKey === authUserKey.value
  }

  function markInstallRewardClaimPending() {
    // appinstalled 后先标记待领取；如果当时未登录或大厅接口失败，后续登录/状态更新时还能继续补领。
    window.localStorage.setItem(PWA_INSTALL_REWARD_PENDING_STORAGE_KEY, JSON.stringify({
      installAt: Date.now(),
      nextRetryAt: 0,
      userKey: authUserKey.value || '',
    }))
  }

  function clearInstallRewardClaimPending() {
    stopInstallRewardRetryTimer()
    window.localStorage.removeItem(PWA_INSTALL_REWARD_PENDING_STORAGE_KEY)
  }

  function bindPendingInstallRewardClaimToCurrentUser() {
    const pendingClaim = getPendingInstallRewardClaim()
    if (!pendingClaim || pendingClaim.userKey || !authUserKey.value) return

    window.localStorage.setItem(PWA_INSTALL_REWARD_PENDING_STORAGE_KEY, JSON.stringify({
      ...pendingClaim,
      installAt: pendingClaim.installAt || Date.now(),
      nextRetryAt: pendingClaim.nextRetryAt || 0,
      userKey: authUserKey.value,
    }))
  }

  function deferInstallRewardClaimRetry(delayMs = 5 * 60 * 1000) {
    const pendingClaim = getPendingInstallRewardClaim()
    if (!pendingClaim) return

    const nextRetryAt = Date.now() + delayMs
    window.localStorage.setItem(PWA_INSTALL_REWARD_PENDING_STORAGE_KEY, JSON.stringify({
      ...pendingClaim,
      installAt: pendingClaim.installAt || Date.now(),
      nextRetryAt,
    }))
    scheduleInstallRewardRetry(nextRetryAt)
  }

  function stopInstallRewardRetryTimer() {
    if (installRewardRetryTimer === null) return
    window.clearTimeout(installRewardRetryTimer)
    installRewardRetryTimer = null
  }

  function scheduleInstallRewardRetry(nextRetryAt: number) {
    stopInstallRewardRetryTimer()
    if (isPlayRoute() || !Number.isFinite(nextRetryAt) || nextRetryAt <= 0) return

    const delayMs = Math.max(0, nextRetryAt - Date.now())
    installRewardRetryTimer = window.setTimeout(() => {
      installRewardRetryTimer = null
      void claimInstallRewardAfterInstalled()
    }, delayMs)
  }

  function syncInstallRewardRetryTimer() {
    if (isPlayRoute()) {
      stopInstallRewardRetryTimer()
      return
    }
    const pendingClaim = getPendingInstallRewardClaim()
    if (!pendingClaim?.nextRetryAt) {
      stopInstallRewardRetryTimer()
      return
    }

    scheduleInstallRewardRetry(pendingClaim.nextRetryAt)
  }

  function getInstallRewardClaimLock() {
    const rawLock = window.localStorage.getItem(PWA_INSTALL_REWARD_CLAIM_LOCK_STORAGE_KEY)
    if (!rawLock) return null

    try {
      // localStorage 兜底锁带过期时间，避免页面异常关闭后永久阻塞领取。
      const lock = JSON.parse(rawLock) as { expiresAt?: unknown; id?: unknown }
      const expiresAt = typeof lock.expiresAt === 'number' ? lock.expiresAt : 0
      const id = typeof lock.id === 'string' ? lock.id : ''
      return { expiresAt, id }
    } catch {
      return null
    }
  }

  function acquireInstallRewardClaimLock() {
    const now = Date.now()
    const existingLock = getInstallRewardClaimLock()
    // 其他页面实例正在领取时，当前实例直接跳过；pending 会保留，失败后仍可重试。
    if (existingLock && existingLock.expiresAt > now && existingLock.id !== installRewardClaimLockId) return false

    const nextLock = {
      expiresAt: now + PWA_INSTALL_REWARD_CLAIM_LOCK_TTL,
      id: installRewardClaimLockId,
    }
    window.localStorage.setItem(PWA_INSTALL_REWARD_CLAIM_LOCK_STORAGE_KEY, JSON.stringify(nextLock))

    const storedLock = getInstallRewardClaimLock()
    return storedLock?.id === installRewardClaimLockId
  }

  function releaseInstallRewardClaimLock() {
    const existingLock = getInstallRewardClaimLock()
    if (existingLock?.id === installRewardClaimLockId) {
      window.localStorage.removeItem(PWA_INSTALL_REWARD_CLAIM_LOCK_STORAGE_KEY)
    }
  }

  function isAlreadyClaimedRewardError(error: unknown) {
    const code = typeof error === 'object' && error ? (error as { code?: unknown }).code : null
    // 后端已领取错误码按成功收尾，避免 pending 残留导致刷新后反复打领取接口。
    if (code === 2003 || code === '2003') return true

    const message = error instanceof Error ? error.message : ''
    return /already\s+(been\s+)?claimed/i.test(message)
  }

  function getClaimRewardBusinessErrorCode(error: unknown) {
    if (typeof error !== 'object' || !error) return null
    const code = (error as { code?: unknown }).code
    if (typeof code === 'number' && Number.isFinite(code)) return code
    if (typeof code === 'string' && code.trim()) {
      const parsed = Number(code)
      return Number.isFinite(parsed) ? parsed : null
    }
    return null
  }

  async function runInstallRewardClaimWithLock(callback: () => Promise<void>) {
    if (appNavigator.locks?.request) {
      // Chrome/Edge 等支持 Web Locks 的环境，用浏览器原生互斥锁覆盖多标签页和 PWA 窗口场景。
      await appNavigator.locks.request('spinbison-install-reward-claim', { ifAvailable: true, mode: 'exclusive' }, async lock => {
        if (!lock) return
        await callback()
      })
      return
    }

    if (!acquireInstallRewardClaimLock()) return

    try {
      await callback()
    } finally {
      releaseInstallRewardClaimLock()
    }
  }

  async function executeInstallRewardClaim() {
    if (isPlayRoute() || !hasPendingInstallRewardClaim() || !authUserKey.value || installRewardClaimPending) return

    bindPendingInstallRewardClaimToCurrentUser()

    if (hasClaimedInstallReward.value || hasLocalInstallRewardClaimedForUser()) {
      clearInstallRewardClaimPending()
      return
    }

    installRewardClaimPending = true

    try {
      try {
        // 领取前强制刷新大厅状态，确认 claimed_reward_types 中没有下载奖励，防止本地状态过期。
        await enterHall({ silent: true, userKey: authUserKey.value })
      } catch {
        // 状态不明确时不领取，保留待领取标记，后续再重试。
        return
      }

      if (hasClaimedInstallReward.value) {
        markInstallRewardClaimedForUser()
        clearInstallRewardClaimPending()
        return
      }

      await refreshPackageConfig().catch(() => undefined)
      // 下载奖励约定 type=1；接口返回大厅同结构数据，claimReward 会同步钱包和 claimed_reward_types。
      const result = await claimReward({ silent: true, type: 1, userKey: authUserKey.value })
      markInstallRewardClaimedForUser()
      clearInstallRewardClaimPending()
      openInstallRewardClaimedModal(formatInstallRewardModalRewards(result.rewards, packageConfig.value.installReward))
    } catch (error) {
      if (isAlreadyClaimedRewardError(error)) {
        markInstallRewardClaimedForUser()
        clearInstallRewardClaimPending()
        return
      }

      if (getClaimRewardBusinessErrorCode(error) !== null) {
        deferInstallRewardClaimRetry()
        return
      }

      deferInstallRewardClaimRetry()
      toast('Unable to claim install reward. Please try again later.', 'error')
    } finally {
      installRewardClaimPending = false
    }
  }

  async function claimInstallRewardAfterInstalled() {
    if (isPlayRoute() || !hasPendingInstallRewardClaim() || !authUserKey.value || installRewardClaimPending) return
    await runInstallRewardClaimWithLock(executeInstallRewardClaim)
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    appWindow.__hyhtDeferredInstallPrompt = event
    isSupported.value = true
    isPromptReady.value = true
  })

  window.addEventListener('appinstalled', () => {
    appWindow.__hyhtDeferredInstallPrompt = null
    isPromptReady.value = false
    isInstalled.value = true
    appWindow.__hyhtPwaInstalled = true
    writeLocalInstalledFlag()
    // 只有真实安装完成事件才进入领取流程，点击下载按钮本身不会调用领取接口。
    markInstallRewardClaimPending()
    void claimInstallRewardAfterInstalled()
  })

  const displayMode = window.matchMedia('(display-mode: standalone)')
  const isStandaloneInstalled = () => displayMode.matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true

  const syncInstalledState = () => {
    const installedByStandalone = isStandaloneInstalled()
    isInstalled.value = hasLocalInstalledFlag() || installedByStandalone
    appWindow.__hyhtPwaInstalled = isInstalled.value
    isPromptReady.value = Boolean(appWindow.__hyhtDeferredInstallPrompt)
    isSupported.value = Boolean(appWindow.__hyhtDeferredInstallPrompt)

    if (installedByStandalone) {
      // 手动添加到桌面后重新打开时，只标记已安装；是否领取仍依赖 appinstalled 写入的 pending。
      writeLocalInstalledFlag()
    }
  }

  syncInstalledState()
  syncInstallRewardRetryTimer()
  void claimInstallRewardAfterInstalled()
  displayMode.addEventListener?.('change', syncInstalledState)
  watch([authUserKey, hasClaimedInstallReward], () => {
    if (hasClaimedInstallReward.value) {
      markInstallRewardClaimedForUser()
      clearInstallRewardClaimPending()
      return
    }

    void claimInstallRewardAfterInstalled()
  })
  watch(() => route.path, (path, previousPath) => {
    if (path.startsWith('/play/')) {
      stopInstallRewardRetryTimer()
      return
    }

    if (path === previousPath) return
    syncInstallRewardRetryTimer()
    void claimInstallRewardAfterInstalled()
  })
})
