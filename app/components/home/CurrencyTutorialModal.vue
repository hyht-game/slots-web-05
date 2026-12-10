<script setup lang="ts">
import type { TopGameLocalAssetManifest } from '~/types/top-games'
import type { SpineAssetSource } from '~/utils/spineWebcomponents'

type WalletGuideType = 'GC' | 'SC'

interface GuideTargetRect {
  bottom: number
  height: number
  left: number
  right: number
  top: number
  width: number
}

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  finish: []
}>()

const guideSteps = [
  {
    buttonLabel: 'NEXT',
    description: 'Play games for a chance to redeem prizes.',
    icon: '/icons/icon-sc.webp',
    label: 'Sweeps Coins',
    shortLabel: 'SC',
    summary: 'SC = REWARDS',
    wallet: 'SC' as WalletGuideType,
  },
  {
    buttonLabel: 'PLAY WITH GC',
    description: 'For entertainment play only.',
    icon: '/icons/icon-gc.webp',
    label: 'Gold Coins',
    shortLabel: 'GC',
    summary: 'GC = PLAY',
    wallet: 'GC' as WalletGuideType,
  },
] as const

const { setActiveWallet } = useHeaderWallet()
const { setPageScrollLocked } = usePageScrollLock()
const { gameConfig } = useGameConfig()
const { openGame } = useGameLauncher()
const brand = useBrand()
const topGameAssets = useAppConfig().topGameAssets as TopGameLocalAssetManifest
const activeStepIndex = ref(0)
const targetRect = ref<GuideTargetRect | null>(null)
const viewportWidth = ref(0)
const viewportHeight = ref(0)
const nextButtonRef = ref<HTMLButtonElement | null>(null)
const topGameGuideCardRef = ref<HTMLElement | null>(null)
const topGameGuideLiveRef = ref<HTMLElement | null>(null)
const isPreparingTopGameGuide = ref(false)
const isTopGameGuideActive = ref(false)
const isTopGameGuideCoachmarkVisible = ref(true)
const isTopGameGuideExpanded = ref(false)
const isPreviousGuideMaskVisible = ref(true)
const isTopGameGuideSpotlightReady = ref(false)
const isTopGameGuideSpotlightVisible = ref(false)
const isTopGameGuideMaskVisible = ref(false)
const isTopGameGuideSpineVisible = ref(false)
const isTopGameGuideSettled = ref(false)
const isTopGameGuideVisualReady = ref(false)
const isLaunchingTopGame = ref(false)
const topGameSourceRect = ref<GuideTargetRect | null>(null)
const topGameSpotlightStartRect = ref<GuideTargetRect | null>(null)
const topGameSpotlightRect = ref<GuideTargetRect | null>(null)
const topGameSpotlightStartRadius = ref('10px')
const topGameSpotlightRadius = ref('18px')
const topGameGuideSnapshotSrc = ref('')
const activeStep = computed(() => guideSteps[activeStepIndex.value] ?? guideSteps[0])
const isLastStep = computed(() => activeStepIndex.value === guideSteps.length - 1)
const hasTarget = computed(() => Boolean(targetRect.value))
const topRankedGame = computed(() => gameConfig.value.games
  .filter(game => Number(game.rank) > 0)
  .slice()
  .sort((left, right) => Number(left.rank) - Number(right.rank))[0] ?? null)
const topGameGuideLocalAsset = computed(() => topRankedGame.value ? topGameAssets[topRankedGame.value.id] : undefined)
const topGameGuidePosterSrc = computed(() => topGameGuideLocalAsset.value?.posterUrl || topRankedGame.value?.thumbnail || '')
const topGameGuideSpineAsset = computed<SpineAssetSource | null>(() => {
  const asset = topGameGuideLocalAsset.value
  if (!asset?.atlasUrl || !asset.skeletonUrl) return null
  return {
    animation: asset.animation,
    atlasUrl: asset.atlasUrl,
    skeletonUrl: asset.skeletonUrl,
  }
})
const topGameTargetRect = computed<GuideTargetRect | null>(() => {
  const rect = topGameSourceRect.value
  if (!rect) return null

  const maxTargetWidth = viewportWidth.value <= 1000 ? 190 : 246
  const targetWidth = Math.min(maxTargetWidth, viewportWidth.value - 36, rect.width * (viewportWidth.value <= 1000 ? 1.72 : 1.56))
  const scale = Math.max(1, targetWidth / Math.max(1, rect.width))
  const targetHeight = rect.height * scale
  const targetLeft = Math.max(18, (viewportWidth.value - targetWidth) / 2)
  const targetTop = Math.max(18, (viewportHeight.value - targetHeight) / 2)

  return {
    bottom: targetTop + targetHeight,
    height: targetHeight,
    left: targetLeft,
    right: targetLeft + targetWidth,
    top: targetTop,
    width: targetWidth,
  }
})
const topGameGuideStyle = computed(() => {
  const source = topGameSourceRect.value
  const target = topGameTargetRect.value
  if (!source || !target) return {}

  return {
    height: `${isTopGameGuideExpanded.value ? target.height : source.height}px`,
    left: `${isTopGameGuideExpanded.value ? target.left : source.left}px`,
    top: `${isTopGameGuideExpanded.value ? target.top : source.top}px`,
    width: `${isTopGameGuideExpanded.value ? target.width : source.width}px`,
  }
})
const topGameLiveStyle = computed(() => {
  const target = topGameTargetRect.value
  if (!target) return {}
  return {
    height: `${target.height}px`,
    left: `${target.left}px`,
    top: `${target.top}px`,
    width: `${target.width}px`,
  }
})
const topGameSpotlightStyle = computed(() => {
  const rect = isTopGameGuideSpotlightReady.value
    ? topGameSpotlightRect.value
    : topGameSpotlightStartRect.value
  if (!rect) return {}
  return {
    borderRadius: isTopGameGuideSpotlightReady.value
      ? topGameSpotlightRadius.value
      : topGameSpotlightStartRadius.value,
    height: `${rect.height}px`,
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
  }
})
let resizeObserver: ResizeObserver | null = null
let targetElement: HTMLElement | null = null
let targetRetryFrame: number | null = null
let targetRetryCount = 0
let topGameGuideSequenceId = 0

const highlightStyle = computed(() => {
  const rect = targetRect.value
  if (!rect) return {}
  const isMobile = window.innerWidth <= 1000
  const horizontalInset = 0
  const horizontalPadding = isMobile ? 4 : 7
  const verticalPadding = isMobile ? 4 : 7

  return {
    height: `${rect.height + verticalPadding * 2}px`,
    left: `${rect.left + horizontalInset - horizontalPadding}px`,
    top: `${rect.top - verticalPadding}px`,
    width: `${Math.max(0, rect.width - horizontalInset * 2 + horizontalPadding * 2)}px`,
  }
})

const coachmarkStyle = computed(() => {
  const safeWidth = Math.max(260, Math.min(330, viewportWidth.value - 24))
  const rect = targetRect.value
  if (!rect) {
    return {
      '--coachmark-arrow-left': '50%',
      left: `${Math.max(12, (viewportWidth.value - safeWidth) / 2)}px`,
      top: '112px',
      width: `${safeWidth}px`,
    }
  }

  const targetCenter = rect.left + rect.width / 2
  const left = Math.max(12, Math.min(viewportWidth.value - safeWidth - 12, targetCenter - safeWidth / 2))
  const arrowLeft = Math.max(24, Math.min(safeWidth - 24, targetCenter - left))

  return {
    '--coachmark-arrow-left': `${arrowLeft}px`,
    left: `${left}px`,
    top: `${rect.bottom + 18}px`,
    width: `${safeWidth}px`,
  }
})

function getVisibleWalletTarget() {
  return [...document.querySelectorAll<HTMLElement>('[data-currency-tutorial-target="wallets"]')]
    .find(element => {
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return rect.width > 0
        && rect.height > 0
        && style.display !== 'none'
        && style.visibility !== 'hidden'
    }) ?? null
}

function readTargetRect() {
  if (!import.meta.client) return
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
  const nextTarget = getVisibleWalletTarget()

  if (nextTarget !== targetElement) {
    resizeObserver?.disconnect()
    targetElement = nextTarget
    if (targetElement) {
      resizeObserver = new ResizeObserver(readTargetRect)
      resizeObserver.observe(targetElement)
    }
  }

  if (!nextTarget) {
    targetRect.value = null
    return
  }

  const controlRects = [...nextTarget.querySelectorAll<HTMLElement>('[data-wallet-fly-tab="true"], [data-wallet-fly-value="true"]')]
    .map(element => element.getBoundingClientRect())
    .filter(rect => rect.width > 0 && rect.height > 0)
  const fallbackRect = nextTarget.getBoundingClientRect()
  const rect = controlRects.length
    ? {
        bottom: Math.max(...controlRects.map(item => item.bottom)),
        left: Math.min(...controlRects.map(item => item.left)),
        right: Math.max(...controlRects.map(item => item.right)),
        top: Math.min(...controlRects.map(item => item.top)),
      }
    : fallbackRect
  targetRect.value = {
    bottom: rect.bottom,
    height: rect.bottom - rect.top,
    left: rect.left,
    right: rect.right,
    top: rect.top,
    width: rect.right - rect.left,
  }
}

function scheduleTargetRead(attempt = 0) {
  if (!import.meta.client) return
  if (targetRetryFrame !== null) cancelAnimationFrame(targetRetryFrame)
  targetRetryCount = attempt
  targetRetryFrame = requestAnimationFrame(() => {
    targetRetryFrame = null
    readTargetRect()
    if (!targetRect.value && props.open && targetRetryCount < 12) scheduleTargetRead(targetRetryCount + 1)
  })
}

function handleViewportChange() {
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
  scheduleTargetRead()
}

function getVisibleTopRankedCard() {
  return [...document.querySelectorAll<HTMLElement>('[data-top-game-rank="1"]')]
    .find((element) => {
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return rect.width > 0
        && rect.height > 0
        && style.display !== 'none'
        && style.visibility !== 'hidden'
    }) ?? null
}

function waitForAnimationFrame() {
  return new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
}

async function waitForTopGameGuideSpineReady(sequenceId: number) {
  for (let attempt = 0; attempt < 180; attempt += 1) {
    if (sequenceId !== topGameGuideSequenceId || !props.open) return false
    if (topGameGuideLiveRef.value?.querySelector('.top-game-spine--ready')) return true
    await waitForAnimationFrame()
  }
  return false
}

async function waitForVisibleTopRankedCard() {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const card = getVisibleTopRankedCard()
    if (card) return card
    await waitForAnimationFrame()
  }
  return null
}

async function scrollTopGamesBelowHeader(card: HTMLElement) {
  if (window.innerWidth <= 1000) return
  const section = card.closest<HTMLElement>('.top-games')
  if (!section) return

  setPageScrollLocked(false)
  await waitForAnimationFrame()
  const header = document.querySelector<HTMLElement>('.desktop-header')
  const headerBottom = header?.getBoundingClientRect().bottom ?? 88
  const targetTop = Math.max(0, window.scrollY + section.getBoundingClientRect().top - headerBottom - 12)
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: targetTop, behavior: reduceMotion ? 'auto' : 'smooth' })

  if (!reduceMotion) {
    await new Promise<void>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        window.removeEventListener('scrollend', finish)
        resolve()
      }
      window.addEventListener('scrollend', finish, { once: true })
      window.setTimeout(finish, 720)
    })
  }

  await waitForAnimationFrame()
  await waitForAnimationFrame()
}

async function openTopGameGuide() {
  if (isPreparingTopGameGuide.value || isTopGameGuideActive.value || !topRankedGame.value) return
  const sequenceId = ++topGameGuideSequenceId
  const trigger = nextButtonRef.value
  const triggerRect = trigger?.getBoundingClientRect()
  isPreparingTopGameGuide.value = true
  isTopGameGuideActive.value = true
  isTopGameGuideCoachmarkVisible.value = true
  isPreviousGuideMaskVisible.value = true
  isTopGameGuideSpotlightReady.value = false
  isTopGameGuideSpotlightVisible.value = false
  isTopGameGuideMaskVisible.value = false
  isTopGameGuideSpineVisible.value = false
  isTopGameGuideSettled.value = false
  isTopGameGuideVisualReady.value = false
  topGameGuideSnapshotSrc.value = ''
  setActiveWallet('GC')
  await nextTick()

  let source = await waitForVisibleTopRankedCard()
  if (source) {
    await scrollTopGamesBelowHeader(source)
    source = getVisibleTopRankedCard() ?? source
  }

  if (!source) {
    isTopGameGuideActive.value = false
    isPreparingTopGameGuide.value = false
    setPageScrollLocked(true)
    return
  }

  const spotlightElement = source.querySelector<HTMLElement>('.top-games__card') ?? source
  const spotlightRect = spotlightElement.getBoundingClientRect()
  if (triggerRect && triggerRect.width > 0 && triggerRect.height > 0) {
    const startWidth = triggerRect.width
    const startHeight = triggerRect.height
    const startCenterX = triggerRect.left + triggerRect.width / 2
    const startCenterY = triggerRect.top + triggerRect.height / 2
    const startLeft = Math.max(4, Math.min(window.innerWidth - startWidth - 4, startCenterX - startWidth / 2))
    const startTop = Math.max(4, Math.min(window.innerHeight - startHeight - 4, startCenterY - startHeight / 2))
    topGameSpotlightStartRect.value = {
      bottom: startTop + startHeight,
      height: startHeight,
      left: startLeft,
      right: startLeft + startWidth,
      top: startTop,
      width: startWidth,
    }
    topGameSpotlightStartRadius.value = trigger ? getComputedStyle(trigger).borderRadius || '10px' : '10px'
  }
  topGameSourceRect.value = {
    bottom: spotlightRect.bottom,
    height: spotlightRect.height,
    left: spotlightRect.left,
    right: spotlightRect.right,
    top: spotlightRect.top,
    width: spotlightRect.width,
  }
  topGameSpotlightRect.value = {
    bottom: spotlightRect.bottom,
    height: spotlightRect.height,
    left: spotlightRect.left,
    right: spotlightRect.right,
    top: spotlightRect.top,
    width: spotlightRect.width,
  }
  topGameSpotlightRadius.value = getComputedStyle(spotlightElement).borderRadius || (window.innerWidth <= 1000 ? '13px' : '18px')
  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
  setPageScrollLocked(true)
  await nextTick()

  topGameGuideSnapshotSrc.value = topGameGuidePosterSrc.value
  isTopGameGuideVisualReady.value = true
  await nextTick()
  const spineReadyPromise = topGameGuideSpineAsset.value
    ? waitForTopGameGuideSpineReady(sequenceId)
    : Promise.resolve(false)

  await waitForAnimationFrame()
  await waitForAnimationFrame()
  isTopGameGuideSpotlightVisible.value = true
  await new Promise<void>(resolve => window.setTimeout(resolve, 260))
  if (sequenceId !== topGameGuideSequenceId || !props.open) return
  isTopGameGuideMaskVisible.value = true
  isPreviousGuideMaskVisible.value = false
  await new Promise<void>(resolve => window.setTimeout(resolve, 260))
  if (sequenceId !== topGameGuideSequenceId || !props.open) return
  isTopGameGuideSpotlightReady.value = true
  await new Promise<void>(resolve => window.setTimeout(resolve, 800))
  if (sequenceId !== topGameGuideSequenceId || !props.open) return
  isTopGameGuideCoachmarkVisible.value = false
  await new Promise<void>(resolve => window.setTimeout(resolve, 300))
  if (sequenceId !== topGameGuideSequenceId || !props.open) return
  isTopGameGuideExpanded.value = true
  await new Promise<void>(resolve => window.setTimeout(resolve, 980))
  if (sequenceId !== topGameGuideSequenceId || !props.open) return
  const isSpineReady = await spineReadyPromise
  if (sequenceId !== topGameGuideSequenceId || !props.open) return
  if (isSpineReady) {
    isTopGameGuideSpineVisible.value = true
    await new Promise<void>(resolve => window.setTimeout(resolve, 280))
    if (sequenceId !== topGameGuideSequenceId || !props.open) return
  }
  isTopGameGuideSettled.value = true
  isPreparingTopGameGuide.value = false
  await nextTick()
  topGameGuideCardRef.value?.focus({ preventScroll: true })
}

async function launchTopRankedGame() {
  const game = topRankedGame.value
  if (!game || isLaunchingTopGame.value || !isTopGameGuideSettled.value) return
  isLaunchingTopGame.value = true
  emit('finish')
  await nextTick()
  await openGame(game)
}

async function showStep(index: number) {
  activeStepIndex.value = index
  setActiveWallet(guideSteps[index]?.wallet ?? 'SC')
  await nextTick()
  scheduleTargetRead()
}

async function handleNext() {
  if (!isLastStep.value) {
    await showStep(activeStepIndex.value + 1)
    nextButtonRef.value?.focus({ preventScroll: true })
    return
  }

  await openTopGameGuide()
}

function stopTargetTracking() {
  if (targetRetryFrame !== null) cancelAnimationFrame(targetRetryFrame)
  targetRetryFrame = null
  resizeObserver?.disconnect()
  resizeObserver = null
  targetElement = null
  targetRect.value = null
}

watch(() => props.open, async open => {
  if (!import.meta.client) return
  setPageScrollLocked(open)
  if (!open) {
    stopTargetTracking()
    isPreparingTopGameGuide.value = false
    isTopGameGuideActive.value = false
    isTopGameGuideCoachmarkVisible.value = true
    isPreviousGuideMaskVisible.value = true
    isTopGameGuideExpanded.value = false
    isTopGameGuideSpotlightReady.value = false
    isTopGameGuideSpotlightVisible.value = false
    isTopGameGuideMaskVisible.value = false
    isTopGameGuideSpineVisible.value = false
    isTopGameGuideSettled.value = false
    isTopGameGuideVisualReady.value = false
    isLaunchingTopGame.value = false
    topGameSourceRect.value = null
    topGameSpotlightStartRect.value = null
    topGameSpotlightRect.value = null
    topGameGuideSnapshotSrc.value = ''
    topGameGuideSequenceId += 1
    return
  }

  viewportWidth.value = window.innerWidth
  viewportHeight.value = window.innerHeight
  isTopGameGuideActive.value = false
  isTopGameGuideCoachmarkVisible.value = true
  isPreviousGuideMaskVisible.value = true
  isTopGameGuideExpanded.value = false
  isTopGameGuideSpotlightReady.value = false
  isTopGameGuideSpotlightVisible.value = false
  isTopGameGuideMaskVisible.value = false
  isTopGameGuideSpineVisible.value = false
  isTopGameGuideSettled.value = false
  isTopGameGuideVisualReady.value = false
  isLaunchingTopGame.value = false
  topGameSourceRect.value = null
  topGameSpotlightStartRect.value = null
  topGameSpotlightRect.value = null
  topGameGuideSnapshotSrc.value = ''
  topGameGuideSequenceId += 1
  await showStep(0)
  await nextTick()
  nextButtonRef.value?.focus({ preventScroll: true })
}, { immediate: true })

onMounted(() => {
  window.addEventListener('resize', handleViewportChange, { passive: true })
  window.addEventListener('orientationchange', handleViewportChange, { passive: true })
  window.addEventListener('scroll', handleViewportChange, { passive: true, capture: true })
})

onBeforeUnmount(() => {
  topGameGuideSequenceId += 1
  stopTargetTracking()
  window.removeEventListener('resize', handleViewportChange)
  window.removeEventListener('orientationchange', handleViewportChange)
  window.removeEventListener('scroll', handleViewportChange, true)
  if (import.meta.client) setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear>
      <div
        v-if="open"
        class="currency-guide-overlay"
        :class="{
          'currency-guide-overlay--fallback': !hasTarget && !isTopGameGuideActive,
          'currency-guide-overlay--top-game': isTopGameGuideActive,
          'currency-guide-overlay--previous-mask': isTopGameGuideActive && isPreviousGuideMaskVisible && !hasTarget,
          'currency-guide-overlay--top-game-expanded': isTopGameGuideExpanded,
        }"
        @click.stop
      >
        <div
          v-if="hasTarget && (!isTopGameGuideActive || isPreviousGuideMaskVisible)"
          class="currency-guide-highlight"
          :class="`currency-guide-highlight--${activeStep.wallet.toLowerCase()}`"
          :style="highlightStyle"
          aria-hidden="true"
        ></div>

        <Transition name="currency-guide-coachmark-focus">
          <section
            v-if="!isTopGameGuideActive || isTopGameGuideCoachmarkVisible"
            class="currency-guide-coachmark app-modal-motion"
            :class="[
              `currency-guide-coachmark--${activeStep.wallet.toLowerCase()}`,
              { 'currency-guide-coachmark--over-focus': isTopGameGuideActive },
            ]"
            :style="coachmarkStyle"
            role="dialog"
            aria-modal="true"
            aria-labelledby="currency-guide-title"
            aria-describedby="currency-guide-description"
          >
          <span class="currency-guide-coachmark__arrow" aria-hidden="true"></span>

          <div class="currency-guide-coachmark__progress" aria-label="Tutorial progress">
            <span
              v-for="(_, index) in guideSteps"
              :key="index"
              :class="{ 'currency-guide-coachmark__dot--active': index === activeStepIndex }"
            ></span>
          </div>

          <div class="currency-guide-coachmark__heading">
            <div class="currency-guide-coachmark__coin" aria-hidden="true">
              <img :src="activeStep.icon" alt="">
            </div>
            <div>
              <p>{{ activeStepIndex + 1 }} OF {{ guideSteps.length }}</p>
              <h2 id="currency-guide-title">
                {{ activeStep.label }} <span aria-hidden="true">·</span> <span>{{ activeStep.shortLabel }}</span>
              </h2>
            </div>
          </div>

          <p id="currency-guide-description" class="currency-guide-coachmark__description">
            {{ activeStep.description }}
          </p>

          <p class="currency-guide-coachmark__summary" :class="`currency-guide-coachmark__summary--${activeStep.wallet.toLowerCase()}`">
            <img :src="activeStep.icon" alt="" aria-hidden="true">{{ activeStep.summary }}
          </p>

            <button ref="nextButtonRef" type="button" class="currency-guide-coachmark__next" :disabled="isPreparingTopGameGuide" @click="handleNext">
              {{ activeStep.buttonLabel }}
            </button>
          </section>
        </Transition>

        <div
          v-if="isTopGameGuideActive && topGameSourceRect"
          class="top-game-launch-guide__spotlight-outline"
          :class="{
            'top-game-launch-guide__spotlight-outline--ready': isTopGameGuideSpotlightReady,
            'top-game-launch-guide__spotlight-outline--visible': isTopGameGuideSpotlightVisible,
            'top-game-launch-guide__spotlight-outline--expanded': isTopGameGuideExpanded,
          }"
          :style="topGameSpotlightStyle"
          aria-hidden="true"
        ></div>

        <div v-if="isTopGameGuideActive" class="top-game-launch-guide" role="dialog" aria-modal="true" aria-label="Choose the number one top game">
          <div
            v-if="topGameSourceRect"
            class="top-game-launch-guide__spotlight"
            :class="{
              'top-game-launch-guide__spotlight--ready': isTopGameGuideSpotlightReady,
              'top-game-launch-guide__spotlight--visible': isTopGameGuideMaskVisible,
              'top-game-launch-guide__spotlight--expanded': isTopGameGuideExpanded,
            }"
            :style="topGameSpotlightStyle"
            aria-hidden="true"
          ></div>
          <div
            v-if="isTopGameGuideVisualReady"
            ref="topGameGuideCardRef"
            class="top-game-launch-guide__card"
            :class="{ 'top-game-launch-guide__card--expanded': isTopGameGuideExpanded }"
            :style="topGameGuideStyle"
            role="button"
            tabindex="0"
            data-allow-tab
            :aria-label="topRankedGame ? `Play ${topRankedGame.name}` : 'Play top game'"
            @click.stop="launchTopRankedGame"
            @keydown.enter.prevent="launchTopRankedGame"
            @keydown.space.prevent="launchTopRankedGame"
          >
            <img
              v-if="topGameGuideSnapshotSrc"
              :src="topGameGuideSnapshotSrc"
              alt=""
              class="top-game-launch-guide__snapshot"
              :class="{ 'top-game-launch-guide__snapshot--hidden': isTopGameGuideSpineVisible }"
              draggable="false"
              aria-hidden="true"
            >
          </div>
          <div
            v-if="topGameSourceRect && topGameGuideSpineAsset"
            ref="topGameGuideLiveRef"
            class="top-game-launch-guide__live"
            :class="{ 'top-game-launch-guide__live--visible': isTopGameGuideSpineVisible }"
            :style="topGameLiveStyle"
            aria-hidden="true"
          >
            <TopGameSpineVisual
              :asset="topGameGuideSpineAsset"
              :paused="false"
            />
          </div>
          <div
            v-if="isTopGameGuideSettled"
            class="top-game-launch-guide__affordance"
            :style="topGameLiveStyle"
            aria-hidden="true"
          >
            <span class="top-game-launch-guide__click-ring"></span>
            <span class="top-game-launch-guide__click-copy">
              <span class="top-game-launch-guide__click-copy-desktop">CLICK TO PLAY</span>
              <span class="top-game-launch-guide__click-copy-mobile">TAP TO PLAY</span>
            </span>
            <img
              :src="brand.assets.iosInstallGuideHand"
              alt=""
              class="top-game-launch-guide__click-hand"
              draggable="false"
            >
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.currency-guide-overlay {
  position: fixed;
  inset: 0;
  z-index: 159;
  overflow: hidden;
  pointer-events: auto;
}

.currency-guide-overlay--fallback {
  background: rgba(1, 4, 14, 0.78);
}

.currency-guide-overlay--top-game {
  background: transparent;
  transition: background-color 520ms ease;
}

.currency-guide-overlay--previous-mask {
  background: rgba(1, 4, 14, 0.8);
}

.currency-guide-overlay--top-game-expanded {
  background: rgba(1, 4, 14, 0.84);
}

.top-game-launch-guide {
  position: fixed;
  z-index: 2;
  inset: 0;
  overflow: hidden;
}

.top-game-launch-guide__card {
  position: fixed;
  z-index: 3;
  overflow: hidden;
  border-radius: 13px;
  opacity: 0;
  transition:
    top 960ms cubic-bezier(0.22, 0.75, 0.24, 1),
    left 960ms cubic-bezier(0.22, 0.75, 0.24, 1),
    width 960ms cubic-bezier(0.22, 0.75, 0.24, 1),
    height 960ms cubic-bezier(0.22, 0.75, 0.24, 1),
    opacity 220ms ease,
    filter 180ms ease;
  cursor: pointer;
  isolation: isolate;
  outline: none;
  will-change: top, left, width, height;
}

.top-game-launch-guide__card--expanded {
  opacity: 1;
}

.top-game-launch-guide__spotlight {
  position: fixed;
  z-index: 2;
  box-sizing: border-box;
  border: 2px solid rgba(255, 218, 74, 0.86);
  box-shadow:
    0 0 0 9999px rgba(1, 4, 14, 0.8),
    0 0 0 5px rgba(255, 211, 63, 0.16),
    0 0 24px rgba(255, 202, 44, 0.62);
  opacity: 0;
  transition:
    top 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    left 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    width 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    height 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    border-radius 1050ms cubic-bezier(0.16, 1, 0.3, 1);
  pointer-events: none;
}

.top-game-launch-guide__spotlight--visible {
  opacity: 1;
}

.top-game-launch-guide__spotlight--expanded {
  opacity: 0;
}

.top-game-launch-guide__spotlight-outline {
  position: fixed;
  z-index: 7;
  box-sizing: border-box;
  border: 2px solid rgba(255, 228, 99, 0.98);
  box-shadow:
    0 0 0 3px rgba(255, 211, 63, 0.18),
    0 0 18px rgba(255, 202, 44, 0.88);
  opacity: 0;
  transition:
    top 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    left 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    width 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    height 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    border-radius 1050ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 240ms ease;
  pointer-events: none;
}

.top-game-launch-guide__spotlight-outline--visible {
  opacity: 1;
}

.top-game-launch-guide__spotlight-outline--expanded {
  opacity: 0;
}

.top-game-launch-guide__card:hover,
.top-game-launch-guide__card:focus-visible {
  filter: brightness(1.08) saturate(1.05);
}

.top-game-launch-guide__snapshot {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: fill;
  opacity: 1;
  transition: opacity 260ms ease;
  pointer-events: none;
  user-select: none;
}

.top-game-launch-guide__snapshot--hidden {
  opacity: 0;
}

.top-game-launch-guide__live {
  position: fixed;
  z-index: 4;
  overflow: hidden;
  border-radius: 13px;
  opacity: 0;
  transition: opacity 260ms ease;
  pointer-events: none;
}

.top-game-launch-guide__live--visible {
  opacity: 1;
}

.top-game-launch-guide__live :deep(.top-game-spine) {
  width: 100%;
  height: 100%;
}

.top-game-launch-guide__affordance {
  position: fixed;
  z-index: 5;
  overflow: visible;
  border-radius: 13px;
  opacity: 0;
  pointer-events: none;
  animation: top-game-launch-guide-affordance-in 320ms ease forwards;
}

.top-game-launch-guide__affordance::before,
.top-game-launch-guide__affordance::after,
.top-game-launch-guide__click-ring {
  position: absolute;
  border: 2px solid rgba(255, 222, 78, 0.9);
  border-radius: inherit;
  content: '';
  opacity: 0;
  pointer-events: none;
  animation: top-game-launch-guide-attract 1.8s ease-out infinite;
}

.top-game-launch-guide__affordance::before {
  inset: -4px;
}

.top-game-launch-guide__affordance::after {
  inset: -4px;
  border-color: rgba(81, 226, 255, 0.78);
  animation-delay: 0.6s;
}

.top-game-launch-guide__click-ring {
  inset: -4px;
  border-color: rgba(195, 95, 255, 0.74);
  animation-delay: 1.2s;
}

.top-game-launch-guide__click-hand {
  position: absolute;
  right: -24px;
  bottom: -28px;
  width: 46px;
  height: auto;
  filter: drop-shadow(0 0 7px rgba(83, 229, 255, 0.9)) drop-shadow(0 5px 8px rgba(0, 0, 0, 0.46));
  transform-origin: 24% 10%;
  animation: top-game-launch-guide-tap 1.25s ease-in-out infinite;
}

.top-game-launch-guide__click-copy {
  position: absolute;
  top: auto;
  bottom: calc(100% + 18px);
  left: 50%;
  color: rgba(247, 252, 255, 0.96);
  font-family: var(--font-heading);
  font-size: 18px;
  font-weight: 900;
  letter-spacing: 0;
  line-height: 1;
  text-shadow: 0 0 8px rgba(74, 230, 255, 0.92), 0 0 16px rgba(175, 76, 255, 0.72);
  white-space: nowrap;
  transform: translateX(-50%);
  animation: top-game-launch-guide-copy-pulse 1.25s ease-in-out infinite;
}

.top-game-launch-guide__click-copy-mobile {
  display: none;
}

@keyframes top-game-launch-guide-attract {
  0% {
    opacity: 0;
    transform: scale(0.985);
  }
  18% { opacity: 0.9; }
  100% {
    opacity: 0;
    transform: scale(1.1);
  }
}

@keyframes top-game-launch-guide-tap {
  0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
  42% { transform: translate3d(-5px, -7px, 0) scale(0.94); }
  58% { transform: translate3d(-5px, -7px, 0) scale(0.9); }
  74% { transform: translate3d(0, 0, 0) scale(1.03); }
}

@keyframes top-game-launch-guide-affordance-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes top-game-launch-guide-copy-pulse {
  0%, 100% { opacity: 0.72; transform: translateX(-50%) translateY(0); }
  50% { opacity: 1; transform: translateX(-50%) translateY(-3px); }
}

@media (min-width: 1001px) {
  .top-game-launch-guide__card,
  .top-game-launch-guide__live,
  .top-game-launch-guide__affordance {
    border-radius: 18px;
  }
}

@media (max-width: 1000px) {
  .top-game-launch-guide__click-hand {
    right: -18px;
    bottom: -22px;
    width: 38px;
  }

  .top-game-launch-guide__click-copy {
    top: auto;
    bottom: calc(100% + 14px);
    font-size: 15px;
  }

  .top-game-launch-guide__click-copy-desktop {
    display: none;
  }

  .top-game-launch-guide__click-copy-mobile {
    display: inline;
  }
}

.currency-guide-highlight {
  position: fixed;
  z-index: 0;
  border: 2px solid var(--guide-accent);
  border-radius: 16px;
  background: transparent;
  box-shadow:
    0 0 0 9999px rgba(1, 4, 14, 0.8),
    0 0 0 4px rgba(var(--guide-accent-rgb), 0.2),
    0 0 18px rgba(var(--guide-accent-rgb), 0.72),
    inset 0 0 12px rgba(var(--guide-accent-rgb), 0.34);
  pointer-events: none;
  animation: currency-guide-highlight-pulse 1.9s ease-in-out infinite;
}

.currency-guide-highlight--gc,
.currency-guide-coachmark--gc {
  --guide-accent: #ffd62f;
  --guide-accent-rgb: 255, 214, 47;
}

.currency-guide-highlight--sc,
.currency-guide-coachmark--sc {
  --guide-accent: #68ee4f;
  --guide-accent-rgb: 104, 238, 79;
}

@keyframes currency-guide-highlight-pulse {
  0%, 100% { filter: brightness(0.92); }
  50% { filter: brightness(1.22); }
}

.currency-guide-coachmark {
  position: fixed;
  z-index: 1;
  border: 1px solid transparent;
  border-radius: 14px;
  padding: 18px;
  background:
    linear-gradient(102deg, rgba(5, 18, 37, 0.98), rgba(24, 8, 42, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.9), rgba(125, 61, 255, 0.78) 48%, rgba(255, 43, 214, 0.86)) border-box;
  color: #fff;
  box-shadow:
    0 16px 42px rgba(0, 0, 0, 0.5),
    0 0 18px rgba(var(--guide-accent-rgb), 0.16),
    inset 0 1px 1px rgba(255, 255, 255, 0.12);
}

.currency-guide-coachmark--over-focus {
  z-index: 6;
}

.currency-guide-coachmark-focus-leave-active {
  transition: opacity 240ms ease, transform 240ms ease !important;
}

.currency-guide-coachmark-focus-leave-to {
  opacity: 0;
  transform: translate3d(0, -8px, 0) scale(0.985);
}

.currency-guide-coachmark__arrow {
  position: absolute;
  top: -7px;
  left: var(--coachmark-arrow-left);
  width: 14px;
  height: 14px;
  border-top: 1px solid rgba(109, 235, 255, 0.82);
  border-left: 1px solid rgba(109, 235, 255, 0.82);
  background: #08172d;
  transform: translateX(-50%) rotate(45deg);
}

.currency-guide-coachmark__progress {
  position: absolute;
  top: 13px;
  right: 14px;
  display: flex;
  gap: 5px;
}

.currency-guide-coachmark__progress span {
  width: 16px;
  height: 3px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.16);
  transition: background 180ms ease, box-shadow 180ms ease;
}

.currency-guide-coachmark__progress .currency-guide-coachmark__dot--active {
  background: var(--guide-accent);
  box-shadow: 0 0 7px rgba(var(--guide-accent-rgb), 0.62);
}

.currency-guide-coachmark__heading {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  padding-right: 0;
}

.currency-guide-coachmark__coin {
  display: grid;
  width: 52px;
  height: 52px;
  place-items: center;
  border: 1px solid rgba(var(--guide-accent-rgb), 0.48);
  border-radius: 50%;
  background: rgba(var(--guide-accent-rgb), 0.1);
  box-shadow: 0 0 12px rgba(var(--guide-accent-rgb), 0.2);
}

.currency-guide-coachmark__coin img {
  width: 42px;
  height: 42px;
  object-fit: contain;
}

.currency-guide-coachmark__heading p {
  margin: 0 0 4px;
  color: rgba(166, 198, 226, 0.74);
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}

.currency-guide-coachmark h2 {
  margin: 0;
  font-family: var(--font-heading);
  font-size: 21px;
  font-weight: 850;
  line-height: 1.05;
  letter-spacing: 0;
  white-space: nowrap;
}

.currency-guide-coachmark h2 span {
  color: var(--guide-accent);
  font-size: 13px;
}

.currency-guide-coachmark__description {
  margin: 14px 0 0;
  color: rgba(218, 230, 245, 0.82);
  font-size: 13px;
  font-weight: 550;
  line-height: 1.45;
}

.currency-guide-coachmark__summary {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 12px 0 0;
  color: rgba(245, 250, 255, 0.96);
  font-size: 13px;
  font-weight: 900;
  line-height: 1;
}

.currency-guide-coachmark__summary > img {
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  object-fit: contain;
  filter: drop-shadow(0 0 6px rgba(var(--guide-accent-rgb), 0.42));
}

.currency-guide-coachmark__next {
  display: inline-flex;
  width: auto;
  min-width: 112px;
  height: 38px;
  align-items: center;
  justify-content: center;
  margin-top: 16px;
  margin-left: auto;
  border: 1px solid rgba(204, 250, 255, 0.9);
  border-radius: 10px;
  padding: 0 18px;
  background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
  color: #fff;
  cursor: pointer;
  font-size: 13px;
  font-weight: 900;
  line-height: 1;
  box-shadow:
    inset 0 1px 2px rgba(255, 255, 255, 0.25),
    0 4px 10px rgba(125, 61, 255, 0.24);
}

.currency-guide-coachmark__next:hover {
  filter: brightness(1.08);
}

.currency-guide-coachmark__next:active {
  transform: scale(0.98);
}

.currency-guide-coachmark__next:disabled {
  cursor: wait;
  opacity: 0.68;
}

@media (max-width: 1000px) {
  .currency-guide-coachmark {
    padding: 16px;
  }

  .currency-guide-coachmark__heading {
    grid-template-columns: 46px minmax(0, 1fr);
    gap: 10px;
  }

  .currency-guide-coachmark__coin {
    width: 46px;
    height: 46px;
  }

  .currency-guide-coachmark__coin img {
    width: 37px;
    height: 37px;
  }

  .currency-guide-coachmark h2 {
    font-size: clamp(16px, 4.9vw, 19px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .currency-guide-highlight {
    animation: none;
  }

  .top-game-launch-guide__card {
    transition-duration: 1ms;
  }

  .top-game-launch-guide__affordance::before,
  .top-game-launch-guide__affordance::after,
  .top-game-launch-guide__click-ring,
  .top-game-launch-guide__click-hand,
  .top-game-launch-guide__click-copy {
    animation: none;
  }

  .top-game-launch-guide__affordance::before {
    opacity: 0.72;
  }
}
</style>
