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
const GIFT_ANIMATION = 'animation2'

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
const countdownParts = computed(() => getCountdownParts(countdownSeconds.value))
const countdownLabel = computed(() => countdownParts.value.map(part => `${part.value}${part.unit}`).join(' '))

const formattedOffers = computed(() => props.modal.offers.slice(0, 3).reverse().map((offer, index) => ({
  ...offer,
  displayDiscount: getDiscountValue(offer.discountLabel),
  displayGc: getRewardAmount(offer.gcAmount, 'GC'),
  displayPrice: getPriceValue(offer.priceLabel),
  displaySc: getRewardAmount(offer.scAmount, 'SC'),
  displayVip: getVipLabel(offer.badge),
  visualIndex: index + 1,
})))

function getRewardAmount(value: string | undefined, currency: 'GC' | 'SC') {
  if (!value) return '0'
  const prefix = currency === 'SC' ? /^(?:FREE\s+)?SC\s*/i : new RegExp(`^${currency}\\s*`, 'i')
  return value.replace(prefix, '').trim() || '0'
}

function getVipLabel(value: string) {
  const normalized = value.trim()
  if (!normalized) return 'VIP Exp+0'
  if (/^VIP\s+EXP/i.test(normalized)) return normalized
  return normalized.replace(/^VIP\s*\+/i, 'VIP Exp+')
}

function getDiscountValue(value: string) {
  const amount = value.match(/[\d.]+/)?.[0] ?? '0'
  return `${Math.trunc(Number(amount) || 0)}`
}

function getPriceValue(value: string) {
  return value.replace(/^only\s*/i, '').trim()
}

function isOfferBuying(sourceOrderId?: number) {
  return typeof sourceOrderId === 'number' && props.buyingSourceOrderId === sourceOrderId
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
    element.style.width = '100%'
    element.style.height = '100%'

    spineElement = element
    spineStageRef.value.appendChild(element)
    await waitForSpineElementReady(element)
    if (mountId !== spineMountId || !props.open) return

    element.state?.setAnimation?.(0, GIFT_ANIMATION, true)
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
              <img src="/images/promos/checkIn/icon-close.svg" alt="" class="gift-modal__close-icon" />
            </button>

            <div ref="spineStageRef" class="gift-modal__spine-stage" aria-hidden="true"></div>

            <div
              v-if="countdownSeconds > 0"
              class="gift-modal__countdown"
              role="timer"
              :aria-label="`Activity time remaining: ${countdownLabel}`"
            >
              <span class="gift-modal__countdown-parts" aria-hidden="true">
                <span v-for="part in countdownParts" :key="part.unit" class="gift-modal__countdown-part">
                  <strong>{{ part.value }}</strong><small>{{ part.unit }}</small>
                </span>
              </span>
            </div>

            <div class="gift-modal__offers" :aria-hidden="!isSpineReady">
              <button
                v-for="item in formattedOffers"
                :key="item.id"
                type="button"
                class="gift-offer"
                :class="[`gift-offer--${item.visualIndex}`, { 'gift-offer--buying': isOfferBuying(item.sourceOrderId) }]"
                :disabled="isInteractionBusy || !isSpineReady"
                :aria-label="`${item.displayPrice}, ${item.displayVip}, ${item.displayGc} GC, ${item.displaySc} SC`"
                @click="buyOffer(item)"
              >
                <span class="gift-offer__discount">
                  {{ item.displayDiscount }}<span class="gift-offer__discount-symbol">%</span>
                </span>

                <span class="gift-offer__content">
                  <span class="gift-offer__vip">{{ item.displayVip }}</span>

                  <span class="gift-offer__stat">
                    <img src="/icons/icon-gc.webp" alt="GC" />
                    <span>{{ item.displayGc }}</span>
                  </span>
                  <span class="gift-offer__stat">
                    <img src="/icons/icon-sc.webp" alt="SC" />
                    <span>{{ item.displaySc }}</span>
                  </span>

                  <span class="gift-offer__price">
                    {{ isOfferBuying(item.sourceOrderId) ? 'Creating...' : item.displayPrice }}
                  </span>
                </span>
              </button>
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
  padding: max(12px, env(safe-area-inset-top)) 8px max(12px, env(safe-area-inset-bottom));
  background: rgba(1, 3, 10, 0.76);
  -webkit-backdrop-filter: blur(7px);
  backdrop-filter: blur(7px);
}

.gift-modal-motion {
  --gift-stage-offset: -18px;
  --gift-stage-width: min(88vw, calc((100vh - 36px) * 1.04595), 760px);
  --gift-stage-width: min(88vw, calc((100dvh - 36px) * 1.04595), 760px);
  width: var(--gift-stage-width);
  flex: 0 0 auto;
  container-type: inline-size;
  margin: auto;
  transform: translateY(var(--gift-stage-offset));
  transform-origin: center;
}

:global(.app-modal-enter-from) .gift-modal-motion,
:global(.app-modal-appear-from) .gift-modal-motion {
  transform: translateY(calc(var(--gift-stage-offset) + 14px)) scale(0.975);
}

.gift-modal {
  position: relative;
  width: 100%;
  aspect-ratio: 1343 / 1284.06;
  overflow: visible;
  isolation: isolate;
}

.gift-modal__close {
  position: absolute;
  z-index: 20;
  top: 4.3cqw;
  right: 2.4cqw;
  display: inline-flex;
  width: clamp(30px, 5.6cqw, 42px);
  height: clamp(30px, 5.6cqw, 42px);
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  cursor: pointer;
  transition: transform 180ms ease, filter 180ms ease;
}

.gift-modal__close:hover {
  transform: scale(1.08);
  filter: brightness(1.22);
}

.gift-modal__close-icon {
  display: block;
  width: clamp(20px, 3.8cqw, 28px);
  height: clamp(20px, 3.8cqw, 28px);
  filter: drop-shadow(0 3px 8px rgba(0, 0, 0, 0.62));
}

.gift-modal__spine-stage,
.gift-modal__offers {
  position: absolute;
  inset: 0;
}

.gift-modal__spine-stage {
  z-index: 1;
  overflow: visible;
  pointer-events: none;
  opacity: 0;
  transition: opacity 150ms ease-out;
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

.gift-modal__countdown {
  position: absolute;
  top: 23.8cqw;
  left: 50%;
  z-index: 10;
  display: flex;
  width: 28.5cqw;
  height: 4.7cqw;
  min-height: 23px;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  padding: 0 1.05cqw 0 3.85cqw;
  border: 1px solid rgba(128, 245, 255, 0.9);
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(2, 169, 255, 0.95) 0%, rgba(101, 87, 255, 0.95) 100%);
  box-shadow: 0 0 8px rgba(31, 209, 255, 0.5);
  color: #fff;
  font-family: Arial, Helvetica, sans-serif;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  pointer-events: none;
  text-shadow: 0 0.18cqw 0.36cqw rgba(19, 5, 72, 0.72);
  transform: translateX(-50%);
  white-space: nowrap;
}

.gift-modal__countdown::before {
  position: absolute;
  top: 50%;
  left: -0.7cqw;
  width: 5.1cqw;
  aspect-ratio: 24 / 29;
  background: url('/images/promos/bouns_ladder/clock.svg') center / contain no-repeat;
  content: '';
  filter: drop-shadow(0 0.2cqw 0.35cqw rgba(31, 209, 255, 0.44));
  transform: translateY(-52%);
}

.gift-modal__countdown-parts {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 1.05cqw;
}

.gift-modal__countdown-part {
  display: inline-flex;
  align-items: baseline;
  gap: 0.12cqw;
}

.gift-modal__countdown-part strong {
  font-size: clamp(11px, 2.65cqw, 20px);
  font-weight: 400;
}

.gift-modal__countdown-part small {
  font-size: clamp(8px, 1.75cqw, 13px);
  font-weight: 800;
}

.gift-modal__offers {
  --gift-written-content-offset: 0.6cqw;
  z-index: 4;
  pointer-events: none;
}

.gift-offer {
  position: absolute;
  bottom: 16.2%;
  z-index: 2;
  width: 21.1%;
  border: 0;
  padding: 0;
  background: transparent;
  color: #fff;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transform: translateY(4%) scale(0.96);
  transform-origin: center bottom;
}

.gift-modal--ready .gift-offer {
  pointer-events: auto;
  animation: gift-offer-content-in 480ms cubic-bezier(0.2, 0.82, 0.24, 1) both;
}

.gift-modal--ready .gift-offer--2 {
  animation-delay: 90ms;
}

.gift-modal--ready .gift-offer--3 {
  animation-delay: 180ms;
}

.gift-offer--1 {
  left: 17.4%;
  width: 17.3%;
  height: 40.5%;
}

.gift-offer--2 {
  left: 38.05%;
  width: 18.5%;
  height: 45.1%;
}

.gift-offer--3 {
  left: 59.75%;
  width: 21.4%;
  height: 49.8%;
}

.gift-offer:disabled {
  cursor: wait;
}

.gift-offer:focus-visible {
  outline: 2px solid #7EFAFF;
  outline-offset: -1.1cqw;
  border-radius: 3.2cqw;
}

.gift-offer:not(:disabled):hover .gift-offer__price {
  filter: brightness(1.14) saturate(1.12);
  transform: translateY(-0.35cqw);
}

.gift-offer__discount {
  --gift-discount-color: #2459c8;
  --gift-discount-shadow: rgba(19, 47, 132, 0.42);
  position: absolute;
  top: 8.2cqw;
  right: -0.4%;
  display: flex;
  width: 6.2cqw;
  height: 7.2cqw;
  align-items: flex-start;
  justify-content: center;
  padding-top: 1.25cqw;
  color: var(--gift-discount-color);
  font-family: "Arial Black", Inter, sans-serif;
  font-size: clamp(8px, 2.05cqw, 15px);
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  line-height: 0.92;
  -webkit-text-stroke: 0.08cqw rgba(255, 255, 255, 0.78);
  paint-order: stroke fill;
  text-shadow:
    0 0.1cqw 0 rgba(255, 255, 255, 0.48),
    0 0.24cqw 0.34cqw var(--gift-discount-shadow);
  translate: 0 var(--gift-written-content-offset);
  pointer-events: none;
}

.gift-offer--1 .gift-offer__discount {
  top: 10.7cqw;
  right: -1.4cqw;
}

.gift-offer--2 .gift-offer__discount {
  --gift-discount-color: #6b25b8;
  --gift-discount-shadow: rgba(78, 18, 142, 0.46);
  top: 9.5cqw;
  right: -1.1cqw;
}

.gift-offer--3 .gift-offer__discount {
  --gift-discount-color: #e95700;
  --gift-discount-shadow: rgba(138, 47, 0, 0.44);
  right: -0.55cqw;
}

.gift-offer__discount-symbol {
  align-self: flex-start;
  margin-top: -0.04em;
  margin-left: 0.04em;
  font-family: Inter, sans-serif;
  font-size: 0.68em;
  font-weight: 900;
  line-height: 1;
  -webkit-text-stroke-width: 0.05cqw;
}

.gift-offer__content {
  --gift-reward-width: 13.333cqw;
  position: absolute;
  left: 0;
  right: 0;
  bottom: -5%;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: clamp(4px, 1.15cqw, 9px);
  font-family: Inter, sans-serif;
  text-align: left;
  text-shadow: 0 0.18cqw 0.45cqw rgba(68, 6, 119, 0.88);
  translate: 0 var(--gift-written-content-offset);
}

.gift-offer__vip {
  width: var(--gift-reward-width);
  align-self: center;
  margin-bottom: 0.4cqw;
  overflow: visible;
  color: rgba(255, 255, 255, 0.96);
  font-size: clamp(6px, 1.75cqw, 13px);
  font-weight: 700;
  line-height: 1.05;
  text-align: left;
  text-overflow: clip;
  transform: translateY(clamp(-12px, -1.5cqw, -5px));
  white-space: nowrap;
}

.gift-offer__stat {
  display: flex;
  width: var(--gift-reward-width);
  align-self: center;
  min-width: 0;
  align-items: center;
  justify-content: flex-start;
  gap: clamp(3px, 0.72cqw, 6px);
  font-size: clamp(9px, 2.35cqw, 18px);
  font-weight: 700;
  line-height: 1;
  transform: translateY(clamp(-12px, -1.5cqw, -5px));
  white-space: nowrap;
}

.gift-offer__stat--empty {
  visibility: hidden;
}

.gift-offer__stat img {
  display: block;
  width: clamp(11px, 3.2cqw, 24px);
  height: clamp(11px, 3.2cqw, 24px);
  flex: 0 0 auto;
  object-fit: contain;
  filter: drop-shadow(0 0.18cqw 0.35cqw rgba(131, 61, 255, 0.38));
}

.gift-offer__stat span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.gift-offer__price {
  display: inline-flex;
  width: var(--gift-reward-width);
  height: clamp(14px, 4.1cqw, 30px);
  align-self: center;
  align-items: center;
  justify-content: center;
  margin-top: 0.45cqw;
  border: 0.12cqw solid rgba(210, 252, 255, 0.9);
  border-radius: clamp(5px, 1.35cqw, 10px);
  background: linear-gradient(103.24deg, #00F5FF 0%, #7D3DFF 47.62%, #FF2BD6 95.24%);
  color: #fff;
  font-size: clamp(8px, 2.35cqw, 17px);
  font-weight: 800;
  line-height: 1;
  text-align: center;
  text-shadow: 0 0.16cqw 0.4cqw rgba(50, 0, 90, 0.78);
  box-shadow:
    0 0.2cqw 0.35cqw rgba(255, 255, 255, 0.28) inset,
    0 0 1cqw rgba(0, 229, 255, 0.35),
    0 0 1.1cqw rgba(255, 43, 214, 0.3);
  transition: transform 180ms ease, filter 180ms ease;
}

.gift-offer--buying .gift-offer__price,
.gift-offer:disabled .gift-offer__price {
  background: linear-gradient(103.24deg, rgba(0, 245, 255, 0.42) 0%, rgba(125, 61, 255, 0.45) 47.62%, rgba(255, 43, 214, 0.42) 95.24%);
  color: rgba(255, 255, 255, 0.84);
}

@keyframes gift-offer-content-in {
  from {
    opacity: 0;
    transform: translateY(4%) scale(0.96);
  }

  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (min-width: 1001px) {
  .gift-modal-motion {
    --gift-stage-width: min(72vw, calc((100vh - 72px) * 1.04595), 760px);
    --gift-stage-width: min(72vw, calc((100dvh - 72px) * 1.04595), 760px);
  }
}

@media (max-width: 1000px) {
  .gift-modal-backdrop {
    -webkit-backdrop-filter: blur(5px);
    backdrop-filter: blur(5px);
  }

  .gift-modal-motion {
    --gift-stage-offset: clamp(-24px, -2.4dvh, -10px);
    --gift-stage-width: min(94vw, calc((100vh - 28px) * 1.04595), 760px);
    --gift-stage-width: min(94vw, calc((100dvh - 28px) * 1.04595), 760px);
  }

  .gift-modal__close {
    top: 2.6cqw;
    right: 1.2cqw;
  }

  .gift-offer__content {
    left: 6.5%;
    right: 6.5%;
    gap: 0.5cqw;
  }

  .gift-offer__vip {
    margin-bottom: 0.25cqw;
  }

  .gift-offer__price {
    width: 96%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .gift-modal--ready .gift-offer {
    animation-duration: 1ms;
    animation-delay: 0ms;
  }

  .gift-modal__close,
  .gift-offer__price {
    transition: none;
  }
}
</style>
