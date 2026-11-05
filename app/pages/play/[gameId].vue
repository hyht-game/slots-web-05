<script setup lang="ts">
import type { HeaderWalletType } from '~/composables/useHeaderWallet'
import { decodeGameRouteId } from '~/lib/game-route-token'
import { REWARD_TYPE } from '~/constants/reward-types'

definePageMeta({ layout: 'play' })

const brand = useBrand()
const route = useRoute()
const router = useRouter()
const { user, authReady, refreshUserProfile } = useAuth()
const { activeWallet } = useHeaderWallet()
const { gameConfig, refreshGameConfig } = useGameConfig()
const { recordGameHistory } = useGameHistory()
const { isGameFavorited, syncFavoriteGamesFromStorage, toggleFavoriteGame } = useFavoriteGames()
const { gameLaunchError, gameLaunchPending, launchGame } = useGameLaunch()
const { toast } = useToast()
const { lockPageScroll: lockPlayViewportScroll, unlockPageScroll: unlockPlayViewportScroll } = usePageScrollLock()

const playPageRef = ref<HTMLElement | null>(null)
const gameTopbarRef = ref<HTMLElement | null>(null)
const gameStageRef = ref<HTMLElement | null>(null)
const gameFrameRef = ref<HTMLIFrameElement | null>(null)
const canFullscreen = ref(false)
async function enterFullscreen() {
  try { await gameStageRef.value?.requestFullscreen() }
  catch { toast('Fullscreen is unavailable in this browser.', 'info') }
}
const measuredGameSize = ref<{ width: number; height: number } | null>(null)
const viewportFrameHeight = ref(0)
const isTabletPlayMode = ref(false)
let frameResizeObserver: ResizeObserver | null = null
let playLayoutResizeObserver: ResizeObserver | null = null
let restorePageScrollLock: (() => void) | null = null
let restoreInstantScrollReset: (() => void) | null = null

function applyGameVisualViewportVars() {
  if (!import.meta.client) return

  const visualViewport = window.visualViewport
  const viewportHeight = Math.floor(visualViewport?.height || window.innerHeight)
  const viewportOffsetTop = Math.floor(visualViewport?.offsetTop || 0)

  document.documentElement.style.setProperty('--game-visual-viewport-height', `${viewportHeight}px`)
  document.documentElement.style.setProperty('--game-visual-viewport-offset-top', `${viewportOffsetTop}px`)
}

function clearGameVisualViewportVars() {
  if (!import.meta.client) return

  document.documentElement.style.removeProperty('--game-visual-viewport-height')
  document.documentElement.style.removeProperty('--game-visual-viewport-offset-top')
}

function detectTabletDevice() {
  if (!import.meta.client) return false

  const userAgent = navigator.userAgent || ''
  const hasCoarsePointer = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1
  const isTabletUa = /iPad|Tablet/i.test(userAgent)
    || (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1)
    || (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent))
  const shortSide = Math.min(window.screen?.width || 0, window.screen?.height || 0)

  return hasCoarsePointer && (isTabletUa || shortSide > 1000)
}

function syncTabletPlayMode() {
  isTabletPlayMode.value = detectTabletDevice()
}

const gameId = computed(() => {
  const rawValue = route.params.gameId
  const routeValue = decodeURIComponent(Array.isArray(rawValue) ? rawValue[0] || '' : rawValue || '')
  return decodeGameRouteId(routeValue)
})
const currentGame = computed(() => gameConfig.value.games.find(game => game.id === gameId.value) || null)
const launchUrl = ref('')
const isPlayPageMounted = ref(false)
const hasStartedLaunch = ref(false)
const hasRecordedGameHistory = ref(false)
const favoriteTogglePending = ref(false)
let pendingLaunchKey = ''
let initialLaunchPending = false
const selectedRewardType = computed<HeaderWalletType>(() => {
  return activeWallet.value
})

const rewardTypeMap: Record<HeaderWalletType, number> = {
  GC: REWARD_TYPE.GC,
  SC: REWARD_TYPE.SC,
}
const gameTitle = computed(() => currentGame.value?.name || 'Preparing your game')
const gameProviderLabel = computed(() => currentGame.value?.provider || 'Game Provider')
const isCurrentGameFavorited = computed(() => currentGame.value ? isGameFavorited(currentGame.value.id) : false)
const favoriteButtonLabel = computed(() => (
  isCurrentGameFavorited.value ? 'Remove from favorites' : 'Add to favorites'
))

function handleBack() {
  if (import.meta.client && typeof window.history.state?.back === 'string' && window.history.state.back) {
    router.back()
    return
  }

  void navigateTo('/')
}
const gameSessionStatus = computed(() => {
  if (!currentGame.value) return 'Preparing your game session...'
  if (gameLaunchPending.value && !launchUrl.value) return 'Launching game session...'
  if (gameLaunchError.value && !launchUrl.value) return 'Game session needs attention'
  return `${selectedRewardType.value} play mode active`
})
const visibleGameSize = computed(() => {
  const maxHeight = viewportFrameHeight.value || 0
  const measuredSize = measuredGameSize.value

  if (import.meta.client && (window.innerWidth <= 1000 || isTabletPlayMode.value)) {
    const availableWidth = Math.max(1, Math.floor(gameStageRef.value?.parentElement?.clientWidth
      || playPageRef.value?.clientWidth
      || window.innerWidth))

    if (measuredSize?.height && measuredSize.width > 0 && maxHeight > 0) {
      const aspectRatio = measuredSize.width / measuredSize.height
      const widthByMaxHeight = Math.floor(maxHeight * aspectRatio)

      if (widthByMaxHeight <= availableWidth) {
        return {
          height: maxHeight,
          width: Math.max(1, widthByMaxHeight),
        }
      }

      return {
        height: Math.max(1, Math.floor(availableWidth / aspectRatio)),
        width: availableWidth,
      }
    }

    return {
      height: maxHeight,
      width: 0,
    }
  }

  if (!measuredSize?.height || !maxHeight) {
    return {
      height: maxHeight,
      width: 0,
    }
  }

  if (measuredSize.height <= maxHeight) {
    return {
      height: measuredSize.height,
      width: 0,
    }
  }

  const scale = maxHeight / measuredSize.height

  return {
    height: maxHeight,
    width: measuredSize.width > 0 ? measuredSize.width * scale : 0,
  }
})
const gameStageStyle = computed(() => {
  const styles: Record<string, string> = {}
  const frameHeight = visibleGameSize.value.height
  const frameWidth = visibleGameSize.value.width

  if (frameHeight > 0) {
    styles['--game-frame-height'] = `${Math.round(frameHeight)}px`
  }

  if (frameWidth > 0) {
    styles['--game-frame-content-width'] = `${Math.round(frameWidth)}px`
  }

  return styles
})

function resetMeasuredGameSize() {
  measuredGameSize.value = null
}

function updateViewportFrameHeight() {
  if (!import.meta.client) return

  if (window.innerWidth <= 1000 || isTabletPlayMode.value) {
    const visualViewportHeight = window.visualViewport?.height
    const viewportHeight = Math.floor(visualViewportHeight || window.innerHeight)
    const topbarBottom = gameTopbarRef.value?.getBoundingClientRect().bottom ?? 0
    const pageBottom = playPageRef.value?.getBoundingClientRect().bottom ?? viewportHeight
    const shellGap = gameTopbarRef.value?.parentElement
      ? Number.parseFloat(window.getComputedStyle(gameTopbarRef.value.parentElement).rowGap || window.getComputedStyle(gameTopbarRef.value.parentElement).gap) || 0
      : 0
    const availableHeight = Math.min(pageBottom, viewportHeight) - topbarBottom - shellGap
    viewportFrameHeight.value = Math.max(220, Math.floor(availableHeight))
    applyGameVisualViewportVars()
    return
  }

  const visualViewport = window.visualViewport
  const viewportHeight = Math.floor(visualViewport?.height || window.innerHeight)
  const isTabletLandscape = window.innerWidth > 1000 && window.innerWidth <= 1279 && window.innerWidth > window.innerHeight
  if (isTabletLandscape) {
    const stageHeight = gameStageRef.value?.clientHeight || 0
    if (stageHeight > 0) {
      viewportFrameHeight.value = Math.max(280, Math.floor(stageHeight))
      return
    }
  }
  const pagePaddingBottom = playPageRef.value
    ? Number.parseFloat(window.getComputedStyle(playPageRef.value).paddingBottom) || 0
    : 0
  const frameTop = gameStageRef.value?.getBoundingClientRect().top
  const topbarBottom = gameTopbarRef.value?.getBoundingClientRect().bottom
    ?? (window.innerWidth <= 1000 ? 92 : 112)
  const availableHeight = viewportHeight - (frameTop ?? topbarBottom) - pagePaddingBottom

  // 直接用 iframe 容器到屏幕底部的距离，自动扣掉 header 高度、页面 padding 和中间 gap。
  viewportFrameHeight.value = Math.max(280, Math.floor(availableHeight))
}

function readFrameDocumentSize(document: Document) {
  const body = document.body
  const documentElement = document.documentElement

  return {
    width: Math.max(
      body?.scrollWidth ?? 0,
      body?.offsetWidth ?? 0,
      documentElement?.scrollWidth ?? 0,
      documentElement?.offsetWidth ?? 0,
      documentElement?.clientWidth ?? 0,
    ),
    height: Math.max(
      body?.scrollHeight ?? 0,
      body?.offsetHeight ?? 0,
      documentElement?.scrollHeight ?? 0,
      documentElement?.offsetHeight ?? 0,
      documentElement?.clientHeight ?? 0,
    ),
  }
}

function applyMeasuredGameSize(size: { width?: number; height?: number }) {
  const height = Number(size.height)
  const width = Number(size.width)

  if (!Number.isFinite(height) || height <= 0) return

  measuredGameSize.value = {
    width: Number.isFinite(width) && width > 0 ? width : gameFrameRef.value?.clientWidth ?? 0,
    height,
  }
}

function cleanupFrameMeasurement() {
  frameResizeObserver?.disconnect()
  frameResizeObserver = null
}

function cleanupPlayLayoutMeasurement() {
  playLayoutResizeObserver?.disconnect()
  playLayoutResizeObserver = null
}

function startPlayLayoutMeasurement() {
  if (!import.meta.client || !('ResizeObserver' in window)) return

  cleanupPlayLayoutMeasurement()
  playLayoutResizeObserver = new ResizeObserver(() => {
    updateViewportFrameHeight()
  })

  if (playPageRef.value) {
    playLayoutResizeObserver.observe(playPageRef.value)
  }
  if (gameTopbarRef.value) {
    playLayoutResizeObserver.observe(gameTopbarRef.value)
  }
}

function measureSameOriginFrame() {
  const iframe = gameFrameRef.value
  if (!iframe) return false

  try {
    const frameDocument = iframe.contentDocument
    if (!frameDocument) return false

    applyMeasuredGameSize(readFrameDocumentSize(frameDocument))

    if (!frameResizeObserver && import.meta.client && 'ResizeObserver' in window) {
      frameResizeObserver = new ResizeObserver(() => {
        applyMeasuredGameSize(readFrameDocumentSize(frameDocument))
      })
      frameResizeObserver.observe(frameDocument.documentElement)
      if (frameDocument.body) {
        frameResizeObserver.observe(frameDocument.body)
      }
    }

    return true
  } catch {
    return false
  }
}

function getLaunchTargetOrigin() {
  try {
    return new URL(launchUrl.value).origin
  } catch {
    return '*'
  }
}

function requestFrameSizeFromChild() {
  const targetWindow = gameFrameRef.value?.contentWindow
  if (!targetWindow) return

  targetWindow.postMessage({ type: 'HYHT_REQUEST_GAME_SIZE' }, getLaunchTargetOrigin())
}

function toMessageObject(data: unknown): Record<string, unknown> | null {
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data) as unknown
      return toMessageObject(parsed)
    } catch {
      return null
    }
  }

  if (data && typeof data === 'object') {
    return data as Record<string, unknown>
  }

  return null
}

function getNumericField(source: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = source[key]
    const numberValue = typeof value === 'string' ? Number.parseFloat(value) : Number(value)

    if (Number.isFinite(numberValue) && numberValue > 0) {
      return numberValue
    }
  }

  return 0
}

function getGameSizeFromMessage(data: unknown) {
  const payload = toMessageObject(data)
  if (!payload) return null

  const candidates = [payload, payload.size, payload.data, payload.payload]
    .map(toMessageObject)
    .filter((item): item is Record<string, unknown> => Boolean(item))

  for (const candidate of candidates) {
    const height = getNumericField(candidate, ['height', 'contentHeight', 'scrollHeight', 'clientHeight'])
    if (!height) continue

    return {
      width: getNumericField(candidate, ['width', 'contentWidth', 'scrollWidth', 'clientWidth']),
      height,
    }
  }

  return null
}

function handleGameFrameMessage(event: MessageEvent) {
  const frameWindow = gameFrameRef.value?.contentWindow
  if (!frameWindow || event.source !== frameWindow) return

  const size = getGameSizeFromMessage(event.data)
  if (size) {
    applyMeasuredGameSize(size)
  }
}

function handleGameFrameLoad() {
  cleanupFrameMeasurement()

  if (!measureSameOriginFrame()) {
    requestFrameSizeFromChild()
  }
}

function handleWindowResize() {
  syncTabletPlayMode()
  applyGameVisualViewportVars()
  if (restorePageScrollLock && (window.innerWidth <= 1000 || isTabletPlayMode.value)) {
    const viewportHeight = `${Math.floor(window.visualViewport?.height || window.innerHeight)}px`
    document.documentElement.style.height = viewportHeight
    document.body.style.height = viewportHeight
  }
  updateViewportFrameHeight()
  requestAnimationFrame(() => {
    measureSameOriginFrame()
    requestFrameSizeFromChild()
  })
}

function resetWindowScrollInstantly() {
  if (!import.meta.client) return

  const html = document.documentElement
  const previousScrollBehavior = html.style.scrollBehavior

  html.style.scrollBehavior = 'auto'
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' })

  if (restoreInstantScrollReset) {
    restoreInstantScrollReset()
  }

  let restored = false
  restoreInstantScrollReset = () => {
    if (restored) return
    restored = true
    html.style.scrollBehavior = previousScrollBehavior
    restoreInstantScrollReset = null
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      restoreInstantScrollReset?.()
    })
  })
}

function lockPlayPageScroll() {
  if (!import.meta.client || (!isTabletPlayMode.value && window.innerWidth > 1000) || restorePageScrollLock) return

  const html = document.documentElement
  const body = document.body
  const previousHtmlHeight = html.style.height
  const previousBodyHeight = body.style.height
  const viewportHeight = `${Math.floor(window.visualViewport?.height || window.innerHeight)}px`

  resetWindowScrollInstantly()
  html.style.height = viewportHeight
  body.style.height = viewportHeight
  lockPlayViewportScroll()

  restorePageScrollLock = () => {
    unlockPlayViewportScroll()
    html.style.height = previousHtmlHeight
    body.style.height = previousBodyHeight
    restorePageScrollLock = null
  }
}

async function requestLaunch(walletType: HeaderWalletType = selectedRewardType.value) {
  if (!gameId.value) {
    toast('Game is unavailable right now.', 'error')
    return
  }

  const launchKey = `${gameId.value}:${walletType}`
  if (pendingLaunchKey === launchKey) return

  pendingLaunchKey = launchKey
  try {
    hasStartedLaunch.value = true
    resetMeasuredGameSize()
    cleanupFrameMeasurement()
    const nextLaunchUrl = await launchGame({
      game_id: gameId.value,
      reward_type: rewardTypeMap[walletType],
    })
    launchUrl.value = nextLaunchUrl
    if (!hasRecordedGameHistory.value) {
      recordGameHistory(gameId.value)
      hasRecordedGameHistory.value = true
    }
  } catch (error) {
    launchUrl.value = ''
    toast(error instanceof Error ? error.message : 'Unable to launch this game.', 'error')
  } finally {
    if (pendingLaunchKey === launchKey) pendingLaunchKey = ''
  }
}

async function requestInitialLaunch() {
  if (initialLaunchPending || hasStartedLaunch.value || !isPlayPageMounted.value || !authReady.value) return

  initialLaunchPending = true
  try {
    await refreshUserProfile({ silent: true })
    if (!isPlayPageMounted.value) return
    await requestLaunch(selectedRewardType.value)
  } finally {
    initialLaunchPending = false
  }
}

async function handleFavoriteToggle(event: MouseEvent | KeyboardEvent | TouchEvent) {
  event.stopPropagation()
  if (!currentGame.value || favoriteTogglePending.value) return

  favoriteTogglePending.value = true
  try {
    await toggleFavoriteGame(currentGame.value.id)
  } finally {
    favoriteTogglePending.value = false
    requestAnimationFrame(() => {
      (event.currentTarget as HTMLElement | null)?.blur()
    })
  }
}

onMounted(() => {
  canFullscreen.value = Boolean(document.fullscreenEnabled)
  isPlayPageMounted.value = true
  resetWindowScrollInstantly()
  syncTabletPlayMode()
  applyGameVisualViewportVars()
  lockPlayPageScroll()
  window.addEventListener('resize', handleWindowResize)
  window.visualViewport?.addEventListener('resize', handleWindowResize)
  window.addEventListener('message', handleGameFrameMessage)
  void refreshGameConfig({ force: true }).catch(() => {
    // 进入游戏页时强制刷新配置；失败时保留已有数据继续启动游戏。
  })
  void syncFavoriteGamesFromStorage().catch(() => undefined)
  void nextTick(() => {
    updateViewportFrameHeight()
    startPlayLayoutMeasurement()
  })
})

onUnmounted(() => {
  isPlayPageMounted.value = false
  cleanupFrameMeasurement()
  cleanupPlayLayoutMeasurement()
  restoreInstantScrollReset?.()
  restorePageScrollLock?.()
  clearGameVisualViewportVars()
  window.removeEventListener('resize', handleWindowResize)
  window.visualViewport?.removeEventListener('resize', handleWindowResize)
  window.removeEventListener('message', handleGameFrameMessage)
})

watch([isPlayPageMounted, authReady], ([isMounted, isReady]) => {
  if (!isMounted || !isReady) return
  void requestInitialLaunch()
}, { immediate: true })

watch(launchUrl, () => {
  resetMeasuredGameSize()
  void nextTick(() => {
    updateViewportFrameHeight()
  })
})
</script>

<template>
  <div
    ref="playPageRef"
    class="game-play-page min-h-screen px-3 py-3 text-white sm:px-5 lg:px-8 lg:py-5"
    :class="{ 'game-play-page--mobile-shell': isTabletPlayMode }"
  >
    <div class="game-play-shell mx-auto flex w-full flex-col gap-4">
      <div ref="gameTopbarRef" class="game-topbar">
        <div class="game-topbar__main">
          <div class="game-topbar__left">
            <button type="button" class="game-back-button" aria-label="Go back" @click="handleBack">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
                <path d="M15.5 18.5 9 12l6.5-6.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </button>

            <NuxtLink to="/" class="game-brand-home hidden items-center text-white sm:flex">
              <img :src="brand.assets.logoWordmark" :alt="brand.name" class="game-brand-home__logo" />
            </NuxtLink>

            <div class="game-session-pill">
              <img :src="selectedRewardType === 'GC' ? '/icons/icon-gc.webp' : '/icons/icon-sc.webp'" alt="" class="game-mode-coin">
              <span class="game-session-pill__text truncate">
                {{ gameSessionStatus }}
              </span>
            </div>
          </div>

          <div class="game-title-block">
            <h1 class="game-title-block__title truncate">{{ gameTitle }}</h1>
            <span class="game-provider-copy">{{ gameProviderLabel }}</span>
          </div>

          <div class="game-topbar__actions">
            <button v-if="canFullscreen" type="button" class="game-fullscreen-button" aria-label="Enter fullscreen" :disabled="!launchUrl" @click="enterFullscreen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" /></svg></button>
            <button
              type="button"
              class="game-favorite-button"
              :class="{ 'game-favorite-button--active': isCurrentGameFavorited }"
              :aria-label="favoriteButtonLabel"
              :aria-pressed="isCurrentGameFavorited"
              :disabled="!currentGame || favoriteTogglePending"
              @click.stop="handleFavoriteToggle"
              @keydown.enter.prevent.stop="handleFavoriteToggle"
              @keydown.space.prevent.stop="handleFavoriteToggle"
            >
              <img
                :src="isCurrentGameFavorited ? '/icons/icon-like-light.svg' : '/icons/icon-like-dark.svg'"
                alt=""
                draggable="false"
              >
            </button>

            <NuxtLink to="/recharge" class="game-buy-button">
              <img src="/images/header/shop.webp" alt="" class="game-buy-icon">
              <span class="game-buy-button__label">BUY</span>
            </NuxtLink>
          </div>
        </div>
      </div>

      <section ref="gameStageRef" class="game-stage" :style="gameStageStyle">
        <div v-if="gameLaunchPending && !launchUrl" class="game-state-panel">
          <div class="play-loader" role="status" aria-live="polite">
            <img :src="brand.assets.logoMark" alt="" class="play-loader__logo">
            <h2>Loading your game</h2>
            <p>{{ gameTitle }}</p>
            <span class="play-loader__spinner" aria-hidden="true"></span>
          </div>
        </div>

        <div v-else-if="gameLaunchError && !launchUrl" class="game-state-panel">
          <div class="game-error-icon">
            <svg viewBox="0 0 24 24" aria-hidden="true" class="h-7 w-7">
              <path d="M12 8v5M12 17h.01" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.6" />
              <path d="M10.4 4.1 2.8 17.4A1.8 1.8 0 0 0 4.4 20h15.2a1.8 1.8 0 0 0 1.6-2.6L13.6 4.1a1.85 1.85 0 0 0-3.2 0Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2" />
            </svg>
          </div>
          <p class="mt-5 text-sm font-semibold text-white/82">{{ gameLaunchError }}</p>
          <button type="button" class="game-retry-button mt-5" @click="() => requestLaunch()">
            Try Again
          </button>
        </div>

        <iframe
          v-else-if="launchUrl"
          ref="gameFrameRef"
          :src="launchUrl"
          :title="currentGame?.name || 'Game'"
          class="h-full w-full border-0"
          allow="autoplay; fullscreen; clipboard-read; clipboard-write"
          allowfullscreen
          @load="handleGameFrameLoad"
        ></iframe>
      </section>
    </div>
  </div>
</template>

<style scoped>
.game-play-page {
  position: relative;
  min-height: 100dvh;
}

.game-play-shell {
  max-width: min(100%, 1660px);
  gap: 10px;
}

.game-topbar {
  position: relative;
  display: flex;
  min-height: 62px;
  align-items: center;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(90deg, rgba(11, 26, 51, 0.95) 0%, rgba(17, 19, 46, 0.93) 55%, rgba(41, 14, 56, 0.94) 100%) padding-box,
    linear-gradient(90deg, rgba(26, 230, 255, 0.44) 0%, rgba(115, 97, 255, 0.24) 50%, rgba(255, 56, 209, 0.42) 100%) border-box;
  padding: 8px;
  box-shadow:
    0 16px 40px rgba(0, 0, 0, 0.28),
    0 6px 20px rgba(5, 102, 178, 0.1),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.game-topbar::before {
  content: "";
  position: absolute;
  inset: 1px;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(105deg, rgba(0, 245, 255, 0.04), transparent 34%, rgba(255, 43, 214, 0.05));
  opacity: 1;
}

.game-topbar__main {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(320px, 1fr) minmax(260px, 560px) minmax(210px, 1fr);
  min-width: 0;
  width: 100%;
  align-items: center;
  gap: 10px;
}

.game-topbar__left {
  position: relative;
  z-index: 2;
  display: flex;
  min-width: 0;
  align-items: center;
  justify-self: start;
  gap: 8px;
}

.game-topbar__actions {
  position: relative;
  z-index: 2;
  display: flex;
  min-width: 0;
  justify-self: end;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}

.game-brand-home {
  position: relative;
  z-index: 1;
  min-width: 148px;
  height: 44px;
  align-items: center;
  justify-content: flex-start;
  justify-self: start;
  padding: 0 8px;
}

.game-brand-home__logo {
  display: block;
  width: auto;
  height: 30px;
  object-fit: contain;
  filter: drop-shadow(0 0 16px rgba(126, 250, 255, 0.16));
}

.game-title-block {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 0;
  width: 100%;
  height: 44px;
  align-items: center;
  justify-content: center;
  justify-self: center;
  gap: 8px;
  overflow: hidden;
  padding: 0 10px;
}

.game-title-block__eyebrow {
  display: none;
  flex-shrink: 0;
  align-items: center;
  border-radius: 999px;
  background: rgba(255, 207, 48, 0.1);
  padding: 4px 8px;
  color: rgba(255, 207, 48, 0.86);
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.1em;
  line-height: 1;
  text-transform: uppercase;
}

.game-title-block__title {
  display: block;
  min-width: 0;
  max-width: min(34vw, 440px);
  text-align: center;
  color: #fff;
  font-family: var(--font-heading);
  font-size: clamp(1.12rem, 1.35vw, 1.48rem);
  font-weight: 700;
  letter-spacing: 0;
  line-height: 1;
  text-shadow: 0 6px 20px rgba(0, 0, 0, 0.34);
}

.game-title-block__separator {
  width: 1px;
  height: 16px;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.12);
}

.game-title-block__provider {
  flex-shrink: 1;
  max-width: 150px;
  min-width: 0;
  color: rgba(255, 255, 255, 0.52);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  line-height: 1;
  text-transform: uppercase;
}

.game-title-block__provider-prefix {
  color: rgba(255, 255, 255, 0.34);
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: none;
}

.game-session-pill {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 0;
  width: auto;
  max-width: 178px;
  flex: 0 1 178px;
  height: 44px;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  border: 1px solid rgba(126, 250, 255, 0.3);
  border-radius: 12px;
  background: rgba(17, 28, 61, 0.82);
  padding: 0 12px;
  color: rgba(196, 207, 235, 0.82);
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0;
  line-height: 1;
  box-shadow: inset 0 1px 10px rgba(0, 0, 0, 0.14);
}

.game-session-pill__dot {
  width: 7px;
  height: 7px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--nova-accent-secondary);
  box-shadow: 0 0 12px rgba(126, 250, 255, 0.68);
}

.game-session-pill__text {
  min-width: 0;
  text-align: left;
}

.game-favorite-button {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid rgba(46, 184, 240, 0.34);
  border-radius: 999px;
  background: rgba(17, 28, 61, 0.88);
  box-shadow:
    0 14px 34px rgba(0, 0, 0, 0.3),
    0 0 18px rgba(125, 61, 255, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.16),
    inset 0 -12px 18px rgba(0, 0, 0, 0.18);
  transition: transform 180ms ease, border-color 180ms ease, filter 180ms ease, box-shadow 180ms ease;
}

.game-favorite-button:hover,
.game-favorite-button--active {
  border-color: rgba(126, 250, 255, 0.68);
  filter: brightness(1.08) saturate(1.08);
  box-shadow:
    0 16px 38px rgba(0, 0, 0, 0.32),
    0 0 24px rgba(126, 250, 255, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    inset 0 -12px 18px rgba(0, 0, 0, 0.18);
}

.game-favorite-button::after {
  content: "";
  position: absolute;
  inset: -45% -80%;
  background: linear-gradient(105deg, transparent 40%, rgba(126, 250, 255, 0.24) 50%, transparent 60%);
  opacity: 0;
  transform: translateX(-42%) rotate(10deg);
  pointer-events: none;
  transition: opacity 160ms ease, transform 520ms cubic-bezier(0.16, 1, 0.3, 1);
}

.game-favorite-button:hover::after,
.game-favorite-button--active::after {
  opacity: 1;
  transform: translateX(42%) rotate(10deg);
}

.game-favorite-button:disabled {
  cursor: default;
  opacity: 0.58;
}

.game-favorite-button:active {
  transform: scale(0.96);
}

.game-favorite-button img {
  position: relative;
  z-index: 1;
  width: 18px;
  height: 18px;
  object-fit: contain;
  pointer-events: none;
  filter: drop-shadow(0 2px 8px rgba(126, 250, 255, 0.22));
}

.game-back-button {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid rgba(46, 184, 240, 0.34);
  border-radius: 999px;
  background: rgba(17, 28, 61, 0.88);
  box-shadow:
    0 12px 28px rgba(0, 0, 0, 0.24),
    0 0 18px rgba(0, 245, 255, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    inset 0 -10px 16px rgba(33, 10, 55, 0.12);
  transition: transform 180ms ease, border-color 180ms ease, filter 180ms ease, box-shadow 180ms ease;
}

.game-back-button::after {
  content: "";
  position: absolute;
  inset: -45% -80%;
  background: linear-gradient(105deg, transparent 40%, rgba(255, 255, 255, 0.34) 50%, transparent 60%);
  opacity: 0;
  transform: translateX(-42%) rotate(10deg);
  pointer-events: none;
  transition: opacity 160ms ease, transform 520ms cubic-bezier(0.16, 1, 0.3, 1);
}

.game-back-button:hover {
  border-color: rgba(126, 250, 255, 0.68);
  filter: brightness(1.08) saturate(1.1);
  box-shadow:
    0 16px 38px rgba(0, 0, 0, 0.32),
    0 0 24px rgba(126, 250, 255, 0.18),
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    inset 0 -12px 18px rgba(0, 0, 0, 0.18);
}

.game-back-button:hover::after {
  opacity: 1;
  transform: translateX(42%) rotate(10deg);
}

.game-back-button:active {
  transform: scale(0.96);
}

.game-back-button svg {
  position: relative;
  z-index: 1;
  width: 22px;
  height: 22px;
  object-fit: contain;
  pointer-events: none;
  filter: drop-shadow(0 2px 8px rgba(126, 250, 255, 0.28));
}

.game-retry-button {
  display: inline-flex;
  height: 40px;
  align-items: center;
  justify-content: center;
  border-radius: 11px;
  background: var(--nova-gradient-primary);
  padding: 0 16px;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0;
  box-shadow: 0 8px 22px rgba(125, 61, 255, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

.game-buy-button {
  position: relative;
  z-index: 1;
  display: inline-flex;
  box-sizing: border-box;
  inline-size: 4.75rem;
  min-inline-size: 4.75rem;
  max-inline-size: 4.75rem;
  height: 42px;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border: 1px solid rgba(140, 242, 255, 0.56);
  border-radius: 999px;
  padding: 0;
  color: #fff;
  font-size: 0.82rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1;
  text-decoration: none;
  text-shadow: 0 2px 10px rgba(125, 61, 255, 0.28);
  background: var(--nova-gradient-primary);
  box-shadow:
    0 14px 34px rgba(0, 0, 0, 0.3),
    0 0 24px rgba(125, 61, 255, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.17),
    inset 0 -12px 18px rgba(49, 0, 118, 0.26);
  transition: transform 180ms ease, border-color 180ms ease, filter 180ms ease, box-shadow 180ms ease;
}

.game-buy-button::after {
  content: "";
  position: absolute;
  inset: -45% -80%;
  background: linear-gradient(105deg, transparent 40%, rgba(239, 185, 255, 0.36) 50%, transparent 60%);
  opacity: 0;
  transform: translateX(-42%) rotate(10deg);
  pointer-events: none;
  transition: opacity 160ms ease, transform 520ms cubic-bezier(0.16, 1, 0.3, 1);
}

.game-buy-button__label {
  position: relative;
  z-index: 1;
}

.game-buy-button:hover {
  border-color: rgba(126, 250, 255, 0.76);
  filter: brightness(1.08) saturate(1.08);
  box-shadow:
    0 16px 38px rgba(0, 0, 0, 0.32),
    0 0 30px rgba(255, 43, 214, 0.22),
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    inset 0 -12px 18px rgba(49, 0, 118, 0.26);
}

.game-buy-button:hover::after {
  opacity: 1;
  transform: translateX(42%) rotate(10deg);
}

.game-buy-button:active {
  transform: scale(0.96);
}

.game-stage {
  position: relative;
  overflow: hidden;
  width: 100%;
  max-width: var(--game-frame-content-width, 100%);
  margin-inline: auto;
  height: var(--game-frame-height, calc(100dvh - 116px));
  min-height: min(420px, var(--game-frame-height, calc(100dvh - 116px)));
  border: 1px solid transparent;
  border-radius: 14px;
  background:
    linear-gradient(180deg, rgba(7, 18, 38, 0.98), rgba(5, 8, 21, 0.99)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.62), rgba(125, 61, 255, 0.46), rgba(255, 43, 214, 0.58)) border-box;
  box-shadow: 0 24px 76px rgba(0, 0, 0, 0.4), 0 0 22px rgba(125, 61, 255, 0.12);
}

@media (min-width: 1001px) {
  .game-play-page {
    padding: clamp(0.5rem, 0.9vw, 0.875rem) clamp(0.5rem, 1.25vw, 1rem) 1rem;
  }

  .game-stage {
    max-width: min(var(--game-frame-content-width, 100%), 100%);
  }
}

@media (min-width: 1001px) and (max-width: 1279px) and (orientation: landscape) {
  .game-play-page:not(.game-play-page--mobile-shell) {
    min-height: 0;
    height: var(--game-visual-viewport-height, 100dvh);
    overflow: hidden;
  }

  .game-play-page:not(.game-play-page--mobile-shell) .game-play-shell {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    height: 100%;
    min-height: 0;
    gap: 12px;
    overflow: hidden;
  }

  .game-play-page:not(.game-play-page--mobile-shell) .game-topbar {
    min-height: 58px;
  }

  .game-play-page:not(.game-play-page--mobile-shell) .game-stage {
    height: 100%;
    min-height: 0;
  }
}

.game-state-panel {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  text-align: center;
}

.hyht-launch-loader {
  position: relative;
  display: flex;
  width: 280px;
  max-width: 84%;
  min-height: 248px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #fff;
  isolation: isolate;
}

.hyht-launch-loader__visual {
  position: relative;
  width: 154px;
  height: 154px;
  flex: 0 0 auto;
}

.hyht-launch-loader__visual::before {
  position: absolute;
  inset: 23px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(125, 61, 255, 0.25), rgba(0, 245, 255, 0.06) 54%, transparent 72%);
  box-shadow: 0 0 34px rgba(125, 61, 255, 0.26), 0 0 22px rgba(0, 229, 255, 0.14);
  content: '';
  animation: hyht-loader-aura 1.8s ease-in-out infinite;
}

.hyht-launch-loader__ring {
  position: absolute;
  border-radius: 50%;
  pointer-events: none;
}

.hyht-launch-loader__ring--outer {
  inset: 4px;
  border: 2px solid transparent;
  background:
    linear-gradient(#071225, #071225) padding-box,
    conic-gradient(from 18deg, transparent 0 8%, #00f5ff 18%, #7d3dff 45%, transparent 58% 70%, #ff2bd6 83%, transparent 96%) border-box;
  filter: drop-shadow(0 0 7px rgba(0, 229, 255, 0.46));
  animation: hyht-loader-spin 2.1s linear infinite;
}

.hyht-launch-loader__ring--inner {
  inset: 18px;
  border: 1px solid rgba(174, 141, 255, 0.34);
  border-top-color: rgba(255, 255, 255, 0.88);
  border-right-color: rgba(255, 43, 214, 0.72);
  box-shadow: inset 0 0 12px rgba(125, 61, 255, 0.2), 0 0 9px rgba(255, 43, 214, 0.24);
  animation: hyht-loader-spin-reverse 1.45s linear infinite;
}

.hyht-launch-loader__orbit {
  position: absolute;
  inset: 0;
  animation: hyht-loader-spin 3.1s linear infinite;
}

.hyht-launch-loader__orbit i {
  position: absolute;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 7px #fff, 0 0 13px var(--orbit-color, #00f5ff);
}

.hyht-launch-loader__orbit i:nth-child(1) {
  top: 7px;
  left: 50%;
  --orbit-color: #00f5ff;
}

.hyht-launch-loader__orbit i:nth-child(2) {
  right: 14px;
  bottom: 29px;
  width: 5px;
  height: 5px;
  --orbit-color: #ff2bd6;
}

.hyht-launch-loader__orbit i:nth-child(3) {
  bottom: 31px;
  left: 12px;
  width: 4px;
  height: 4px;
  --orbit-color: #7d3dff;
}

.hyht-launch-loader__core {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  width: 76px;
  height: 76px;
  place-items: center;
  border: 1px solid rgba(185, 245, 255, 0.62);
  border-radius: 50%;
  background: linear-gradient(145deg, rgba(10, 34, 62, 0.98), rgba(43, 12, 72, 0.98));
  box-shadow:
    inset 0 1px 2px rgba(255, 255, 255, 0.2),
    inset 0 0 18px rgba(125, 61, 255, 0.22),
    0 0 17px rgba(0, 229, 255, 0.22),
    0 0 24px rgba(255, 43, 214, 0.18);
  transform: translate(-50%, -50%);
}

.hyht-launch-loader__core img {
  display: block;
  width: 48px;
  height: 48px;
  object-fit: contain;
  filter: drop-shadow(0 0 10px rgba(125, 61, 255, 0.38));
  animation: hyht-loader-logo-pulse 1.8s ease-in-out infinite;
}

.hyht-launch-loader__brand {
  margin-top: 12px;
  color: #fff;
  font-family: var(--font-heading);
  font-size: 20px;
  font-weight: 850;
  line-height: 1;
  letter-spacing: 0;
  text-shadow: 0 0 12px rgba(125, 238, 255, 0.28), 0 0 14px rgba(255, 43, 214, 0.2);
}

.hyht-launch-loader__status {
  margin-top: 8px;
  color: rgba(196, 211, 235, 0.68);
  font-size: 12px;
  font-weight: 650;
  line-height: 1;
}

.hyht-launch-loader__progress {
  position: relative;
  display: block;
  width: 218px;
  max-width: 80%;
  height: 5px;
  margin-top: 17px;
  overflow: hidden;
  border: 1px solid rgba(93, 126, 174, 0.32);
  border-radius: 999px;
  background: rgba(3, 10, 27, 0.82);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.5), 0 0 7px rgba(125, 61, 255, 0.12);
}

.hyht-launch-loader__progress i {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -42%;
  width: 42%;
  border-radius: inherit;
  background: linear-gradient(90deg, #00f5ff, #7d3dff 52%, #ff2bd6);
  box-shadow: 0 0 8px rgba(0, 229, 255, 0.5), 0 0 8px rgba(255, 43, 214, 0.42);
  animation: hyht-loader-progress 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

@keyframes hyht-loader-spin {
  to { transform: rotate(360deg); }
}

@keyframes hyht-loader-spin-reverse {
  to { transform: rotate(-360deg); }
}

@keyframes hyht-loader-aura {
  0%, 100% { opacity: 0.55; transform: scale(0.92); }
  50% { opacity: 1; transform: scale(1.08); }
}

@keyframes hyht-loader-logo-pulse {
  0%, 100% { filter: brightness(0.92) drop-shadow(0 0 7px rgba(125, 61, 255, 0.28)); transform: scale(0.94); }
  50% { filter: brightness(1.16) drop-shadow(0 0 12px rgba(0, 229, 255, 0.42)); transform: scale(1.03); }
}

@keyframes hyht-loader-progress {
  0% { transform: translateX(0); }
  100% { transform: translateX(338%); }
}

.game-error-icon {
  display: inline-flex;
  width: 72px;
  height: 72px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 94, 138, 0.36);
  border-radius: 18px;
  color: #ff7ca0;
  background: rgba(255, 94, 138, 0.1);
}

@media (max-width: 1000px) {
  .game-play-page {
    position: fixed;
    inset: var(--game-visual-viewport-offset-top, 0px) 0 auto;
    width: 100vw;
    height: var(--game-visual-viewport-height, var(--game-frame-height, 100dvh));
    min-height: 0;
    overflow: hidden;
    padding: env(safe-area-inset-top) 6px 0;
    overscroll-behavior: none;
    touch-action: none;
  }

  .game-play-shell {
    max-width: none;
    height: 100%;
    min-height: 0;
    gap: 0;
    overflow: hidden;
  }

  .game-topbar {
    min-height: 44px;
    border-radius: 10px;
    padding: 5px;
  }

  .game-topbar__main {
    display: flex;
    grid-template-columns: none;
    gap: 5px;
  }

  .game-topbar__actions {
    width: auto;
    flex-shrink: 0;
    gap: 10px;
  }

  .game-topbar__left {
    display: flex !important;
    width: auto;
    flex-shrink: 0;
    gap: 0;
  }

  .game-title-block {
    position: relative;
    left: auto;
    width: auto;
    flex: 1;
    height: 34px;
    transform: none;
    justify-content: flex-start;
    gap: 0;
    padding: 0 2px;
  }

  .game-title-block__eyebrow,
  .game-title-block__separator,
  .game-title-block__provider,
  .game-session-pill {
    display: none;
  }

  .game-title-block__title {
    max-width: none;
    text-align: left;
    font-size: clamp(0.92rem, 4.8vw, 1.12rem);
    letter-spacing: 0;
  }

  .game-favorite-button,
  .game-back-button {
    width: 34px;
    height: 34px;
  }

  .game-favorite-button img {
    width: 15px;
    height: 15px;
  }

  .game-back-button svg {
    width: 18px;
    height: 18px;
  }

  .game-buy-button {
    inline-size: 3.35rem;
    min-inline-size: 3.35rem;
    max-inline-size: 3.35rem;
    height: 34px;
    font-size: 0.68rem;
  }

  .game-stage {
    width: 100%;
    max-width: 100%;
    height: var(--game-frame-height, 100%);
    min-height: 0;
    border: 0;
    border-radius: 8px 8px 0 0;
    box-shadow: none;
    contain: layout paint size;
  }

  .game-state-panel {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    min-height: 0;
    padding: 22px;
    transform: translateZ(0);
  }

  .game-stage iframe {
    display: block;
    height: 100%;
    min-height: 0;
  }
}

.game-play-page--mobile-shell {
  position: fixed;
  inset: var(--game-visual-viewport-offset-top, 0px) 0 auto;
  width: 100vw;
  height: var(--game-visual-viewport-height, var(--game-frame-height, 100dvh));
  min-height: 0;
  overflow: hidden;
  padding: env(safe-area-inset-top) 6px 0;
  overscroll-behavior: none;
}

.game-play-page--mobile-shell .game-play-shell {
  max-width: none;
  height: 100%;
  min-height: 0;
  gap: 0;
  overflow: hidden;
}

.game-play-page--mobile-shell .game-topbar {
  min-height: 44px;
  border-radius: 10px;
  padding: 5px;
}

.game-play-page--mobile-shell .game-topbar__main {
  display: flex;
  grid-template-columns: none;
  gap: 5px;
}

.game-play-page--mobile-shell .game-topbar__actions {
  width: auto;
  flex-shrink: 0;
  gap: 10px;
}

.game-play-page--mobile-shell .game-topbar__left {
  display: flex !important;
  width: auto;
  flex-shrink: 0;
  gap: 0;
}

.game-play-page--mobile-shell .game-brand-home {
  display: none !important;
}

.game-play-page--mobile-shell .game-title-block {
  position: relative;
  left: auto;
  width: auto;
  flex: 1;
  height: 34px;
  transform: none;
  justify-content: flex-start;
  gap: 0;
  padding: 0 2px;
}

.game-play-page--mobile-shell .game-title-block__eyebrow,
.game-play-page--mobile-shell .game-title-block__separator,
.game-play-page--mobile-shell .game-title-block__provider,
.game-play-page--mobile-shell .game-session-pill {
  display: none;
}

.game-play-page--mobile-shell .game-title-block__title {
  max-width: none;
  text-align: left;
  font-size: clamp(0.92rem, 4.8vw, 1.12rem);
  letter-spacing: 0;
}

.game-play-page--mobile-shell .game-favorite-button,
.game-play-page--mobile-shell .game-back-button {
  width: 34px;
  height: 34px;
}

.game-play-page--mobile-shell .game-favorite-button img {
  width: 15px;
  height: 15px;
}

.game-play-page--mobile-shell .game-back-button svg {
  width: 18px;
  height: 18px;
}

.game-play-page--mobile-shell .game-buy-button {
  inline-size: 3.35rem;
  min-inline-size: 3.35rem;
  max-inline-size: 3.35rem;
  height: 34px;
  font-size: 0.68rem;
}

.game-play-page--mobile-shell .game-stage {
  width: 100%;
  max-width: 100%;
  height: var(--game-frame-height, 100%);
  min-height: 0;
  border: 0;
  border-radius: 8px 8px 0 0;
  box-shadow: none;
  contain: layout paint size;
}

.game-play-page--mobile-shell .game-state-panel {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 22px;
  transform: translateZ(0);
}

.game-play-page--mobile-shell .game-stage iframe {
  display: block;
  height: 100%;
  min-height: 0;
}

@media (max-width: 1000px) {
  .hyht-launch-loader {
    width: 240px;
    min-height: 210px;
  }

  .hyht-launch-loader__visual {
    width: 132px;
    height: 132px;
  }

  .hyht-launch-loader__visual::before {
    inset: 20px;
  }

  .hyht-launch-loader__ring--inner {
    inset: 16px;
  }

  .hyht-launch-loader__core {
    width: 66px;
    height: 66px;
  }

  .hyht-launch-loader__core img {
    width: 42px;
    height: 42px;
  }

  .hyht-launch-loader__brand {
    margin-top: 9px;
    font-size: 18px;
  }

  .hyht-launch-loader__status {
    margin-top: 7px;
    font-size: 11px;
  }

  .hyht-launch-loader__progress {
    width: 190px;
    margin-top: 14px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hyht-launch-loader__visual::before,
  .hyht-launch-loader__ring,
  .hyht-launch-loader__orbit,
  .hyht-launch-loader__core img,
  .hyht-launch-loader__progress i {
    animation: none;
  }

  .hyht-launch-loader__progress i {
    left: 29%;
  }
}
</style>
