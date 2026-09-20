<script setup lang="ts">
import type { SavingsSafariModal } from '~/mock/promotion-modals'
import { PIGGY_BATTERY_SPINE_ASSET, PIGGY_CHARACTER_SPINE_ASSET, disposeSpineElement, disposeSpineOverlay, ensureBodySpineOverlay, loadSpineRuntime, onViewportZoomProtectionChange, shouldReduceSpineForViewportZoom, waitForSpineElementReady } from '~/utils/spineWebcomponents'

const PIGGY_CHARACTER_SPINE = {
  atlasUrl: PIGGY_CHARACTER_SPINE_ASSET.atlasUrl,
  imageUrl: PIGGY_CHARACTER_SPINE_ASSET.imageUrl,
  overlayId: 'savings-safari-piggy-character',
  skeletonUrl: PIGGY_CHARACTER_SPINE_ASSET.skeletonUrl,
}
const PIGGY_BATTERY_SPINE = {
  atlasUrl: PIGGY_BATTERY_SPINE_ASSET.atlasUrl,
  imageUrl: PIGGY_BATTERY_SPINE_ASSET.imageUrl,
  overlayId: 'savings-safari-piggy-battery',
  skeletonUrl: PIGGY_BATTERY_SPINE_ASSET.skeletonUrl,
}
const PIGGY_CHARACTER_ANIMATIONS = {
  enter: '1_Enter',
  explosion: '3_Explosion',
  idle: '2_Idle',
} as const
const PIGGY_BATTERY_ANIMATIONS = {
  full: '2Full',
  idle: '1idle',
} as const
const props = defineProps<{
  busy?: boolean
  buyingLocked?: boolean
  buyingLockedLabel?: string
  modal: SavingsSafariModal
  open: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  buy: [modal: SavingsSafariModal]
  close: []
}>()

const { setPageScrollLocked } = usePageScrollLock()

const panelRef = ref<HTMLElement | null>(null)
// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: panelRef,
  onClose: close,
})

const spineStageRef = ref<HTMLElement | null>(null)
const batteryStageRef = ref<HTMLElement | null>(null)
const countdownRemainingSeconds = ref(0)
const displayedProgressPercent = ref(0)
const isPiggySpineReady = ref(false)
const isBatterySpineReady = ref(false)
const isViewportZoomProtected = ref(false)
let countdownTimer: number | null = null
let safariSpineStartFrame: number | null = null
let batterySpineStartTimer: number | null = null
let spineElement: HTMLElement | null = null
let batterySpineElement: HTMLElement | null = null
let spineMountId = 0
let batterySpineMountId = 0
let currentPiggyAnimation = ''
let currentBatteryAnimation = ''
let hasPlayedPiggyExplosion = false
let cleanupViewportZoomProtection: (() => void) | null = null
let progressRevealFrame: number | null = null

const progressStyle = computed(() => ({
  '--safari-progress': `${displayedProgressPercent.value}%`,
}))
const descriptionParts = computed(() => props.modal.description.split(/(SC)/g).filter(Boolean))
const isDepositDisabled = computed(() => props.busy || props.buyingLocked || !props.modal.canBuy)
const countdownLabel = computed(() => props.buyingLockedLabel || (
  countdownRemainingSeconds.value > 0
    ? `Next available in ${formatCountdown(countdownRemainingSeconds.value)}`
    : ''
))
const isPiggyFull = computed(() => props.modal.progressPercent >= 100)
const isProgressReady = computed(() => props.modal.progressPercent >= 100 && props.modal.canBuy && !props.buyingLocked)
function shouldUseCompactPiggyBounds() {
  return import.meta.client && window.matchMedia('(max-width: 1000px)').matches
}

type PiggySpineElement = HTMLElement & {
  skeleton?: { data?: { animations?: { name?: string }[] } }
  state?: {
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => { listener?: { complete?: () => void } } | undefined
  }
}

function getPiggySpineElement(element: HTMLElement | null = spineElement) {
  return element as PiggySpineElement | null
}

function getSpineAnimationName(
  animations: Record<string, string>,
  kind: string,
  element: HTMLElement | null,
) {
  const readyElement = getPiggySpineElement(element)
  const targetName = animations[kind]?.toLowerCase() || kind.toLowerCase()
  const animationNames = readyElement?.skeleton?.data?.animations
    ?.map(item => item.name || '')
    .filter(Boolean) ?? []

  return animationNames.find(name => name.toLowerCase() === targetName)
    || animationNames.find(name => name.toLowerCase().includes(targetName))
    || ''
}

function getPiggyAnimationName(kind: keyof typeof PIGGY_CHARACTER_ANIMATIONS, element: HTMLElement | null = spineElement) {
  return getSpineAnimationName(PIGGY_CHARACTER_ANIMATIONS, kind, element)
}

function setPiggyAnimation(
  kind: keyof typeof PIGGY_CHARACTER_ANIMATIONS,
  options: { loop?: boolean; onComplete?: () => void } = {},
) {
  const readyElement = getPiggySpineElement()
  const animationName = getPiggyAnimationName(kind)
  if (!readyElement?.state?.setAnimation || !animationName) return false

  currentPiggyAnimation = animationName
  const trackEntry = readyElement.state.setAnimation(0, animationName, options.loop === true)
  if (trackEntry && options.onComplete) {
    trackEntry.listener = { complete: options.onComplete }
  }
  return true
}

function getBatteryAnimationName(kind: keyof typeof PIGGY_BATTERY_ANIMATIONS, element: HTMLElement | null = batterySpineElement) {
  return getSpineAnimationName(PIGGY_BATTERY_ANIMATIONS, kind, element)
}

function setBatteryAnimation(kind: keyof typeof PIGGY_BATTERY_ANIMATIONS, options: { loop?: boolean } = {}) {
  const readyElement = getPiggySpineElement(batterySpineElement)
  const animationName = getBatteryAnimationName(kind)
  if (!readyElement?.state?.setAnimation || !animationName || currentBatteryAnimation === animationName) return false

  currentBatteryAnimation = animationName
  readyElement.state.setAnimation(0, animationName, options.loop === true)
  return true
}

function playPiggyIdle() {
  setPiggyAnimation('idle', { loop: true })
}

function playPiggyExplosion() {
  hasPlayedPiggyExplosion = true
  const didPlayExplosion = setPiggyAnimation('explosion', {
    loop: false,
    onComplete: playPiggyIdle,
  })
  if (!didPlayExplosion) playPiggyIdle()
}

function playPiggyEnterSequence() {
  const didPlayEnter = setPiggyAnimation('enter', {
    loop: false,
    onComplete: () => {
      if (isPiggyFull.value && !hasPlayedPiggyExplosion) {
        playPiggyExplosion()
        return
      }
      playPiggyIdle()
    },
  })

  if (!didPlayEnter) {
    if (isPiggyFull.value && !hasPlayedPiggyExplosion) {
      playPiggyExplosion()
      return
    }
    playPiggyIdle()
  }
}

function syncPiggyProgressAnimation() {
  if (!props.open || !spineElement || !isPiggyFull.value || hasPlayedPiggyExplosion) return
  const idleAnimationName = getPiggyAnimationName('idle')
  const enterAnimationName = getPiggyAnimationName('enter')
  if (currentPiggyAnimation === enterAnimationName) return
  if (currentPiggyAnimation === idleAnimationName || !currentPiggyAnimation) playPiggyExplosion()
}

function syncBatteryProgressAnimation() {
  if (!props.open || !batterySpineElement) return
  if (isPiggyFull.value) {
    setBatteryAnimation('full', { loop: true })
    return
  }
  setBatteryAnimation('idle', { loop: true })
}

function setInitialPiggyAnimation(element: HTMLElement) {
  const readyElement = element as unknown as {
    skeleton?: { data?: { animations?: { name?: string }[] } }
  }
  if (!readyElement.skeleton?.data?.animations?.length) return
  hasPlayedPiggyExplosion = false
  currentPiggyAnimation = ''
  playPiggyEnterSequence()
}

function restorePiggyAnimation(element: HTMLElement) {
  const readyElement = element as unknown as {
    skeleton?: { data?: { animations?: { name?: string }[] } }
  }
  if (!readyElement.skeleton?.data?.animations?.length) return
  currentPiggyAnimation = ''
  hasPlayedPiggyExplosion = isPiggyFull.value
  playPiggyIdle()
}

function destroyPiggySpine() {
  spineMountId += 1
  disposeSpineElement(spineElement)
  spineElement = null
  currentPiggyAnimation = ''
  isPiggySpineReady.value = false
  disposeSpineOverlay(PIGGY_CHARACTER_SPINE.overlayId)
  spineStageRef.value?.replaceChildren()
}

function destroyBatterySpine() {
  batterySpineMountId += 1
  disposeSpineElement(batterySpineElement)
  batterySpineElement = null
  currentBatteryAnimation = ''
  isBatterySpineReady.value = false
  disposeSpineOverlay(PIGGY_BATTERY_SPINE.overlayId)
  batteryStageRef.value?.replaceChildren()
}

function cancelScheduledSafariSpineMounts() {
  if (!import.meta.client) return
  if (safariSpineStartFrame !== null) {
    window.cancelAnimationFrame(safariSpineStartFrame)
    safariSpineStartFrame = null
  }
  if (batterySpineStartTimer !== null) {
    window.clearTimeout(batterySpineStartTimer)
    batterySpineStartTimer = null
  }
}

async function mountPiggySpine(restoreAfterViewportChange = false) {
  if (!import.meta.client || !props.open) return
  if (shouldReduceSpineForViewportZoom()) {
    destroyPiggySpine()
    isPiggySpineReady.value = true
    return
  }
  const mountId = ++spineMountId
  const useCompactBounds = shouldUseCompactPiggyBounds()

  try {
    await loadSpineRuntime()
    await nextTick()
    if (mountId !== spineMountId || !props.open || !spineStageRef.value) return

    if (spineElement) {
      if (restoreAfterViewportChange) restorePiggyAnimation(spineElement)
      else setInitialPiggyAnimation(spineElement)
      isPiggySpineReady.value = true
      return
    }

    ensureBodySpineOverlay(PIGGY_CHARACTER_SPINE.overlayId, {
      attributes: {
        'overflow-bottom': useCompactBounds ? '0.2' : '0.35',
        'overflow-left': useCompactBounds ? '0.25' : '0.38',
        'overflow-right': useCompactBounds ? '0.25' : '0.38',
        'overflow-top': useCompactBounds ? '0.9' : '3.8',
      },
      className: 'safari-modal__spine-overlay',
      maxDevicePixelRatio: 2.5,
      parent: spineStageRef.value,
    })

    const element = document.createElement('spine-skeleton')
    element.setAttribute('overlay-id', PIGGY_CHARACTER_SPINE.overlayId)
    element.setAttribute('atlas', PIGGY_CHARACTER_SPINE.atlasUrl)
    element.setAttribute('skeleton', PIGGY_CHARACTER_SPINE.skeletonUrl)
    element.setAttribute('animation-bounds', Object.values(PIGGY_CHARACTER_ANIMATIONS).join(','))
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('offset-y', '-12')
    element.setAttribute('pad-top', '0.08')
    element.setAttribute('pad-bottom', '0')
    element.setAttribute('spinner', '')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'

    spineElement = element
    spineStageRef.value.appendChild(element)

    await waitForSpineElementReady(element)
    if (mountId !== spineMountId || !props.open) return
    if (restoreAfterViewportChange) restorePiggyAnimation(element)
    else setInitialPiggyAnimation(element)
    isPiggySpineReady.value = true
  } catch {
    // Spine 资源失败时只隐藏动画层，避免影响进度条和购买按钮。
    if (mountId === spineMountId) {
      destroyPiggySpine()
      isPiggySpineReady.value = true
    }
  }
}

async function mountBatterySpine() {
  if (!import.meta.client || !props.open) return
  if (shouldReduceSpineForViewportZoom()) {
    destroyBatterySpine()
    isBatterySpineReady.value = true
    return
  }
  const mountId = ++batterySpineMountId

  try {
    await loadSpineRuntime()
    await nextTick()
    if (mountId !== batterySpineMountId || !props.open || !batteryStageRef.value) return

    if (batterySpineElement) {
      syncBatteryProgressAnimation()
      isBatterySpineReady.value = true
      return
    }

    ensureBodySpineOverlay(PIGGY_BATTERY_SPINE.overlayId, {
      attributes: {
        'overflow-bottom': '0.55',
        'overflow-left': '0.55',
        'overflow-right': '0.55',
        'overflow-top': '0.55',
      },
      className: 'safari-modal__battery-spine-overlay',
      maxDevicePixelRatio: 2,
      parent: batteryStageRef.value,
    })

    const element = document.createElement('spine-skeleton')
    element.setAttribute('overlay-id', PIGGY_BATTERY_SPINE.overlayId)
    element.setAttribute('atlas', PIGGY_BATTERY_SPINE.atlasUrl)
    element.setAttribute('skeleton', PIGGY_BATTERY_SPINE.skeletonUrl)
    element.setAttribute('animation-bounds', Object.values(PIGGY_BATTERY_ANIMATIONS).join(','))
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('pad-left', '0.12')
    element.setAttribute('pad-right', '0.12')
    element.setAttribute('pad-top', '0.12')
    element.setAttribute('pad-bottom', '0.12')
    element.setAttribute('spinner', '')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'

    batterySpineElement = element
    batteryStageRef.value.appendChild(element)

    await waitForSpineElementReady(element)
    if (mountId !== batterySpineMountId || !props.open) return
    syncBatteryProgressAnimation()
    isBatterySpineReady.value = true
  } catch {
    if (mountId === batterySpineMountId) {
      destroyBatterySpine()
      isBatterySpineReady.value = true
    }
  }
}

async function mountSafariSpines(restoreAfterViewportChange = false) {
  if (!import.meta.client || !props.open) return
  if (shouldReduceSpineForViewportZoom()) {
    isViewportZoomProtected.value = true
    destroyPiggySpine()
    destroyBatterySpine()
    isPiggySpineReady.value = true
    isBatterySpineReady.value = true
    return
  }

  await mountPiggySpine(restoreAfterViewportChange)
  if (!props.open) return

  // Creating both WebGL scenes in the same task pauses the modal animation.
  batterySpineStartTimer = window.setTimeout(() => {
    batterySpineStartTimer = null
    if (props.open) void mountBatterySpine()
  }, 80)
}

function scheduleSafariSpineMount(restoreAfterViewportChange = false) {
  if (!import.meta.client || !props.open || safariSpineStartFrame !== null) return
  safariSpineStartFrame = window.requestAnimationFrame(() => {
    safariSpineStartFrame = null
    if (props.open) void mountSafariSpines(restoreAfterViewportChange)
  })
}

function handleAfterEnter() {
  // Finish the transform/opacity transition before parsing the WebGL scenes.
  scheduleSafariSpineMount()
}

function formatCountdown(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.trunc(totalSeconds))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60

  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`
  return `${seconds}s`
}

function stopCountdown() {
  if (!import.meta.client || countdownTimer === null) return
  window.clearInterval(countdownTimer)
  countdownTimer = null
}

function startCountdown() {
  if (!import.meta.client) return
  stopCountdown()
  countdownRemainingSeconds.value = Math.max(0, Math.trunc(props.modal.nextSeconds ?? 0))
  if (!props.open || countdownRemainingSeconds.value <= 0) return

  countdownTimer = window.setInterval(() => {
    countdownRemainingSeconds.value = Math.max(0, countdownRemainingSeconds.value - 1)
    if (countdownRemainingSeconds.value <= 0) stopCountdown()
  }, 1000)
}

function getProgressPercent() {
  return Math.min(Math.max(props.modal.progressPercent, 0), 100)
}

function stopProgressReveal() {
  if (!import.meta.client || progressRevealFrame === null) return
  window.cancelAnimationFrame(progressRevealFrame)
  progressRevealFrame = null
}

function revealProgress() {
  if (!import.meta.client) return
  stopProgressReveal()
  displayedProgressPercent.value = 0

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    displayedProgressPercent.value = getProgressPercent()
    return
  }

  // Two frames guarantee that Safari paints the zero-width state before the
  // transition starts, including when this cached modal is reopened.
  progressRevealFrame = window.requestAnimationFrame(() => {
    progressRevealFrame = window.requestAnimationFrame(() => {
      progressRevealFrame = null
      if (props.open) displayedProgressPercent.value = getProgressPercent()
    })
  })
}

function close() {
  emit('close')
}

function handleAfterLeave() {
  cancelScheduledSafariSpineMounts()
  // Never retain WebGL contexts between openings. Repeatedly cached Spine
  // canvases can exhaust mobile browser graphics resources and crash the page.
  destroyPiggySpine()
  destroyBatterySpine()
  setPageScrollLocked(false)
  emit('afterLeave')
}

async function handleDeposit() {
  if (isDepositDisabled.value) return
  emit('buy', props.modal)
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === event.currentTarget) close()
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) close()
}

function syncViewportZoomProtection() {
  if (!import.meta.client) return

  const shouldProtect = shouldReduceSpineForViewportZoom()
  isViewportZoomProtected.value = shouldProtect

  if (shouldProtect) {
    destroyPiggySpine()
    destroyBatterySpine()
    isPiggySpineReady.value = true
    isBatterySpineReady.value = true
    return
  }

  if (!props.open) return
  isPiggySpineReady.value = false
  isBatterySpineReady.value = false
  destroyPiggySpine()
  destroyBatterySpine()
  void nextTick(async () => {
    if (!props.open || shouldReduceSpineForViewportZoom()) return
    scheduleSafariSpineMount(true)
  })
}

watch(() => props.open, open => {
  if (!import.meta.client) return

  if (open) setPageScrollLocked(true)
  if (open) {
    isPiggySpineReady.value = false
    isBatterySpineReady.value = false
    startCountdown()
    revealProgress()
    isViewportZoomProtected.value = shouldReduceSpineForViewportZoom()
    if (isViewportZoomProtected.value) {
      destroyPiggySpine()
      destroyBatterySpine()
      isPiggySpineReady.value = true
      isBatterySpineReady.value = true
      return
    }
  } else {
    cancelScheduledSafariSpineMounts()
    stopCountdown()
    stopProgressReveal()
    displayedProgressPercent.value = 0
  }
}, { immediate: true })

watch(() => props.modal.progressPercent, () => {
  if (!props.open || progressRevealFrame !== null) return
  displayedProgressPercent.value = getProgressPercent()
})

watch(() => props.modal.nextSeconds, () => {
  if (!props.open) return
  startCountdown()
})

watch(isPiggyFull, (ready) => {
  if (!ready) {
    hasPlayedPiggyExplosion = false
    return
  }
  syncPiggyProgressAnimation()
  syncBatteryProgressAnimation()
})

onMounted(() => {
  if (!import.meta.client) return
  window.addEventListener('keydown', handleKeydown)
  cleanupViewportZoomProtection = onViewportZoomProtectionChange(syncViewportZoomProtection)
})

onUnmounted(() => {
  if (!import.meta.client) return
  window.removeEventListener('keydown', handleKeydown)
  cleanupViewportZoomProtection?.()
  cleanupViewportZoomProtection = null
  cancelScheduledSafariSpineMounts()
  stopCountdown()
  stopProgressReveal()
  destroyPiggySpine()
  destroyBatterySpine()
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
	    <Transition name="app-modal" appear @after-enter="handleAfterEnter" @after-leave="handleAfterLeave">
	      <div
	        v-show="open"
	        class="safari-backdrop promo-copy-locked"
	        :class="{
            'safari-backdrop--piggy-loading': !isPiggySpineReady,
            'safari-backdrop--battery-loading': !isBatterySpineReady,
          }"
	        @click="handleBackdropClick"
	        @copy.prevent
        @cut.prevent
        @contextmenu.prevent
        @dragstart.prevent
      >
        <div class="app-modal-motion safari-modal-motion" @click.stop>
          <section
            ref="panelRef"
            class="safari-modal"
            :class="{
              'safari-modal--full': isPiggyFull,
              'safari-modal--ready': isProgressReady,
            }"
            aria-modal="true"
            role="dialog"
            :aria-label="modal.closeLabel || 'Savings Safari'"
          >
          <button
            type="button"
            class="safari-modal__close activity-modal-close"
            :aria-label="modal.closeLabel || 'Close savings safari'"
            @click="close"
          >
            <img src="/images/promos/checkIn/icon-close.svg" alt="关闭" class="safari-modal__close-icon" />
          </button>

          <div class="safari-modal__hero" aria-label="Savings Safari">
            <div ref="spineStageRef" class="safari-modal__spine-stage" aria-hidden="true"></div>
          </div>

          <div class="safari-modal__footer">
            <div class="safari-modal__progress-reference">
              <div
                class="safari-modal__progress"
                :class="{ 'safari-modal__progress--empty': displayedProgressPercent <= 0 }"
                :style="progressStyle"
              >
                <div class="safari-modal__battery-stage" aria-hidden="true">
                  <div ref="batteryStageRef" class="safari-modal__battery-spine-stage"></div>
                </div>
                <div class="safari-modal__track">
                  <div class="safari-modal__bar"></div>
                  <span class="safari-modal__progress-text">{{ modal.progressText }}</span>
                </div>
              </div>
            </div>

            <p v-if="countdownLabel" class="safari-modal__countdown">
              {{ countdownLabel }}
            </p>

            <p class="safari-modal__desc">
              <span
                v-for="(part, index) in descriptionParts"
                :key="`${part}-${index}`"
                :class="{ 'safari-modal__desc-coin': part === 'SC' }"
              >{{ part }}</span>
            </p>

            <button
              type="button"
              class="safari-modal__deposit"
              :disabled="isDepositDisabled"
              @click="handleDeposit"
            >
              <span>{{ modal.depositLabel }}</span>
              <span>{{ modal.rewardLabel }}</span>
            </button>
          </div>
          </section>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.safari-backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: flex;
  min-height: 100vh;
  min-height: 100dvh;
  width: 100vw;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.7);
  padding: 24px;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.safari-backdrop--piggy-loading,
.safari-backdrop--battery-loading {
  opacity: 1;
  pointer-events: auto;
}

.safari-backdrop--piggy-loading .safari-modal__spine-stage,
.safari-backdrop--battery-loading .safari-modal__battery-spine-stage {
  opacity: 0;
}

.safari-modal__spine-stage,
.safari-modal__battery-spine-stage {
  transition: opacity 160ms ease-out;
}

.safari-modal-motion {
  display: flex;
  width: min(780px, calc(100vw - 48px), calc((100dvh - 104px) * 0.84));
  align-items: center;
  justify-content: center;
  container-type: inline-size;
  translate: 0 clamp(-78px, -6.4dvh, -48px);
}

.safari-modal {
  position: relative;
  display: flex;
  width: 100%;
  box-sizing: border-box;
  flex-direction: column;
  align-items: center;
  padding: 0 0 min(18px, 2.31cqw);
  text-align: center;
}

.safari-modal__close {
  position: absolute;
  right: 30px;
  top: 44px;
  z-index: 5;
  display: inline-flex;
  height: 40px;
  width: 40px;
  align-items: center;
  justify-content: center;
  background: transparent;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.safari-modal__close:hover {
  opacity: 0.95;
  transform: scale(1.05);
}

.safari-modal__close-icon {
  height: 24px;
  width: 24px;
  opacity: 0.95;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.55));
}

.safari-modal__hero {
  position: relative;
  z-index: 2;
  display: block;
  width: 96%;
  flex: none;
  height: auto;
  aspect-ratio: 720 / 680;
  margin: -2% auto 0;
  overflow: visible;
}

.safari-modal__spine-stage {
  --safari-piggy-offset-x: -1%;
  --safari-piggy-offset-y: 0%;
  position: absolute;
  inset: -2% -3% 0;
  z-index: 2;
  display: block;
  overflow: visible;
  pointer-events: none;
}

.safari-modal__spine-stage :deep(.safari-modal__spine-overlay),
.safari-modal__spine-stage :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.safari-modal__spine-stage :deep(.safari-modal__spine-overlay) {
  transform: translate(var(--safari-piggy-offset-x), var(--safari-piggy-offset-y)) scale(1.16);
  transform-origin: center;
}

.safari-modal__spine-stage :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.safari-modal__spine-stage :deep(spine-skeleton) {
  transform: translate(var(--safari-piggy-offset-x), var(--safari-piggy-offset-y)) scale(1.16);
  transform-origin: center;
}

.safari-modal__footer {
  position: relative;
  z-index: 3;
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: center;
  gap: min(18px, 2.31cqw);
  margin-top: min(48px, 6cqw);
}

.safari-modal__progress-reference {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: center;
}

.safari-modal__progress {
  position: relative;
  z-index: 1;
  display: flex;
  box-sizing: border-box;
  width: 66.6667%;
  align-items: center;
  margin: 0;
  padding: 0;
  transform: none;
  overflow: visible;
}

.safari-modal__battery-stage {
  position: absolute;
  left: 0;
  top: 50%;
  z-index: 4;
  width: min(136px, 17.4359cqw);
  height: auto;
  aspect-ratio: 1;
  margin: 0;
  overflow: visible;
  pointer-events: none;
  transform: translate(-50%, -54%);
}

.safari-modal__battery-spine-stage {
  position: absolute;
  inset: 0;
}

.safari-modal__battery-stage :deep(.safari-modal__battery-spine-overlay),
.safari-modal__battery-stage :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.safari-modal__battery-stage :deep(spine-skeleton) {
  transform: scale(1.24);
  transform-origin: center;
}

.safari-modal__battery-stage :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.safari-modal__track {
  position: relative;
  flex: 1;
  height: min(34px, 4.359cqw);
  overflow: hidden;
  border: 1px solid rgba(142, 134, 193, 0.62);
  border-radius: 30px;
  background: linear-gradient(90deg, #20294B 0%, #312A58 55%, #252E54 100%);
  box-shadow:
    inset 0 2px 4px rgba(8, 10, 24, 0.58),
    0 0 6px rgba(120, 103, 255, 0.2);
}

.safari-modal__bar {
  position: absolute;
  inset: 0 auto 0 0;
  width: var(--safari-progress);
  border: 1px solid rgba(233, 249, 255, 0.82);
  border-radius: inherit;
  background: linear-gradient(93.58deg, #19D9FF 0%, #7354FF 36%, #FF36D1 68%, #19D9FF 100%);
  background-size: 200% 100%;
  box-shadow:
    -2px 0 8px 1px rgba(23, 223, 255, 0.66),
    2px 0 9px 1px rgba(245, 42, 213, 0.56),
    inset 0 1px 2px rgba(255, 255, 255, 0.5);
  overflow: hidden;
  opacity: 1;
  transition:
    width 1s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 120ms ease;
  will-change: width;
}

.safari-modal__progress--empty .safari-modal__bar {
  opacity: 0;
}

.safari-modal__bar::after {
  position: absolute;
  inset: -20% auto -20% -34%;
  width: 28%;
  content: '';
  background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.76), transparent);
  opacity: 0;
  pointer-events: none;
  transform: skewX(-18deg);
}

.safari-modal--full .safari-modal__track {
  animation: safari-progress-neon 1.45s ease-in-out infinite;
}

.safari-modal--full .safari-modal__bar {
  animation:
    safari-bar-neon-flow 1.35s linear infinite,
    safari-bar-neon-pulse 1.1s ease-in-out infinite;
}

.safari-modal--full .safari-modal__bar::after {
  opacity: 1;
  animation: safari-progress-shine 1.55s ease-in-out infinite;
}

.safari-modal--ready .safari-modal__track {
  animation: safari-progress-neon 1.45s ease-in-out infinite;
}

.safari-modal--ready .safari-modal__bar {
  animation:
    safari-bar-neon-flow 1.35s linear infinite,
    safari-bar-neon-pulse 1.1s ease-in-out infinite;
}

.safari-modal__progress-text {
  position: absolute;
  inset: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: white;
  font-size: clamp(14px, 2.5641cqw, 20px);
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 3px rgba(76, 0, 126, 0.62);
}

.safari-modal__deposit {
  position: relative;
  z-index: 4;
  display: inline-flex;
  width: 46.1538%;
  min-width: 0;
  height: min(76px, 9.7436cqw);
  min-height: 0;
  aspect-ratio: auto;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 0;
  border: 1px solid transparent;
  border-radius: min(28px, 3.5897cqw);
  background:
    linear-gradient(103.24deg, #00F5FF 0%, #7D3DFF 47.62%, #FF2BD6 95.24%) padding-box,
    linear-gradient(90deg, rgba(200, 250, 255, 0.95) 0%, rgba(220, 202, 255, 0.84) 48%, rgba(255, 203, 245, 0.92) 100%) border-box;
  background-blend-mode: normal;
  color: white;
  font-size: clamp(15px, 2.4359cqw, 19px);
  font-weight: 900;
  line-height: 1.18;
  text-shadow: 0 2px 8px rgba(12, 7, 35, 0.46);
  box-shadow:
    -3px 1px 13px 1px rgba(25, 223, 255, 0.58),
    3px 1px 14px 1px rgba(243, 36, 210, 0.62),
    inset 0 2px 4px rgba(255, 255, 255, 0.4);
  overflow: hidden;
  transition: box-shadow 0.2s ease;
}

.safari-modal__deposit::before,
.safari-modal__deposit::after {
  content: none;
}

.safari-modal__deposit span {
  position: relative;
  z-index: 2;
}

.safari-modal__deposit:hover {
  filter: none;
  box-shadow:
    -3px 1px 15px 1px rgba(25, 223, 255, 0.64),
    3px 1px 16px 1px rgba(243, 36, 210, 0.68),
    inset 0 2px 4px rgba(255, 255, 255, 0.4);
}

.safari-modal--ready .safari-modal__deposit:not(:disabled) {
  animation: safari-deposit-neon 1.55s ease-in-out infinite;
  box-shadow:
    -3px 1px 13px 1px rgba(25, 223, 255, 0.58),
    3px 1px 14px 1px rgba(243, 36, 210, 0.62),
    inset 0 2px 4px rgba(255, 255, 255, 0.4);
}

.safari-modal--ready .safari-modal__deposit:not(:disabled)::before {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  content: '';
  background: linear-gradient(
    103.24deg,
    #66F8FF 0%,
    #9A74FF 47.62%,
    #FF63DE 95.24%
  );
  border-radius: inherit;
  box-shadow: inset 0 0 20px rgba(255, 255, 255, 0.16);
  filter: brightness(0.92) saturate(0.96);
  opacity: 0.1;
  pointer-events: none;
  transform: none;
  transition: none;
  animation: safari-deposit-inner-glow 1.55s ease-in-out infinite;
}

.safari-modal__deposit:disabled {
  cursor: not-allowed;
  opacity: 1;
  border: 1px solid transparent;
  background:
    linear-gradient(96.2deg, #414A6A 0%, #654C79 50.98%, #474062 98.04%) padding-box,
    linear-gradient(90deg, rgba(169, 195, 222, 0.62) 0%, rgba(182, 141, 206, 0.7) 55%, rgba(143, 139, 174, 0.52) 100%) border-box;
  color: white;
  box-shadow:
    inset 0 1px 3px rgba(255, 255, 255, 0.16),
    0 3px 9px rgba(111, 88, 167, 0.22),
    0 5px 10px rgba(5, 5, 12, 0.38);
  filter: none;
  transform: none;
}

.safari-modal__countdown {
  position: relative;
  z-index: 4;
  width: min(78%, 310px);
  margin: 0;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.34);
  padding: min(7px, 0.8974cqw) min(12px, 1.5385cqw);
  color: rgba(255, 255, 255, 0.78);
  font-size: clamp(11px, 1.6667cqw, 13px);
  font-weight: 900;
  line-height: 1;
  text-align: center;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);
}

.safari-modal__desc {
  width: min(560px, 86%);
  max-width: calc(100% - 24px);
  margin: 0;
  color: white;
  font-size: clamp(13px, 2.1795cqw, 17px);
  font-weight: 900;
  line-height: 1.25;
  text-align: center;
  text-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}

.safari-modal__desc-coin {
  color: #31f58a;
  text-shadow: 0 0 8px rgba(49, 245, 138, 0.38);
}

@media (max-width: 1000px) {
  .safari-backdrop {
    align-items: center;
    overflow: hidden;
    padding: max(12px, env(safe-area-inset-top)) 6px max(12px, env(safe-area-inset-bottom));
    background: rgba(0, 0, 0, 0.64);
  }

  .safari-modal-motion {
    width: min(456px, calc(100vw - 12px), calc((100dvh - 76px) * 0.72));
    translate: 0 clamp(-65px, -7dvh, -45px);
  }

  .safari-modal {
    width: 100%;
  }

  .safari-modal__close {
    right: 14px;
    top: 20px;
    height: 30px;
    width: 30px;
    background: transparent;
  }

  .safari-modal__close-icon {
    height: 20px;
    width: 20px;
  }

  .safari-modal__hero {
    width: 100%;
    height: auto;
    aspect-ratio: 444 / 430;
    margin-top: 0;
    margin-bottom: 0;
  }

  .safari-modal__spine-stage {
    --safari-piggy-offset-x: -1%;
    --safari-piggy-offset-y: -4%;
    inset: 0;
  }

  .safari-modal__spine-stage :deep(spine-skeleton) {
    transform: translate(var(--safari-piggy-offset-x), var(--safari-piggy-offset-y)) scale(1.32);
  }

  .safari-modal__spine-stage :deep(.safari-modal__spine-overlay) {
    transform: translate(var(--safari-piggy-offset-x), var(--safari-piggy-offset-y)) scale(1.32);
  }

  .safari-modal__footer {
    gap: min(18px, 3.95cqw);
    margin-top: min(76px, 19cqw);
  }

  .safari-modal__progress {
    width: 84%;
    padding: 0;
    transform: none;
  }

  .safari-modal__battery-stage {
    left: 0;
    top: 50%;
    width: min(116px, 25.4386cqw);
    height: auto;
    margin: 0;
    transform: translate(-50%, -54%);
  }

  .safari-modal__battery-stage :deep(spine-skeleton) {
    transform: scale(1.18);
  }

  .safari-modal__track {
    height: min(26px, 7.1625cqw);
    border-radius: min(30px, 8.2645cqw);
  }

  .safari-modal__progress-text {
    font-size: clamp(12px, 4.1322cqw, 15px);
  }

  .safari-modal__deposit {
    width: 75.4821%;
    height: min(64px, 17.6309cqw);
    min-width: 0;
    min-height: 0;
    border-width: 1px;
    border-radius: min(24px, 6.6116cqw);
    font-size: clamp(15px, 5.2342cqw, 19px);
  }

  .safari-modal__desc {
    width: min(420px, 94%);
    max-width: 94%;
    margin-top: 0;
    font-size: clamp(13px, 4.1322cqw, 15px);
    line-height: 1.22;
  }
}

@keyframes safari-bar-current {
  0% {
    background-position: -140px 0, 0 0;
  }

  100% {
    background-position: 140px 0, 0 0;
  }
}

@keyframes safari-progress-neon {
  0%,
  100% {
    border-color: rgba(86, 224, 255, 0.68);
    box-shadow:
      inset 0 2px 4px rgba(8, 10, 24, 0.58),
      -2px 0 8px rgba(25, 223, 255, 0.34),
      2px 0 9px rgba(243, 36, 210, 0.3),
      0 0 8px rgba(115, 84, 255, 0.24);
  }

  50% {
    border-color: rgba(224, 238, 255, 0.92);
    box-shadow:
      inset 0 2px 4px rgba(8, 10, 24, 0.48),
      -4px 0 14px 1px rgba(25, 223, 255, 0.62),
      4px 0 16px 1px rgba(243, 36, 210, 0.58),
      0 0 16px 1px rgba(115, 84, 255, 0.44);
  }
}

@keyframes safari-progress-shine {
  0% {
    left: -34%;
    opacity: 0;
  }

  18% {
    opacity: 0.9;
  }

  64%,
  100% {
    left: 108%;
    opacity: 0;
  }
}

@keyframes safari-bar-neon-flow {
  0% {
    background-position: 0% 50%;
  }

  100% {
    background-position: 200% 50%;
  }
}

@keyframes safari-bar-neon-pulse {
  0%,
  100% {
    filter: brightness(1) saturate(1.04);
    box-shadow:
      -2px 0 8px 1px rgba(23, 223, 255, 0.54),
      2px 0 9px 1px rgba(245, 42, 213, 0.48),
      inset 0 1px 2px rgba(255, 255, 255, 0.46);
  }

  50% {
    filter: brightness(1.2) saturate(1.18);
    box-shadow:
      -4px 0 14px 2px rgba(23, 223, 255, 0.78),
      4px 0 16px 2px rgba(245, 42, 213, 0.72),
      0 0 12px rgba(115, 84, 255, 0.5),
      inset 0 1px 3px rgba(255, 255, 255, 0.66);
  }
}

@keyframes safari-deposit-neon {
  0%,
  100% {
    box-shadow:
      -3px 1px 12px rgba(25, 223, 255, 0.48),
      3px 1px 13px rgba(243, 36, 210, 0.48),
      0 0 8px rgba(115, 84, 255, 0.24),
      inset 0 2px 4px rgba(255, 255, 255, 0.38);
  }

  50% {
    box-shadow:
      -6px 1px 20px 2px rgba(25, 223, 255, 0.7),
      6px 1px 22px 2px rgba(243, 36, 210, 0.7),
      0 0 20px 1px rgba(115, 84, 255, 0.42),
      inset 0 2px 5px rgba(255, 255, 255, 0.5);
  }
}

@keyframes safari-deposit-inner-glow {
  0%,
  100% {
    filter: brightness(0.92) saturate(0.96);
    opacity: 0.1;
  }

  50% {
    filter: brightness(1.16) saturate(1.12);
    opacity: 0.62;
  }
}

@media (prefers-reduced-motion: reduce) {
  .safari-modal__bar {
    transition: none;
  }

  .safari-modal--full .safari-modal__track,
  .safari-modal--full .safari-modal__bar,
  .safari-modal--full .safari-modal__bar::after,
  .safari-modal--ready .safari-modal__track,
  .safari-modal--ready .safari-modal__bar,
  .safari-modal--ready .safari-modal__deposit:not(:disabled),
  .safari-modal--ready .safari-modal__deposit:not(:disabled)::before {
    animation: none;
  }
}

</style>
