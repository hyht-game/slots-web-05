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
  countdownLabel?: string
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
const countdown = computed(() => {
  const label = props.countdownLabel || displayCards.value.find(card => card.countdownLabel)?.countdownLabel
  if (!label) return 'Ready'
  const hours = label.match(/(\d+)h/)?.[1] || '0'
  const minutes = label.match(/(\d+)m/)?.[1] || '0'
  const seconds = label.match(/(\d+)s/)?.[1] || '0'
  return [hours, minutes, seconds].map(value => value.padStart(2, '0')).join(':')
})
function coinArtwork(icon: string) {
  return `/images/daily-checkin/coins-${icon.toLowerCase().includes('sc') ? 'sc' : 'gc'}.webp`
}

function isCardPending(card: DailyCheckinCardViewModel) {
  return props.isSubmitting && props.pendingDay === card.absoluteDay
}

function getMilestonePercent(day: number) {
  const first = displayMilestones.value[0] ?? 0
  const last = displayMilestones.value.at(-1) ?? props.totalDays
  if (last <= first) return 50
  return Math.min(Math.max((day - first) / (last - first) * 100, 0), 100)
}

function getMilestoneReward(day: number) {
  return props.milestoneRewards[day]
}

function getMilestoneRewardIcon(day: number) {
  return getMilestoneReward(day)?.extraIcon || '/icons/icon-sc.webp'
}

function getMilestoneRewardLabel(day: number) {
  const reward = getMilestoneReward(day)
  return (reward?.extraLabel || '').replace(/^\s*\+\s*/, '')
}

function getMilestoneRewardAmounts(day: number) {
  return getMilestoneRewardLabel(day).split(/\s*\+\s*/).filter(Boolean).map(label => ({
    amount: formatRewardLabel(label).replace(/\s*\bGC\b/gi, '').trim(),
    icon: /\bGC\b/i.test(label) ? '/icons/icon-gc.webp' : /\bSC\b/i.test(label) ? '/icons/icon-sc.webp' : getMilestoneRewardIcon(day),
    label,
  }))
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
            <img class="checkin-board" src="/images/daily-checkin/board.webp" alt="" draggable="false">

            <button
              type="button"
              class="checkin-close activity-modal-close"
              aria-label="Close daily check-in"
              :disabled="isSubmitting"
              @click="close"
            >
              <img src="/images/daily-checkin/close.webp" alt="" />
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
                      <img :src="coinArtwork(rewardIcon)" alt="" class="checkin-card__coin" />
                      <span v-if="card.isWide" class="checkin-card__coin-label">{{ formatRewardLabel(card.rewardLabel.split(/\s*\+\s*/)[rewardIndex] || card.rewardLabel) }}</span>
                    </span>
                  </template>
                  <template v-if="card.isWide && card.extraRewardLabel">
                    <span class="checkin-card__plus">+</span>
                    <span class="checkin-card__coin-wrap">
                      <img :src="coinArtwork(card.extraRewardIcon)" alt="" class="checkin-card__coin">
                      <span class="checkin-card__coin-label">{{ formatExtraRewardLabel(card.extraRewardLabel) }}</span>
                    </span>
                  </template>
                </span>
                <span class="checkin-card__reward">
                  {{ formatRewardLabel(card.rewardLabel) }}
                </span>
                <span v-if="card.status === 'claimed'" class="checkin-card__claimed" aria-hidden="true">
                  <span>✓</span>
                </span>
                <span v-if="card.countdownLabel" class="sr-only">
                  <span class="checkin-card__countdown-label">READY IN</span>
                  <span class="checkin-card__countdown-value">{{ card.countdownLabel }}</span>
                </span>
                <span v-if="isCardPending(card)" class="checkin-card__spinner" aria-hidden="true"></span>
              </button>
            </div>

            <div class="checkin-timer" aria-label="Next check-in">{{ countdown }}</div>
            <div class="checkin-progress" aria-label="Daily check-in progress">
              <div class="checkin-progress__track">
                <div
                  class="checkin-progress__fill"
                  :class="{ 'checkin-progress__fill--empty': visibleProgressPercent <= 0 }"
                  :style="{ width: `${visibleProgressPercent}%` }"
                ></div>
              </div>

              <div class="checkin-progress__start">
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
                  <span v-for="(reward, index) in getMilestoneRewardAmounts(milestone)" :key="index" :aria-label="reward.label"><img :src="reward.icon" alt="">{{ reward.amount }}</span>
                </span>
                <span class="checkin-progress__node">
                  <img src="/images/daily-checkin/milestone-fuel.webp" alt="" />
                  <span v-if="normalizedProgressDay >= milestone" class="checkin-progress__tick" aria-hidden="true"><img src="/images/daily-checkin/milestone-claimed.webp" alt=""></span>
                </span>
                <span class="checkin-progress__day">{{ milestone }}Days</span>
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
.checkin-backdrop { position: fixed; inset: 0; z-index: 120; display: grid; place-items: center; overflow: auto; padding: 12px; background: #020310c9; overscroll-behavior: contain; }
.checkin-shell { position: relative; width: min(620px, calc(100vw - 24px), calc((100dvh - 24px) * 1188 / 1940)); margin: auto; background: transparent; translate: 0 -6px; }
.checkin-shell:focus { outline: none !important; }
.checkin-scene { position: relative; width: 100%; aspect-ratio: 1188 / 1940; container-type: inline-size; isolation: isolate; color: #fff; font-family: var(--font-display-condensed), sans-serif; }
.checkin-board { position: absolute; top: 22%; left: 0; width: 100%; height: auto; z-index: 2; pointer-events: none; }
.checkin-scene__spine { position: absolute; top: -4.4%; left: -1.5%; width: 103%; height: 35.7%; z-index: 1; pointer-events: none; }
.checkin-scene__spine :deep(spine-overlay), .checkin-scene__spine :deep(spine-skeleton) { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.checkin-scene__spine :deep(canvas) { width: 100% !important; height: 100% !important; display: block; }
.checkin-backdrop--spine-loading .checkin-scene__spine { opacity: 0; }
.checkin-close { position: absolute; top: 19%; right: -1%; z-index: 20; display: grid; place-items: center; width: max(36px, 7cqw); height: max(36px, 7cqw); border: 0; padding: 0; background: transparent; cursor: pointer; }
.checkin-close img { width: 82%; height: 82%; object-fit: contain; }
.checkin-grid { position: absolute; z-index: 3; top: 33%; left: 11.5%; width: 77%; height: 43%; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-template-rows: repeat(3, minmax(0, 1fr)); gap: 1.5cqw 2.2cqw; }
.checkin-card { position: relative; min-width: 0; min-height: 0; display: flex; flex-direction: column; align-items: center; padding: 0; border: 0; border-radius: 3cqw; background: transparent; color: #fff; font-family: inherit; }
.checkin-card::before { content: ''; position: absolute; inset: -14.4% -12.2% -10%; background: url('/images/daily-checkin/day-default.webp') center / 100% 100% no-repeat; pointer-events: none; }
.checkin-card--wide { grid-column: 1 / -1; }
.checkin-card--wide::before { inset: 0; background-image: url('/images/daily-checkin/day-seven.webp'); }
.checkin-card--claimed:not(.checkin-card--wide)::before { background-image: url('/images/daily-checkin/day-claimed.webp'); }
.checkin-card__neon-border { position: absolute; z-index: 1; inset: -14.4% -12.2% -10%; background: url('/images/daily-checkin/day-active.webp') center / 100% 100% no-repeat; pointer-events: none; animation: checkin-glow 2s ease-in-out infinite; }
.checkin-card--wide .checkin-card__neon-border { inset: 0; border: 2px solid #ff80ed; border-radius: 3cqw; background: none; }
.checkin-card__day { z-index: 2; font-size: 3.8cqw; line-height: 1.2; }
.checkin-card__reward, .checkin-card__coin-label, .checkin-progress__reward { font-family: var(--font-body), sans-serif; }
.checkin-card__tokens { position: relative; z-index: 2; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; width: 100%; }
.checkin-card__coin-wrap { position: relative; width: 15cqw; height: 12cqw; }
.checkin-card__coin { position: absolute; width: 210%; height: 210%; max-width: none; left: -55%; top: -55%; object-fit: contain; }
.checkin-card__tokens--double .checkin-card__coin-wrap { width: 10cqw; }
.checkin-card:not(.checkin-card--wide) .checkin-card__tokens--double { gap: 0; }
.checkin-card__plus { font-family: var(--font-body); font-size: 6.2cqw; font-weight: 700; line-height: 1; margin-inline: 1cqw; }
.checkin-card:not(.checkin-card--wide) .checkin-card__plus { display: none; }
.checkin-card__reward { position: relative; z-index: 2; font-size: 2.8cqw; font-weight: 400; line-height: 1.2; margin: 0 0 1.2cqw; max-width: 96%; white-space: normal; }
.checkin-card:not(.checkin-card--wide) .checkin-card__reward { transform: translateY(-1.2cqw); }
.checkin-card--wide .checkin-card__tokens { gap: 1.5cqw; transform: translateY(-.8cqw); }
.checkin-card--wide .checkin-card__coin-wrap { width: 14cqw; flex: 0 0 14cqw; }
.checkin-card--wide .checkin-card__plus { margin-inline: .3cqw; }
.checkin-card--wide .checkin-card__reward { display: none; }
.checkin-card--wide .checkin-card__tokens { padding-bottom: 3cqw; }
.checkin-card__coin-label { position: absolute; top: 95%; left: -25%; width: 150%; text-align: center; font-size: 2.7cqw; font-weight: 400; line-height: 1.2; white-space: nowrap; }
.checkin-card__claimed { position: absolute; z-index: 4; inset: 23% 0 12%; display: grid; place-items: center; pointer-events: none; }
.checkin-card__claimed span { color: #54b0ff; opacity: 1; font-family: sans-serif; font-size: 13cqw; font-weight: 800; line-height: 1; }
.checkin-card--claimed .checkin-card__coin, .checkin-card--claimed .checkin-card__reward { opacity: .45; }
.checkin-card--claimed:not(.checkin-card--wide) .checkin-card__claimed { display: grid; }
.checkin-card--interactive { cursor: pointer; }
.checkin-card--loading .checkin-card__tokens { opacity: .4; }
.checkin-card__spinner { position: absolute; z-index: 6; top: 45%; width: 4cqw; height: 4cqw; border: 2px solid #ffffff55; border-top-color: #fff; border-radius: 50%; animation: checkin-spin .7s linear infinite; }
.checkin-timer { position: absolute; z-index: 4; top: 80.8%; left: 37%; width: 26%; transform: translateY(-.6cqw); text-align: center; font-size: 3.2cqw; line-height: 1.3; font-variant-numeric: tabular-nums; }
.checkin-progress { position: absolute; z-index: 4; top: 87%; left: 5%; width: 90%; height: 12%; }
.checkin-progress__track { position: absolute; top: 27%; left: 0; width: 100%; height: 3cqw; background: #53137d; border-radius: 999px; overflow: hidden; }
.checkin-progress__fill { height: 100%; background: #b32cfa; transition: width 400ms ease; }
.checkin-progress__start { position: absolute; top: 27%; left: 0; width: 100%; text-align: center; font-size: 2.4cqw; line-height: 3cqw; }
.checkin-progress__milestone { position: absolute; top: 27%; width: 0; text-align: center; }
.checkin-progress__node { position: absolute; left: 0; top: -3cqw; width: 8cqw; height: 9cqw; transform: translateX(-50%); }
.checkin-progress__node img { width: 100%; height: 100%; object-fit: contain; }
.checkin-progress__tick { position: absolute; bottom: -1cqw; right: -2cqw; display: block; width: 6cqw; aspect-ratio: 72 / 61; pointer-events: none; }
.checkin-progress__day { position: absolute; bottom: 4cqw; left: 0; transform: translateX(-50%); font-size: 3.1cqw; white-space: nowrap; }
.checkin-progress__reward { position: absolute; top: 7cqw; left: 0; transform: translateX(-50%); width: 14cqw; min-height: 9cqw; padding: 2.5cqw 1cqw 1cqw; background: url('/images/daily-checkin/milestone-tooltip.webp') center / 100% 100% no-repeat; font-size: 2.3cqw; line-height: 1.15; }
.checkin-progress__reward > span { display: flex; justify-content: center; align-items: center; gap: .5cqw; }
.checkin-progress__reward { box-sizing: border-box; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .4cqw; min-height: 10cqw; padding: 1.4cqw .8cqw .4cqw; text-align: center; font-size: 2cqw; font-weight: 400; }
.checkin-progress__reward img { width: 2.7cqw; height: 2.7cqw; object-fit: contain; }
@keyframes checkin-glow { 50% { opacity: .72; } }
@media (max-width: 1000px) {
  .checkin-close { top: 17%; }
  .checkin-progress { left: 9%; width: 82%; }
}
@keyframes checkin-spin { to { transform: rotate(360deg); } }
@media (hover: hover) { .checkin-card--interactive:hover:not(:disabled) { transform: translateY(-1px); } }
@media (prefers-reduced-motion: reduce) { .checkin-card__neon-border, .checkin-card__spinner { animation: none; } .checkin-progress__fill { transition: none; } }
</style>
