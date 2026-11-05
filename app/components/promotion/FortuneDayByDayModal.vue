<script setup lang="ts">
import { isVisibleRewardType, REWARD_TYPE } from '~/constants/reward-types'
import type { FortuneDayByDayModal, FortuneDayByDayRewardDay, FortuneDayByDayTier } from '~/mock/promotion-modals'
import {
  FORTUNE_DAY_BY_DAY_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const props = withDefaults(defineProps<{
  busy?: boolean
  buyingTier?: FortuneDayByDayTier | null
  claiming?: boolean
  modal: FortuneDayByDayModal
  open: boolean
}>(), { busy: false, buyingTier: null, claiming: false })

const emit = defineEmits<{
  afterLeave: []
  buyPremium: [modal: FortuneDayByDayModal]
  buyUltimate: [modal: FortuneDayByDayModal]
  claim: [modal: FortuneDayByDayModal]
  close: [state: { activityEnded: boolean }]
  dayCountdownComplete: [modal: FortuneDayByDayModal]
}>()

type SpineElement = HTMLElement & { state?: { setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => unknown } }
type TierInfo = { buttonImage: string; key: FortuneDayByDayTier; label: string; color: string }

const tiers: TierInfo[] = [
  { buttonImage: '/images/savings-safari/button-green.webp', key: 'basic', label: 'FREE', color: 'free' },
  { buttonImage: '/images/savings-safari/button-blue.webp', key: 'premium', label: 'PREMIUM', color: 'premium' },
  { buttonImage: '/images/savings-safari/button-orange.webp', key: 'ultimate', label: 'DELUXE', color: 'ultimate' },
]

const FORTUNE_SPINE_OVERLAY_ID = 'fortune-day-by-day-rebuild'
const modalRef = ref<HTMLElement | null>(null)
const rowsScrollerRef = ref<HTMLElement | null>(null)
const spineStageRef = ref<HTMLElement | null>(null)
const spineElement = ref<SpineElement | null>(null)
const spineReady = ref(false)
const revealed = ref(false)
const pendingTarget = ref('')
const runNonce = ref(0)
const activitySeconds = ref(0)
const daySeconds = ref(0)
let activityTimer: ReturnType<typeof setInterval> | null = null
let dayTimer: ReturnType<typeof setInterval> | null = null
let revealTimer: ReturnType<typeof setTimeout> | null = null
let spineFrame: number | null = null
let spineMountId = 0

const { setPageScrollLocked } = usePageScrollLock()
const { runDebounced } = useClickDebounce()

useModalLayer({ isOpen: () => props.open, panel: modalRef, onClose: close })

const loginDay = computed(() => Math.min(Math.max(Math.trunc(Number(props.modal.loginDays || 0)), 0), props.modal.days))
const focusDay = computed(() => Math.min(Math.max(loginDay.value || 1, 1), Math.max(props.modal.days, 1)))
const hasEndAt = computed(() => Number.isFinite(Number(props.modal.endAt)) && Number(props.modal.endAt) > 0)
const activityEnded = computed(() => hasEndAt.value && activitySeconds.value <= 0)
const activityCountdown = computed(() => formatActivityCountdown(activitySeconds.value))
const nextDayCountdown = computed(() => formatDayCountdown(daySeconds.value))
const nextDay = computed(() => {
  const value = loginDay.value + 1
  return value <= props.modal.days ? value : 0
})

function initialActivitySeconds() {
  const endAt = Number(props.modal.endAt || 0)
  if (!Number.isFinite(endAt) || endAt <= 0) return 0
  if (endAt < 1_000_000_000) return Math.ceil(endAt)
  const timestamp = endAt > 1_000_000_000_000 ? endAt / 1000 : endAt
  return Math.max(0, Math.ceil(timestamp - Date.now() / 1000))
}

function formatActivityCountdown(total: number) {
  const safe = Math.max(0, Math.trunc(total))
  const parts = [Math.floor(safe / 86400), Math.floor((safe % 86400) / 3600), Math.floor((safe % 3600) / 60), safe % 60]
  return parts.map((part, index) => `${String(part).padStart(2, '0')}${['D', 'H', 'M', 'S'][index]}`).join(':')
}

function formatDayCountdown(total: number) {
  const safe = Math.max(0, Math.trunc(total))
  const days = Math.floor(safe / 86400)
  const hours = Math.floor((safe % 86400) / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  const clock = [hours, minutes, seconds].map(part => String(part).padStart(2, '0')).join(':')
  return days ? `${String(days).padStart(2, '0')}:${clock}` : clock
}

function stopTimers() {
  if (activityTimer) clearInterval(activityTimer)
  if (dayTimer) clearInterval(dayTimer)
  activityTimer = null
  dayTimer = null
}

function startTimers() {
  stopTimers()
  activitySeconds.value = initialActivitySeconds()
  daySeconds.value = Math.max(0, Math.trunc(Number(props.modal.nextLoginSeconds || 0)))
  if (!import.meta.client) return
  if (hasEndAt.value && activitySeconds.value > 0) {
    activityTimer = setInterval(() => {
      activitySeconds.value = initialActivitySeconds()
      if (activitySeconds.value <= 0 && activityTimer) {
        clearInterval(activityTimer)
        activityTimer = null
      }
    }, 1000)
  }
  if (daySeconds.value > 0) {
    dayTimer = setInterval(() => {
      daySeconds.value = Math.max(0, daySeconds.value - 1)
      if (!daySeconds.value) {
        if (dayTimer) clearInterval(dayTimer)
        dayTimer = null
        emit('dayCountdownComplete', props.modal)
      }
    }, 1000)
  }
}

function clearSpine() {
  spineMountId += 1
  disposeSpineElement(spineElement.value)
  spineElement.value = null
  disposeSpineOverlay(FORTUNE_SPINE_OVERLAY_ID)
  spineStageRef.value?.replaceChildren()
  spineReady.value = false
}

async function mountSpine() {
  if (!import.meta.client || !props.open) return
  clearSpine()
  const mountId = ++spineMountId
  try {
    await loadSpineRuntime()
    await nextTick()
    const stage = spineStageRef.value
    if (!stage || !props.open || mountId !== spineMountId) return
    ensureBodySpineOverlay(FORTUNE_SPINE_OVERLAY_ID, {
      attributes: { 'overflow-bottom': '0.08', 'overflow-left': '0.08', 'overflow-right': '0.08', 'overflow-top': '0.08' },
      className: 'fortune-rebuild__spine-overlay', parent: stage,
    })
    const element = document.createElement('spine-skeleton') as SpineElement
    element.setAttribute('overlay-id', FORTUNE_SPINE_OVERLAY_ID)
    element.setAttribute('atlas', FORTUNE_DAY_BY_DAY_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', FORTUNE_DAY_BY_DAY_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation', FORTUNE_DAY_BY_DAY_SPINE_ASSET.animation)
    element.setAttribute('animation-bounds', FORTUNE_DAY_BY_DAY_SPINE_ASSET.animationBounds)
    element.setAttribute('fit', 'height')
    element.setAttribute('clip', 'false')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'
    spineElement.value = element
    stage.appendChild(element)
    await waitForSpineElementReady(element)
    if (!props.open || mountId !== spineMountId) return
    element.state?.setAnimation?.(0, FORTUNE_DAY_BY_DAY_SPINE_ASSET.animation, true)
    spineReady.value = true
  } catch {
    if (mountId === spineMountId) clearSpine()
  }
}

function scheduleSpine() {
  if (!import.meta.client || !props.open) return
  if (spineFrame !== null) cancelAnimationFrame(spineFrame)
  spineFrame = requestAnimationFrame(() => { spineFrame = null; void mountSpine() })
}

function isTierOpen(tier: FortuneDayByDayTier) {
  if (tier === 'basic') return true
  return tier === 'premium' ? props.modal.premiumOpened : props.modal.ultimateOpened
}

function tierRewards(day: FortuneDayByDayRewardDay, tier: FortuneDayByDayTier) {
  if (tier === 'basic') return day.basicRewards
  if (tier === 'premium') return day.premiumRewards
  return day.ultimateRewards
}

function claimedDay(tier: FortuneDayByDayTier) {
  if (tier === 'basic') return props.modal.claimedBasicDay
  if (tier === 'premium') return props.modal.claimedPremiumDay
  return props.modal.claimedUltimateDay
}

function tierStatus(day: number, tier: FortuneDayByDayTier) {
  if (!isTierOpen(tier)) return 'locked'
  if (day <= claimedDay(tier)) return 'claimed'
  if (day <= loginDay.value) return 'claimable'
  return 'pending'
}

function rewardWallet(reward: { icon?: string; label?: string; type?: number | string }) {
  const type = Number(reward.type)
  if (type === REWARD_TYPE.GC) return 'gc'
  if (type === REWARD_TYPE.SC) return 'sc'
  if (!isVisibleRewardType(type)) return ''
  const text = `${reward.icon || ''} ${reward.label || ''}`.toLowerCase()
  if (text.includes('icon-gc') || /\bgc\b/.test(text)) return 'gc'
  if (text.includes('icon-sc') || /\bsc\b/.test(text)) return 'sc'
  return ''
}

function rewardIcon(reward: { icon?: string; label?: string; type?: number | string }) {
  const wallet = rewardWallet(reward)
  if (wallet === 'gc') return '/images/bonus-ladder/coin-gc.webp'
  if (wallet === 'sc') return '/images/bonus-ladder/coin-sc.webp'
  return reward.icon || ''
}

function rewardTypeClass(type: unknown) {
  const value = Number(type)
  return value === REWARD_TYPE.GC ? 'fortune-reward--gc' : value === REWARD_TYPE.SC ? 'fortune-reward--sc' : ''
}

function parseAmount(label: string) {
  const match = String(label || '').replace(/,/g, '').match(/([+-]?\d+(?:\.\d+)?)\s*([KMB])?/i)
  if (!match) return 0
  const multiplier = match[2]?.toUpperCase() === 'B' ? 1e9 : match[2]?.toUpperCase() === 'M' ? 1e6 : match[2]?.toUpperCase() === 'K' ? 1e3 : 1
  return Number(match[1]) * multiplier
}

function tierTotalSc(tier: FortuneDayByDayTier) {
  const rewards = props.modal.rewardDays.reduce((total, day) => total + tierRewards(day, tier)
    .filter(reward => rewardWallet(reward) === 'sc')
    .reduce((sum, reward) => sum + parseAmount(reward.label), 0), 0)
  const rawPrice = tier === 'premium' ? props.modal.premiumRawPrice : props.modal.ultimateRawPrice
  const price = rawPrice && rawPrice > 0 ? rawPrice / 100 : parseAmount(tier === 'premium' ? props.modal.premiumPriceLabel : props.modal.ultimatePriceLabel)
  return Math.round((rewards + price) * 100) / 100
}

function tierPrice(tier: FortuneDayByDayTier) {
  return tier === 'premium' ? props.modal.premiumPriceLabel : tier === 'ultimate' ? props.modal.ultimatePriceLabel : ''
}

function tierBusy(tier: FortuneDayByDayTier) { return props.buyingTier === tier || pendingTarget.value === `tier:${tier}` }
function cardBusy(day: number, tier: FortuneDayByDayTier) { return pendingTarget.value === `card:${day}:${tier}` }

function requestClaim(target: string) {
  if (props.busy || !props.modal.canClaim) return
  const accepted = runDebounced('daily-fortune-claim', () => emit('claim', props.modal))
  if (!accepted) return
  pendingTarget.value = target
  void nextTick(() => { if (!props.claiming) pendingTarget.value = '' })
}

function handleTier(tier: FortuneDayByDayTier) {
  if (props.busy) return
  if (tier === 'premium' && !props.modal.premiumOpened) return emit('buyPremium', props.modal)
  if (tier === 'ultimate' && !props.modal.ultimateOpened) return emit('buyUltimate', props.modal)
  requestClaim(`tier:${tier}`)
}

function handleCard(day: number, tier: FortuneDayByDayTier) {
  if (props.busy) return
  const status = tierStatus(day, tier)
  if (status === 'locked') return handleTier(tier)
  if (status === 'claimable') requestClaim(`card:${day}:${tier}`)
}

function close() { if (!props.busy) emit('close', { activityEnded: activityEnded.value }) }
function onBackdropClick(event: MouseEvent) { if (event.target === event.currentTarget) close() }

function scrollToDay(day: number, behavior: ScrollBehavior = 'auto') {
  const scroller = rowsScrollerRef.value
  if (!scroller) return
  const target = scroller.querySelector<HTMLElement>(`[data-fortune-day="${Math.min(Math.max(day, 1), props.modal.days)}"]`)
  if (target) scroller.scrollTo({ top: Math.max(0, target.offsetTop - 8), behavior })
}

async function scrollCurrentDayIntoSecondRow(options: { behavior?: ScrollBehavior } = {}) {
  await nextTick()
  scrollToDay(focusDay.value, options.behavior || 'smooth')
}

function afterLeave() {
  if (props.open) return
  clearSpine()
  stopTimers()
  setPageScrollLocked(false)
  emit('afterLeave')
}

watch(() => props.claiming, (value, previous) => { if (!value && previous) pendingTarget.value = '' })

watch(
  () => [props.open, props.modal.id, props.modal.endAt, props.modal.nextLoginSeconds, props.modal.loginDays] as const,
  () => {
    if (props.open) startTimers()
    else stopTimers()
  },
  { immediate: true },
)

watch(() => props.open, async open => {
  if (open) {
    setPageScrollLocked(true)
    runNonce.value += 1
    revealed.value = false
    scheduleSpine()
    if (revealTimer) clearTimeout(revealTimer)
    revealTimer = setTimeout(() => { revealed.value = true }, 220)
    await nextTick()
    if (rowsScrollerRef.value) rowsScrollerRef.value.scrollTop = 0
    return
  }
  pendingTarget.value = ''
  revealed.value = false
  if (spineFrame !== null) cancelAnimationFrame(spineFrame)
  spineFrame = null
  clearSpine()
}, { immediate: true })

watch(() => focusDay.value, () => { if (props.open && revealed.value) void scrollCurrentDayIntoSecondRow() })

onMounted(() => {
  const handleResize = () => { if (props.open && revealed.value) void scrollCurrentDayIntoSecondRow({ behavior: 'auto' }) }
  window.addEventListener('resize', handleResize)
  onUnmounted(() => {
    window.removeEventListener('resize', handleResize)
    if (revealTimer) clearTimeout(revealTimer)
    if (spineFrame !== null) cancelAnimationFrame(spineFrame)
    clearSpine()
    stopTimers()
    setPageScrollLocked(false)
  })
})

defineExpose({ scrollCurrentDayIntoSecondRow })
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-leave="afterLeave">
      <div v-show="open" class="fortune-rebuild-backdrop promo-copy-locked" @click="onBackdropClick" @copy.prevent @cut.prevent @contextmenu.prevent @dragstart.prevent>
        <section ref="modalRef" class="fortune-rebuild" :class="{ 'fortune-rebuild--revealed': revealed, 'fortune-rebuild--spine-ready': spineReady }" role="dialog" aria-modal="true" :aria-label="modal.closeLabel || 'Fortune Day By Day'" @click.stop>
          <h2 class="fortune-rebuild__sr-title">Fortune Day By Day</h2>
          <button class="fortune-rebuild__close activity-modal-close" type="button" :disabled="busy" :aria-label="modal.closeLabel || 'Close'" @click="close"><img src="/images/daily-checkin/close.webp" alt=""></button>

          <div ref="spineStageRef" class="fortune-rebuild__spine" aria-hidden="true"></div>
          <div v-if="hasEndAt" class="fortune-rebuild__activity-clock" :class="{ 'fortune-rebuild__activity-clock--ended': activityEnded }" role="timer" aria-live="polite"><span class="fortune-rebuild__clock-icon">◷</span>{{ activityEnded ? 'ACTIVITY ENDED' : activityCountdown }}</div>

          <div class="fortune-rebuild__grid">
            <div class="fortune-rebuild__column-backs" aria-hidden="true">
              <div
                v-for="tier in tiers"
                :key="`column-back-${tier.key}`"
                class="fortune-rebuild__column-back"
                :class="[
                  `fortune-rebuild__column-back--${tier.color}`,
                  { 'fortune-rebuild__column-back--locked': !isTierOpen(tier.key) },
                ]"
              ></div>
            </div>

            <div ref="rowsScrollerRef" class="fortune-rebuild__columns">
              <div v-for="tier in tiers" :key="tier.key" class="fortune-rebuild__column" :class="[
                `fortune-rebuild__column--${tier.color}`,
                { 'fortune-rebuild__column--locked': !isTierOpen(tier.key) },
              ]">
                <article v-for="day in modal.rewardDays" :key="`${day.day}-${tier.key}-${runNonce}`" class="fortune-rebuild__row" :class="[`fortune-rebuild__row--${tierStatus(day.day, tier.key)}`, { 'fortune-rebuild__row--countdown': day.day === nextDay && nextDayCountdown }]" :data-fortune-day="day.day">
                  <div class="fortune-rebuild__day-header">
                    <div class="fortune-rebuild__day">DAY{{ day.day }}</div>
                    <small v-if="isTierOpen(tier.key) && day.day === nextDay && nextDayCountdown" class="fortune-rebuild__day-countdown" :aria-label="`DAY${day.day} rewards unlock in ${nextDayCountdown}`">{{ nextDayCountdown }}</small>
                  </div>
                  <button type="button" class="fortune-rebuild__reward" :class="[`fortune-rebuild__reward--${tier.color}`, `fortune-rebuild__reward--${tierStatus(day.day, tier.key)}`, { 'fortune-rebuild__reward--loading': cardBusy(day.day, tier.key) }]" :disabled="busy || !['claimable', 'locked'].includes(tierStatus(day.day, tier.key))" :aria-label="`${tier.label} day ${day.day}`" @click="handleCard(day.day, tier.key)">
                    <span class="fortune-rebuild__reward-content">
                      <span v-for="reward in tierRewards(day, tier.key)" :key="`${day.day}-${tier.key}-${reward.icon}-${reward.label}`" class="fortune-rebuild__reward-line" :class="rewardTypeClass(reward.type)"><img :src="rewardIcon(reward)" alt="" /><strong>{{ reward.label }}</strong></span>
                    </span>
                    <span v-if="tierStatus(day.day, tier.key) === 'claimed'" class="fortune-rebuild__claimed">✓</span>
                    <span v-if="cardBusy(day.day, tier.key)" class="fortune-rebuild__spinner" aria-hidden="true"></span>
                  </button>
                </article>
              </div>

            </div>

            <div class="fortune-rebuild__unlock-layer" aria-label="Unlock prices">
              <div class="fortune-rebuild__locked-covers" aria-hidden="true">
                <template v-for="tier in tiers" :key="`locked-cover-${tier.key}`">
                  <div
                    v-if="tier.key !== 'basic' && !isTierOpen(tier.key)"
                    class="fortune-rebuild__locked-cover"
                    :class="`fortune-rebuild__locked-cover--${tier.color}`"
                  ></div>
                </template>
              </div>

              <div class="fortune-rebuild__unlock-prices">
                <template v-for="tier in tiers" :key="`unlock-${tier.key}`">
                <div
                  v-if="tier.key !== 'basic' && !isTierOpen(tier.key)"
                  class="fortune-rebuild__unlock"
                  :class="`fortune-rebuild__unlock--${tier.color}`"
                >
                  <span class="fortune-rebuild__unlock-icon" aria-hidden="true"></span>
                  <span>ONLY {{ tierPrice(tier.key) }}</span>
                </div>
                </template>
              </div>
            </div>

            <div class="fortune-rebuild__actions" aria-label="Reward tiers">
              <button v-for="tier in tiers" :key="tier.key" type="button" class="fortune-rebuild__tier" :class="[`fortune-rebuild__tier--${tier.color}`, { 'fortune-rebuild__tier--locked': !isTierOpen(tier.key) }]" :disabled="busy || (isTierOpen(tier.key) && tier.key === 'basic' && !modal.canClaim)" @click="handleTier(tier.key)">
                <img :src="tier.buttonImage" alt="" class="fortune-rebuild__tier-image" draggable="false">
                <span v-if="tierBusy(tier.key)" class="fortune-rebuild__spinner" aria-hidden="true"></span>
                <span v-else class="fortune-rebuild__tier-copy"><strong>{{ tier.label }}</strong><small v-if="tier.key !== 'basic' && !isTierOpen(tier.key)">{{ tierPrice(tier.key) }}</small><small v-if="tier.key !== 'basic' && !isTierOpen(tier.key)" class="fortune-rebuild__tier-total">+{{ tierTotalSc(tier.key) }} SC</small></span>
              </button>
            </div>
          </div>

          <p class="fortune-rebuild__hint">Log in daily to collect your reward. Unlock Premium and Deluxe for the full reward path.</p>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
:global(body:has(.fortune-rebuild-backdrop)) {
  overflow: hidden;
}

.fortune-rebuild-backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow-x: hidden;
  overflow-y: auto;
  padding: max(16px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  background: rgba(0, 0, 0, 0.68);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.fortune-rebuild {
  --fortune-width: min(640px, calc(100vw - max(24px, env(safe-area-inset-left) + env(safe-area-inset-right) + 24px)), calc((100dvh - max(32px, env(safe-area-inset-top) + env(safe-area-inset-bottom) + 32px)) * 0.565));
  --column-gap: clamp(4px, calc(var(--fortune-width) * 0.016), 10px);
  --row-height: clamp(78px, calc(var(--fortune-width) * 0.19), 116px);
  position: relative;
  flex: 0 0 auto;
  width: var(--fortune-width);
  aspect-ratio: 1268 / 2244;
  container-type: inline-size;
  isolation: isolate;
  overflow: visible;
  transform: scale(0.97);
  opacity: 0;
  transition: transform 360ms cubic-bezier(0.16, 1, 0.3, 1), opacity 260ms ease;
}

:global(.app-modal-enter-active) .fortune-rebuild,
:global(.app-modal-appear-active) .fortune-rebuild,
.fortune-rebuild--revealed {
  transform: scale(1);
  opacity: 1;
}

.fortune-rebuild__sr-title {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
}

.fortune-rebuild__close {
  position: absolute;
  top: 5.5%;
  right: -1.5%;
  z-index: 30;
  width: clamp(34px, calc(var(--fortune-width) * 0.072), 46px) !important;
  height: clamp(34px, calc(var(--fortune-width) * 0.072), 46px) !important;
}

.fortune-rebuild__close img {
  width: clamp(24px, calc(var(--fortune-width) * 0.052), 32px);
  height: clamp(24px, calc(var(--fortune-width) * 0.052), 32px);
}

.fortune-rebuild__spine {
  position: absolute;
  top: -4%;
  left: -9%;
  z-index: 20;
  width: 118%;
  height: 39%;
  pointer-events: none;
}

.fortune-rebuild__spine :deep(.fortune-rebuild__spine-overlay),
.fortune-rebuild__spine :deep(spine-skeleton),
.fortune-rebuild__spine :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.fortune-rebuild__activity-clock {
  position: absolute;
  top: 28.7%;
  left: 68.7%;
  z-index: 24;
  display: inline-flex;
  align-items: center;
  min-height: 0;
  padding: 0;
  color: #fff;
  font: 900 clamp(10px, calc(var(--fortune-width) * 0.026), 16px) Arial, sans-serif;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 2px 3px rgba(26, 3, 73, 0.72);
  white-space: nowrap;
}

.fortune-rebuild__activity-clock--ended {
  color: #ffd9ed;
}

.fortune-rebuild__clock-icon {
  display: none;
}

.fortune-rebuild__grid {
  position: absolute;
  top: 30.5%;
  right: 7.5%;
  left: 7.5%;
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  width: auto;
  aspect-ratio: 1825 / 2401;
  padding: 0;
  border-radius: clamp(14px, calc(var(--fortune-width) * 0.032), 22px);
  background: url('/images/promos/fortune_day_by_day/di-ban.png') center / 100% 100% no-repeat;
  overflow: hidden;
}

.fortune-rebuild__column-backs {
  --fortune-column-radius: clamp(13px, calc(var(--fortune-width) * 0.034), 22px);
  position: relative;
  z-index: 0;
  display: grid;
  grid-row: 1;
  grid-column: 1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--column-gap);
  min-height: 0;
  margin-inline: 3.8%;
  overflow: hidden;
  border-radius: 0 0 var(--fortune-column-radius) var(--fortune-column-radius);
}

.fortune-rebuild__column-back {
  position: relative;
  min-width: 0;
  min-height: 0;
  border-radius: var(--fortune-column-radius);
  background: url('/images/promos/fortune_day_by_day/column-bg.png') center / 100% 100% no-repeat;
  overflow: hidden;
}

.fortune-rebuild__columns {
  --fortune-column-radius: clamp(13px, calc(var(--fortune-width) * 0.034), 22px);
  position: relative;
  z-index: 1;
  display: grid;
  grid-row: 1;
  grid-column: 1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--column-gap);
  min-height: 0;
  margin-inline: 3.8%;
  height: auto;
  overflow-x: hidden;
  overflow-y: auto;
  border-radius: 0;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.48) transparent;
}

.fortune-rebuild__columns::-webkit-scrollbar {
  width: 4px;
}

.fortune-rebuild__columns::-webkit-scrollbar-thumb {
  border-radius: 99px;
  background: rgba(255, 255, 255, 0.52);
}

.fortune-rebuild__column {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 100%;
  height: max-content;
  flex-direction: column;
  padding: clamp(26px, calc(var(--fortune-width) * 0.06), 42px) clamp(3px, calc(var(--fortune-width) * 0.012), 8px) clamp(44px, calc(var(--fortune-width) * 0.075), 58px);
  border-radius: 0;
  background: transparent;
  overflow: visible;
}

.fortune-rebuild__column--locked::before {
  display: none;
}

.fortune-rebuild__row {
  position: relative;
  z-index: 2;
  display: flex;
  height: var(--row-height);
  min-height: var(--row-height);
  flex: 0 0 var(--row-height);
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(2px, calc(var(--fortune-width) * 0.006), 4px);
}

.fortune-rebuild__row--countdown {
  height: calc(var(--row-height) + 24px);
  min-height: calc(var(--row-height) + 24px);
  flex-basis: calc(var(--row-height) + 24px);
}

.fortune-rebuild__day-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.fortune-rebuild__day {
  color: #ffe03a;
  font: 900 clamp(13px, calc(var(--fortune-width) * 0.044), 27px) Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif;
  line-height: 1;
  text-shadow: none;
  white-space: nowrap;
}

.fortune-rebuild__row--claimable .fortune-rebuild__day {
  color: #fff9a1;
  filter: drop-shadow(0 0 6px rgba(255, 235, 91, 0.65));
}

.fortune-rebuild__row--pending .fortune-rebuild__day {
  color: #d4c77f;
}

.fortune-rebuild__day-countdown {
  display: flex;
  flex-direction: column;
  align-items: center;
  color: #fff4b0;
  font: 900 clamp(10px, calc(var(--fortune-width) * 0.026), 16px) Arial, sans-serif;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  text-shadow: 0 1px 2px rgba(26, 3, 73, 0.9);
  white-space: nowrap;
}

.fortune-rebuild__reward {
  position: relative;
  display: grid;
  width: 100%;
  min-width: 0;
  min-height: clamp(48px, calc(var(--fortune-width) * 0.11), 68px);
  align-items: center;
  justify-items: center;
  padding: clamp(4px, calc(var(--fortune-width) * 0.014), 9px) 7%;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #fff;
  cursor: default;
  transition: filter 180ms ease, transform 180ms ease;
}

.fortune-rebuild__reward:not(:disabled) {
  cursor: pointer;
}

.fortune-rebuild__reward--claimable:not(:disabled):hover {
  transform: translateY(-2px);
}

.fortune-rebuild__reward--claimed {
  opacity: 0.55;
  filter: grayscale(0.85);
}

.fortune-rebuild__reward-content {
  position: relative;
  z-index: 2;
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: clamp(2px, calc(var(--fortune-width) * 0.006), 4px);
}

.fortune-rebuild__reward-line {
  display: inline-flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  gap: clamp(2px, calc(var(--fortune-width) * 0.01), 6px);
  color: #fff;
  font: 900 clamp(8px, calc(var(--fortune-width) * 0.026), 16px) Arial, sans-serif;
  line-height: 1;
  text-shadow: 0 2px 3px rgba(0, 0, 0, 0.38);
  white-space: nowrap;
}

.fortune-rebuild__reward-line img {
  width: clamp(14px, calc(var(--fortune-width) * 0.042), 26px);
  height: clamp(14px, calc(var(--fortune-width) * 0.042), 26px);
  flex: 0 0 auto;
  object-fit: contain;
}

.fortune-rebuild__reward-line strong {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.fortune-rebuild__reward--gc .fortune-rebuild__reward-line strong {
  color: #ffe33e;
}

.fortune-rebuild__reward--sc .fortune-rebuild__reward-line strong {
  color: #91ff3f;
}

.fortune-rebuild__claimed {
  position: absolute;
  z-index: 6;
  top: 50%;
  left: 50%;
  color: #dcffb5;
  font: 900 clamp(24px, calc(var(--fortune-width) * 0.075), 46px) Arial, sans-serif;
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  transform: translate(-50%, -50%) rotate(-8deg);
}

.fortune-rebuild__unlock-layer {
  position: relative;
  z-index: 2;
  grid-row: 1;
  grid-column: 1;
  align-items: end;
  align-self: stretch;
  min-height: 0;
  margin-inline: 3.8%;
  pointer-events: none;
}

.fortune-rebuild__locked-covers,
.fortune-rebuild__unlock-prices {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--column-gap);
}

.fortune-rebuild__locked-covers {
  z-index: 1;
}

.fortune-rebuild__locked-cover {
  height: 100%;
  border-radius: var(--fortune-column-radius, clamp(13px, calc(var(--fortune-width) * 0.034), 22px));
  background: rgba(0, 0, 0, 0.68);
}

.fortune-rebuild__locked-cover--premium {
  grid-column: 2;
}

.fortune-rebuild__locked-cover--ultimate {
  grid-column: 3;
}

.fortune-rebuild__unlock-prices {
  z-index: 2;
  align-items: end;
}

.fortune-rebuild__unlock {
  display: flex;
  height: clamp(54px, calc(var(--fortune-width) * 0.115), 80px);
  min-height: 0;
  align-self: end;
  align-items: flex-end;
  justify-content: center;
  gap: clamp(2px, calc(var(--fortune-width) * 0.006), 4px);
  padding-bottom: clamp(8px, calc(var(--fortune-width) * 0.018), 12px);
  color: #fff;
  font: 900 clamp(8px, calc(var(--fortune-width) * 0.023), 14px) Arial, sans-serif;
  line-height: 1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
  white-space: nowrap;
}

.fortune-rebuild__unlock--premium {
  grid-column: 2;
  width: calc(100% + 2px);
  margin-left: -2px;
  border-radius: 0 0 var(--fortune-column-radius, clamp(13px, calc(var(--fortune-width) * 0.034), 22px)) var(--fortune-column-radius, clamp(13px, calc(var(--fortune-width) * 0.034), 22px));
  background: linear-gradient(180deg, rgba(50, 188, 237, 0) 0%, rgba(42, 119, 226, 0.68) 100%);
}

.fortune-rebuild__unlock--ultimate {
  grid-column: 3;
  width: calc(100% + 2px);
  margin-left: -2px;
  border-radius: 0 0 var(--fortune-column-radius, clamp(13px, calc(var(--fortune-width) * 0.034), 22px)) var(--fortune-column-radius, clamp(13px, calc(var(--fortune-width) * 0.034), 22px));
  background: linear-gradient(180deg, rgba(255, 175, 15, 0) 0%, rgba(236, 97, 10, 0.68) 100%);
}

.fortune-rebuild__unlock-icon {
  width: clamp(9px, calc(var(--fortune-width) * 0.021), 13px);
  height: clamp(11px, calc(var(--fortune-width) * 0.024), 15px);
  background: url('/images/promos/fortune_day_by_day/lock.svg') center / contain no-repeat;
}

.fortune-rebuild__actions {
  grid-row: 2;
  grid-column: 1;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--column-gap);
  flex: 0 0 auto;
  margin-inline: 3.8%;
  padding: clamp(6px, calc(var(--fortune-width) * 0.014), 10px) 0 clamp(12px, calc(var(--fortune-width) * 0.026), 18px);
}

.fortune-rebuild__tier {
  position: relative;
  display: grid;
  width: 92%;
  min-width: 0;
  aspect-ratio: 509 / 175;
  align-items: center;
  justify-items: center;
  justify-self: center;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #fff;
  cursor: pointer;
  transition: transform 180ms ease, filter 180ms ease;
}

.fortune-rebuild__tier-image {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.fortune-rebuild__tier:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-2px);
}

.fortune-rebuild__tier:disabled {
  cursor: default;
  filter: saturate(0.82);
  opacity: 0.78;
}

.fortune-rebuild__tier-copy {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: #fff;
  font: 900 clamp(10px, calc(var(--fortune-width) * 0.034), 21px) Impact, Haettenschweiler, sans-serif;
  line-height: 1;
  text-shadow: 0 2px 0 rgba(39, 25, 93, 0.72);
  white-space: nowrap;
}

.fortune-rebuild__tier-copy small {
  display: none;
}

.fortune-rebuild__spinner {
  position: absolute;
  z-index: 20;
  width: 22px;
  aspect-ratio: 1;
  border: 3px solid rgba(255, 255, 255, 0.45);
  border-top-color: #fff;
  border-radius: 50%;
  animation: fortune-rebuild-spin 0.7s linear infinite;
}

.fortune-rebuild__hint {
  display: none;
}

@keyframes fortune-rebuild-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 480px) {
  .fortune-rebuild-backdrop {
    padding-top: max(8px, env(safe-area-inset-top));
    padding-bottom: max(8px, env(safe-area-inset-bottom));
  }

  .fortune-rebuild {
    --fortune-width: min(calc(100vw - 24px), calc((100dvh - 20px) * 0.565));
  }

  .fortune-rebuild__close {
    top: 4.8%;
    right: -0.5%;
  }

  .fortune-rebuild__spine {
    top: -7.7%;
    left: -14.4%;
    width: 128.8%;
    height: 43.7%;
  }

  .fortune-rebuild__activity-clock {
    top: 28.7%;
    left: 67.2%;
    font-size: clamp(9px, calc(var(--fortune-width) * 0.026), 12px);
  }

  .fortune-rebuild__grid {
    top: 31%;
  }

  .fortune-rebuild__column {
    padding-right: 2px;
    padding-left: 2px;
  }

  .fortune-rebuild__reward {
    padding-right: 4%;
    padding-left: 4%;
  }

  .fortune-rebuild__reward-line {
    gap: 2px;
    font-size: clamp(7px, calc(var(--fortune-width) * 0.023), 11px);
  }

  .fortune-rebuild__reward-line img {
    width: clamp(12px, calc(var(--fortune-width) * 0.038), 18px);
    height: clamp(12px, calc(var(--fortune-width) * 0.038), 18px);
  }

  .fortune-rebuild__tier {
    width: 96%;
  }
}

@media (max-width: 340px) {
  .fortune-rebuild {
    --fortune-width: calc(100vw - 12px);
  }

  .fortune-rebuild__reward-line {
    font-size: 7px;
  }

  .fortune-rebuild__day {
    font-size: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .fortune-rebuild,
  .fortune-rebuild__reward,
  .fortune-rebuild__tier {
    transition: none;
  }

  .fortune-rebuild__spinner {
    animation-duration: 1.4s;
  }
}
</style>
