<script setup lang="ts">
import type { SavingsSafariModal } from '~/mock/promotion-modals'
import { SAVINGS_BATTERY_SPINE_ASSET, SAVINGS_CHARACTER_SPINE_ASSET, disposeSpineElement, disposeSpineOverlay, ensureBodySpineOverlay, loadSpineRuntime, onViewportZoomProtectionChange, shouldReduceSpineForViewportZoom, waitForSpineElementReady } from '~/utils/spineWebcomponents'

const PIGGY_CHARACTER_SPINE = {
  atlasUrl: SAVINGS_CHARACTER_SPINE_ASSET.atlasUrl,
  imageUrl: SAVINGS_CHARACTER_SPINE_ASSET.imageUrl,
  overlayId: 'savings-safari-piggy-character',
  skeletonUrl: SAVINGS_CHARACTER_SPINE_ASSET.skeletonUrl,
}
const PIGGY_BATTERY_SPINE = {
  atlasUrl: SAVINGS_BATTERY_SPINE_ASSET.atlasUrl,
  imageUrl: SAVINGS_BATTERY_SPINE_ASSET.imageUrl,
  overlayId: 'savings-safari-piggy-battery',
  skeletonUrl: SAVINGS_BATTERY_SPINE_ASSET.skeletonUrl,
}
const PIGGY_CHARACTER_ANIMATIONS = {
  enter: '1Enter',
  explosion: '3Explosion',
  idle: '2Idle',
} as const
const PIGGY_BATTERY_ANIMATIONS = {
  full: '2DianChi3_Full',
  idle: '1DianChi3_Idle',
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
    loop: true,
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
  if (!props.open || !spineElement) return
  if (!isPiggyFull.value) {
    hasPlayedPiggyExplosion = false
    if (currentPiggyAnimation === getPiggyAnimationName('explosion')) playPiggyIdle()
    return
  }
  if (hasPlayedPiggyExplosion) return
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
  if (isPiggyFull.value) playPiggyExplosion()
  else playPiggyIdle()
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
        'overflow-bottom': '0.1',
        'overflow-left': '0.1',
        'overflow-right': '0.1',
        'overflow-top': '0.1',
      },
      className: 'safari-modal__spine-overlay',
      maxDevicePixelRatio: 2,
      parent: spineStageRef.value,
    })

    const element = document.createElement('spine-skeleton')
    element.setAttribute('overlay-id', PIGGY_CHARACTER_SPINE.overlayId)
    element.setAttribute('atlas', PIGGY_CHARACTER_SPINE.atlasUrl)
    element.setAttribute('skeleton', PIGGY_CHARACTER_SPINE.skeletonUrl)
    element.setAttribute('animation-bounds', '2Idle')
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('offset-y', '0')
    element.setAttribute('pad-top', '0')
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

watch(isPiggyFull, () => {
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
            <img src="/images/daily-checkin/close.webp" alt="关闭" class="safari-modal__close-icon" />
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
              class="safari-modal__offer"
              :aria-busy="busy"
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
.safari-backdrop { position:fixed; inset:0; z-index:160; display:flex; align-items:center; justify-content:center; padding:16px; background:rgba(0,0,0,.7); overflow:auto; }
.safari-modal-motion { width:min(660px, calc(100vw - 24px), calc((100dvh - 32px) * .77)); container-type:inline-size; flex:none; }
.safari-modal { position:relative; width:100%; text-align:center; }
.safari-modal__close { position:absolute; top:13%; right:0; z-index:5; width:6.4cqw; height:6.4cqw; padding:0; border:0; background:none; cursor:pointer; }
.safari-modal__close-icon { width:165%; height:165%; max-width:none; object-fit:contain; position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); }
.safari-modal__hero { position:relative; width:100%; aspect-ratio:1 / 1; }
.safari-modal__spine-stage { position:absolute; left:-50%; top:-45%; width:200%; height:200%; }
.safari-modal__spine-stage :deep(spine-skeleton), .safari-modal__battery-spine-stage :deep(spine-skeleton) { display:block; width:100%; height:100%; }
.safari-modal__spine-stage :deep(spine-overlay), .safari-modal__battery-spine-stage :deep(spine-overlay) { pointer-events:none; }
.safari-backdrop--piggy-loading .safari-modal__spine-stage, .safari-backdrop--battery-loading .safari-modal__battery-spine-stage { opacity:0; }
.safari-modal__footer { position:relative; z-index:2; display:flex; align-items:center; flex-direction:column; }
.safari-modal__progress-reference { width:80%; margin-top:-2cqw; }
.safari-modal__progress { position:relative; width:100%; }
.safari-modal__track { position:relative; height:2.8cqw; background:#343572; border-radius:2cqw; }
.safari-modal__bar { width:var(--safari-progress); height:100%; border-radius:inherit; background:#12e8f5; transition:width 700ms ease; }
.safari-modal__progress-text { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
.safari-modal__battery-stage { position:absolute; z-index:2; width:10cqw; height:12cqw; left:-5cqw; top:50%; transform:translateY(-50%); pointer-events:none; }
.safari-modal__battery-spine-stage { width:100%; height:100%; }
.safari-modal__desc { margin:6cqw 0 5.5cqw; color:#e4dfeb; font-size:3.35cqw; line-height:1.4; font-weight:400; width:96%; }
.safari-modal__countdown { margin:4cqw 0 -3cqw; color:#e2c4ff; font-size:2.7cqw; font-variant-numeric:tabular-nums; }
.safari-modal__offer { display:flex; align-items:center; justify-content:center; flex-direction:column; width:39cqw; aspect-ratio:3.05; padding:0 2.8cqw .55cqw; border:0; background:transparent url('/images/savings-safari/button-green.webp') center / 100% 100% no-repeat; color:#fff; font-size:3.35cqw; line-height:1.05; font-weight:700; text-shadow:0 1px 2px #3c7d2e66; cursor:pointer; transition:transform .18s ease; }
.safari-modal--full .safari-modal__bar { position:relative; overflow:hidden; box-shadow:0 0 10px #12e8f580; animation:safari-full-pulse 1.6s ease-in-out infinite; }
.safari-modal--full .safari-modal__bar::after { content:''; position:absolute; inset:0; background:linear-gradient(105deg,transparent 25%,#ffffffaa 50%,transparent 75%); transform:translateX(-100%); animation:safari-full-shine 1.8s ease-in-out infinite; }
@keyframes safari-full-pulse { 50% { box-shadow:0 0 18px #12e8f5bb; } }
@keyframes safari-full-shine { to { transform:translateX(100%); } }
.safari-modal__offer:disabled { cursor:not-allowed; filter:grayscale(.7) brightness(.72); color:rgba(255,255,255,.65); text-shadow:none; }
.safari-modal__offer:not(:disabled):hover { transform:translateY(-2px); }
.safari-modal__offer:not(:disabled):active { transform:scale(.97); }
.safari-modal__offer:focus-visible, .safari-modal__close:focus-visible { outline:2px solid #fff; outline-offset:3px; }
@media (max-width: 767px) {
  .safari-modal__progress-reference { width:84%; }
  .safari-modal__track { height:3.6cqw; }
  .safari-modal__battery-stage { width:13cqw; height:15.6cqw; left:-6.5cqw; }
}
@media (prefers-reduced-motion:reduce) { .safari-modal__bar, .safari-modal__offer { transition:none; } .safari-modal--full .safari-modal__bar, .safari-modal--full .safari-modal__bar::after { animation:none; } }
</style>
