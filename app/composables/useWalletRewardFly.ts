import type { HeaderWalletType } from '~/composables/useHeaderWallet'
import { createPageScrollLockController } from '~/composables/usePageScrollLock'
import { QIANBAO_SPINE_ASSET, disposeSpineElement, disposeSpineOverlay, ensureBodySpineOverlay, loadSpineRuntime, shouldReduceSpineForViewportZoom, waitForSpineElementReady } from '~/utils/spineWebcomponents'

type WalletRewardFlyOrigin = Element | DOMRect | { x: number; y: number } | null | undefined

type WalletRewardOriginBase = {
  remove: () => Promise<void>
  waitForLaunch: () => Promise<void>
}

type WalletRewardSpineEvent = {
  data?: { name?: string }
  name?: string
}

type WalletRewardSpineElement = HTMLElement & {
  beforeUpdateWorldTransforms?: () => void
  skeleton?: {
    data?: { animations?: { name?: string }[] }
    findSlot?: (slotName: string) => WalletRewardSpineSlot | null
    slots?: WalletRewardSpineSlot[]
  }
  state?: {
    addListener?: (listener: { event?: (_entry: unknown, event: WalletRewardSpineEvent) => void }) => void
    removeListener?: (listener: unknown) => void
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => unknown
  }
}

type WalletRewardSpineSlot = {
  color?: { a?: number }
  data?: {
    blendMode?: number
    name?: string
  }
  setAttachment?: (attachment: null) => void
}

interface WalletRewardFlyOptions {
  direct?: boolean
  origin?: WalletRewardFlyOrigin
  origins?: Partial<Record<HeaderWalletType, WalletRewardFlyOrigin>>
  // 默认与新手奖励一致，不展示起点基座；仅显式传 true 时展示。
  showOriginBase?: boolean
}

const WALLET_REWARD_ICON_MAP: Record<HeaderWalletType, string> = {
  GC: '/icons/icon-gc.webp',
  SC: '/icons/icon-sc.webp',
}
const WALLET_REWARD_NEON_PALETTE: Record<HeaderWalletType, { accent: string; glow: string; secondaryGlow: string }> = {
  GC: {
    accent: '#ffd65a',
    glow: 'rgba(255, 193, 38, 0.8)',
    secondaryGlow: 'rgba(255, 91, 0, 0.44)',
  },
  SC: {
    accent: '#7eff9a',
    glow: 'rgba(49, 245, 138, 0.78)',
    secondaryGlow: 'rgba(0, 245, 255, 0.42)',
  },
}
const WALLET_REWARD_POINTER_MAX_AGE_MS = 6_000
const WALLET_REWARD_SPINE_LAUNCH_EVENT = 'Launch'
const WALLET_REWARD_SPINE_LAUNCH_FALLBACK_MS = 1800
const WALLET_REWARD_BLOCKER_ID = 'wallet-reward-fly-blocker'

const walletRewardScrollLock = createPageScrollLockController('wallet-reward-fly')
let hasInstalledWalletRewardPointerTracking = false
let lastWalletRewardPointer: { x: number; y: number; time: number } | null = null
let walletRewardInteractionBlockCount = 0
let walletRewardOriginBaseId = 0

function installWalletRewardPointerTracking() {
  if (!import.meta.client || hasInstalledWalletRewardPointerTracking) return
  hasInstalledWalletRewardPointerTracking = true

  const savePoint = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    lastWalletRewardPointer = { x, y, time: Date.now() }
  }

  window.addEventListener('pointerdown', event => {
    savePoint(event.clientX, event.clientY)
  }, { passive: true, capture: true })

  window.addEventListener('click', event => {
    savePoint(event.clientX, event.clientY)
  }, { passive: true, capture: true })

  window.addEventListener('touchstart', event => {
    const touch = event.touches[0]
    if (!touch) return
    savePoint(touch.clientX, touch.clientY)
  }, { passive: true, capture: true })
}

export function primeWalletRewardFlyTracking() {
  installWalletRewardPointerTracking()
}

function isVisibleElement(element: Element) {
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false

  const style = window.getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0
}

function getElementCenter(element: Element) {
  const rect = element.getBoundingClientRect()
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  }
}

function getRecentWalletRewardPointer() {
  if (!lastWalletRewardPointer || Date.now() - lastWalletRewardPointer.time >= WALLET_REWARD_POINTER_MAX_AGE_MS) {
    return null
  }

  return lastWalletRewardPointer
}

function resolveWalletRewardOrigin(origin?: WalletRewardFlyOrigin, options: { ignorePointer?: boolean } = {}) {
  if (!import.meta.client) return null

  // 传入 DOM / DOMRect / 坐标时，说明调用方已经提供了明确载体或起点。
  if (origin instanceof Element) {
    return {
      hasCarrier: true,
      point: getElementCenter(origin),
    }
  }

  if (origin instanceof DOMRect) {
    return {
      hasCarrier: true,
      point: {
        x: origin.left + origin.width / 2,
        y: origin.top + origin.height / 2,
      },
    }
  }

  if (origin && typeof origin.x === 'number' && typeof origin.y === 'number') {
    return {
      hasCarrier: true,
      point: origin,
    }
  }

  // 最近一次点击可作为签到等奖励操作的临时起点，不额外展示购买成功基座。
  const recentPointer = options.ignorePointer ? null : getRecentWalletRewardPointer()
  if (recentPointer) {
    return {
      hasCarrier: true,
      point: recentPointer,
    }
  }

  // 没有 DOM、坐标、点击点时，视为充值成功这类“无载体”奖励动画。
  return {
    hasCarrier: false,
    point: getVisibleMainCenterPoint(),
  }
}

function getVisibleMainCenterPoint() {
  // 页面有侧边栏时，不能直接用 window 中心，否则基座会偏向菜单区域。
  const main = document.querySelector('.default-layout-main')
  if (!main) {
    return {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    }
  }

  const rect = main.getBoundingClientRect()
  const visibleLeft = Math.max(0, rect.left)
  const visibleRight = Math.min(window.innerWidth, rect.right)
  const visibleTop = Math.max(0, rect.top)
  const visibleBottom = Math.min(window.innerHeight, rect.bottom)

  if (visibleRight <= visibleLeft || visibleBottom <= visibleTop) {
    return {
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
    }
  }

  return {
    x: (visibleLeft + visibleRight) / 2,
    y: (visibleTop + visibleBottom) / 2,
  }
}

function findVisibleWalletTarget(selector: string) {
  return Array.from(document.querySelectorAll(selector)).find(isVisibleElement) ?? null
}

function shouldUseUnifiedMobileWalletTarget() {
  return import.meta.client && window.matchMedia('(max-width: 1000px)').matches
}

function findWalletRewardTarget(type: HeaderWalletType) {
  if (shouldUseUnifiedMobileWalletTarget()) {
    const mobileBalanceTarget = findVisibleWalletTarget('.mobile-wallet-balance[data-wallet-fly-value="true"]')
    if (mobileBalanceTarget) return mobileBalanceTarget
  }

  const exactValueTarget = findVisibleWalletTarget(`[data-wallet-fly-target="${type}"][data-wallet-fly-value="true"]`)
  if (exactValueTarget) return exactValueTarget

  const exactTabTarget = findVisibleWalletTarget(`[data-wallet-fly-target="${type}"][data-wallet-fly-tab="true"]`)
  if (exactTabTarget) return exactTabTarget

  const optionTarget = Array.from(document.querySelectorAll('[data-wallet-fly-options]'))
    .find(element => {
      if (!isVisibleElement(element)) return false
      const options = element.getAttribute('data-wallet-fly-options')?.split(',').map(item => item.trim()) ?? []
      return options.includes(type)
    })
  if (optionTarget) return optionTarget


  return findVisibleWalletTarget(`[data-wallet-fly-target="${type}"]`)
}

function createWalletRewardLayer() {
  const existingLayer = document.getElementById('wallet-reward-fly-layer')
  if (existingLayer) return existingLayer

  const layer = document.createElement('div')
  layer.id = 'wallet-reward-fly-layer'
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, {
    inset: '0',
    overflow: 'visible',
    pointerEvents: 'none',
    position: 'fixed',
    zIndex: '9999',
  })
  document.body.appendChild(layer)
  return layer
}

function playTargetPulse(target: Element, type: HeaderWalletType) {
  if (!target.animate) return
  const palette = WALLET_REWARD_NEON_PALETTE[type]

  target.animate([
    { boxShadow: '0 0 0 0 rgba(255, 255, 255, 0)' },
    { boxShadow: `0 0 0 2px ${palette.accent}, 0 0 13px ${palette.glow}, 0 0 22px ${palette.secondaryGlow}`, offset: 0.38 },
    { boxShadow: `0 0 0 7px rgba(255, 255, 255, 0), 0 0 8px ${palette.glow}`, offset: 0.72 },
    { boxShadow: '0 0 0 0 rgba(255, 255, 255, 0)' },
  ], {
    duration: 620,
    easing: 'cubic-bezier(0.18, 0.9, 0.24, 1)',
  })
}

function lerp(start: number, end: number, progress: number) {
  return start + (end - start) * progress
}

function easeInOutCubic(progress: number) {
  return progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2
}

function easeOutQuart(progress: number) {
  return 1 - Math.pow(1 - progress, 4)
}

function easeOutCubic(progress: number) {
  return 1 - Math.pow(1 - progress, 3)
}

function easeInCubic(progress: number) {
  return progress * progress * progress
}

function wait(ms: number) {
  return new Promise<void>(resolve => window.setTimeout(resolve, ms))
}

function preventWalletRewardScroll(event: Event) {
  event.preventDefault()
}

function ensureWalletRewardBlocker() {
  const existingBlocker = document.getElementById(WALLET_REWARD_BLOCKER_ID)
  if (existingBlocker) return existingBlocker

  const blocker = document.createElement('div')
  blocker.id = WALLET_REWARD_BLOCKER_ID
  blocker.setAttribute('aria-hidden', 'true')
  Object.assign(blocker.style, {
    background: 'rgba(0, 0, 0, 0)',
    inset: '0',
    pointerEvents: 'auto',
    position: 'fixed',
    touchAction: 'none',
    zIndex: '9998',
  })
  blocker.addEventListener('wheel', preventWalletRewardScroll, { passive: false })
  blocker.addEventListener('touchmove', preventWalletRewardScroll, { passive: false })
  document.body.appendChild(blocker)
  return blocker
}

function removeWalletRewardBlocker() {
  document.getElementById(WALLET_REWARD_BLOCKER_ID)?.remove()
}

function acquireWalletRewardInteractionBlock() {
  if (!import.meta.client) return () => undefined

  walletRewardInteractionBlockCount += 1
  if (walletRewardInteractionBlockCount === 1) {
    walletRewardScrollLock.lockPageScroll()
    ensureWalletRewardBlocker()
  }

  let released = false
  return () => {
    if (released) return
    released = true
    walletRewardInteractionBlockCount = Math.max(0, walletRewardInteractionBlockCount - 1)
    if (walletRewardInteractionBlockCount > 0) return

    removeWalletRewardBlocker()
    walletRewardScrollLock.unlockPageScroll()
  }
}

function shouldShowWalletRewardOriginBase(showOriginBase: boolean | undefined) {
  return showOriginBase === true
}

function getWalletRewardSpineEventName(event: WalletRewardSpineEvent) {
  return event.data?.name || event.name || ''
}

function getWalletRewardSpineAnimationName(element: WalletRewardSpineElement) {
  const animationNames = element.skeleton?.data?.animations
    ?.map(item => item.name || '')
    .filter(Boolean) ?? []

  return animationNames.find(name => name === QIANBAO_SPINE_ASSET.animation)
    || animationNames.find(name => name.toLowerCase().includes('qianbao'))
    || animationNames[0]
    || ''
}

function hideWalletRewardSpineBackground(_element: WalletRewardSpineElement) {
  // 临时保留 BeiJing 背景，方便确认是否是隐藏背景影响了 Spine 的相加混合效果。
}

function applyWalletRewardSpineBlendModes(element: WalletRewardSpineElement) {
  const slots = element.skeleton?.slots ?? []

  slots.forEach((slot) => {
    const slotName = slot.data?.name || ''
    // 动画导出或 runtime 读取混合模式异常时，前端兜底把特效层恢复为 Additive。
    if (/^(guang|caidai|cd)/i.test(slotName) && slot.data) {
      slot.data.blendMode = 1
    }
  })
}

function createWalletRewardSpineLaunchWaiter(element: WalletRewardSpineElement) {
  let resolvePromise: (() => void) | null = null
  let timer: number | null = null
  let isResolved = false

  const listener = {
    event: (_entry: unknown, event: WalletRewardSpineEvent) => {
      if (getWalletRewardSpineEventName(event) === WALLET_REWARD_SPINE_LAUNCH_EVENT) {
        resolve()
      }
    },
  }

  const cleanup = () => {
    if (timer !== null) {
      window.clearTimeout(timer)
      timer = null
    }
    element.state?.removeListener?.(listener)
  }

  const resolve = () => {
    if (isResolved) return
    isResolved = true
    cleanup()
    resolvePromise?.()
  }

  const promise = new Promise<void>((resolveWaiter) => {
    resolvePromise = resolveWaiter
    element.state?.addListener?.(listener)
    timer = window.setTimeout(resolve, WALLET_REWARD_SPINE_LAUNCH_FALLBACK_MS)
  })

  return {
    cancel: resolve,
    promise,
  }
}

async function createWalletRewardOriginBase(layer: HTMLElement, origin: { x: number; y: number }): Promise<WalletRewardOriginBase | null> {
  // 无载体奖励动画的起点基座，钱包 Spine 发出 Launch 事件后金币再起飞。
  if (shouldReduceSpineForViewportZoom()) return null

  const baseSize = window.innerWidth < 1001 ? 270 : 390
  const overlayId = `wallet-reward-qianbao-${++walletRewardOriginBaseId}`
  const host = document.createElement('div')
  const mask = document.createElement('div')
  let element: WalletRewardSpineElement | null = null
  let launchWaiter: { cancel: () => void; promise: Promise<void> } | null = null

  Object.assign(host.style, {
    height: `${baseSize}px`,
    left: '0',
    opacity: '0',
    overflow: 'visible',
    pointerEvents: 'none',
    position: 'fixed',
    top: '0',
    transform: `translate3d(${origin.x - baseSize / 2}px, ${origin.y - baseSize / 2}px, 0) scale(0.72)`,
    transformOrigin: '50% 60%',
    width: `${baseSize}px`,
    willChange: 'transform, opacity',
    zIndex: '1',
  })

  Object.assign(mask.style, {
    background: 'radial-gradient(circle at 50% 52%, rgba(4, 5, 12, 0.62) 0%, rgba(4, 5, 12, 0.42) 30%, rgba(4, 5, 12, 0.22) 58%, rgba(4, 5, 12, 0.08) 78%, rgba(4, 5, 12, 0) 100%)',
    borderRadius: '999px',
    filter: 'blur(12px)',
    height: '146%',
    left: '50%',
    pointerEvents: 'none',
    position: 'absolute',
    top: '52%',
    transform: 'translate3d(-50%, -50%, 0)',
    width: '146%',
    zIndex: '0',
  })
  host.appendChild(mask)
  layer.appendChild(host)

  try {
    await loadSpineRuntime()

    ensureBodySpineOverlay(overlayId, { parent: host })

    element = document.createElement('spine-skeleton') as WalletRewardSpineElement
    element.setAttribute('overlay-id', overlayId)
    element.setAttribute('atlas', QIANBAO_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', QIANBAO_SPINE_ASSET.skeletonUrl)
    if (QIANBAO_SPINE_ASSET.animation) element.setAttribute('animation', QIANBAO_SPINE_ASSET.animation)
    if (QIANBAO_SPINE_ASSET.animationBounds) element.setAttribute('animation-bounds', QIANBAO_SPINE_ASSET.animationBounds)
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('padding', '0')
    element.setAttribute('start-when-visible', '')
    element.style.position = 'relative'
    element.style.width = '100%'
    element.style.height = '100%'
    element.style.zIndex = '1'
    host.appendChild(element)

    await waitForSpineElementReady(element)

    const readyElement = element
    readyElement.beforeUpdateWorldTransforms = () => {
      applyWalletRewardSpineBlendModes(readyElement)
      hideWalletRewardSpineBackground(readyElement)
    }
    applyWalletRewardSpineBlendModes(readyElement)
    hideWalletRewardSpineBackground(readyElement)
    launchWaiter = createWalletRewardSpineLaunchWaiter(readyElement)
    const animationName = getWalletRewardSpineAnimationName(readyElement)
    if (animationName) {
      readyElement.state?.setAnimation?.(0, animationName, false)
      applyWalletRewardSpineBlendModes(readyElement)
      hideWalletRewardSpineBackground(readyElement)
    } else {
      launchWaiter.cancel()
    }

    const showAnimation = host.animate?.([
      {
        opacity: 0,
        transform: `translate3d(${origin.x - baseSize / 2}px, ${origin.y - baseSize / 2}px, 0) scale(0.72)`,
      },
      {
        opacity: 1,
        transform: `translate3d(${origin.x - baseSize / 2}px, ${origin.y - baseSize / 2}px, 0) scale(1.08)`,
        offset: 0.58,
      },
      {
        opacity: 1,
        transform: `translate3d(${origin.x - baseSize / 2}px, ${origin.y - baseSize / 2}px, 0) scale(1)`,
      },
    ], {
      duration: 360,
      easing: 'cubic-bezier(0.18, 0.9, 0.24, 1)',
      fill: 'forwards',
    })

    if (!showAnimation) {
      host.style.opacity = '1'
      host.style.transform = `translate3d(${origin.x - baseSize / 2}px, ${origin.y - baseSize / 2}px, 0) scale(1)`
    }
  } catch {
    launchWaiter?.cancel()
    disposeSpineElement(element)
    disposeSpineOverlay(overlayId)
    host.remove()
    return null
  }

  return {
    waitForLaunch: () => launchWaiter?.promise ?? Promise.resolve(),
    remove: async () => {
      launchWaiter?.cancel()
      const hideAnimation = host.animate?.([
        {
          opacity: 1,
          transform: `translate3d(${origin.x - baseSize / 2}px, ${origin.y - baseSize / 2}px, 0) scale(1)`,
        },
        {
          opacity: 0,
          transform: `translate3d(${origin.x - baseSize / 2}px, ${origin.y - baseSize / 2}px, 0) scale(1)`,
        },
      ], {
        duration: 180,
        easing: 'ease-in',
        fill: 'forwards',
      })

      if (hideAnimation) {
        await hideAnimation.finished.catch(() => undefined)
      }
      disposeSpineElement(element)
      disposeSpineOverlay(overlayId)
      host.remove()
    },
  }
}

function getCubicBezierPoint(
  start: { x: number; y: number },
  controlA: { x: number; y: number },
  controlB: { x: number; y: number },
  end: { x: number; y: number },
  progress: number,
) {
  const reverse = 1 - progress
  const reverseSquared = reverse * reverse
  const progressSquared = progress * progress

  return {
    x: reverseSquared * reverse * start.x
      + 3 * reverseSquared * progress * controlA.x
      + 3 * reverse * progressSquared * controlB.x
      + progressSquared * progress * end.x,
    y: reverseSquared * reverse * start.y
      + 3 * reverseSquared * progress * controlA.y
      + 3 * reverse * progressSquared * controlB.y
      + progressSquared * progress * end.y,
  }
}

function animateOneCoin(
  layer: HTMLElement,
  icon: string,
  type: HeaderWalletType,
  start: { x: number; y: number },
  end: { x: number; y: number },
  index: number,
  options: Pick<WalletRewardFlyOptions, 'direct'> = {},
) {
  return new Promise<void>(resolve => {
    const isDirect = options.direct === true
    const useNovaNeon = true
    const isMobile = window.innerWidth < 1001
    const coinSize = useNovaNeon
      ? (isMobile ? 42 : 46)
      : (isMobile ? 38 : 40)
    const coinHalfSize = coinSize / 2
    const palette = WALLET_REWARD_NEON_PALETTE[type]
    const coin = document.createElement('span')
    const coinImage = document.createElement('img')
    coinImage.src = icon
    coinImage.alt = ''
    coinImage.decoding = 'async'
    coinImage.draggable = false
    Object.assign(coin.style, {
      display: 'block',
      height: `${coinSize}px`,
      left: '0',
      opacity: '0',
      pointerEvents: 'none',
      position: 'fixed',
      top: '0',
      transform: `translate3d(${start.x - coinHalfSize}px, ${start.y - coinHalfSize}px, 0) scale(0.72)`,
      transformOrigin: '50% 55%',
      width: `${coinSize}px`,
      willChange: 'transform, opacity',
      zIndex: '2',
    })
    Object.assign(coinImage.style, {
      display: 'block',
      height: '100%',
      inset: '0',
      objectFit: 'contain',
      position: 'absolute',
      width: '100%',
      zIndex: '2',
      filter: `drop-shadow(0 0 5px ${palette.glow}) drop-shadow(0 6px 9px rgba(0, 0, 0, 0.24))`,
    })

    if (useNovaNeon) {
      const halo = document.createElement('span')
      const ring = document.createElement('span')
      Object.assign(halo.style, {
        background: `radial-gradient(circle, ${palette.glow} 0%, ${palette.secondaryGlow} 38%, rgba(0, 0, 0, 0) 72%)`,
        borderRadius: '50%',
        filter: 'blur(3px)',
        inset: '-38%',
        opacity: '0.72',
        position: 'absolute',
        transform: 'scale(0.88)',
        zIndex: '0',
      })
      Object.assign(ring.style, {
        border: `1px solid ${palette.accent}`,
        borderRadius: '50%',
        boxShadow: `0 0 8px ${palette.glow}, 0 0 13px ${palette.secondaryGlow}`,
        inset: '-8%',
        opacity: '0.42',
        position: 'absolute',
        zIndex: '1',
      })
      halo.animate?.([
        { opacity: 0.5, transform: 'scale(0.84)' },
        { opacity: 0.82, transform: 'scale(1.04)' },
        { opacity: 0.5, transform: 'scale(0.84)' },
      ], { duration: 880, iterations: Infinity, easing: 'ease-in-out' })
      ring.animate?.([
        { opacity: 0.28, transform: 'scale(0.92)' },
        { opacity: 0.58, transform: 'scale(1.08)' },
        { opacity: 0.28, transform: 'scale(0.92)' },
      ], { duration: 760, iterations: Infinity, easing: 'ease-in-out' })
      coin.append(halo, ring)

      for (let sparkIndex = 0; sparkIndex < 3; sparkIndex += 1) {
        const spark = document.createElement('span')
        const sparkSize = 3 + (sparkIndex % 2)
        Object.assign(spark.style, {
          background: sparkIndex === 1 ? '#fff' : palette.accent,
          borderRadius: '50%',
          boxShadow: `0 0 6px ${palette.glow}`,
          height: `${sparkSize}px`,
          left: `${12 + sparkIndex * 31}%`,
          opacity: '0',
          position: 'absolute',
          top: `${8 + (sparkIndex % 2) * 66}%`,
          width: `${sparkSize}px`,
          zIndex: '3',
        })
        spark.animate?.([
          { opacity: 0, transform: 'translate3d(0, 5px, 0) scale(0.35)' },
          { opacity: 0.92, offset: 0.38, transform: 'translate3d(0, 0, 0) scale(1)' },
          { opacity: 0, transform: 'translate3d(0, -8px, 0) scale(0.45)' },
        ], {
          delay: sparkIndex * 170,
          duration: 720,
          iterations: Infinity,
          easing: 'ease-out',
        })
        coin.appendChild(spark)
      }
    }

    coin.appendChild(coinImage)
    layer.appendChild(coin)

    const direction = index % 2 === 0 ? 1 : -1
    const laneOffset = ((index % 4) - 1.5) * 4
    const verticalLift = Math.min(140, Math.max(92, Math.abs(end.y - start.y) * 0.3))
    const horizontalLift = Math.min(176, Math.max(92, Math.abs(end.x - start.x) * 0.24))
    const prepPoint = isDirect
      ? { x: start.x + laneOffset, y: start.y }
      : {
          x: start.x + laneOffset,
          y: start.y - (isMobile ? 46 : 58),
        }
    const approach = isMobile
      ? isDirect
        ? {
            x: end.x,
            y: end.y,
          }
        : {
          x: end.x,
          y: Math.min(window.innerHeight - 8, end.y + 14),
        }
      : isDirect
        ? {
            x: end.x,
            y: end.y,
          }
        : {
          x: end.x - Math.sign(end.x - (prepPoint.x + horizontalLift + laneOffset) || 1) * 12,
          y: Math.min(window.innerHeight - 8, end.y + 18),
        }
    const controlA = isMobile
      ? isDirect
        ? {
            x: lerp(prepPoint.x, approach.x, 0.32) + laneOffset * 0.9,
            y: lerp(prepPoint.y, approach.y, 0.32),
          }
        : {
          x: lerp(prepPoint.x, approach.x, 0.28) + laneOffset * 0.35,
          y: Math.max(24, prepPoint.y - 28),
        }
      : isDirect
        ? {
            x: lerp(prepPoint.x, approach.x, 0.3) + laneOffset * 1.2,
            y: lerp(prepPoint.y, approach.y, 0.3),
          }
        : {
          x: prepPoint.x + 26,
          y: prepPoint.y - 18,
        }
    const controlB = isMobile
      ? isDirect
        ? {
            x: lerp(prepPoint.x, approach.x, 0.72) - laneOffset * 0.55,
            y: lerp(prepPoint.y, approach.y, 0.72),
          }
        : {
          x: lerp(prepPoint.x, approach.x, 0.72) + laneOffset * 0.2,
          y: Math.max(18, Math.min(prepPoint.y, end.y) - Math.min(92, Math.abs(end.y - start.y) * 0.22)),
        }
      : isDirect
        ? {
            x: lerp(prepPoint.x, approach.x, 0.72) - laneOffset * 0.7,
            y: lerp(prepPoint.y, approach.y, 0.72),
          }
        : {
          x: prepPoint.x + horizontalLift + laneOffset,
          y: Math.max(24, start.y - verticalLift),
        }
    const delay = index * (useNovaNeon ? 88 : 128)
    const duration = useNovaNeon
      ? (isDirect ? 1080 : 1420) + (index % 2) * 50
      : (isDirect ? 1320 : 1720) + (index % 2) * 80
    let frameId = 0
    let delayTimer: number | null = null
    let finished = false

    const finish = () => {
      if (finished) return
      finished = true
      if (frameId) cancelAnimationFrame(frameId)
      if (delayTimer) window.clearTimeout(delayTimer)
      coin.remove()
      resolve()
    }

    delayTimer = window.setTimeout(() => {
      delayTimer = null
      const startTime = performance.now()
      const tick = (now: number) => {
        if (finished) return

        const elapsed = now - startTime
        const progress = Math.min(1, Math.max(0, elapsed / duration))
        const prepLimit = isDirect ? 0.08 : (useNovaNeon ? 0.2 : 0.28)
        const curveLimit = isDirect ? 0.95 : (useNovaNeon ? 0.9 : 0.91)
        const isPreparing = progress <= prepLimit
        const isSlamming = progress > curveLimit
        const travelProgress = isPreparing ? 0 : Math.min(1, (progress - prepLimit) / (curveLimit - prepLimit))
        const curveProgress = easeInOutCubic(travelProgress)
        const prepProgress = easeOutCubic(Math.min(1, progress / prepLimit))
        const slamProgress = isSlamming ? easeInCubic((progress - curveLimit) / (1 - curveLimit)) : 0
        const point = isPreparing
          ? {
              x: lerp(start.x, prepPoint.x, prepProgress),
              y: lerp(start.y, prepPoint.y, prepProgress),
            }
          : isSlamming
          ? {
              x: lerp(approach.x, end.x, easeOutQuart(slamProgress)),
              y: lerp(approach.y, end.y, slamProgress),
            }
          : getCubicBezierPoint(prepPoint, controlA, controlB, approach, curveProgress)
        const fadeStart = isMobile ? 0.925 : 0.955
        const fadeProgress = progress < fadeStart ? 0 : (progress - fadeStart) / (1 - fadeStart)
        const opacity = progress < 0.05
          ? progress / 0.05
          : 1 - Math.min(1, Math.max(0, fadeProgress))
        const scale = isPreparing
          ? lerp(useNovaNeon ? 0.76 : 0.66, useNovaNeon ? 1.1 : 1.16, prepProgress)
          : isSlamming
            ? lerp(isMobile ? 0.68 : 0.82, isMobile ? 0.1 : 0.22, slamProgress)
            : lerp(useNovaNeon ? 1.1 : 1.16, isMobile ? 0.68 : 0.82, easeOutCubic(travelProgress))
        const rotationRange = useNovaNeon ? 12 : 22
        const rotate = direction * lerp(0, useNovaNeon ? 5 : 8, prepProgress)
          + direction * lerp(0, rotationRange, travelProgress)
          + direction * lerp(0, useNovaNeon ? 8 : 20, slamProgress)

        coin.style.opacity = opacity.toFixed(3)
        if (!useNovaNeon) {
          coin.style.filter = isSlamming
            ? 'drop-shadow(0 5px 9px rgba(0,0,0,0.18))'
            : 'drop-shadow(0 13px 18px rgba(0,0,0,0.22))'
        }
        coin.style.transform = `translate3d(${point.x - coinHalfSize}px, ${point.y - coinHalfSize}px, 0) scale(${scale.toFixed(3)}) rotate(${rotate.toFixed(2)}deg)`

        if (progress < 1) {
          frameId = requestAnimationFrame(tick)
          return
        }

        finish()
      }

      frameId = requestAnimationFrame(tick)
    }, delay)

    coinImage.addEventListener('error', finish, { once: true })
  })
}

export function useWalletRewardFly() {
  async function playWalletRewardFly(type: HeaderWalletType, options: WalletRewardFlyOptions = {}) {
    if (!import.meta.client) return
    installWalletRewardPointerTracking()

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    await nextTick()
    const target = findWalletRewardTarget(type)
    const resolvedOrigin = resolveWalletRewardOrigin(options.origin, {
      // 强制展示基座时忽略刚刚点击测试按钮产生的 pointer，保证基座出现在主内容中心。
      ignorePointer: options.showOriginBase === true && options.origin == null,
    })
    const origin = resolvedOrigin?.point
    if (!target || !origin) return

    const releaseInteractionBlock = acquireWalletRewardInteractionBlock()
    let originBase: WalletRewardOriginBase | null = null
    try {
      const end = getElementCenter(target)
      const layer = createWalletRewardLayer()
      const icon = WALLET_REWARD_ICON_MAP[type]
      const coinCount = window.innerWidth < 1001 ? 4 : 5
      originBase = shouldShowWalletRewardOriginBase(options.showOriginBase)
        ? await createWalletRewardOriginBase(layer, origin)
        : null

      await originBase?.waitForLaunch()
      await Promise.all(Array.from({ length: coinCount }, (_, index) => animateOneCoin(layer, icon, type, origin, end, index, {
        direct: options.direct,
      })))
      await originBase?.remove()
      originBase = null
      playTargetPulse(target, type)
    } finally {
      await originBase?.remove().catch(() => undefined)
      releaseInteractionBlock()
    }
  }

  async function playWalletRewardFlights(types: HeaderWalletType[], options: WalletRewardFlyOptions = {}) {
    const uniqueTypes = Array.from(new Set(types))
    if (uniqueTypes.length <= 1) {
      await Promise.all(uniqueTypes.map(type => playWalletRewardFly(type, options)))
      return
    }

    if (!import.meta.client) return

    const hasIndividualOrigins = uniqueTypes.some(type => options.origins?.[type] != null)
    if (hasIndividualOrigins) {
      const groupDelay = window.innerWidth < 1001 ? 70 : 90
      await Promise.all(uniqueTypes.map(async (type, index) => {
        if (index > 0) await wait(index * groupDelay)
        return playWalletRewardFly(type, {
          ...options,
          origin: options.origins?.[type] ?? options.origin,
          origins: undefined,
          showOriginBase: false,
        })
      }))
      return
    }

    installWalletRewardPointerTracking()
    await nextTick()

    const resolvedOrigin = resolveWalletRewardOrigin(options.origin, {
      ignorePointer: options.showOriginBase === true && options.origin == null,
    })
    const origin = resolvedOrigin?.point
    if (!origin) return

    const releaseInteractionBlock = acquireWalletRewardInteractionBlock()
    let originBase: WalletRewardOriginBase | null = null
    try {
      const layer = createWalletRewardLayer()
      originBase = shouldShowWalletRewardOriginBase(options.showOriginBase)
        ? await createWalletRewardOriginBase(layer, origin)
        : null

      const groupSpacing = window.innerWidth < 1001 ? 14 : 16
      const groupDelay = window.innerWidth < 1001 ? 120 : 140
      const centerIndex = (uniqueTypes.length - 1) / 2

      await originBase?.waitForLaunch()
      await Promise.all(uniqueTypes.map(async (type, index) => {
        const offsetIndex = index - centerIndex
        const offsetOrigin = {
          x: origin.x + offsetIndex * groupSpacing,
          y: origin.y - Math.abs(offsetIndex) * (window.innerWidth < 1001 ? 4 : 5),
        }

        if (index > 0) await wait(index * groupDelay)

        return playWalletRewardFly(type, {
          ...options,
          // 多币种共用一个基座，单个币种飞行动画不再重复创建。
          showOriginBase: false,
          origin: offsetOrigin,
        })
      }))
      await originBase?.remove()
      originBase = null
    } finally {
      await originBase?.remove().catch(() => undefined)
      releaseInteractionBlock()
    }
  }

  return {
    playWalletRewardFly,
    playWalletRewardFlights,
  }
}
