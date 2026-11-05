<script setup lang="ts">
import type { NewPlayerGiftBuyModal } from '~/mock/promotion-modals'
import {
  NEW_PLAYER_GIFT_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const props = defineProps<{
  busy?: boolean
  buyingSourceOrderId?: number | null
  modal: NewPlayerGiftBuyModal
  open: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  buy: [offer: NewPlayerGiftBuyModal['offers'][number]]
  close: []
  countdownComplete: [modal: NewPlayerGiftBuyModal]
}>()

type GiftSpineElement = HTMLElement & {
  state?: {
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => unknown
  }
}

const GIFT_SPINE_OVERLAY_ID = 'new-player-gift-stage'
const GIFT_ANIMATION = NEW_PLAYER_GIFT_SPINE_ASSET.animation || 'animation'

const { setPageScrollLocked } = usePageScrollLock()

const panelRef = ref<HTMLElement | null>(null)
// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: panelRef,
  onClose: close,
  // 新玩家弹窗是自动弹出的，不劫持返回键。
  closeOnBack: false,
})

const spineStageRef = ref<HTMLElement | null>(null)
const isSpineReady = ref(false)
const countdownSeconds = ref(0)

let spineElement: GiftSpineElement | null = null
let spineMountId = 0
let spineMountFrame: number | null = null
let countdownDeadline = 0
let countdownTimer: number | null = null

const isInteractionBusy = computed(() => Boolean(props.busy || props.buyingSourceOrderId != null))
const countdownLabel = computed(() => getCountdownParts(countdownSeconds.value).map(part => `${part.value}${part.unit}`).join(' '))

const formattedOffers = computed(() => props.modal.offers.slice(0, 3).reverse().map((offer, index) => ({
  ...offer,
  visualIndex: index + 1,
})))

function getOfferAriaLabel(offer: NewPlayerGiftBuyModal['offers'][number]) {
  return [offer.priceLabel, offer.badge, offer.gcAmount, offer.scAmount].filter(Boolean).join(', ')
}

function getCountdownParts(totalSeconds: number) {
  const normalized = Math.max(0, Math.trunc(totalSeconds || 0))
  const days = Math.floor(normalized / 86400)
  const hours = Math.floor((normalized % 86400) / 3600)
  const minutes = Math.floor((normalized % 3600) / 60)
  const seconds = normalized % 60
  const pad = (value: number) => String(value).padStart(2, '0')

  return [
    { unit: 'D', value: pad(days) },
    { unit: 'H', value: pad(hours) },
    { unit: 'M', value: pad(minutes) },
    { unit: 'S', value: pad(seconds) },
  ]
}

function updateCountdown() {
  const previous = countdownSeconds.value
  countdownSeconds.value = countdownDeadline > 0
    ? Math.max(0, Math.ceil((countdownDeadline - Date.now()) / 1000))
    : 0
  if (previous > 0 && countdownSeconds.value === 0) emit('countdownComplete', props.modal)
}

function stopCountdown() {
  if (countdownTimer !== null) window.clearInterval(countdownTimer)
  countdownTimer = null
}

function startCountdown() {
  stopCountdown()
  const endAt = Number(props.modal.endAt || 0)
  countdownDeadline = endAt > 0
    ? endAt * 1000
    : Date.now() + Math.max(0, Number(props.modal.remainingSeconds || 0)) * 1000
  updateCountdown()
  if (countdownSeconds.value > 0) countdownTimer = window.setInterval(updateCountdown, 1000)
}

function clearScheduledSpineMount() {
  if (!import.meta.client || spineMountFrame === null) return
  window.cancelAnimationFrame(spineMountFrame)
  spineMountFrame = null
}

function destroySpine() {
  spineMountId += 1
  disposeSpineElement(spineElement)
  spineElement = null
  disposeSpineOverlay(GIFT_SPINE_OVERLAY_ID)
  spineStageRef.value?.replaceChildren()
  isSpineReady.value = false
}

async function mountSpine() {
  if (!import.meta.client || !props.open) return

  destroySpine()
  const mountId = ++spineMountId

  try {
    await loadSpineRuntime()
    await nextTick()
    if (mountId !== spineMountId || !props.open || !spineStageRef.value) return

    ensureBodySpineOverlay(GIFT_SPINE_OVERLAY_ID, {
      attributes: {
        'overflow-bottom': '0.08',
        'overflow-left': '0.08',
        'overflow-right': '0.08',
        'overflow-top': '0.08',
      },
      className: 'gift-modal__spine-overlay',
      maxDevicePixelRatio: 2,
      parent: spineStageRef.value,
    })

    const element = document.createElement('spine-skeleton') as GiftSpineElement
    element.setAttribute('overlay-id', GIFT_SPINE_OVERLAY_ID)
    element.setAttribute('atlas', NEW_PLAYER_GIFT_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', NEW_PLAYER_GIFT_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation', GIFT_ANIMATION)
    element.setAttribute('animation-bounds', GIFT_ANIMATION)
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('pad-left', '0.015')
    element.setAttribute('pad-right', '0.015')
    element.setAttribute('pad-top', '0.015')
    element.setAttribute('pad-bottom', '0.015')
    element.setAttribute('start-when-visible', '')
    if (window.matchMedia('(max-width: 1000px) and (hover: none) and (pointer: coarse)').matches) {
      element.setAttribute('x-axis', '-0.15')
      element.setAttribute('y-axis', '0.07')
    }
    element.style.width = '100%'
    element.style.height = '100%'

    spineElement = element
    spineStageRef.value.appendChild(element)
    await waitForSpineElementReady(element)
    if (mountId !== spineMountId || !props.open) return

    element.state?.setAnimation?.(0, GIFT_ANIMATION, NEW_PLAYER_GIFT_SPINE_ASSET.loop !== false)
    isSpineReady.value = true
  } catch {
    if (mountId !== spineMountId) return
    destroySpine()
  }
}

function scheduleSpineMount() {
  if (!import.meta.client || !props.open) return
  clearScheduledSpineMount()
  spineMountFrame = window.requestAnimationFrame(() => {
    spineMountFrame = null
    if (props.open) void mountSpine()
  })
}

function close() {
  emit('close')
}

function handleAfterLeave() {
  clearScheduledSpineMount()
  destroySpine()
  setPageScrollLocked(false)
  emit('afterLeave')
}

function buyOffer(offer: NewPlayerGiftBuyModal['offers'][number]) {
  if (isInteractionBusy.value) return
  emit('buy', offer)
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === event.currentTarget) close()
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open) close()
}

watch(() => props.open, (open) => {
  if (!import.meta.client) return

  if (open) {
    setPageScrollLocked(true)
    startCountdown()
    scheduleSpineMount()
  } else {
    stopCountdown()
    clearScheduledSpineMount()
  }
}, { immediate: true })

watch(() => [props.modal.endAt, props.modal.remainingSeconds], () => {
  if (props.open) startCountdown()
})

onMounted(() => {
  if (!import.meta.client) return
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  if (!import.meta.client) return
  window.removeEventListener('keydown', handleKeydown)
  clearScheduledSpineMount()
  stopCountdown()
  destroySpine()
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-leave="handleAfterLeave">
      <div
        v-if="open"
        class="gift-modal-backdrop promo-copy-locked"
        @click="handleBackdropClick"
        @copy.prevent
        @cut.prevent
        @contextmenu.prevent
        @dragstart.prevent
      >
        <div class="app-modal-motion gift-modal-motion" @click.stop>
          <section
            ref="panelRef"
            class="gift-modal"
            :class="{ 'gift-modal--ready': isSpineReady }"
            :aria-label="modal.title"
            aria-modal="true"
            role="dialog"
          >
            <button
              type="button"
              class="gift-modal__close activity-modal-close"
              :aria-label="modal.closeLabel || 'Close new player gift'"
              @click="close"
            >
              <img src="/images/daily-checkin/close.webp" alt="" class="gift-modal__close-icon" />
            </button>

            <div class="gift-modal__animation-frame">
              <div ref="spineStageRef" class="gift-modal__spine-stage" aria-hidden="true"></div>

              <div
                v-if="countdownSeconds > 0"
                class="gift-modal__countdown"
                role="timer"
                :aria-label="`Activity time remaining: ${countdownLabel}`"
              >
                {{ countdownLabel }}
              </div>
            </div>

            <div v-if="!isSpineReady" class="gift-modal__loading" role="status">
              <span class="gift-modal__loading-spinner" aria-hidden="true"></span>
              <span>Loading gift choices…</span>
            </div>

            <div class="gift-modal__offers" :aria-hidden="!isSpineReady">
              <button
                v-for="item in formattedOffers"
                :key="item.id"
                type="button"
                class="gift-offer"
                :class="`gift-offer--${item.visualIndex}`"
                :disabled="isInteractionBusy || !isSpineReady"
                :aria-label="getOfferAriaLabel(item)"
                @click="buyOffer(item)"
              ></button>
            </div>
          </section>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.gift-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: max(8px, env(safe-area-inset-top)) 0 max(8px, env(safe-area-inset-bottom));
  background: rgba(1, 3, 14, 0.74);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.gift-modal-motion {
  --gift-stage-offset: 0px;
  --gift-stage-shift-x: clamp(-180px, -20vw, -92px);
  --gift-art-scale: 1.28;
  --gift-stage-width: min(112vw, calc((100vh - 8px) * 1.14), 1200px);
  --gift-stage-width: min(112vw, calc((100dvh - 8px) * 1.14), 1200px);
  width: var(--gift-stage-width);
  flex: 0 0 auto;
  container-type: inline-size;
  margin: auto;
  transform: translate(var(--gift-stage-shift-x), var(--gift-stage-offset)) scale(var(--gift-art-scale));
  transform-origin: center;
}

:global(.app-modal-enter-from) .gift-modal-motion,
:global(.app-modal-appear-from) .gift-modal-motion {
  transform: translate(var(--gift-stage-shift-x), calc(var(--gift-stage-offset) + 14px)) scale(calc(var(--gift-art-scale) * 0.975));
}

.gift-modal {
  position: relative;
  width: 100%;
  aspect-ratio: 1343 / 1284.06;
  overflow: visible;
  isolation: isolate;
}

.gift-modal__close {
  --activity-modal-close-scale: 0.78125;
  position: absolute;
  z-index: 20;
  top: 20cqw;
  right: 10cqw;
  cursor: pointer;
}

.gift-modal__close:hover:not(:disabled) {
  --activity-modal-close-scale: 0.8203;
}

.gift-modal__animation-frame,
.gift-modal__offers {
  position: absolute;
  inset: 0;
}

.gift-modal__animation-frame {
  inset: 0 -8%;
  z-index: 9;
  pointer-events: none;
}

.gift-modal__spine-stage {
  position: absolute;
  inset: 0;
  width: auto;
  overflow: visible;
  pointer-events: none;
  opacity: 0;
  transition: opacity 180ms ease-out;
}

.gift-modal--ready .gift-modal__spine-stage {
  opacity: 1;
}

.gift-modal__spine-stage :deep(.gift-modal__spine-overlay),
.gift-modal__spine-stage :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.gift-modal__spine-stage :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.gift-modal__loading {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: rgba(255, 255, 255, 0.82);
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.62);
  font-size: clamp(12px, 1.6cqw, 15px);
  font-weight: 700;
  letter-spacing: 0.03em;
}

.gift-modal__loading-spinner {
  width: clamp(28px, 5cqw, 42px);
  aspect-ratio: 1;
  border: 3px solid rgba(255, 255, 255, 0.18);
  border-top-color: #7efaff;
  border-right-color: #bd75ff;
  border-radius: 50%;
  animation: gift-modal-loading-spin 850ms linear infinite;
}

@keyframes gift-modal-loading-spin {
  to { transform: rotate(360deg); }
}

.gift-modal__countdown {
  position: absolute;
  top: 15cqw;
  left: calc(50% + 13cqw);
  z-index: 2;
  width: max-content;
  margin: 0;
  color: #cbb8e1;
  font-family: var(--font-body), sans-serif;
  font-variant-numeric: tabular-nums;
  font-size: 1.7cqw;
  font-weight: 500;
  line-height: 1.1;
  pointer-events: none;
  text-align: center;
  text-shadow: 0 0.2cqw 0.5cqw rgba(4, 3, 20, 0.72);
  transform: translateX(-50%);
  white-space: nowrap;
}

.gift-modal__offers {
  z-index: 4;
  pointer-events: none;
}

.gift-offer {
  position: absolute;
  top: 42%;
  z-index: 2;
  width: 22%;
  height: 29%;
  border: 0;
  padding: 0;
  background: transparent;
  color: #fff;
  cursor: pointer;
  pointer-events: none;
  opacity: 0;
}

.gift-modal--ready .gift-offer {
  pointer-events: auto;
  opacity: 1;
}

.gift-offer--1 {
  left: 17%;
  transform: rotate(-8deg);
}

.gift-offer--2 {
  top: 40.5%;
  left: 39%;
  height: 31%;
}

.gift-offer--3 {
  left: 61%;
  transform: rotate(8deg);
}

.gift-offer:disabled {
  cursor: wait;
}

.gift-offer:focus-visible {
  outline: 2px solid #7EFAFF;
  outline-offset: -0.8cqw;
  border-radius: 3cqw;
}

@media (min-width: 1001px) {
  .gift-modal-motion {
    --gift-stage-width: min(112vw, calc((100vh - 8px) * 1.14), 1200px);
    --gift-stage-width: min(112vw, calc((100dvh - 8px) * 1.14), 1200px);
  }
}

@media (max-width: 1000px) and (hover: none) and (pointer: coarse) {
  .gift-modal-backdrop {
    background: rgba(1, 3, 14, 0.74);
  }

  .gift-modal-motion {
    --gift-stage-offset: 0px;
    --gift-stage-shift-x: 0px;
    --gift-art-scale: 1.52;
    --gift-stage-width: min(112vw, calc((100vh - 8px) * 1.14), 1200px);
    --gift-stage-width: min(112vw, calc((100dvh - 8px) * 1.14), 1200px);
    max-width: none;
    max-height: none;
  }

  .gift-modal__close {
    --activity-modal-close-scale: 0.6579;
    top: 16cqw;
    right: 25cqw;
  }

  .gift-modal__close > img {
    width: 28px !important;
    height: 28px !important;
  }

  .gift-modal__close:hover:not(:disabled) {
    --activity-modal-close-scale: 0.6908;
  }

  .gift-modal__countdown {
    top: 9cqw;
    font-size: 2.1cqw;
  }

  .gift-offer {
    top: 42.5%;
    height: 29%;
  }

  .gift-offer--2 {
    top: 41%;
    height: 31%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .gift-modal__loading-spinner,
  .gift-modal__close {
    transition: none;
    animation: none;
  }
}
</style>
