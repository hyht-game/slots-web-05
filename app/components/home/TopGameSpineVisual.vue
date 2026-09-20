<script setup lang="ts">
import type { SpineAssetSource } from '~/utils/spineWebcomponents'
import {
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  onViewportZoomProtectionChange,
  shouldReduceSpineForViewportZoom,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const props = defineProps<{
  asset: SpineAssetSource
  paused?: boolean
}>()

type TopGameSpineElement = HTMLElement & {
  animationsBound?: string[]
  calculateBounds?: (useAnimationBounds?: boolean) => void
  skeleton?: { data?: { animations?: Array<{ name?: string }> } }
  state?: {
    setAnimation: (trackIndex: number, animationName: string, loop: boolean) => unknown
    timeScale?: number
  }
}

type TopGameSpineOverlay = HTMLElement & {
  running?: boolean
  startRenderingLoop?: () => void
  visible?: boolean
}

const stageRef = ref<HTMLElement | null>(null)
const isReady = ref(false)
const overlayId = `top-game-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
let spineElement: TopGameSpineElement | null = null
let mountId = 0
let stopViewportProtection: (() => void) | null = null
let visibilityObserver: IntersectionObserver | null = null
let visibilityDisposeTimer: ReturnType<typeof setTimeout> | null = null
let isInViewport = false
let isMobileViewport = false
let spineOverlay: TopGameSpineOverlay | null = null

function clearVisibilityDisposeTimer() {
  if (!visibilityDisposeTimer) return
  clearTimeout(visibilityDisposeTimer)
  visibilityDisposeTimer = null
}

function syncPlaybackState() {
  const shouldPlay = !props.paused && isInViewport
  if (spineElement?.state) spineElement.state.timeScale = shouldPlay ? 1 : 0
  if (!spineOverlay) return

  spineOverlay.visible = shouldPlay
  if (shouldPlay && !spineOverlay.running) spineOverlay.startRenderingLoop?.()
}

function startVisibilityTracking() {
  visibilityObserver?.disconnect()
  visibilityObserver = null
  const stage = stageRef.value
  if (!stage) return
  if (!('IntersectionObserver' in window)) {
    isInViewport = true
    void mountSpine()
    return
  }

  visibilityObserver = new IntersectionObserver(([entry]) => {
    const nextVisible = entry?.isIntersecting ?? false
    if (isInViewport === nextVisible) return
    isInViewport = nextVisible
    clearVisibilityDisposeTimer()

    if (isInViewport) {
      if (!spineElement && !props.paused) void mountSpine()
      else syncPlaybackState()
      return
    }

    syncPlaybackState()
    visibilityDisposeTimer = setTimeout(() => {
      visibilityDisposeTimer = null
      if (!isInViewport) destroySpine()
    }, isMobileViewport ? 160 : 600)
  }, {
    rootMargin: isMobileViewport ? '0px' : '120px 0px',
    threshold: 0.01,
  })
  visibilityObserver.observe(stage)
}

function destroySpine() {
  mountId += 1
  disposeSpineElement(spineElement)
  spineElement = null
  disposeSpineOverlay(overlayId)
  spineOverlay = null
  stageRef.value?.replaceChildren()
  isReady.value = false
}

async function mountSpine() {
  if (!import.meta.client || props.paused || !isInViewport || spineElement || !stageRef.value || shouldReduceSpineForViewportZoom()) return
  const currentMountId = ++mountId

  try {
    await loadSpineRuntime()
    await nextTick()
    const stage = stageRef.value
    if (currentMountId !== mountId || !stage || shouldReduceSpineForViewportZoom()) return

    const overlay = ensureBodySpineOverlay(overlayId, {
      className: 'top-game-spine__overlay',
      maxDevicePixelRatio: isMobileViewport ? 1.75 : 1.5,
      parent: stage,
    })
    if (!overlay) throw new Error('Unable to create top game Spine overlay.')
    spineOverlay = overlay as TopGameSpineOverlay

    const element = document.createElement('spine-skeleton') as TopGameSpineElement
    element.setAttribute('overlay-id', overlayId)
    element.setAttribute('atlas', props.asset.atlasUrl)
    element.setAttribute('skeleton', props.asset.skeletonUrl)
    element.setAttribute('fit', 'cover')
    element.setAttribute('clip', 'false')
    element.setAttribute('padding', '0')
    if (props.asset.animation) {
      element.setAttribute('animation', props.asset.animation)
      element.setAttribute('animation-bounds', props.asset.animation)
    }
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'
    spineElement = element
    stage.appendChild(element)

    await waitForSpineElementReady(element)
    if (currentMountId !== mountId || spineElement !== element) return
    const animationNames = element.skeleton?.data?.animations
      ?.map(animation => animation.name || '')
      .filter(Boolean) ?? []
    const animationName = props.asset.animation && animationNames.includes(props.asset.animation)
      ? props.asset.animation
      : animationNames[0]
    if (!animationName || !element.state) throw new Error('Top game Spine animation is unavailable.')

    element.animationsBound = [animationName]
    element.state.setAnimation(0, animationName, true)
    syncPlaybackState()
    element.calculateBounds?.(true)
    isReady.value = true
  } catch {
    if (currentMountId === mountId) destroySpine()
  }
}

function remountSpine() {
  destroySpine()
  if (shouldReduceSpineForViewportZoom()) return
  void nextTick(mountSpine)
}

onMounted(() => {
  isMobileViewport = window.matchMedia('(max-width: 1000px)').matches
  stopViewportProtection = onViewportZoomProtectionChange(remountSpine)
  startVisibilityTracking()
})

watch([() => props.asset.animation, () => props.asset.atlasUrl, () => props.asset.skeletonUrl], remountSpine)
watch(() => props.paused, (paused) => {
  if (paused || spineElement) {
    syncPlaybackState()
    return
  }
  if (isInViewport) void mountSpine()
})

onBeforeUnmount(() => {
  clearVisibilityDisposeTimer()
  visibilityObserver?.disconnect()
  visibilityObserver = null
  stopViewportProtection?.()
  stopViewportProtection = null
  destroySpine()
})
</script>

<template>
  <div class="top-game-spine" :class="{ 'top-game-spine--ready': isReady }" aria-hidden="true">
    <div ref="stageRef" class="top-game-spine__stage"></div>
  </div>
</template>

<style scoped>
.top-game-spine,
.top-game-spine__stage {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.top-game-spine {
  z-index: 2;
  overflow: hidden;
  pointer-events: none;
}

.top-game-spine__stage {
  z-index: 1;
  opacity: 0;
  transition: opacity 180ms ease;
}

.top-game-spine--ready .top-game-spine__stage {
  opacity: 1;
}

.top-game-spine :deep(.top-game-spine__overlay),
.top-game-spine :deep(spine-overlay),
.top-game-spine :deep(spine-skeleton),
.top-game-spine :deep(canvas) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100% !important;
  height: 100% !important;
}

@media (prefers-reduced-motion: reduce) {
  .top-game-spine__stage { display: none; }
}
</style>
