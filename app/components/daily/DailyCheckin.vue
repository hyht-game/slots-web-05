<script setup lang="ts">
import type { DailyCheckinCardViewModel, DailyCheckinRewardView } from '~/composables/useDailyCheckin'
import {
  DAILY_CHECKIN_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  onViewportZoomProtectionChange,
  shouldReduceSpineForViewportZoom,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const CHECKIN_SPINE_OVERLAY_ID = 'daily-checkin-spine'
const CHECKIN_SPINE_FALLBACK_ANIMATION = DAILY_CHECKIN_SPINE_ASSET.animation || 'animation'

const emit = defineEmits(['after-leave', 'claim', 'close', 'cta', 'make-up'])

interface Props {
  cards?: DailyCheckinCardViewModel[]
  ctaLabel?: string
  interactionLocked?: boolean
  isSubmitting?: boolean
  milestones?: number[]
  milestoneRewards?: Record<number, DailyCheckinRewardView>
  pendingDay?: number | null
  progressDay?: number
  totalDays?: number
}

const props = withDefaults(defineProps<Props>(), {
  cards: () => [],
  ctaLabel: 'CONTINUE RECEIVING YOUR BONUS TOMORROW!',
  interactionLocked: false,
  isSubmitting: false,
  milestones: () => [],
  milestoneRewards: () => ({}),
  pendingDay: null,
  progressDay: 0,
  totalDays: 28,
})

const { setPageScrollLocked } = usePageScrollLock()
const { runDebounced } = useClickDebounce()
const visible = defineModel<boolean>('open', { default: true })
const checkinShellRef = ref<HTMLElement | null>(null)
const spineStageRef = ref<HTMLElement | null>(null)
const isCheckinSpineReady = ref(false)
const isViewportZoomProtected = ref(false)

let spineElement: HTMLElement | null = null
let spineMountId = 0
let cleanupViewportZoomProtection: (() => void) | null = null

const displayCards = computed(() => props.cards)
const areCardsLocked = computed(() => props.interactionLocked || props.isSubmitting)
const displayMilestones = computed(() => Array.from(new Set(props.milestones))
  .filter(day => Number.isFinite(day) && day >= 1 && day <= props.totalDays)
  .sort((a, b) => a - b))

const normalizedProgressDay = computed(() => Math.min(Math.max(props.progressDay, 0), props.totalDays))
const progressPercent = computed(() => {
  if (props.totalDays <= 0) return 0
  return (normalizedProgressDay.value / props.totalDays) * 100
})
const visibleProgressPercent = computed(() => progressPercent.value <= 0 ? 0 : Math.max(progressPercent.value, 3))

function isCardPending(card: DailyCheckinCardViewModel) {
  return props.isSubmitting && props.pendingDay === card.absoluteDay
}

function getMilestonePercent(day: number) {
  if (props.totalDays <= 0) return 0
  return Math.min(Math.max((day / props.totalDays) * 100, 0), 100)
}

function getMilestoneReward(day: number) {
  return props.milestoneRewards[day]
}

function getMilestoneRewardIcon(day: number) {
  return getMilestoneReward(day)?.extraIcon || '/icons/icon-sc.webp'
}

function getMilestoneRewardLabel(day: number) {
  const reward = getMilestoneReward(day)
  return (reward?.extraLabel || reward?.label || '').replace(/^\s*\+\s*/, '')
}

function formatRewardLabel(label: string) {
  return label.replace(/\b(\d+),000\b/g, '$1K').replace(/\s+/g, ' ').trim()
}

function formatExtraRewardLabel(label: string) {
  return formatRewardLabel(label).replace(/^\s*\+\s*/, '')
}

function findVisibleCheckinElement(selector: string) {
  if (!import.meta.client) return null
  const root = checkinShellRef.value
  if (!root) return null

  return Array.from(root.querySelectorAll<HTMLElement>(selector)).find((element) => {
    const rect = element.getBoundingClientRect()
    const style = window.getComputedStyle(element)
    return rect.width > 0
      && rect.height > 0
      && style.display !== 'none'
      && style.visibility !== 'hidden'
      && Number(style.opacity) !== 0
  }) ?? null
}

function getRewardFlyOrigin(day: number) {
  return findVisibleCheckinElement(`[data-checkin-reward-origin="${day}"]`)
}

function getMilestoneRewardFlyOrigin(day: number) {
  return findVisibleCheckinElement(`[data-checkin-milestone-origin="${day}"]`)
}

function wait(ms: number) {
  return new Promise<void>(resolve => window.setTimeout(resolve, ms))
}

async function playMilestoneOpenAnimation(day: number) {
  if (!import.meta.client || !visible.value || !getMilestoneRewardLabel(day)) return
  await nextTick()
  await wait(180)
}

function onCardClick(card: DailyCheckinCardViewModel) {
  if (areCardsLocked.value || !card.clickable) return

  if (card.status === 'missed') {
    emit('make-up', card.absoluteDay)
    return
  }

  if (card.status === 'available') {
    runDebounced(`daily-checkin-claim:${card.absoluteDay}`, () => emit('claim', card.absoluteDay))
  }
}

function playSpineAnimation(element: HTMLElement) {
  const readyElement = element as unknown as {
    skeleton?: { data?: { animations?: { name?: string }[] } }
    state?: { setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => unknown }
  }
  const animationName = readyElement.skeleton?.data?.animations?.find(item => item.name)?.name
    ?? CHECKIN_SPINE_FALLBACK_ANIMATION
  if (animationName && readyElement.state?.setAnimation) {
    readyElement.state.setAnimation(0, animationName, true)
  }
}

function clearSpine() {
  disposeSpineElement(spineElement)
  spineElement = null
  disposeSpineOverlay(CHECKIN_SPINE_OVERLAY_ID)
  spineStageRef.value?.replaceChildren()
}

function destroySpine() {
  spineMountId += 1
  clearSpine()
  isCheckinSpineReady.value = false
}

async function mountSpine() {
  if (!import.meta.client || !visible.value || !spineStageRef.value) return
  if (shouldReduceSpineForViewportZoom()) {
    isViewportZoomProtected.value = true
    destroySpine()
    isCheckinSpineReady.value = true
    return
  }

  const mountId = ++spineMountId
  isViewportZoomProtected.value = false
  isCheckinSpineReady.value = false

  try {
    await loadSpineRuntime()
    await nextTick()
    if (mountId !== spineMountId || !visible.value || !spineStageRef.value) return

    clearSpine()
    ensureBodySpineOverlay(CHECKIN_SPINE_OVERLAY_ID, {
      className: 'checkin-spine-overlay',
      parent: spineStageRef.value,
    })

    const element = document.createElement('spine-skeleton')
    element.setAttribute('overlay-id', CHECKIN_SPINE_OVERLAY_ID)
    element.setAttribute('atlas', DAILY_CHECKIN_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', DAILY_CHECKIN_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation', CHECKIN_SPINE_FALLBACK_ANIMATION)
    if (DAILY_CHECKIN_SPINE_ASSET.animationBounds) {
      element.setAttribute('animation-bounds', DAILY_CHECKIN_SPINE_ASSET.animationBounds)
    }
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('padding', '0')
    element.setAttribute('spinner', '')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'

    spineElement = element
    spineStageRef.value.appendChild(element)
    await waitForSpineElementReady(element)
    if (mountId !== spineMountId || !visible.value) return
    playSpineAnimation(element)
    isCheckinSpineReady.value = true
  } catch {
    if (mountId !== spineMountId) return
    clearSpine()
    isCheckinSpineReady.value = true
  }
}

function syncViewportZoomProtection() {
  if (!import.meta.client) return
  const shouldProtect = shouldReduceSpineForViewportZoom()
  isViewportZoomProtected.value = shouldProtect

  if (shouldProtect) {
    destroySpine()
    isCheckinSpineReady.value = true
    return
  }

  if (visible.value) {
    destroySpine()
    void nextTick(() => mountSpine())
  }
}

function close() {
  if (props.isSubmitting) return
  emit('close')
}

function handleAfterLeave() {
  destroySpine()
  setPageScrollLocked(false)
  emit('after-leave')
}

watch(visible, (open) => {
  if (!import.meta.client) return
  if (!open) return

  setPageScrollLocked(true)
  if (shouldReduceSpineForViewportZoom()) {
    isViewportZoomProtected.value = true
    destroySpine()
    isCheckinSpineReady.value = true
    return
  }
  void nextTick(() => mountSpine())
}, { immediate: true })

onMounted(() => {
  if (!import.meta.client) return
  cleanupViewportZoomProtection = onViewportZoomProtectionChange(syncViewportZoomProtection)
  if (visible.value && !shouldReduceSpineForViewportZoom()) void mountSpine()
})

onBeforeUnmount(() => {
  if (!import.meta.client) return
  cleanupViewportZoomProtection?.()
  cleanupViewportZoomProtection = null
  destroySpine()
  setPageScrollLocked(false)
})

// Esc、焦点陷阱与浏览器返回键统一处理；提交中不允许关闭。
useModalLayer({
  isOpen: () => visible.value,
  panel: checkinShellRef,
  onClose: close,
  closeOnEscape: !props.isSubmitting,
})

defineExpose({
  getMilestoneRewardFlyOrigin,
  getRewardFlyOrigin,
  playMilestoneOpenAnimation,
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-leave="handleAfterLeave">
      <div
        v-if="visible"
        class="checkin-backdrop"
        :class="{ 'checkin-backdrop--spine-loading': !isCheckinSpineReady }"
        @click.self="close"
      >
        <div
          ref="checkinShellRef"
          class="checkin-shell checkin-modal-static app-modal-motion"
          role="dialog"
          aria-modal="true"
          aria-label="Daily Check-In"
          @click.stop
        >
          <div class="checkin-scene">
            <div ref="spineStageRef" class="checkin-scene__spine" aria-hidden="true"></div>

            <button
              type="button"
              class="checkin-close activity-modal-close"
              aria-label="Close daily check-in"
              :disabled="isSubmitting"
              @click="close"
            >
              <img src="/images/promos/checkIn/icon-close.svg" alt="" />
            </button>

            <div class="checkin-grid">
              <button
                v-for="card in displayCards"
                :key="card.key"
                type="button"
                class="checkin-card"
                :class="[
                  card.isWide ? 'checkin-card--wide' : '',
                  `checkin-card--${card.status}`,
                  card.clickable ? 'checkin-card--interactive' : '',
                  card.countdownLabel ? 'checkin-card--countdown' : '',
                  isCardPending(card) ? 'checkin-card--loading' : '',
                ]"
                :disabled="areCardsLocked || card.disabled"
                :aria-busy="isCardPending(card)"
                :aria-label="card.status === 'available' ? `Claim day ${card.absoluteDay}: ${card.rewardLabel}` : `Day ${card.absoluteDay}: ${card.rewardLabel}`"
                @click="onCardClick(card)"
              >
                <span v-if="card.status === 'available'" class="checkin-card__neon-border" aria-hidden="true"></span>
                <span class="checkin-card__day">DAY {{ card.displayDay }}</span>
                <span
                  class="checkin-card__tokens"
                  :class="{ 'checkin-card__tokens--double': card.rewardIcons.length > 1 }"
                  :data-checkin-reward-origin="card.absoluteDay"
                >
                  <template v-for="(rewardIcon, rewardIndex) in card.rewardIcons" :key="`${card.key}-reward-${rewardIndex}`">
                    <span v-if="rewardIndex > 0" class="checkin-card__plus">+</span>
                    <span class="checkin-card__coin-wrap">
                      <img :src="rewardIcon" alt="" class="checkin-card__coin" />
                    </span>
                  </template>
                </span>
                <span class="checkin-card__reward">
                  {{ formatRewardLabel(card.rewardLabel) }}
                </span>
                <span v-if="card.status === 'claimed'" class="checkin-card__claimed" aria-hidden="true">
                  <img src="/images/promos/checkIn/checked.svg" alt="" />
                </span>
                <span v-if="card.countdownLabel" class="checkin-card__countdown">
                  <span class="checkin-card__countdown-label">READY IN</span>
                  <span class="checkin-card__countdown-value">{{ card.countdownLabel }}</span>
                </span>
                <span v-if="isCardPending(card)" class="checkin-card__spinner" aria-hidden="true"></span>
              </button>
            </div>

            <div class="checkin-progress" aria-label="Daily check-in progress">
              <div class="checkin-progress__track">
                <div
                  class="checkin-progress__fill"
                  :class="{ 'checkin-progress__fill--empty': visibleProgressPercent <= 0 }"
                  :style="{ width: `${visibleProgressPercent}%` }"
                ></div>
              </div>

              <div class="checkin-progress__start">
                <img src="/images/promos/checkIn/feidie.webp" alt="" class="checkin-progress__spaceship" />
                <span class="checkin-progress__count">{{ normalizedProgressDay }}/{{ totalDays }}</span>
              </div>

              <div
                v-for="milestone in displayMilestones"
                :key="`progress-${milestone}`"
                class="checkin-progress__milestone"
                :class="{ 'checkin-progress__milestone--unclaimed': normalizedProgressDay < milestone }"
                :data-checkin-milestone-origin="milestone"
                :style="{ left: `${getMilestonePercent(milestone)}%` }"
              >
                <span v-if="getMilestoneRewardLabel(milestone)" class="checkin-progress__reward">
                  <img :src="getMilestoneRewardIcon(milestone)" alt="" />
                  <span>{{ formatExtraRewardLabel(getMilestoneRewardLabel(milestone)) }}</span>
                </span>
                <span class="checkin-progress__node">
                  <img src="/icons/icon-sc.webp" alt="" />
                  <span v-if="normalizedProgressDay < milestone" class="checkin-progress__coin-mask" aria-hidden="true"></span>
                </span>
                <span class="checkin-progress__day">{{ milestone }}</span>
              </div>
            </div>

            <p class="sr-only">{{ ctaLabel }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.checkin-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  padding: 12px;
  background: rgba(1, 2, 8, 0.76);
  backdrop-filter: blur(5px);
  overscroll-behavior: contain;
  touch-action: pan-y pinch-zoom;
}

.checkin-shell {
  position: relative;
  flex: 0 0 auto;
  width: min(760px, calc(100vw - 12px), calc((100dvh + 44px) * 0.8887));
  max-width: none;
  margin: auto;
  overflow: visible;
  background: transparent;
  translate: 0 clamp(-64px, -6dvh, -28px);
}

.checkin-scene {
  position: relative;
  width: 100%;
  aspect-ratio: 1262 / 1420;
  container-type: inline-size;
  isolation: isolate;
}

.checkin-scene__spine,
.checkin-scene__spine :deep(.checkin-spine-overlay),
.checkin-scene__spine :deep(spine-overlay),
.checkin-scene__spine :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.checkin-scene__spine {
  z-index: 1;
  pointer-events: none;
  transition: opacity 180ms ease;
}

.checkin-scene__spine :deep(.checkin-spine-overlay),
.checkin-scene__spine :deep(spine-overlay) {
  z-index: 1;
}

.checkin-scene__spine :deep(spine-skeleton) {
  z-index: 2;
}

.checkin-scene__spine :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.checkin-backdrop--spine-loading .checkin-scene__spine {
  opacity: 0;
}

.checkin-close {
  position: absolute;
  z-index: 20;
  top: 5.15%;
  right: 3.85%;
  display: inline-flex;
  width: 40px;
  height: 40px;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  cursor: pointer;
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.checkin-close:hover:not(:disabled) {
  opacity: 0.95;
  transform: scale(1.05);
}

.checkin-close:disabled {
  cursor: default;
}

.checkin-close img {
  width: 24px;
  height: 24px;
  opacity: 0.95;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.55));
}

.checkin-grid {
  position: absolute;
  z-index: 10;
  top: 28.65%;
  left: 50%;
  display: grid;
  width: 64.63cqw;
  transform: translateX(-50%);
  grid-template-columns: repeat(4, 15.14cqw);
  grid-template-rows: repeat(2, 18.8cqw);
  gap: 1.6cqw 1.35cqw;
}

.checkin-card {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  overflow: hidden;
  border: 0;
  border-radius: 2.1cqw;
  background:
    linear-gradient(113.96deg, rgba(255, 255, 255, 0) 1.92%, rgba(240, 242, 255, 0.015) 38.46%, rgba(255, 245, 255, 0.075) 47.12%, rgba(224, 209, 255, 0.025) 55.77%, rgba(255, 255, 255, 0) 98.08%),
    linear-gradient(94.97deg, rgba(6, 20, 27, 0.32) 0%, rgba(43, 15, 74, 0.392) 50%, rgba(39, 6, 106, 0.472) 100%);
  background-blend-mode: screen, normal;
  backdrop-filter: blur(0.35cqw);
  box-shadow:
    0 0 1.04cqw rgba(255, 15, 209, 0.32),
    0 0 1.83cqw rgba(110, 20, 255, 0.18),
    0 0.26cqw 0.37cqw rgba(255, 235, 255, 0.24) inset;
  color: #fff;
  font-family: Montserrat, Inter, sans-serif;
  text-align: center;
  text-shadow: 0 0.18cqw 0.3cqw rgba(31, 0, 61, 0.88);
  transition: filter 160ms ease, transform 160ms ease, opacity 160ms ease, box-shadow 180ms ease;
}

.checkin-card::before {
  position: absolute;
  z-index: 1;
  inset: 0;
  padding: max(1px, 0.326cqw);
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(255, 251, 255, 0.98) 0%, rgba(255, 201, 245, 0.94) 48%, rgba(212, 166, 255, 0.9) 100%);
  content: '';
  pointer-events: none;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

.checkin-card > * {
  position: relative;
  z-index: 2;
}

.checkin-card > .checkin-card__neon-border {
  position: absolute;
  z-index: 3;
  inset: 0;
  overflow: hidden;
  padding: max(1px, 0.326cqw);
  border-radius: inherit;
  pointer-events: none;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

.checkin-card__neon-border::before {
  position: absolute;
  inset: -80%;
  background: conic-gradient(from 0deg, #00f5ff 0deg, #e9ffff 55deg, #7d3dff 135deg, #ffeffc 210deg, #ff2bd6 285deg, #00f5ff 360deg);
  content: '';
  transform: translateZ(0) rotate(0deg);
  transform-origin: center;
  will-change: transform;
  animation: checkin-card-neon-border-rotate 2.8s linear infinite;
}

.checkin-card--wide {
  grid-column: span 2;
}

.checkin-card--interactive {
  cursor: pointer;
}

.checkin-card--interactive:hover:not(:disabled) {
  z-index: 2;
  transform: translateY(-0.7cqw);
  filter: brightness(1.16);
}

.checkin-card--locked,
.checkin-card--missed {
  color: #fff;
  filter: none;
}

.checkin-card--locked::before,
.checkin-card--missed::before {
  opacity: 0.9;
}

.checkin-card--claimed {
  background:
    linear-gradient(113.96deg, rgba(255, 255, 255, 0) 1.92%, rgba(240, 242, 255, 0.015) 38.46%, rgba(255, 245, 255, 0.075) 47.12%, rgba(224, 209, 255, 0.025) 55.77%, rgba(255, 255, 255, 0) 98.08%),
    linear-gradient(94.97deg, rgba(6, 20, 27, 0.32) 0%, rgba(43, 15, 74, 0.392) 50%, rgba(39, 6, 106, 0.472) 100%);
  background-blend-mode: screen, normal;
  -webkit-backdrop-filter: blur(0.12cqw);
  backdrop-filter: blur(0.12cqw);
  box-shadow: 0 0.2cqw 0.32cqw rgba(255, 255, 255, 0.08) inset;
  color: #fff;
  filter: none;
}

.checkin-card--claimed::before {
  z-index: 5;
  opacity: 0.74;
  background: linear-gradient(90deg, rgba(255, 251, 255, 0.82) 0%, rgba(255, 201, 245, 0.62) 48%, rgba(212, 166, 255, 0.58) 100%);
}

.checkin-card--claimed .checkin-card__reward {
  color: rgba(224, 232, 255, 0.96);
  text-shadow:
    0 0 0.22cqw rgba(0, 245, 255, 0.26),
    0 0 0.28cqw rgba(255, 43, 214, 0.2);
}

.checkin-card--claimed .checkin-card__coin {
  opacity: 0.7;
  filter: saturate(0.72) brightness(0.82) drop-shadow(0 0.25cqw 0.4cqw rgba(36, 0, 73, 0.28));
}

.checkin-card--available {
  z-index: 2;
  background:
    linear-gradient(105deg, rgba(0, 245, 255, 0.5) 0%, rgba(125, 61, 255, 0.32) 48%, rgba(255, 43, 214, 0.52) 100%),
    linear-gradient(96deg, rgba(6, 44, 67, 0.62) 0%, rgba(41, 23, 85, 0.64) 50%, rgba(80, 11, 97, 0.66) 100%);
  background-blend-mode: normal;
  background-position: center;
  background-size: 100% 100%;
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  filter: saturate(1.2) brightness(1.12);
  text-shadow:
    0 0.12cqw 0.2cqw rgba(20, 0, 50, 0.9),
    0 0 0.18cqw rgba(255, 255, 255, 0.65),
    0 0 0.38cqw rgba(126, 250, 255, 0.42);
  will-change: box-shadow;
  animation: checkin-card-today-pulse 2.6s ease-in-out infinite;
}

.checkin-card--available::before {
  filter: saturate(1.3) brightness(1.4);
}

.checkin-card--available::after {
  position: absolute;
  z-index: 1;
  top: -30%;
  bottom: -30%;
  left: -55%;
  width: 22%;
  transform: skewX(-16deg);
  background: linear-gradient(90deg, transparent 0%, rgba(0, 245, 255, 0.16) 22%, rgba(255, 255, 255, 0.72) 50%, rgba(255, 43, 214, 0.2) 78%, transparent 100%);
  content: '';
  pointer-events: none;
  will-change: transform, opacity;
  animation: checkin-card-today-sheen 2.6s ease-in-out infinite;
}

.checkin-card--available .checkin-card__coin {
  will-change: transform, filter;
  animation: checkin-card-today-coin 2.6s ease-in-out infinite;
}

.checkin-card--countdown {
  opacity: 1;
}

.checkin-card--countdown > :not(.checkin-card__countdown) {
  opacity: 0.64;
}

.checkin-card:disabled {
  cursor: default;
}

.checkin-card__day {
  position: relative;
  z-index: 2;
  margin-top: 1.36cqw;
  font-family: Anton, Impact, sans-serif;
  font-size: 2.8cqw;
  font-weight: 400;
  line-height: 1;
  letter-spacing: 0;
  white-space: nowrap;
}

.checkin-card--wide .checkin-card__day {
  font-size: 2.9cqw;
}

.checkin-card__tokens {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 44%;
  margin-top: 0.3cqw;
  transform: translateY(0.85cqw);
  gap: 1cqw;
}

.checkin-card__coin-wrap {
  display: grid;
  width: 6.25cqw;
  aspect-ratio: 1;
  place-items: center;
}

.checkin-card__coin {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 0.45cqw 0.65cqw rgba(36, 0, 73, 0.48));
}

.checkin-card__tokens--double .checkin-card__coin-wrap {
  width: 6.25cqw;
}

.checkin-card__plus {
  font-size: 4cqw;
  font-weight: 800;
  line-height: 1;
  text-shadow: 0 0 0.9cqw rgba(255, 255, 255, 0.42);
}

.checkin-card__reward {
  display: block;
  max-width: 92%;
  margin-top: auto;
  margin-bottom: 1.51cqw;
  overflow: hidden;
  font-size: 2.2cqw;
  font-weight: 800;
  line-height: 1.15;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.checkin-card__claimed {
  position: absolute;
  z-index: 4;
  inset: 0;
  display: grid;
  width: auto;
  place-items: center;
  border: 0;
  border-radius: inherit;
  background:
    linear-gradient(94.97deg, rgba(14, 2, 33, 0.44) 0%, rgba(43, 15, 74, 0.48) 52%, rgba(39, 6, 106, 0.44) 100%);
  box-shadow: 0 0.2cqw 0.32cqw rgba(255, 255, 255, 0.06) inset;
}

.checkin-card__claimed img {
  display: block;
  width: 10.2cqw;
  height: auto;
  object-fit: contain;
  filter: drop-shadow(0 0.35cqw 0.46cqw rgba(74, 255, 28, 0.28));
}

.checkin-card__countdown {
  position: absolute;
  z-index: 4;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.55cqw;
  overflow: hidden;
  border-radius: inherit;
  background:
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.13) 0%, rgba(125, 61, 255, 0.22) 47.62%, rgba(255, 43, 214, 0.16) 95.24%),
    rgba(13, 7, 34, 0.64);
  -webkit-backdrop-filter: blur(0.08cqw);
  backdrop-filter: blur(0.08cqw);
  box-shadow: 0 0 0 0.18cqw rgba(125, 61, 255, 0.16) inset;
  color: #fff;
  pointer-events: none;
  text-shadow: none;
}

.checkin-card__countdown-label,
.checkin-card__countdown-value {
  position: relative;
  z-index: 1;
}

.checkin-card__countdown-label {
  color: rgba(232, 238, 255, 0.88);
  font-size: 1.45cqw;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.08em;
  text-shadow: 0 0 0.45cqw rgba(0, 245, 255, 0.26);
}

.checkin-card__countdown-value {
  color: #fff;
  font-size: 2.15cqw;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  text-shadow:
    -0.08cqw 0 0.38cqw rgba(0, 245, 255, 0.42),
    0 0 0.48cqw rgba(125, 61, 255, 0.68),
    0.08cqw 0 0.4cqw rgba(255, 43, 214, 0.4);
}

.checkin-card__spinner {
  position: absolute;
  inset: 0;
  z-index: 5;
  margin: auto;
  width: 6cqw;
  height: 6cqw;
  border: 0.65cqw solid rgba(255, 255, 255, 0.24);
  border-top-color: #fff;
  border-radius: 50%;
  background: rgba(73, 12, 127, 0.62);
  animation: checkin-spin 0.72s linear infinite;
}

.checkin-card--loading > :not(.checkin-card__spinner) {
  opacity: 0.42;
}

.checkin-progress {
  position: absolute;
  z-index: 12;
  top: 66.75%;
  right: 20%;
  left: 18%;
  height: 19.5%;
  color: #fff;
  font-family: Montserrat, Inter, sans-serif;
  text-shadow: 0 0.25cqw 0.4cqw rgba(22, 0, 48, 0.92);
}

.checkin-progress__track {
  position: absolute;
  top: 54%;
  right: 0;
  left: 6.5%;
  height: 1.9cqw;
  overflow: hidden;
  border: 0.28cqw solid rgba(255, 222, 255, 0.86);
  border-radius: 999px;
  background: rgba(117, 49, 173, 0.92);
  box-shadow:
    0 0 1.1cqw rgba(255, 74, 226, 0.72),
    0 0 0.55cqw rgba(255, 255, 255, 0.55) inset;
}

.checkin-progress__fill {
  position: relative;
  width: 0;
  height: 100%;
  box-sizing: border-box;
  overflow: hidden;
  border: max(0.65px, 0.17cqw) solid rgba(255, 219, 255, 0.72);
  border-radius: inherit;
  background: linear-gradient(92.39deg, #ff33c7 0%, #9e42ff 48%, #ff14b3 100%);
  background-size: 200% 100%;
  box-shadow:
    0 0 1.18cqw rgba(255, 13, 184, 0.62),
    0 0 1.44cqw rgba(115, 31, 255, 0.38),
    0 0.26cqw 0.31cqw rgba(255, 255, 255, 0.45) inset;
  animation:
    checkin-progress-neon-flow 2.3s linear infinite,
    checkin-progress-neon-pulse 1.65s ease-in-out infinite;
  transition: width 520ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: width, background-position;
}

.checkin-progress__fill::after {
  position: absolute;
  top: -35%;
  bottom: -35%;
  left: -32%;
  width: 24%;
  background: linear-gradient(90deg, transparent, rgba(255, 244, 255, 0.82), transparent);
  content: '';
  opacity: 0;
  pointer-events: none;
  transform: translate3d(0, 0, 0) skewX(-18deg);
  will-change: transform, opacity;
  animation: checkin-progress-neon-shine 2.15s ease-in-out infinite;
}

.checkin-progress__fill--empty {
  opacity: 0;
  animation: none;
}

.checkin-progress__fill--empty::after {
  animation: none;
}

.checkin-progress__start {
  position: absolute;
  z-index: 5;
  top: 38%;
  left: -5.5%;
  width: 9.14cqw;
  text-align: center;
}

.checkin-progress__spaceship {
  display: block;
  width: 100%;
  height: auto;
  transform: translate(1.1cqw, 0.45cqw) rotate(-5deg);
  filter: drop-shadow(0 0 1cqw rgba(255, 70, 229, 0.56));
}

.checkin-progress__count {
  position: absolute;
  top: 8.75cqw;
  left: calc(50% + 0.55cqw);
  display: block;
  transform: translateX(-50%);
  font-size: 2.75cqw;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

.checkin-progress__milestone {
  position: absolute;
  z-index: 6;
  top: 54%;
  width: 0;
  transform: translate(-50%, -50%);
  text-align: center;
}

.checkin-progress__reward {
  position: absolute;
  bottom: 8.15cqw;
  left: 50%;
  display: flex;
  min-width: 11.7cqw;
  height: 4.6cqw;
  align-items: center;
  justify-content: center;
  gap: 0.5cqw;
  transform: translateX(-50%);
  border: 0;
  border-radius: 1.35cqw;
  background:
    linear-gradient(95.38deg, rgba(255, 235, 255, 0.12) 0%, rgba(173, 46, 235, 0.05) 48.39%, rgba(51, 3, 92, 0) 107.53%),
    rgba(14, 2, 33, 0.6);
  background-blend-mode: screen, normal;
  box-shadow:
    0 0 0.91cqw rgba(255, 13, 199, 0.42),
    0 0 1.44cqw rgba(97, 20, 255, 0.26),
    0 0.26cqw 0.31cqw rgba(255, 235, 255, 0.2) inset;
  font-size: 1.9cqw;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}

.checkin-progress__reward::before {
  position: absolute;
  inset: 0;
  padding: max(0.9px, 0.235cqw);
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(255, 242, 255, 0.94) 0%, rgba(255, 94, 212, 0.94) 52%, rgba(148, 56, 255, 0.9) 100%);
  content: '';
  pointer-events: none;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

.checkin-progress__milestone:last-child .checkin-progress__reward {
  left: calc(50% - 1.2cqw);
}

.checkin-progress__reward img {
  width: 2.85cqw;
  height: 2.85cqw;
}

.checkin-progress__node {
  position: relative;
  display: grid;
  width: 6.79cqw;
  aspect-ratio: 1;
  place-items: center;
  transform: translate(-50%, 0.7cqw);
}

.checkin-progress__node::after {
  position: absolute;
  z-index: 3;
  inset: 0;
  background: url('/images/promos/checkIn/gold-bg.webp') center / contain no-repeat;
  content: '';
  pointer-events: none;
}

.checkin-progress__node img {
  position: relative;
  z-index: 1;
  width: 5.22cqw;
  height: 5.22cqw;
  transition: filter 180ms ease, opacity 180ms ease;
}

.checkin-progress__milestone--unclaimed .checkin-progress__node img {
  opacity: 0.7;
}

.checkin-progress__coin-mask {
  position: absolute;
  z-index: 4;
  top: 50%;
  left: 50%;
  width: 6.79cqw;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: rgba(217, 217, 217, 0.28);
  box-shadow: 0 0.2cqw 0.38cqw rgba(0, 0, 0, 0.28) inset;
  pointer-events: none;
}

.checkin-progress__day {
  position: absolute;
  top: 9.15cqw;
  left: 50%;
  transform: translateX(-50%);
  font-size: 2.75cqw;
  font-weight: 600;
  line-height: 1;
}

@keyframes checkin-progress-neon-flow {
  from {
    background-position: 0 50%;
  }

  to {
    background-position: 200% 50%;
  }
}

@keyframes checkin-progress-neon-pulse {
  0%, 100% {
    box-shadow:
      0 0 0.85cqw rgba(255, 13, 184, 0.48),
      0 0 1.05cqw rgba(115, 31, 255, 0.28),
      0 0.26cqw 0.31cqw rgba(255, 255, 255, 0.38) inset;
  }

  50% {
    box-shadow:
      0 0 1.35cqw rgba(255, 13, 184, 0.72),
      0 0 1.65cqw rgba(115, 31, 255, 0.46),
      0 0.26cqw 0.42cqw rgba(255, 255, 255, 0.56) inset;
  }
}

@keyframes checkin-progress-neon-shine {
  0%, 18% {
    opacity: 0;
    transform: translate3d(0, 0, 0) skewX(-18deg);
  }

  30% {
    opacity: 0.72;
  }

  62%, 100% {
    opacity: 0;
    transform: translate3d(560%, 0, 0) skewX(-18deg);
  }
}

@keyframes checkin-card-today-pulse {
  0%, 100% {
    box-shadow:
      0.32cqw 0 0 rgba(0, 245, 255, 0.84) inset,
      -0.32cqw 0 0 rgba(255, 43, 214, 0.82) inset,
      0 0 0 0.14cqw rgba(233, 249, 255, 0.42) inset,
      0 0.2cqw 0 rgba(255, 255, 255, 0.36) inset;
  }
  50% {
    box-shadow:
      0.38cqw 0 0 rgba(0, 245, 255, 0.92) inset,
      -0.38cqw 0 0 rgba(255, 43, 214, 0.9) inset,
      0 0 0 0.16cqw rgba(244, 252, 255, 0.5) inset,
      0 0.22cqw 0 rgba(255, 255, 255, 0.4) inset;
  }
}

@keyframes checkin-card-neon-border-rotate {
  to { transform: translateZ(0) rotate(360deg); }
}

@keyframes checkin-card-today-sheen {
  0% { transform: translateX(0) skewX(-16deg); opacity: 0; }
  14% { opacity: 0.82; }
  72% { opacity: 0.68; }
  100% { transform: translateX(720%) skewX(-16deg); opacity: 0; }
}

@keyframes checkin-card-today-coin {
  0%, 100% {
    transform: translateY(0);
    filter: brightness(1.06) drop-shadow(-0.1cqw 0 0.24cqw rgba(0, 245, 255, 0.52)) drop-shadow(0.1cqw 0 0.26cqw rgba(255, 43, 214, 0.48));
  }
  50% {
    transform: translateY(-0.25cqw);
    filter: brightness(1.14) drop-shadow(-0.1cqw 0 0.27cqw rgba(0, 245, 255, 0.64)) drop-shadow(0.1cqw 0 0.29cqw rgba(255, 43, 214, 0.6));
  }
}

@keyframes checkin-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 1000px) {
  .checkin-backdrop {
    padding: 7px;
  }

  .checkin-shell {
    width: min(calc(100vw + 36px), calc((100svh - 14px) * 0.8887));
    max-width: none !important;
    translate: 0;
  }

  .checkin-close {
    top: 4.8%;
    right: 6%;
    width: 30px;
    height: 30px;
  }

  .checkin-close img {
    width: 20px;
    height: 20px;
  }

  .checkin-card__claimed img {
    width: 10.6667vw;
  }
}

@media (prefers-reduced-motion: reduce) {
  .checkin-card--interactive,
  .checkin-card--available,
  .checkin-card--available::before,
  .checkin-card--available::after,
  .checkin-card--available .checkin-card__coin,
  .checkin-card__neon-border::before,
  .checkin-card__spinner,
  .checkin-progress__fill,
  .checkin-progress__fill::after {
    animation: none;
  }

  .checkin-progress__fill,
  .checkin-close,
  .checkin-card {
    transition: none;
  }
}
</style>
