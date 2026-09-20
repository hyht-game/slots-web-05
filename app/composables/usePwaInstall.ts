// Chrome/Edge 等浏览器在 PWA 可安装时触发的事件；必须先缓存事件，用户点击 Install 时再调用 prompt。
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

// PWA 安装动作的统一结果，供按钮点击逻辑决定展示 toast 还是安装引导。
export type PwaInstallResult = 'installed' | 'dismissed' | 'unavailable' | 'already-installed'

// 挂在 window 上的 PWA 状态，pwa-install-capture.js 会比 Nuxt 更早写入这些字段。
type PwaInstallWindow = Window & {
  // 缓存 beforeinstallprompt 事件，避免事件触发时 Vue 还没挂载导致丢失。
  __hyhtDeferredInstallPrompt?: BeforeInstallPromptEvent | null
  // 当前浏览器是否认为 PWA 已安装。
  __hyhtPwaInstalled?: boolean
}

// 不同浏览器暴露的 PWA 能力字段不完全一致，这里做兼容类型。
type PwaInstallNavigator = Navigator & {
  // iOS Safari 添加到主屏幕后会通过 standalone 判断。
  standalone?: boolean
  // Chromium 可用来检测相关应用是否已安装。
  getInstalledRelatedApps?: () => Promise<unknown[]>
}

const PWA_INSTALLED_STORAGE_KEY = 'hyht-pwa-installed'
const PWA_INSTALLED_RECORD_VERSION = 2

interface PwaInstalledRecord {
  installed: true
  recordedAt: number
  version: number
}

function isStandaloneDisplayMode() {
  if (!import.meta.client) return false
  const appNavigator = window.navigator as PwaInstallNavigator
  return window.matchMedia('(display-mode: standalone)').matches || appNavigator.standalone === true
}

function hasLocalInstalledFlag() {
  if (!import.meta.client) return false
  const rawValue = window.localStorage.getItem(PWA_INSTALLED_STORAGE_KEY)
  if (!rawValue) return false

  // The legacy boolean could survive after the app was removed and cannot be verified.
  if (rawValue === '1') return false

  try {
    const record = JSON.parse(rawValue) as Partial<PwaInstalledRecord>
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
  } satisfies PwaInstalledRecord))
}

function markPwaInstalled() {
  if (!import.meta.client) return
  writeLocalInstalledFlag()
  ;(window as PwaInstallWindow).__hyhtPwaInstalled = true
}

export function usePwaInstall() {
  const isInstalled = useState<boolean>('pwa-install-installed', () => false)
  const isSupported = useState<boolean>('pwa-install-supported', () => false)
  const isPromptReady = useState<boolean>('pwa-install-ready', () => false)

  const canInstall = computed(() => isPromptReady.value && !isInstalled.value)

  async function refreshInstalledState() {
    if (!import.meta.client) return isInstalled.value

    const appWindow = window as PwaInstallWindow
    const appNavigator = window.navigator as PwaInstallNavigator
    const locallyInstalled = hasLocalInstalledFlag() || isStandaloneDisplayMode()

    if (locallyInstalled) {
      isInstalled.value = true
      appWindow.__hyhtPwaInstalled = true
      return true
    }

    if (typeof appNavigator.getInstalledRelatedApps === 'function') {
      try {
        const relatedApps = await appNavigator.getInstalledRelatedApps()
        if (relatedApps.length > 0) {
          markPwaInstalled()
          isInstalled.value = true
          return true
        }
      }
      catch {
        // Unsupported or blocked in some browsers; fall through to the current state.
      }
    }

    isInstalled.value = false
    return false
  }

  async function promptInstall(): Promise<PwaInstallResult> {
    if (await refreshInstalledState()) return 'already-installed'
    if (!import.meta.client) return 'unavailable'

    const promptEvent = (window as PwaInstallWindow).__hyhtDeferredInstallPrompt
    if (!promptEvent) return 'unavailable';
    (window as PwaInstallWindow).__hyhtDeferredInstallPrompt = null
    isPromptReady.value = false

    try {
      await promptEvent.prompt()
      const choice = await promptEvent.userChoice

      if (choice.outcome === 'accepted') {
        return 'installed'
      }

      return 'dismissed'
    }
    catch {
      return 'unavailable'
    }
  }

  return {
    canInstall,
    isInstalled,
    isSupported,
    promptInstall,
    refreshInstalledState,
  }
}
