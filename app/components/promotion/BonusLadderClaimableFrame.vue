<script setup lang="ts">
import {
  BONUS_LADDER_CLAIMABLE_UI_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const hostRef = ref<HTMLElement | null>(null)
const overlayId = `bonus-ladder-claimable-${useId().replace(/[^a-z0-9_-]/gi, '')}`
let spineElement: HTMLElement | null = null
let mountId = 0

function destroy() {
  mountId += 1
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

    ensureBodySpineOverlay(overlayId, {
      className: 'bonus-ladder-claimable-frame__overlay',
      maxDevicePixelRatio: 2,
      parent: hostRef.value,
    })

    const element = document.createElement('spine-skeleton')
    element.setAttribute('overlay-id', overlayId)
    element.setAttribute('atlas', BONUS_LADDER_CLAIMABLE_UI_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', BONUS_LADDER_CLAIMABLE_UI_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation', BONUS_LADDER_CLAIMABLE_UI_SPINE_ASSET.animation)
    element.setAttribute('animation-bounds', BONUS_LADDER_CLAIMABLE_UI_SPINE_ASSET.animationBounds)
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'
    spineElement = element
    hostRef.value.appendChild(element)
    await waitForSpineElementReady(element)
  } catch {
    if (currentMountId === mountId) destroy()
  }
})

onBeforeUnmount(destroy)
</script>

<template>
  <div ref="hostRef" class="bonus-ladder-claimable-frame" aria-hidden="true"></div>
</template>

<style scoped>
.bonus-ladder-claimable-frame {
  position: absolute;
  z-index: 1;
  inset: -13.25% -11% -12.75%;
  pointer-events: none;
}
.bonus-ladder-claimable-frame :deep(spine-overlay),
.bonus-ladder-claimable-frame :deep(spine-skeleton) {
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
