import { isMobileLikeBrowser } from '~/lib/utils'

type SpineOverlayElement = HTMLElement & { dispose?: () => void; dprScale?: number }

type SpineElement = HTMLElement & { dispose?: () => void }

type SpineOverlayAttributeValue = boolean | number | string | null | undefined

export interface SpineAssetSource {
  animation?: string
  animationBounds?: string
  loop?: boolean
  atlasUrl: string
  imageUrl?: string
  imageUrls?: string[]
  skeletonUrl: string
}

const SPINE_WEBCOMPONENTS_SCRIPT_URL = '/vendor/spine/spine-webcomponents-4.2.119.min.js'
const DEFAULT_SPINE_READY_TIMEOUT = 8000
const MOBILE_SPINE_ZOOM_PROTECTION_SCALE = 1.08
const MOBILE_SPINE_TEARDOWN_SETTLE_MS = 96
const SPINE_ORIENTATION_RECOVERY_DELAY_MS = 180
const SPINE_ORIENTATION_RECOVERY_RETRY_MS = 320
const DESKTOP_MODAL_SPINE_PRELOAD_TIMEOUT = 1800
const MAX_SPINE_DEVICE_PIXEL_RATIO = 2
const MAX_MOBILE_SPINE_DEVICE_PIXEL_RATIO = 1.5

export const DAILY_CHECKIN_SPINE_ASSET = {
  animation: '7Day_Part3_Ani',
  animationBounds: '7Day_Part3_Ani',
  atlasUrl: '/spine/daily-checkin/hero.atlas',
  imageUrl: '/spine/daily-checkin/hero.webp',
  skeletonUrl: '/spine/daily-checkin/hero.skel',
} satisfies SpineAssetSource

export const SAVINGS_CHARACTER_SPINE_ASSET = {
  animation: '2Idle',
  animationBounds: '2Idle',
  atlasUrl: '/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp.atlas',
  skeletonUrl: '/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp.skel',
  imageUrl: '/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp.webp',
  imageUrls: ['/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp.webp', '/spine/savings-p3/Jambox/CunQianGuan_P3_Zhu_Sp_2.webp'],
} satisfies SpineAssetSource

export const SAVINGS_BATTERY_SPINE_ASSET = {
  animation: '1DianChi3_Idle',
  animationBounds: '1DianChi3_Idle,2DianChi3_Full',
  atlasUrl: '/spine/savings-p3/DianChi/CunQianGuan_P3_DianChi.atlas',
  skeletonUrl: '/spine/savings-p3/DianChi/CunQianGuan_P3_DianChi.skel',
  imageUrl: '/spine/savings-p3/DianChi/CunQianGuan_P3_DianChi.webp',
} satisfies SpineAssetSource


export const QIANBAO_SPINE_ASSET = {
  animation: 'QianBao_Ani',
  animationBounds: 'QianBao_Ani',
  atlasUrl: '/spine/QianBao/QianBao.atlas',
  imageUrl: '/spine/QianBao/QianBao.webp',
  skeletonUrl: '/spine/QianBao/QianBao.skel',
} satisfies SpineAssetSource


export const TREASURE_VAULT_SPINE_ASSET = {
  animation: '1_Close',
  animationBounds: '1_Close',
  atlasUrl: '/spine/vault/VAULTSp.atlas',
  imageUrl: '/spine/vault/VAULTSp.webp',
  imageUrls: ['/spine/vault/VAULTSp.webp', '/spine/vault/VAULTSp_2.webp', '/spine/vault/VAULTSp_3.webp', '/spine/vault/VAULTSp_4.webp', '/spine/vault/VAULTSp_5.webp'],
  skeletonUrl: '/spine/vault/VAULTSp.skel',
} satisfies SpineAssetSource

export const BONUS_LADDER_TITLE_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/bonus-ladder/Logo/Bonus Ladder.atlas',
  imageUrl: '/spine/bonus-ladder/Logo/Bonus Ladder.webp',
  skeletonUrl: '/spine/bonus-ladder/Logo/Bonus Ladder.skel',
} satisfies SpineAssetSource

export const BONUS_LADDER_PAID_UI_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/bonus-ladder/Kuang/BonusKuang.atlas',
  imageUrl: '/spine/bonus-ladder/Kuang/BonusKuang.webp',
  skeletonUrl: '/spine/bonus-ladder/Kuang/BonusKuang.skel',
} satisfies SpineAssetSource

export const BONUS_LADDER_CLAIMABLE_UI_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/bonus-ladder/KuangPT/BonusPTKuang.atlas',
  imageUrl: '/spine/bonus-ladder/KuangPT/BonusPTKuang.webp',
  skeletonUrl: '/spine/bonus-ladder/KuangPT/BonusPTKuang.skel',
} satisfies SpineAssetSource


export const NEW_PLAYER_GIFT_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/SanXuanYi/SanXuanYi.atlas',
  imageUrl: '/spine/SanXuanYi/SanXuanYi.webp',
  imageUrls: [
    '/spine/SanXuanYi/SanXuanYi.webp',
    '/spine/SanXuanYi/SanXuanYi_2.webp',
    '/spine/SanXuanYi/SanXuanYi_3.webp',
  ],
  loop: false,
  skeletonUrl: '/spine/SanXuanYi/SanXuanYi.skel',
} satisfies SpineAssetSource

export const FORTUNE_DAY_BY_DAY_SPINE_ASSET = {
  animation: 'Idle',
  animationBounds: 'Idle',
  atlasUrl: '/spine/MeiRiCaiFu_DC/Fortune_Day_By_Day.atlas',
  imageUrl: '/spine/MeiRiCaiFu_DC/Fortune_Day_By_Day.webp',
  skeletonUrl: '/spine/MeiRiCaiFu_DC/Fortune_Day_By_Day.skel',
} satisfies SpineAssetSource

export const CARNIVAL_WHEEL_SWITCH_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/ZP_ZhuanHuan_DC/ZP_ZhuanHuan.atlas',
  imageUrl: '/spine/ZP_ZhuanHuan_DC/ZP_ZhuanHuan.webp',
  skeletonUrl: '/spine/ZP_ZhuanHuan_DC/ZP_ZhuanHuan.skel',
} satisfies SpineAssetSource

export const CARNIVAL_V3_BUTTON_SPINE_ASSET = {
  animation: '1Idle',
  animationBounds: '1Idle',
  atlasUrl: '/spine/carnival_v3/AnNiu/ZPAnNiu.atlas',
  imageUrl: '/spine/carnival_v3/AnNiu/ZPAnNiu.webp',
  skeletonUrl: '/spine/carnival_v3/AnNiu/ZPAnNiu.skel',
} satisfies SpineAssetSource

export const CARNIVAL_V3_SWITCH_SPINE_ASSET = {
  animation: '1Normal_Idle',
  animationBounds: '1Normal_Idle',
  atlasUrl: '/spine/carnival_v3/QieHuan/ZhuanPanQieHuan.atlas',
  imageUrl: '/spine/carnival_v3/QieHuan/ZhuanPanQieHuan.webp',
  skeletonUrl: '/spine/carnival_v3/QieHuan/ZhuanPanQieHuan.skel',
} satisfies SpineAssetSource

export const CARNIVAL_V3_CHEST_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/carnival_v3/XiangZi/ZhuanPanXiangZi.atlas',
  imageUrl: '/spine/carnival_v3/XiangZi/ZhuanPanXiangZi.webp',
  skeletonUrl: '/spine/carnival_v3/XiangZi/ZhuanPanXiangZi.skel',
} satisfies SpineAssetSource

export const CARNIVAL_NORMAL_BUTTON_SPINE_ASSET = {
  animation: 'Zhuan',
  animationBounds: 'Zhuan',
  atlasUrl: '/spine/zhuanpan_dc/PuTong/AnNiu/ZhuanPan_HZQ_PT_Sp.atlas',
  imageUrl: '/spine/zhuanpan_dc/PuTong/AnNiu/ZhuanPan_HZQ_PT_Sp.webp',
  skeletonUrl: '/spine/zhuanpan_dc/PuTong/AnNiu/ZhuanPan_HZQ_PT_Sp.skel',
} satisfies SpineAssetSource

export const CARNIVAL_NORMAL_LIGHT_SPINE_ASSET = {
  animation: 'Idle',
  animationBounds: 'Idle,Zhuan',
  atlasUrl: '/spine/zhuanpan_dc/PuTong/Deng/ZhuanPan_HZQ_PT_Sp.atlas',
  imageUrl: '/spine/zhuanpan_dc/PuTong/Deng/ZhuanPan_HZQ_PT_Sp.webp',
  skeletonUrl: '/spine/zhuanpan_dc/PuTong/Deng/ZhuanPan_HZQ_PT_Sp.skel',
} satisfies SpineAssetSource

export const CARNIVAL_PREMIUM_BUTTON_SPINE_ASSET = {
  animation: 'Zhuan',
  animationBounds: 'Zhuan',
  atlasUrl: '/spine/zhuanpan_dc/Vip/AnNiu/ZhuanPan_HZQ_VIP_Sp.atlas',
  imageUrl: '/spine/zhuanpan_dc/Vip/AnNiu/ZhuanPan_HZQ_VIP_Sp.webp',
  skeletonUrl: '/spine/zhuanpan_dc/Vip/AnNiu/ZhuanPan_HZQ_VIP_Sp.skel',
} satisfies SpineAssetSource

export const CARNIVAL_PREMIUM_LIGHT_SPINE_ASSET = {
  animation: 'Idle',
  animationBounds: 'Idle,Zhuan',
  atlasUrl: '/spine/zhuanpan_dc/Vip/Deng/ZhuanPan_HZQ_VIP_Sp.atlas',
  imageUrl: '/spine/zhuanpan_dc/Vip/Deng/ZhuanPan_HZQ_VIP_Sp.webp',
  skeletonUrl: '/spine/zhuanpan_dc/Vip/Deng/ZhuanPan_HZQ_VIP_Sp.skel',
} satisfies SpineAssetSource

export const CARNIVAL_PREMIUM_CHEST_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/ZP_BaoXiang_DC/BX1/ZP_BaoXiang1.atlas',
  imageUrl: '/spine/ZP_BaoXiang_DC/BX1/ZP_BaoXiang1.webp',
  skeletonUrl: '/spine/ZP_BaoXiang_DC/BX1/ZP_BaoXiang1.skel',
} satisfies SpineAssetSource

export const CARNIVAL_NORMAL_CHEST_SPINE_ASSET = {
  animation: 'animation',
  animationBounds: 'animation',
  atlasUrl: '/spine/ZP_BaoXiang_DC/BX2/ZP_BaoXiang2.atlas',
  imageUrl: '/spine/ZP_BaoXiang_DC/BX2/ZP_BaoXiang2.webp',
  skeletonUrl: '/spine/ZP_BaoXiang_DC/BX2/ZP_BaoXiang2.skel',
} satisfies SpineAssetSource

let spineRuntimeRequest: Promise<void> | null = null
const spinePreloadRequests = new Map<string, Promise<boolean>>()
let lastSpineDisposeAt = 0

type SharedViewportChangeReason = 'orientation' | 'resize' | 'viewport'
type SharedViewportChangeCallback = (reason: SharedViewportChangeReason) => void

const sharedViewportChangeCallbacks = new Set<SharedViewportChangeCallback>()
let sharedViewportListenersActive = false

function emitSharedViewportChange(reason: SharedViewportChangeReason) {
  sharedViewportChangeCallbacks.forEach(callback => callback(reason))
}

function handleSharedOrientationChange() {
  emitSharedViewportChange('orientation')
}

function handleSharedWindowResize() {
  emitSharedViewportChange('resize')
}

function handleSharedVisualViewportChange() {
  emitSharedViewportChange('viewport')
}

function startSharedViewportListeners() {
  if (sharedViewportListenersActive || !import.meta.client || !isMobileLikeBrowser()) return
  sharedViewportListenersActive = true
  window.addEventListener('orientationchange', handleSharedOrientationChange, { passive: true })
  window.addEventListener('resize', handleSharedWindowResize, { passive: true })
  window.visualViewport?.addEventListener('resize', handleSharedVisualViewportChange, { passive: true })
  window.visualViewport?.addEventListener('scroll', handleSharedVisualViewportChange, { passive: true })
}

function stopSharedViewportListeners() {
  if (!sharedViewportListenersActive || sharedViewportChangeCallbacks.size) return
  sharedViewportListenersActive = false
  window.removeEventListener('orientationchange', handleSharedOrientationChange)
  window.removeEventListener('resize', handleSharedWindowResize)
  window.visualViewport?.removeEventListener('resize', handleSharedVisualViewportChange)
  window.visualViewport?.removeEventListener('scroll', handleSharedVisualViewportChange)
}

export function onSharedViewportChange(callback: () => void) {
  if (!import.meta.client || !isMobileLikeBrowser()) return () => undefined

  const sharedCallback: SharedViewportChangeCallback = () => callback()
  sharedViewportChangeCallbacks.add(sharedCallback)
  startSharedViewportListeners()

  return () => {
    sharedViewportChangeCallbacks.delete(sharedCallback)
    stopSharedViewportListeners()
  }
}

function waitForAnimationFrame() {
  return new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
}

function waitForTimeout(timeoutMs: number) {
  return new Promise<void>(resolve => window.setTimeout(resolve, timeoutMs))
}

async function waitForRecentSpineDisposeToSettle() {
  if (!import.meta.client || !isMobileLikeBrowser() || lastSpineDisposeAt <= 0) return

  const elapsed = performance.now() - lastSpineDisposeAt
  const remaining = MOBILE_SPINE_TEARDOWN_SETTLE_MS - elapsed
  if (remaining > 0) await waitForTimeout(remaining)

  await waitForAnimationFrame()
  await waitForAnimationFrame()
}

export async function waitForSpineTeardownToSettle() {
  await waitForRecentSpineDisposeToSettle()
}

function markSpineDisposed() {
  if (!import.meta.client) return
  lastSpineDisposeAt = performance.now()
}

export function getViewportScale() {
  if (!import.meta.client) return 1
  const visualViewport = window.visualViewport
  const scale = visualViewport?.scale
  if (typeof scale === 'number' && Number.isFinite(scale) && scale > 0) return scale

  const widthRatio = visualViewport?.width && window.innerWidth
    ? window.innerWidth / visualViewport.width
    : 1

  return Number.isFinite(widthRatio) && widthRatio > 0 ? widthRatio : 1
}

export function shouldReduceSpineForViewportZoom() {
  return import.meta.client
    && isMobileLikeBrowser()
    && getViewportScale() >= MOBILE_SPINE_ZOOM_PROTECTION_SCALE
}

export function onViewportZoomProtectionChange(callback: () => void) {
  if (!import.meta.client || !isMobileLikeBrowser()) return () => undefined

  let frameId = 0
  let orientationRecoveryTimer = 0
  let forceRecoveryCallback = false
  let stableViewportSamples = 0
  let wasLandscape = window.innerWidth > window.innerHeight
  let wasProtected = shouldReduceSpineForViewportZoom()

  const scheduleRecoveryCheck = (delay = SPINE_ORIENTATION_RECOVERY_RETRY_MS) => {
    if (orientationRecoveryTimer) return
    orientationRecoveryTimer = window.setTimeout(runRecoveryCheck, delay)
  }

  const runRecoveryCheck = () => {
    orientationRecoveryTimer = 0
    const isProtected = shouldReduceSpineForViewportZoom()

    if (isProtected) {
      stableViewportSamples = 0
      if (!wasProtected) {
        wasProtected = true
        callback()
      }
      scheduleRecoveryCheck()
      return
    }

    stableViewportSamples += 1

    if (stableViewportSamples < 2) {
      scheduleRecoveryCheck()
      return
    }

    const shouldNotifyRecovery = wasProtected || forceRecoveryCallback
    wasProtected = false
    forceRecoveryCallback = false
    stableViewportSamples = 0
    if (shouldNotifyRecovery) callback()
  }

  const scheduleProtectionCheck = () => {
    if (frameId) window.cancelAnimationFrame(frameId)
    frameId = window.requestAnimationFrame(() => {
      frameId = 0
      const isProtected = shouldReduceSpineForViewportZoom()
      if (isProtected && !wasProtected) {
        wasProtected = true
        callback()
      }
      if (wasProtected || forceRecoveryCallback) scheduleRecoveryCheck()
    })
  }

  const scheduleOrientationCallback = () => {
    wasLandscape = window.innerWidth > window.innerHeight
    if (!forceRecoveryCallback) stableViewportSamples = 0
    forceRecoveryCallback = true
    scheduleProtectionCheck()
    scheduleRecoveryCheck(SPINE_ORIENTATION_RECOVERY_DELAY_MS)
  }

  const scheduleWindowResizeCallback = () => {
    scheduleProtectionCheck()
    const isLandscape = window.innerWidth > window.innerHeight
    if (isLandscape === wasLandscape) return
    wasLandscape = isLandscape
    scheduleOrientationCallback()
  }

  const sharedViewportCallback: SharedViewportChangeCallback = (reason) => {
    if (reason === 'orientation') {
      scheduleOrientationCallback()
      return
    }
    if (reason === 'resize') {
      scheduleWindowResizeCallback()
      return
    }
    scheduleProtectionCheck()
  }
  sharedViewportChangeCallbacks.add(sharedViewportCallback)
  startSharedViewportListeners()

  return () => {
    if (frameId) window.cancelAnimationFrame(frameId)
    if (orientationRecoveryTimer) window.clearTimeout(orientationRecoveryTimer)
    sharedViewportChangeCallbacks.delete(sharedViewportCallback)
    stopSharedViewportListeners()
  }
}

function loadExternalScript(url: string) {
  return new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${url}"]`)
    if (existingScript?.dataset.loaded === 'true') {
      resolve()
      return
    }

    const script = existingScript ?? document.createElement('script')
    const cleanup = () => {
      script.removeEventListener('load', handleLoad)
      script.removeEventListener('error', handleError)
    }
    const handleLoad = () => {
      cleanup()
      script.dataset.loaded = 'true'
      resolve()
    }
    const handleError = () => {
      cleanup()
      reject(new Error(`Failed to load ${url}`))
    }

    script.addEventListener('load', handleLoad)
    script.addEventListener('error', handleError)
    script.src = url
    script.async = true

    if (!existingScript) document.head.appendChild(script)
  })
}

export async function loadSpineRuntime() {
  if (!import.meta.client) return
  if (customElements.get('spine-skeleton')) {
    await waitForRecentSpineDisposeToSettle()
    return
  }

  spineRuntimeRequest ||= loadExternalScript(SPINE_WEBCOMPONENTS_SCRIPT_URL).then(() => {
    if (!customElements.get('spine-skeleton')) {
      throw new Error('spine-webcomponents failed to register <spine-skeleton>.')
    }
  }).catch((error) => {
    spineRuntimeRequest = null
    throw error
  })

  await spineRuntimeRequest
  await waitForRecentSpineDisposeToSettle()
}

function withTimeout<T>(promise: Promise<T>, timeoutMs = DEFAULT_SPINE_READY_TIMEOUT) {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`Spine asset did not finish loading within ${timeoutMs}ms.`))
    }, timeoutMs)

    promise.then(resolve, reject).finally(() => window.clearTimeout(timer))
  })
}

async function preloadSpineResource(url: string) {
  const response = await fetch(url, { cache: 'force-cache' })
  if (!response.ok) throw new Error(`Failed to preload ${url}`)
  // Warm the HTTP cache without creating a decoded Image surface. The Spine
  // renderer will decode only the texture that is actually mounted.
  await response.arrayBuffer()
}

function getSpinePreloadKey(asset: SpineAssetSource) {
  return [asset.atlasUrl, asset.skeletonUrl, ...(asset.imageUrls || (asset.imageUrl ? [asset.imageUrl] : [])), asset.animation || '', asset.animationBounds || ''].join('|')
}

export async function waitForSpineElementReady(element: HTMLElement, timeoutMs = DEFAULT_SPINE_READY_TIMEOUT) {
  const ready = (element as { whenReady?: Promise<unknown> }).whenReady
  if (!ready) return
  await withTimeout(ready, timeoutMs)
}

export async function preloadSpineAsset(asset: SpineAssetSource, timeoutMs = DEFAULT_SPINE_READY_TIMEOUT) {
  if (!import.meta.client) return true
  if (shouldReduceSpineForViewportZoom()) return true

  const preloadKey = getSpinePreloadKey(asset)
  const existingRequest = spinePreloadRequests.get(preloadKey)
  if (existingRequest) return existingRequest

  const request = (async () => {
    try {
      const textureUrls = asset.imageUrls || (asset.imageUrl ? [asset.imageUrl] : [])
      await withTimeout(Promise.all([
        loadSpineRuntime(),
        preloadSpineResource(asset.atlasUrl),
        preloadSpineResource(asset.skeletonUrl),
        ...textureUrls.map(preloadSpineResource),
      ]), timeoutMs)
      return true
    } catch {
      spinePreloadRequests.delete(preloadKey)
      return false
    }
  })()

  spinePreloadRequests.set(preloadKey, request)
  return request
}

export async function preloadSpineAssets(assets: SpineAssetSource[], timeoutMs = DEFAULT_SPINE_READY_TIMEOUT) {
  const results = await Promise.all(assets.map(asset => preloadSpineAsset(asset, timeoutMs)))
  return results.every(Boolean)
}

export async function preloadDailyCheckinSpine(timeoutMs = DEFAULT_SPINE_READY_TIMEOUT) {
  return preloadSpineAsset(DAILY_CHECKIN_SPINE_ASSET, timeoutMs)
}

export async function preloadDailyCheckinSpineForOpen() {
  if (!import.meta.client || isMobileLikeBrowser()) return true
  return preloadDailyCheckinSpine(DESKTOP_MODAL_SPINE_PRELOAD_TIMEOUT)
}

export async function preloadSavingsSafariSpine(timeoutMs = DEFAULT_SPINE_READY_TIMEOUT) {
  if (isMobileLikeBrowser()) return true
  return preloadSpineAssets([SAVINGS_CHARACTER_SPINE_ASSET, SAVINGS_BATTERY_SPINE_ASSET], timeoutMs)
}

export async function preloadPromotionModalSpine(kind?: string, timeoutMs = DEFAULT_SPINE_READY_TIMEOUT) {
  if (kind === 'new-player-gift') return preloadSpineAsset(NEW_PLAYER_GIFT_SPINE_ASSET, timeoutMs)
  if (kind === 'fortune-day-by-day') return preloadSpineAsset(FORTUNE_DAY_BY_DAY_SPINE_ASSET, timeoutMs)
  if (kind === 'savings-safari') return preloadSavingsSafariSpine(timeoutMs)
  if (kind === 'treasure-vault') return preloadSpineAsset(TREASURE_VAULT_SPINE_ASSET, timeoutMs)
  if (kind === 'bonus-ladder') {
    return preloadSpineAssets([
      BONUS_LADDER_TITLE_SPINE_ASSET,
      BONUS_LADDER_PAID_UI_SPINE_ASSET,
      BONUS_LADDER_CLAIMABLE_UI_SPINE_ASSET,
    ], timeoutMs)
  }
  if (kind === 'carnival-of-rewards') {
    return preloadSpineAssets([
      CARNIVAL_WHEEL_SWITCH_SPINE_ASSET,
      CARNIVAL_PREMIUM_CHEST_SPINE_ASSET,
      CARNIVAL_NORMAL_CHEST_SPINE_ASSET,
    ], timeoutMs)
  }
  return true
}

export async function preloadPromotionModalSpineForOpen(kind?: string) {
  if (!import.meta.client || isMobileLikeBrowser()) return true
  return preloadPromotionModalSpine(kind, DESKTOP_MODAL_SPINE_PRELOAD_TIMEOUT)
}

function findSpineOverlays(overlayId: string) {
  if (!import.meta.client) return []
  return Array.from(document.querySelectorAll<SpineOverlayElement>('spine-overlay'))
    .filter(overlay => overlay.getAttribute('overlay-id') === overlayId)
}

function collectNodeCanvases(node: HTMLElement | null) {
  if (!node) return []

  const canvases = new Set<HTMLCanvasElement>()
  if (node instanceof HTMLCanvasElement) canvases.add(node)
  node.querySelectorAll?.('canvas').forEach(canvas => canvases.add(canvas))
  node.shadowRoot?.querySelectorAll('canvas').forEach(canvas => canvases.add(canvas))

  return Array.from(canvases)
}

function hideSpineRenderingSurface(element: HTMLElement, canvases: HTMLCanvasElement[]) {
  element.style.opacity = '0'
  element.style.visibility = 'hidden'
  canvases.forEach((canvas) => {
    canvas.style.opacity = '0'
    canvas.style.visibility = 'hidden'
  })
}

function releaseCanvasContext(canvas: HTMLCanvasElement) {
  // Removing the canvas is enough for mobile Safari. Explicitly losing a
  // context while Spine is disposing its renderer can terminate the GPU process.
  if (!isMobileLikeBrowser()) {
    const contextTypes = ['webgl2', 'webgl', 'experimental-webgl'] as const

    for (const contextType of contextTypes) {
      try {
        const context = canvas.getContext(contextType) as WebGLRenderingContext | WebGL2RenderingContext | null
        const loseContext = context?.getExtension('WEBGL_lose_context')
        if (loseContext) {
          loseContext.loseContext()
          break
        }
      } catch {
        // The context may already be unavailable during browser cleanup.
      }
    }
  }

  canvas.width = 0
  canvas.height = 0
}

export function ensureBodySpineOverlay(
  overlayId: string,
  options: {
    attributes?: Record<string, SpineOverlayAttributeValue>
    className?: string
    maxDevicePixelRatio?: number
    parent?: HTMLElement
  } = {},
) {
  if (!import.meta.client) return null

  let overlay = findSpineOverlays(overlayId)[0]
  if (!overlay) {
    overlay = document.createElement('spine-overlay') as SpineOverlayElement
    overlay.setAttribute('overlay-id', overlayId)
  }

  overlay.className = options.className || ''

  Object.entries(options.attributes ?? {}).forEach(([key, value]) => {
    if (value === false || value === null || value === undefined) {
      overlay.removeAttribute(key)
      return
    }
    overlay.setAttribute(key, value === true ? '' : String(value))
  })

  const devicePixelRatio = Math.max(1, window.devicePixelRatio || 1)
  const requestedMaxDevicePixelRatio = options.maxDevicePixelRatio
  const maxDevicePixelRatio = typeof requestedMaxDevicePixelRatio === 'number'
    && Number.isFinite(requestedMaxDevicePixelRatio)
    && requestedMaxDevicePixelRatio > 0
    ? requestedMaxDevicePixelRatio
    : isMobileLikeBrowser()
      ? MAX_MOBILE_SPINE_DEVICE_PIXEL_RATIO
      : MAX_SPINE_DEVICE_PIXEL_RATIO
  overlay.dprScale = Math.max(1, devicePixelRatio / maxDevicePixelRatio)

  const parent = options.parent ?? document.body
  if (overlay.parentElement !== parent) parent.appendChild(overlay)
  return overlay
}

export function disposeSpineElement(element: HTMLElement | null) {
  if (!element) return

  markSpineDisposed()
  const disposableElement = element as SpineElement
  const canvases = collectNodeCanvases(element)
  hideSpineRenderingSurface(element, canvases)
  try {
    if (typeof disposableElement.dispose === 'function') {
      disposableElement.dispose()
    }
  } catch {
    // Runtime 还没完成 overlay 绑定时 dispose 可能抛错，兜底直接移除 DOM。
  } finally {
    canvases.forEach(releaseCanvasContext)
    element.remove()
  }
}

export function disposeSpineOverlay(overlayId: string, detachedOverlay: HTMLElement | null = null) {
  const overlays = new Set(findSpineOverlays(overlayId))
  if (detachedOverlay) overlays.add(detachedOverlay as SpineOverlayElement)

  overlays.forEach((overlay) => {
    markSpineDisposed()
    const canvases = collectNodeCanvases(overlay)
    hideSpineRenderingSurface(overlay, canvases)
    const runtimeOverlay = overlay as SpineOverlayElement & {
      disposed?: boolean
      input?: { dispose?: () => void }
      intersectionObserver?: { disconnect?: () => void }
      orientationChangedCallback?: () => void
      resizeObserver?: { disconnect?: () => void }
      resizedCallback?: () => void
      running?: boolean
      translateCanvas?: () => void
      updateCanvasSize?: () => void
      updatePointer?: () => void
      visible?: boolean
      windowResizeCallback?: () => void
    }

    // 这些回调由 spine-webcomponents 内部绑定到 ResizeObserver / document pointer。
    // 弹窗关闭时可能有一帧延迟回调，所以先改成 no-op，再移除 DOM。
    runtimeOverlay.disposed = true
    runtimeOverlay.running = false
    runtimeOverlay.visible = false
    runtimeOverlay.input?.dispose?.()
    runtimeOverlay.intersectionObserver?.disconnect?.()
    runtimeOverlay.resizeObserver?.disconnect?.()
    runtimeOverlay.orientationChangedCallback = () => {}
    runtimeOverlay.resizedCallback = () => {}
    runtimeOverlay.translateCanvas = () => {}
    runtimeOverlay.updateCanvasSize = () => {}
    runtimeOverlay.updatePointer = () => {}
    runtimeOverlay.windowResizeCallback = () => {}

    try {
      if (typeof overlay.dispose === 'function') {
        overlay.dispose()
      }
    } catch {
      // overlay 内部监听已失效时不继续冒泡，直接移除 DOM。
    } finally {
      canvases.forEach(releaseCanvasContext)
      overlay.remove()
    }
  })
}
