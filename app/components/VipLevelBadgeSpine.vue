<script setup lang="ts">
import { VIP_BADGE_SPINE_ASSET, disposeSpineElement, disposeSpineOverlay, ensureBodySpineOverlay, loadSpineRuntime, waitForSpineElementReady } from '~/utils/spineWebcomponents'

const props = defineProps<{
  active: boolean
  alt: string
  enabled: boolean
  fallbackSrc: string
  level: number
  replayKey: number
  variant: 'desktop' | 'mobile' | 'mobile-hero'
}>()

type BadgeSpineElement = HTMLElement & {
  state?: {
    setAnimation: (trackIndex: number, animationName: string, loop: boolean) => unknown
  }
}

const instance = getCurrentInstance()
const useStaticBadge = useBrand().id === 'phiboss'
const overlayId = `vip-level-badge-${instance?.uid ?? Math.random().toString(36).slice(2)}`
const stageRef = ref<HTMLElement | null>(null)
const visible = ref(false)
let spineElement: BadgeSpineElement | null = null
let mountId = 0
let revealId = 0
let retryAttempt = 0
let retryTimer: number | null = null
const RETRY_DELAYS = [180, 480, 900] as const

const skin = computed(() => {
  const level = Math.min(9, Math.max(0, Math.trunc(props.level)))
  return `Lv${level + 1}`
})

const presentation = computed(() => {
  if (props.variant === 'mobile-hero') {
    return { pad: '-0.32', yAxis: '0.02' }
  }

  return {
    pad: props.variant === 'mobile' ? '-0.11' : '-0.08',
    yAxis: props.variant === 'desktop' ? '0.045' : '0.07',
  }
})

function clearSpine() {
  revealId += 1
  visible.value = false
  disposeSpineElement(spineElement)
  spineElement = null
  disposeSpineOverlay(overlayId)
}

function clearRetryTimer() {
  if (retryTimer === null) return
  window.clearTimeout(retryTimer)
  retryTimer = null
}

function waitForStageLayout(currentMountId: number) {
  return new Promise<HTMLElement | null>((resolve) => {
    let frameCount = 0

    const check = () => {
      const stage = stageRef.value
      if (currentMountId !== mountId || !props.enabled || !props.active || !stage?.isConnected) {
        resolve(null)
        return
      }

      const rect = stage.getBoundingClientRect()
      if (rect.width > 1 && rect.height > 1) {
        resolve(stage)
        return
      }

      frameCount += 1
      if (frameCount >= 8) {
        resolve(null)
        return
      }
      requestAnimationFrame(check)
    }

    requestAnimationFrame(check)
  })
}

function scheduleRetry() {
  if (!import.meta.client || !props.enabled || !props.active || retryAttempt >= RETRY_DELAYS.length) return
  clearRetryTimer()
  const delay = RETRY_DELAYS[retryAttempt]!
  retryAttempt += 1
  retryTimer = window.setTimeout(() => {
    retryTimer = null
    void mountSpine({ retry: true })
  }, delay)
}

function playOnce() {
  spineElement?.state?.setAnimation(0, VIP_BADGE_SPINE_ASSET.animation ?? 'animation', false)
}

function waitForRenderedFrame() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })
}

async function revealSpine() {
  if (!props.active || !props.enabled || !spineElement) return

  const currentRevealId = ++revealId
  visible.value = false
  playOnce()
  await waitForRenderedFrame()

  if (currentRevealId !== revealId || !props.active || !props.enabled || !spineElement) return
  visible.value = true
}

async function mountSpine(options: { retry?: boolean } = {}) {
  if (useStaticBadge) return
  if (!import.meta.client || !props.enabled || !stageRef.value) return
  if (!options.retry) {
    retryAttempt = 0
    clearRetryTimer()
  }

  const currentMountId = ++mountId
  clearSpine()

  try {
    await loadSpineRuntime()
    await nextTick()
    const stage = await waitForStageLayout(currentMountId)
    if (!stage) throw new Error('VIP badge stage is not ready.')

    const overlay = ensureBodySpineOverlay(overlayId, {
      attributes: props.variant === 'mobile-hero'
        ? {
            'overflow-bottom': 0.2,
            'overflow-left': 0.2,
            'overflow-right': 0.2,
            'overflow-top': 0.25,
          }
        : undefined,
      className: 'vip-level-badge__overlay',
      parent: stage,
    })
    if (!overlay) throw new Error('Unable to create VIP badge overlay.')

    const element = document.createElement('spine-skeleton') as BadgeSpineElement
    element.setAttribute('overlay-id', overlayId)
    element.setAttribute('atlas', VIP_BADGE_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', VIP_BADGE_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation', VIP_BADGE_SPINE_ASSET.animation ?? 'animation')
    element.setAttribute('animation-bounds', VIP_BADGE_SPINE_ASSET.animationBounds ?? 'animation')
    element.setAttribute('skin', skin.value)
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('pad-left', presentation.value.pad)
    element.setAttribute('pad-right', presentation.value.pad)
    element.setAttribute('pad-top', presentation.value.pad)
    element.setAttribute('pad-bottom', presentation.value.pad)
    element.setAttribute('x-axis', '0')
    element.setAttribute('y-axis', presentation.value.yAxis)
    element.style.width = '100%'
    element.style.height = '100%'

    spineElement = element
    stage.appendChild(element)
    await waitForSpineElementReady(element)
    if (currentMountId !== mountId || spineElement !== element) return

    await revealSpine()
    if (currentMountId === mountId && visible.value) {
      retryAttempt = 0
      clearRetryTimer()
    }
  } catch {
    if (currentMountId !== mountId) return
    clearSpine()
    scheduleRetry()
  }
}

watch(() => props.enabled, (enabled) => {
  mountId += 1
  clearRetryTimer()
  retryAttempt = 0
  clearSpine()
  if (enabled && props.active) void nextTick(() => mountSpine())
})

watch(skin, (nextSkin) => {
  if (!spineElement) {
    if (props.enabled && props.active) void mountSpine()
    return
  }
  spineElement.setAttribute('skin', nextSkin)
  if (props.active) void revealSpine()
})

watch(() => [props.active, props.replayKey] as const, ([active]) => {
  if (!active) {
    revealId += 1
    visible.value = false
    return
  }

  if (!props.enabled) return
  if (spineElement) void revealSpine()
  else void mountSpine()
})

onMounted(() => {
  if (props.enabled && props.active) void mountSpine()
})

onBeforeUnmount(() => {
  mountId += 1
  clearRetryTimer()
  clearSpine()
})
</script>

<template>
  <span class="vip-level-badge" :class="`vip-level-badge--${variant}`">
    <span
      ref="stageRef"
      class="vip-level-badge__stage"
      :class="{ 'vip-level-badge__stage--visible': visible }"
      aria-hidden="true"
    ></span>
    <img
      :src="fallbackSrc"
      :alt="alt"
      class="vip-level-badge__fallback"
      :class="{ 'vip-level-badge__fallback--hidden': visible }"
    />
  </span>
</template>

<style scoped>
.vip-level-badge,
.vip-level-badge__stage,
.vip-level-badge__stage :deep(.vip-level-badge__overlay),
.vip-level-badge__stage :deep(spine-overlay),
.vip-level-badge__stage :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.vip-level-badge {
  z-index: 2;
  border-radius: inherit;
  pointer-events: none;
}

.vip-level-badge__stage {
  opacity: 0;
  transition: opacity 90ms ease;
}

.vip-level-badge__stage--visible {
  opacity: 1;
}

.vip-level-badge__stage :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.vip-level-badge__fallback {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 68%;
  height: 68%;
  object-fit: contain;
  opacity: 1;
  transform: translate(-50%, -50%);
  transition: opacity 90ms ease;
}

.vip-level-badge__fallback--hidden {
  opacity: 0;
}

.vip-level-badge--mobile-hero .vip-level-badge__fallback {
  width: 100%;
  height: 100%;
}

.vip-level-badge--mobile .vip-level-badge__fallback {
  width: 72%;
  height: 72%;
}

.vip-level-badge--mobile-hero .vip-level-badge__stage :deep(canvas) {
  width: 140% !important;
  height: 145% !important;
}
</style>
