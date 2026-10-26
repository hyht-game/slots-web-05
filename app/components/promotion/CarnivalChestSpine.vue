<script setup lang="ts">
import {
  CARNIVAL_V3_CHEST_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const props = defineProps<{ mode: 'normal' | 'premium' }>()
const emit = defineEmits<{ complete: []; glow: [] }>()
const hostRef = ref<HTMLElement | null>(null)
const overlayId = `carnival-chest-${useId().replace(/[^a-z0-9_-]/gi, '')}`
type ChestSpineElement = HTMLElement & {
  state?: {
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => {
      animationEnd?: number
      listener?: { complete: () => void }
    } | undefined
  }
}
let spineElement: ChestSpineElement | null = null
let mountId = 0
let completionTimer: number | null = null
let glowTimer: number | null = null
let completed = false
let glowed = false

function emitGlow() {
  if (glowed) return
  glowed = true
  if (glowTimer !== null) window.clearTimeout(glowTimer)
  glowTimer = null
  emit('glow')
}

function finishOpening() {
  if (completed) return
  emitGlow()
  completed = true
  if (completionTimer !== null) window.clearTimeout(completionTimer)
  completionTimer = null
  emit('complete')
}

function destroy() {
  mountId += 1
  if (completionTimer !== null) window.clearTimeout(completionTimer)
  if (glowTimer !== null) window.clearTimeout(glowTimer)
  completionTimer = null
  glowTimer = null
  glowed = false
  completed = false
  disposeSpineElement(spineElement)
  spineElement = null
  disposeSpineOverlay(overlayId)
  hostRef.value?.replaceChildren()
}

onMounted(async () => {
  const currentMountId = ++mountId
  try {
    await loadSpineRuntime()
    await nextTick()
    if (currentMountId !== mountId || !hostRef.value) return

    ensureBodySpineOverlay(overlayId, { maxDevicePixelRatio: 2, parent: hostRef.value })
    const element = document.createElement('spine-skeleton') as ChestSpineElement
    element.setAttribute('overlay-id', overlayId)
    element.setAttribute('atlas', CARNIVAL_V3_CHEST_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', CARNIVAL_V3_CHEST_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation', CARNIVAL_V3_CHEST_SPINE_ASSET.animation)
    element.setAttribute('animation-bounds', CARNIVAL_V3_CHEST_SPINE_ASSET.animationBounds)
    element.setAttribute('skin', props.mode === 'premium' ? 'XZ_VIP' : 'XZ_Normal')
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.style.width = '100%'
    element.style.height = '100%'
    spineElement = element
    hostRef.value.appendChild(element)
    await waitForSpineElementReady(element)
    if (currentMountId !== mountId) return
    const entry = element.state?.setAnimation?.(0, CARNIVAL_V3_CHEST_SPINE_ASSET.animation, false)
    if (!entry) {
      finishOpening()
      return
    }
    entry.listener = { complete: finishOpening }
    const animationDuration = entry.animationEnd || 2.07
    const glowAt = Math.max(0.18, Math.min(animationDuration - 0.16, animationDuration * 0.68))
    glowTimer = window.setTimeout(emitGlow, glowAt * 1000)
    completionTimer = window.setTimeout(finishOpening, animationDuration * 1000 + 500)
  } catch {
    if (currentMountId === mountId) {
      finishOpening()
      destroy()
    }
  }
})

onBeforeUnmount(destroy)
</script>

<template>
  <span ref="hostRef" aria-hidden="true"></span>
</template>
