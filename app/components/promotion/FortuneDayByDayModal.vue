<script setup lang="ts">
import { isVisibleRewardType } from '~/constants/reward-types'
import type { FortuneDayByDayModal, FortuneDayByDayTier } from '~/mock/promotion-modals'
import { REWARD_TYPE } from '~/constants/reward-types'
import {
  FORTUNE_DAY_BY_DAY_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const props = defineProps<{
  busy?: boolean
  buyingTier?: FortuneDayByDayTier | null
  claiming?: boolean
  modal: FortuneDayByDayModal
  open: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  buyPremium: [modal: FortuneDayByDayModal]
  buyUltimate: [modal: FortuneDayByDayModal]
  claim: [modal: FortuneDayByDayModal]
  close: [state: { activityEnded: boolean }]
  dayCountdownComplete: [modal: FortuneDayByDayModal]
}>()

type TierConfig = {
  buttonImage: string
  key: FortuneDayByDayTier
  label: string
}

type FortuneSpineElement = HTMLElement & {
  state?: {
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => unknown
  }
}

type IntroStage = 'idle' | 'background' | 'lanes' | 'rewards' | 'locked' | 'done'

const INTRO_STAGE_ORDER: Record<IntroStage, number> = {
  idle: 0,
  background: 1,
  lanes: 2,
  rewards: 3,
  locked: 4,
  done: 5,
}
const INTRO_LANES_DELAY_MS = 180
const INTRO_REWARDS_DELAY_MS = 380
const INTRO_CELL_STEP_MS = 24
const INTRO_LOCK_DELAY_MS = 320
const INTRO_LOCK_COVER_MS = 100
const FORTUNE_SPINE_OVERLAY_ID = 'fortune-day-by-day-character'

const { setPageScrollLocked } = usePageScrollLock()

const { runDebounced } = useClickDebounce()
const fortuneModalRef = ref<HTMLElement | null>(null)
// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: fortuneModalRef,
  onClose: close,
})

const fortuneSpineStageRef = ref<HTMLElement | null>(null)
const rowsScrollerRef = ref<HTMLElement | null>(null)
const modalRunNonce = ref(0)
const fortuneVisualViewportHeight = ref(0)
const railMetrics = ref({ height: 0, top: 0 })
const activityCountdownRemainingSeconds = ref(0)
const dayCountdownRemainingSeconds = ref(0)
const introStage = ref<IntroStage>('idle')
const pendingClaimTarget = ref('')
const isFortuneSpineReady = ref(false)
const fortuneViewportStyle = computed(() => ({
  '--fortune-visual-viewport-height': fortuneVisualViewportHeight.value > 0
    ? `${fortuneVisualViewportHeight.value}px`
    : '100svh',
}))
let activityCountdownTimer: ReturnType<typeof setInterval> | null = null
let dayCountdownTimer: ReturnType<typeof setInterval> | null = null
let introTimers: ReturnType<typeof setTimeout>[] = []
let targetDayScrollFrame: number | null = null
let fortuneSpineElement: FortuneSpineElement | null = null
let fortuneSpineMountFrame: number | null = null
let fortuneSpineMountId = 0

const tierConfigs: TierConfig[] = [
  {
    buttonImage: '/images/promos/fortune_day_by_day/btn-1.webp',
    key: 'basic',
    label: 'FREE',
  },
  {
    buttonImage: '/images/promos/fortune_day_by_day/btn-2.webp',
    key: 'premium',
    label: 'PREMIUM',
  },
  {
    buttonImage: '/images/promos/fortune_day_by_day/btn-3.webp',
    key: 'ultimate',
    label: 'DELUXE',
  },
]
const normalizedLoginDay = computed(() => Math.min(Math.max(Math.trunc(props.modal.loginDays || 0), 0), props.modal.days))
const focusDay = computed(() => Math.min(Math.max(normalizedLoginDay.value || 1, 1), props.modal.days))
const activityCountdownParts = computed(() => getCountdownParts(activityCountdownRemainingSeconds.value))
const countdownText = computed(() => activityCountdownRemainingSeconds.value > 0
  ? activityCountdownParts.value.map(part => `${part.value}${part.unit}`).join(' ')
  : '')
const hasActivityEndAt = computed(() => {
  const endAt = Number(props.modal.endAt || 0)
  return Number.isFinite(endAt) && endAt > 0
})
const isActivityEnded = computed(() => hasActivityEndAt.value && activityCountdownRemainingSeconds.value <= 0)
const activityCountdownDisplayText = computed(() => isActivityEnded.value ? 'ACTIVITY ENDED' : countdownText.value)
const dayCountdownText = computed(() => formatDayCountdownText(dayCountdownRemainingSeconds.value))
const shouldShowCountdown = computed(() => Boolean(activityCountdownDisplayText.value) && hasIntroStage('lanes'))
const nextCountdownDay = computed(() => {
  if (!dayCountdownText.value) return 0
  const nextDay = Math.max(1, normalizedLoginDay.value + 1)
  return nextDay <= props.modal.days ? nextDay : 0
})
const fortuneModalClasses = computed(() => ({
  'fortune-modal--intro-done': hasIntroStage('done'),
  'fortune-modal--show-data': hasIntroStage('rewards'),
  'fortune-modal--show-lanes': hasIntroStage('lanes'),
}))
const railStyle = computed(() => {
  if (!railMetrics.value.height) return {}

  return {
    height: `${railMetrics.value.height}px`,
    top: `${railMetrics.value.top}px`,
  }
})

function hasIntroStage(stage: IntroStage) {
  return INTRO_STAGE_ORDER[introStage.value] >= INTRO_STAGE_ORDER[stage]
}

function getDayLabelCellIndex(dayIndex: number) {
  return tierConfigs.length + dayIndex * (tierConfigs.length + 1)
}

function getRewardCellIndex(dayIndex: number, tierIndex: number) {
  return getDayLabelCellIndex(dayIndex) + tierIndex + 1
}

function getIntroCellStyle(cellIndex: number) {
  return {
    '--fortune-cell-delay': `${Math.max(0, cellIndex) * INTRO_CELL_STEP_MS}ms`,
  }
}

function getDayLabelIntroStyle(dayIndex: number) {
  return {
    '--fortune-day-label-delay': `${Math.max(0, dayIndex) * INTRO_CELL_STEP_MS}ms`,
  }
}

function getInitialDayCountdownSeconds() {
  return Math.max(0, Math.trunc(Number(props.modal.nextLoginSeconds || 0)))
}

function getInitialActivityCountdownSeconds() {
  const endAt = Number(props.modal.endAt || 0)
  if (!Number.isFinite(endAt) || endAt <= 0) return 0

  if (endAt < 1_000_000_000) return Math.ceil(endAt)

  const endAtSeconds = endAt > 1_000_000_000_000 ? endAt / 1000 : endAt
  return Math.max(0, Math.ceil(endAtSeconds - Date.now() / 1000))
}

function getCountdownParts(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.trunc(totalSeconds))
  const days = Math.floor(safeSeconds / 86400)
  const hours = Math.floor((safeSeconds % 86400) / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return [
    { unit: 'D', value: pad(days) },
    { unit: 'H', value: pad(hours) },
    { unit: 'M', value: pad(minutes) },
    { unit: 'S', value: pad(seconds) },
  ]
}

function formatDayCountdownText(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.trunc(totalSeconds))
  if (!safeSeconds) return ''

  const days = Math.floor(safeSeconds / 86400)
  const hours = Math.floor((safeSeconds % 86400) / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60
  const secondText = String(seconds).padStart(2, '0')
  const minuteText = String(minutes).padStart(2, '0')
  const hourText = String(hours).padStart(2, '0')

  if (days > 0) return `${String(days).padStart(2, '0')}:${hourText}:${minuteText}:${secondText}`
  if (hours > 0) return `${hourText}:${minuteText}:${secondText}`

  return `${minuteText}:${secondText}`
}

function stopActivityCountdownTimer() {
  if (!activityCountdownTimer) return
  clearInterval(activityCountdownTimer)
  activityCountdownTimer = null
}

function stopDayCountdownTimer() {
  if (!dayCountdownTimer) return
  clearInterval(dayCountdownTimer)
  dayCountdownTimer = null
}

function stopCountdownTimer() {
  stopActivityCountdownTimer()
  stopDayCountdownTimer()
}

function startActivityCountdownTimer() {
  if (!import.meta.client || !props.open || activityCountdownRemainingSeconds.value <= 0) return

  stopActivityCountdownTimer()
  activityCountdownTimer = setInterval(() => {
    activityCountdownRemainingSeconds.value = getInitialActivityCountdownSeconds()
    if (activityCountdownRemainingSeconds.value <= 0) stopActivityCountdownTimer()
  }, 1000)
}

function startDayCountdownTimer() {
  if (!import.meta.client || !props.open || dayCountdownRemainingSeconds.value <= 0) return

  stopDayCountdownTimer()
  dayCountdownTimer = setInterval(() => {
    dayCountdownRemainingSeconds.value = Math.max(0, dayCountdownRemainingSeconds.value - 1)
    if (dayCountdownRemainingSeconds.value <= 0) {
      stopDayCountdownTimer()
      emit('dayCountdownComplete', props.modal)
    }
  }, 1000)
}

function startCountdownTimer() {
  startActivityCountdownTimer()
  startDayCountdownTimer()
}

function syncActivityCountdownTimer(options: { start?: boolean } = {}) {
  activityCountdownRemainingSeconds.value = getInitialActivityCountdownSeconds()
  if (options.start) startActivityCountdownTimer()
  else stopActivityCountdownTimer()
}

function syncDayCountdownTimer(options: { start?: boolean } = {}) {
  dayCountdownRemainingSeconds.value = getInitialDayCountdownSeconds()
  if (options.start) startDayCountdownTimer()
  else stopDayCountdownTimer()
}

function syncCountdownTimer(options: { start?: boolean } = {}) {
  syncActivityCountdownTimer(options)
  syncDayCountdownTimer(options)
}

function clearIntroTimers() {
  introTimers.forEach(timer => clearTimeout(timer))
  introTimers = []
}

function clearScheduledFortuneSpineMount() {
  if (!import.meta.client || fortuneSpineMountFrame === null) return
  window.cancelAnimationFrame(fortuneSpineMountFrame)
  fortuneSpineMountFrame = null
}

function destroyFortuneSpine() {
  fortuneSpineMountId += 1
  disposeSpineElement(fortuneSpineElement)
  fortuneSpineElement = null
  disposeSpineOverlay(FORTUNE_SPINE_OVERLAY_ID)
  fortuneSpineStageRef.value?.replaceChildren()
  isFortuneSpineReady.value = false
}

async function mountFortuneSpine() {
  if (!import.meta.client || !props.open) return

  destroyFortuneSpine()
  const mountId = ++fortuneSpineMountId

  try {
    await loadSpineRuntime()
    await nextTick()
    const stage = fortuneSpineStageRef.value
    if (mountId !== fortuneSpineMountId || !props.open || !stage) return

    ensureBodySpineOverlay(FORTUNE_SPINE_OVERLAY_ID, {
      attributes: {
        'overflow-bottom': '0.08',
        'overflow-left': '0.08',
        'overflow-right': '0.08',
        'overflow-top': '0.08',
      },
      className: 'fortune-modal__spine-overlay',
      parent: stage,
    })

    const element = document.createElement('spine-skeleton') as FortuneSpineElement
    element.setAttribute('overlay-id', FORTUNE_SPINE_OVERLAY_ID)
    element.setAttribute('atlas', FORTUNE_DAY_BY_DAY_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', FORTUNE_DAY_BY_DAY_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation', FORTUNE_DAY_BY_DAY_SPINE_ASSET.animation || 'Idle')
    element.setAttribute('animation-bounds', FORTUNE_DAY_BY_DAY_SPINE_ASSET.animationBounds || 'Idle')
    element.setAttribute('fit', 'height')
    element.setAttribute('clip', 'false')
    element.setAttribute('pad-left', '-0.02')
    element.setAttribute('pad-right', '-0.02')
    element.setAttribute('pad-top', '-0.02')
    element.setAttribute('pad-bottom', '-0.02')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'

    fortuneSpineElement = element
    stage.appendChild(element)
    await waitForSpineElementReady(element)
    if (mountId !== fortuneSpineMountId || !props.open) return

    element.state?.setAnimation?.(0, FORTUNE_DAY_BY_DAY_SPINE_ASSET.animation || 'Idle', true)
    isFortuneSpineReady.value = true
  } catch {
    if (mountId !== fortuneSpineMountId) return
    destroyFortuneSpine()
  }
}

function scheduleFortuneSpineMount() {
  if (!import.meta.client || !props.open) return
  clearScheduledFortuneSpineMount()
  fortuneSpineMountFrame = window.requestAnimationFrame(() => {
    fortuneSpineMountFrame = null
    if (props.open) void mountFortuneSpine()
  })
}

function scheduleIntroStep(runNonce: number, delay: number, callback: () => void) {
  const timer = setTimeout(() => {
    if (!props.open || modalRunNonce.value !== runNonce) return
    callback()
  }, delay)

  introTimers.push(timer)
}

function runIntroSequence(runNonce: number) {
  scheduleIntroStep(runNonce, INTRO_LANES_DELAY_MS, () => {
    introStage.value = 'lanes'
    startCountdownTimer()
  })

  scheduleIntroStep(runNonce, INTRO_REWARDS_DELAY_MS, async () => {
    introStage.value = 'rewards'
    await nextTick()
    updateRailMetrics()

    scheduleIntroStep(runNonce, INTRO_LOCK_DELAY_MS, () => {
      introStage.value = 'locked'
    })
    scheduleIntroStep(runNonce, INTRO_LOCK_DELAY_MS + INTRO_LOCK_COVER_MS, () => {
      scrollToTargetDay({ behavior: 'smooth' })
    })
    scheduleIntroStep(runNonce, INTRO_LOCK_DELAY_MS + INTRO_LOCK_COVER_MS + 820, () => {
      introStage.value = 'done'
      settleScrollToTargetDay(runNonce)
    })
  })
}

function close() {
  if (props.busy) return
  emit('close', { activityEnded: isActivityEnded.value })
}

function handleBackdropClick(event: MouseEvent) {
  if (!props.busy && event.target === event.currentTarget) close()
}

function isTierOpened(tier: FortuneDayByDayTier) {
  if (tier === 'basic') return true
  if (tier === 'premium') return props.modal.premiumOpened
  return props.modal.ultimateOpened
}

function getTierClaimedDay(tier: FortuneDayByDayTier) {
  if (tier === 'basic') return props.modal.claimedBasicDay
  if (tier === 'premium') return props.modal.claimedPremiumDay
  return props.modal.claimedUltimateDay
}

function getDayRewards(day: (typeof props.modal.rewardDays)[number], tier: FortuneDayByDayTier) {
  if (tier === 'basic') return day.basicRewards
  if (tier === 'premium') return day.premiumRewards
  return day.ultimateRewards
}

function getTierStatus(day: number, tier: FortuneDayByDayTier) {
  if (!isTierOpened(tier)) return 'locked'
  if (day <= getTierClaimedDay(tier)) return 'claimed'
  if (day <= normalizedLoginDay.value) return 'claimable'
  return 'pending'
}

function getRowClaimableClass(day: number) {
  const rightmostClaimableTier = [...tierConfigs]
    .reverse()
    .find(tier => getTierStatus(day, tier.key) === 'claimable')

  return rightmostClaimableTier
    ? `fortune-day-row--claimable fortune-day-row--claimable-through-${rightmostClaimableTier.key}`
    : ''
}

function getRewardWalletType(reward: { icon?: string; label?: string; type?: number | string }): 'GC' | 'SC' | null {
  const rewardType = Number(reward.type)
  if (rewardType === REWARD_TYPE.GC) return 'GC'
  if (rewardType === REWARD_TYPE.SC) return 'SC'
  if (!isVisibleRewardType(rewardType)) return null

  const fallbackText = `${reward.icon ?? ''} ${reward.label ?? ''}`.toLowerCase()
  if (fallbackText.includes('icon-gc') || /\bgc\b/.test(fallbackText)) return 'GC'
  if (fallbackText.includes('icon-sc') || /\bsc\b/.test(fallbackText)) return 'SC'
  return null
}

function isDayToday(day: number) {
  return day === focusDay.value
}

function shouldShowDayCountdown(day: number) {
  return hasIntroStage('rewards') && day === nextCountdownDay.value && Boolean(dayCountdownText.value)
}

function getTierButtonPrice(tier: FortuneDayByDayTier) {
  if (tier === 'premium') return props.modal.premiumPriceLabel
  if (tier === 'ultimate') return props.modal.ultimatePriceLabel
  return ''
}

function parseRewardAmount(label: string) {
  const match = label.replace(/,/g, '').match(/([+-]?\d+(?:\.\d+)?)\s*([KMB])?/i)
  if (!match) return 0

  const amount = Number(match[1])
  const multiplier = match[2]?.toUpperCase() === 'B'
    ? 1_000_000_000
    : match[2]?.toUpperCase() === 'M'
      ? 1_000_000
      : match[2]?.toUpperCase() === 'K'
        ? 1_000
        : 1

  return Number.isFinite(amount) ? amount * multiplier : 0
}

function getTierInstantScAmount(tier: FortuneDayByDayTier) {
  if (tier === 'basic') return 0

  const rawPrice = tier === 'premium' ? props.modal.premiumRawPrice : props.modal.ultimateRawPrice
  const displayPrice = rawPrice && rawPrice > 0
    ? rawPrice / 100
    : parseRewardAmount(getTierButtonPrice(tier))

  return displayPrice > 0 ? Math.ceil(displayPrice) : 0
}

function getTierTotalScLabel(tier: FortuneDayByDayTier) {
  const rewardTotal = props.modal.rewardDays.reduce((sum, day) => {
    return sum + getDayRewards(day, tier)
      .filter(reward => getRewardWalletType(reward) === 'SC')
      .reduce((daySum, reward) => daySum + parseRewardAmount(reward.label), 0)
  }, 0)
  const total = rewardTotal + getTierInstantScAmount(tier)
  const roundedTotal = Math.round(total * 100) / 100

  return `${roundedTotal.toLocaleString('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  })} SC`
}

function getTierTotalScAmount(tier: FortuneDayByDayTier) {
  return getTierTotalScLabel(tier).replace(/\s*SC$/i, '')
}

function resetTargetDayScrollFrame() {
  if (targetDayScrollFrame === null) return
  window.cancelAnimationFrame(targetDayScrollFrame)
  targetDayScrollFrame = null
}

function handleTierButton(tier: FortuneDayByDayTier) {
  if (props.busy) return
  if (tier === 'premium' && !props.modal.premiumOpened) {
    emit('buyPremium', props.modal)
    return
  }
  if (tier === 'ultimate' && !props.modal.ultimateOpened) {
    emit('buyUltimate', props.modal)
    return
  }
  if (props.modal.canClaim) {
    const accepted = runDebounced('daily-fortune-claim', () => {
      emit('claim', props.modal)
    })
    if (accepted) {
      pendingClaimTarget.value = `tier:${tier}`
      void nextTick(() => {
        if (!props.claiming) pendingClaimTarget.value = ''
      })
    }
  }
}

function handleCardClick(day: number, tier: FortuneDayByDayTier) {
  if (props.busy) return
  const status = getTierStatus(day, tier)
  if (status === 'locked') {
    handleTierButton(tier)
    return
  }
  if (status === 'claimable') {
    const accepted = runDebounced('daily-fortune-claim', () => {
      emit('claim', props.modal)
    })
    if (accepted) {
      pendingClaimTarget.value = `card:${day}:${tier}`
      void nextTick(() => {
        if (!props.claiming) pendingClaimTarget.value = ''
      })
    }
  }
}

function isTierClaimLoading(tier: FortuneDayByDayTier) {
  return pendingClaimTarget.value === `tier:${tier}`
}

function isCardClaimLoading(day: number, tier: FortuneDayByDayTier) {
  return pendingClaimTarget.value === `card:${day}:${tier}`
}

watch(() => props.claiming, (claiming, previousClaiming) => {
  if (!claiming && previousClaiming) pendingClaimTarget.value = ''
})

watch(() => props.open, open => {
  if (!open) pendingClaimTarget.value = ''
})

function getRewardTypeClass(type: unknown) {
  const rewardType = Number(type)
  if (rewardType === 1) return 'fortune-reward-line--gc'
  if (rewardType === 2) return 'fortune-reward-line--sc'
  return ''
}

function getRowsTopSafeArea(scroller: HTMLElement) {
  const paddingTop = Number.parseFloat(window.getComputedStyle(scroller).paddingTop)
  return Number.isFinite(paddingTop) ? paddingTop : 0
}

function scrollToDay(day: number, options: { behavior?: ScrollBehavior } = {}) {
  const scroller = rowsScrollerRef.value
  if (!scroller) return

  const targetDay = Math.min(Math.max(Math.trunc(day), 1), props.modal.days)
  const targetRow = scroller.querySelector<HTMLElement>(`.fortune-day-row[data-fortune-day-row="${targetDay}"]`)
  if (!targetRow) return

  const previousRow = targetRow.previousElementSibling instanceof HTMLElement
    && targetRow.previousElementSibling.classList.contains('fortune-day-row')
    ? targetRow.previousElementSibling
    : null
  const targetTop = (previousRow?.offsetTop ?? targetRow.offsetTop) - getRowsTopSafeArea(scroller)
  const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight)
  const top = Math.min(maxTop, Math.max(0, targetTop))
  scroller.scrollTo({ top, behavior: options.behavior ?? 'auto' })
}

function scrollToTargetDay(options: { behavior?: ScrollBehavior } = {}) {
  scrollToDay(focusDay.value, options)
}

function settleScrollToDay(day: number, runNonce: number, attempts = 5) {
  resetTargetDayScrollFrame()

  const tick = (remainingAttempts: number) => {
    if (!props.open || modalRunNonce.value !== runNonce) return
    scrollToDay(day, { behavior: 'auto' })
    if (remainingAttempts <= 1) {
      targetDayScrollFrame = null
      return
    }
    targetDayScrollFrame = window.requestAnimationFrame(() => tick(remainingAttempts - 1))
  }

  targetDayScrollFrame = window.requestAnimationFrame(() => tick(attempts))
}

function settleScrollToTargetDay(runNonce: number, attempts = 5) {
  settleScrollToDay(focusDay.value, runNonce, attempts)
}

async function scrollCurrentDayIntoSecondRow(options: { behavior?: ScrollBehavior } = {}) {
  if (!props.open) return
  await nextTick()
  updateRailMetrics()
  scrollToTargetDay({ behavior: options.behavior ?? 'smooth' })
  settleScrollToTargetDay(modalRunNonce.value)
}

function updateRailMetrics() {
  const scroller = rowsScrollerRef.value
  if (!scroller) return

  const rows = Array.from(scroller.querySelectorAll<HTMLElement>('.fortune-day-row'))
  const firstRow = rows[0]
  const lastRow = rows[rows.length - 1]
  if (!firstRow || !lastRow) return

  const firstCenter = firstRow.offsetTop + firstRow.offsetHeight / 2
  const lastCenter = lastRow.offsetTop + lastRow.offsetHeight / 2
  const endPadding = Math.max(6, firstRow.offsetHeight * 0.1)

  railMetrics.value = {
    height: Math.max(0, lastCenter - firstCenter + endPadding * 2),
    top: Math.max(0, firstCenter - endPadding),
  }
}

function handleAfterLeave() {
  if (props.open) return
  clearScheduledFortuneSpineMount()
  destroyFortuneSpine()
  setPageScrollLocked(false)
  emit('afterLeave')
}

watch(() => props.open, async (open) => {
  if (open) {
    setPageScrollLocked(true)
    scheduleFortuneSpineMount()
  }
  if (!open) {
    clearScheduledFortuneSpineMount()
    destroyFortuneSpine()
    clearIntroTimers()
    resetTargetDayScrollFrame()
    introStage.value = 'idle'
    stopCountdownTimer()
    return
  }

  modalRunNonce.value += 1
  const runNonce = modalRunNonce.value
  clearIntroTimers()
  introStage.value = 'background'
  syncCountdownTimer({ start: false })
  await nextTick()
  if (rowsScrollerRef.value) rowsScrollerRef.value.scrollTop = 0
  updateRailMetrics()
  runIntroSequence(runNonce)
}, { immediate: true })

watch(() => focusDay.value, async () => {
  if (!props.open) return
  await nextTick()
  updateRailMetrics()
  if (hasIntroStage('done')) {
    scrollToTargetDay({ behavior: 'smooth' })
    settleScrollToTargetDay(modalRunNonce.value)
  }
})

watch(() => props.modal.rewardDays.length, async () => {
  if (!props.open) return
  await nextTick()
  updateRailMetrics()
})

watch(() => props.modal.nextLoginSeconds, () => {
  if (!props.open) return
  if (hasIntroStage('rewards')) return
  syncDayCountdownTimer({ start: hasIntroStage('lanes') })
})

watch(() => props.modal.endAt, () => {
  if (!props.open) return
  syncActivityCountdownTimer({ start: hasIntroStage('lanes') })
})

onMounted(() => {
  if (!import.meta.client) return

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && props.open) close()
  }
  const handleResize = () => {
    fortuneVisualViewportHeight.value = Math.floor(window.visualViewport?.height || window.innerHeight)
    if (!props.open) return
    updateRailMetrics()
    if (hasIntroStage('done')) settleScrollToTargetDay(modalRunNonce.value, 3)
  }

  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', handleResize)
  window.visualViewport?.addEventListener('resize', handleResize)
  handleResize()
  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('resize', handleResize)
    window.visualViewport?.removeEventListener('resize', handleResize)
    clearScheduledFortuneSpineMount()
    destroyFortuneSpine()
    clearIntroTimers()
    resetTargetDayScrollFrame()
    stopCountdownTimer()
    setPageScrollLocked(false)
  })
})

defineExpose({
  scrollCurrentDayIntoSecondRow,
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-leave="handleAfterLeave">
      <div
        v-show="open"
        class="fortune-backdrop promo-copy-locked"
        :style="fortuneViewportStyle"
        @click="handleBackdropClick"
        @copy.prevent
        @cut.prevent
        @contextmenu.prevent
        @dragstart.prevent
      >
        <div class="app-modal-motion fortune-modal-motion" @click.stop>
          <section
            ref="fortuneModalRef"
            :key="`fortune-modal-${modalRunNonce}`"
            class="fortune-modal"
            :class="[fortuneModalClasses, { 'fortune-modal--spine-ready': isFortuneSpineReady }]"
            :style="{ backgroundImage: `url(${modal.backgroundImage})` }"
            aria-modal="true"
            role="dialog"
            :aria-label="modal.closeLabel || 'Fortune Day By Day'"
          >
            <h2 class="fortune-modal__sr-title">Fortune Day By Day</h2>

            <button
              type="button"
              class="fortune-modal__close activity-modal-close"
              :aria-label="modal.closeLabel || 'Close Fortune Day By Day'"
              :disabled="busy"
              @click="close"
            >
              <img src="/images/promos/checkIn/icon-close.svg" alt="Close" class="fortune-modal__close-icon" />
            </button>

            <div class="fortune-modal__title" aria-hidden="true">
              <img
                src="/images/promos/fortune_day_by_day/title.webp"
                alt=""
                draggable="false"
              />
              <span>Fortune day by day</span>
            </div>

            <img
              src="/images/promos/fortune_day_by_day/light.webp"
              alt=""
              class="fortune-modal__hero-light"
              draggable="false"
            />

            <div
              ref="fortuneSpineStageRef"
              class="fortune-modal__spine-stage"
              aria-hidden="true"
            ></div>

            <div class="fortune-modal__hero-copy">
              <p>Log in daily for generous rewards.</p>
              <p>Unlock both <strong>Premium</strong> and <strong>Deluxe</strong> to stack even more.</p>
            </div>

            <div
              v-if="shouldShowCountdown"
              class="fortune-modal__countdown"
              :class="{ 'fortune-modal__countdown--ended': isActivityEnded }"
              aria-live="polite"
              role="timer"
              :aria-label="isActivityEnded ? activityCountdownDisplayText : `Activity time remaining: ${activityCountdownDisplayText}`"
            >
              <span v-if="isActivityEnded" class="fortune-modal__countdown-ended-text">
                {{ activityCountdownDisplayText }}
              </span>
              <span v-else class="fortune-modal__countdown-parts" aria-hidden="true">
                <span
                  v-for="part in activityCountdownParts"
                  :key="part.unit"
                  class="fortune-modal__countdown-part"
                >
                  <strong>{{ part.value }}</strong><small>{{ part.unit }}</small>
                </span>
              </span>
            </div>

            <div class="fortune-modal__tier-buttons">
              <div class="fortune-modal__day-heading" aria-hidden="true">
                <img src="/images/promos/fortune_day_by_day/tag.webp" alt="" />
                <span>DAY</span>
              </div>

              <button
                v-for="(tier, tierIndex) in tierConfigs"
                :key="tier.key"
                type="button"
                class="fortune-tier-button fortune-intro-cell"
                :class="[
                  `fortune-tier-button--${tier.key}`,
                  isTierOpened(tier.key) ? 'fortune-tier-button--opened' : 'fortune-tier-button--locked',
                  buyingTier === tier.key ? 'fortune-tier-button--busy' : '',
                ]"
                :style="getIntroCellStyle(tierIndex)"
                :data-fortune-tier-button="tier.key"
                :disabled="busy || isTierOpened(tier.key)"
                @click="handleTierButton(tier.key)"
              >
                <img :src="tier.buttonImage" alt="" class="fortune-tier-button__image" draggable="false" />
                <span class="fortune-tier-button__label">
                  <span v-if="buyingTier === tier.key || isTierClaimLoading(tier.key)" class="fortune-action-spinner" aria-hidden="true"></span>
                  <template v-else>
                    <strong class="fortune-tier-button__name">{{ tier.label }}</strong>
                    <span v-if="tier.key !== 'basic' && !isTierOpened(tier.key)" class="fortune-tier-button__reward">
                      <img src="/icons/icon-sc.webp" alt="SC" />
                      <span>{{ getTierTotalScAmount(tier.key) }}</span>
                    </span>
                    <span v-if="tier.key !== 'basic' && !isTierOpened(tier.key)" class="fortune-tier-button__price">
                      {{ getTierButtonPrice(tier.key) }}
                    </span>
                  </template>
                </span>
              </button>
            </div>

            <div ref="rowsScrollerRef" class="fortune-modal__rows">
              <article
                v-for="(day, dayIndex) in modal.rewardDays"
                :key="`${day.day}-${modalRunNonce}`"
                class="fortune-day-row"
                :class="[
                  {
                    'fortune-day-row--today': isDayToday(day.day),
                    'fortune-day-row--unavailable': day.day > normalizedLoginDay,
                  },
                  getRowClaimableClass(day.day),
                ]"
                :style="{ '--fortune-row-index': dayIndex }"
                :data-fortune-day-row="day.day"
              >
                <div class="fortune-day-row__day-cell" aria-hidden="true">
                  <div
                    class="fortune-day-row__label-wrap fortune-intro-cell"
                    :style="getDayLabelIntroStyle(dayIndex)"
                  >
                    <img src="/images/promos/fortune_day_by_day/tag.webp" alt="" class="fortune-day-row__label-bg" />
                    <span class="fortune-day-row__label-text">{{ day.day }}</span>
                  </div>
                  <span v-if="shouldShowDayCountdown(day.day)" class="fortune-day-row__countdown">
                    {{ dayCountdownText }}
                  </span>
                </div>

                <button
                  v-for="(tier, tierIndex) in tierConfigs"
                  :key="`${day.day}-${tier.key}`"
                  type="button"
                  class="fortune-reward-card fortune-intro-cell"
                  :class="[
                    `fortune-reward-card--${tier.key}`,
                    `fortune-reward-card--${getTierStatus(day.day, tier.key)}`,
                    isCardClaimLoading(day.day, tier.key) ? 'fortune-reward-card--loading' : '',
                  ]"
                  :style="getIntroCellStyle(getRewardCellIndex(dayIndex, tierIndex))"
                  :data-fortune-card-status="getTierStatus(day.day, tier.key)"
                  :data-fortune-day="day.day"
                  :data-fortune-reward-card="tier.key"
                  :aria-busy="isCardClaimLoading(day.day, tier.key)"
                  :disabled="busy || !['claimable', 'locked'].includes(getTierStatus(day.day, tier.key))"
                  @click="handleCardClick(day.day, tier.key)"
                >
                  <span class="fortune-reward-card__content">
                    <span
                      v-for="reward in getDayRewards(day, tier.key)"
                      :key="`${day.day}-${tier.key}-${reward.icon}-${reward.label}`"
                      class="fortune-reward-line"
                      :class="getRewardTypeClass(reward.type)"
                    >
                      <img :src="reward.icon" alt="" class="fortune-reward-line__icon" />
                      <span class="fortune-reward-line__label">{{ reward.label }}</span>
                    </span>
                  </span>
                  <span v-if="getTierStatus(day.day, tier.key) === 'claimed'" class="fortune-reward-card__claimed">
                    <img src="/images/promos/checkIn/checked.svg" alt="Claimed" />
                  </span>
                  <span v-if="!isTierOpened(tier.key)" class="fortune-reward-card__lock" aria-hidden="true">
                    <img src="/images/promos/bouns_ladder/lock.svg" alt="" />
                  </span>
                  <span v-if="isCardClaimLoading(day.day, tier.key)" class="fortune-action-spinner fortune-reward-card__spinner" aria-hidden="true"></span>
                </button>
              </article>
            </div>
          </section>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped media="not all">
@media not all {
.fortune-backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: flex;
  width: 100vw;
  min-height: 100vh;
  min-height: 100dvh;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.64);
  padding: 6px;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.fortune-modal-motion {
  --fortune-modal-width: min(820px, calc(100vw - 44px), calc((100dvh - 24px) * 0.76));
  position: relative;
  top: calc(var(--fortune-modal-width) * -0.018);
  display: flex;
  width: var(--fortune-modal-width);
  align-items: center;
  justify-content: center;
}

:global(.app-modal-enter-active) .fortune-modal-motion,
:global(.app-modal-appear-active) .fortune-modal-motion,
:global(.app-modal-enter-from) .fortune-modal-motion,
:global(.app-modal-appear-from) .fortune-modal-motion {
  opacity: 1;
  filter: none;
  transform: none;
  animation: none;
}

.fortune-modal {
  position: relative;
  --fortune-grid-left: 14.1%;
  --fortune-grid-width: 69.2%;
  --fortune-day-column: 14%;
  --fortune-reward-offset: 1%;
  --fortune-content-panel-top: 26%;
  --fortune-tier-buttons-top: 27.1%;
  --fortune-content-bottom: 13%;
  --fortune-countdown-bottom: 0.2%;
  --fortune-lane-radius: calc(var(--fortune-modal-width) * 0.06);
  --fortune-lane-bottom-left-radius: calc(var(--fortune-lane-radius) * 0.45);
  --fortune-lane-bottom-right-radius: calc(var(--fortune-lane-radius) * 0.8);
  --fortune-tier-button-height: calc(var(--fortune-modal-width) * 0.0647);
  --fortune-tier-rows-gap: 20px;
  --fortune-reward-grid: var(--fortune-day-column) var(--fortune-reward-offset) repeat(3, calc((100% - var(--fortune-day-column) - var(--fortune-reward-offset)) / 3));
  width: var(--fortune-modal-width);
  aspect-ratio: 2296 / 2733;
  overflow: visible;
  background-repeat: no-repeat;
  background-position: center;
  background-size: 100% auto;
  filter: drop-shadow(0 18px 34px rgba(47, 0, 94, 0.32));
  transform-origin: center;
  animation: fortune-stage-build 980ms cubic-bezier(0.2, 0.88, 0.18, 1) both;
}

.fortune-modal::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 6;
  background-image: inherit;
  background-repeat: no-repeat;
  background-position: center;
  background-size: 100% auto;
  clip-path: inset(84% 76.1% 12.5% 17.5%);
  pointer-events: none;
}

.fortune-modal__close {
  position: absolute;
  top: calc(8.8% - 8px);
  right: calc(13% - 8px);
  z-index: 8;
  display: inline-flex;
  width: calc(4.6% + 16px);
  aspect-ratio: 1;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: transparent;
  transition: transform 0.18s ease, opacity 0.18s ease;
}

.fortune-modal__close:hover {
  opacity: 0.92;
  transform: scale(1.06);
}

.fortune-modal__close-icon {
  width: clamp(28px, calc(var(--fortune-modal-width) * 0.046), 38px);
  height: clamp(28px, calc(var(--fortune-modal-width) * 0.046), 38px);
  filter: drop-shadow(0 4px 8px rgba(46, 0, 80, 0.5));
}

.fortune-modal__countdown {
  position: absolute;
  bottom: var(--fortune-countdown-bottom);
  left: 50%;
  z-index: 5;
  display: inline-flex;
  width: auto;
  height: 5%;
  align-items: center;
  justify-content: center;
  gap: calc(var(--fortune-modal-width) * 0.007);
  border: 3px solid rgba(255, 255, 255, 0.9);
  border-radius: 999px;
  background: linear-gradient(180deg, #A33CFF 0%, #7E27D9 100%);
  color: #FFFFFF;
  font-family: Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif;
  font-size: calc(var(--fortune-modal-width) * 0.028);
  letter-spacing: 0.02em;
  line-height: 1;
  padding: 0 calc(var(--fortune-modal-width) * 0.016);
  text-shadow: 0 2px 0 #5B1495, 0 4px 8px rgba(0, 0, 0, 0.3);
  transform: translateX(-50%);
  animation: fortune-countdown-pop 520ms cubic-bezier(0.2, 0.92, 0.24, 1.22) both;
  box-shadow: 0 5px 10px rgba(71, 4, 118, 0.28), inset 0 2px 3px rgba(255, 255, 255, 0.26);
}

.fortune-modal__clock {
  width: calc(var(--fortune-modal-width) * 0.036);
  min-width: 0;
  transform: translateY(-3%);
}

.fortune-modal__countdown--ended {
  background: linear-gradient(180deg, #8D3354 0%, #641E3B 100%);
  text-shadow: 0 2px 0 #431329, 0 4px 8px rgba(0, 0, 0, 0.34);
  white-space: nowrap;
}

.fortune-modal__lane-panel {
  position: absolute;
  top: var(--fortune-content-panel-top);
  bottom: var(--fortune-content-bottom);
  left: var(--fortune-grid-left);
  z-index: 1;
  display: grid;
  width: var(--fortune-grid-width);
  height: auto;
  grid-template-columns: var(--fortune-reward-grid);
  clip-path: inset(0 round var(--fortune-lane-radius) var(--fortune-lane-radius) var(--fortune-lane-bottom-right-radius) var(--fortune-lane-bottom-left-radius));
  overflow: hidden;
  pointer-events: none;
}

.fortune-modal__lane-panel::before {
  content: '';
  display: block;
  grid-column: 3 / 6;
  grid-row: 1;
  border-radius: var(--fortune-lane-radius) var(--fortune-lane-radius) var(--fortune-lane-bottom-right-radius) var(--fortune-lane-bottom-left-radius);
  background: #855CF1;
  opacity: 0;
  transform: translateY(10px) scaleX(0.98);
}

.fortune-modal--show-lanes .fortune-modal__lane-panel::before {
  animation: fortune-lane-base-enter 360ms cubic-bezier(0.18, 0.82, 0.24, 1) both;
}

.fortune-modal__lane {
  position: relative;
  z-index: 1;
  display: block;
  grid-row: 1;
  min-width: 0;
  opacity: 0;
  clip-path: inset(0 0 0 100%);
  transform: translateZ(0);
  will-change: clip-path, opacity;
}

.fortune-modal--show-lanes .fortune-modal__lane {
  animation: fortune-lane-color-push 680ms cubic-bezier(0.18, 0.82, 0.18, 1) both;
}

.fortune-modal--show-lanes .fortune-modal__lane--deluxe {
  animation-delay: 0ms;
}

.fortune-modal--show-lanes .fortune-modal__lane--premium {
  animation-delay: 90ms;
}

.fortune-modal--show-lanes .fortune-modal__lane--free {
  animation-delay: 180ms;
}

.fortune-modal__lane--free {
  grid-column: 3;
  border-top-left-radius: var(--fortune-lane-radius);
  border-bottom-left-radius: var(--fortune-lane-bottom-left-radius);
  background: #855CF1;
}

.fortune-modal__lane--premium {
  grid-column: 4;
  background: #602EE3;
}

.fortune-modal__lane--deluxe {
  grid-column: 5;
  border-top-right-radius: var(--fortune-lane-radius);
  border-bottom-right-radius: var(--fortune-lane-bottom-right-radius);
  background: #4B38A1;
}

.fortune-modal__description {
  position: absolute;
  top: 88.8%;
  left: 11%;
  z-index: 8;
  width: 78%;
  margin: 0;
  color: #FFFFFF;
  font-family: Arial, Helvetica, sans-serif;
  font-size: clamp(13px, calc(var(--fortune-modal-width) * 0.02), 20px);
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0;
  text-align: center;
  text-shadow: 0 2px 4px rgba(52, 17, 113, 0.62);
  text-wrap: balance;
}

.fortune-modal__tier-buttons {
  position: absolute;
  top: var(--fortune-tier-buttons-top);
  left: var(--fortune-grid-left);
  z-index: 5;
  display: grid;
  width: var(--fortune-grid-width);
  grid-template-columns: var(--fortune-reward-grid);
  column-gap: 0;
}

.fortune-tier-button {
  --fortune-button-delay: 460ms;
  position: relative;
  display: block;
  width: 80%;
  justify-self: center;
  aspect-ratio: 391 / 165;
  cursor: default;
  transition: filter 0.18s ease, transform 0.18s ease;
}

.fortune-tier-button:nth-child(1) {
  --fortune-button-delay: 460ms;
}

.fortune-tier-button:nth-child(2) {
  --fortune-button-delay: 540ms;
}

.fortune-tier-button:nth-child(3) {
  --fortune-button-delay: 620ms;
}

.fortune-tier-button--basic {
  grid-column: 3;
}

.fortune-tier-button--premium {
  grid-column: 4;
}

.fortune-tier-button--ultimate {
  grid-column: 5;
}

.fortune-tier-button--locked {
  cursor: pointer;
  filter: none;
}

.fortune-tier-button--locked:not(:disabled):hover {
  filter: brightness(1.06);
  transform: translateY(-2px);
}

.fortune-tier-button:disabled {
  cursor: default;
}

.fortune-tier-button__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.fortune-tier-button__locked-overlay {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: rgba(24, 12, 54, 0.54);
  -webkit-mask: url('/images/promos/fortune_day_by_day/btn-1.webp') center / contain no-repeat;
  mask: url('/images/promos/fortune_day_by_day/btn-1.webp') center / contain no-repeat;
  pointer-events: none;
}

.fortune-tier-button__label {
  position: absolute;
  left: 50%;
  top: 48%;
  z-index: 2;
  color: #FFFFFF;
  font-family: Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif;
  font-size: calc(var(--fortune-modal-width) * 0.029);
  letter-spacing: 0.015em;
  line-height: 1;
  text-shadow:
    1px 0 0 #111,
    -1px 0 0 #111,
    0 1px 0 #111,
    0 -1px 0 #111,
    1px 1px 0 #111,
    -1px 1px 0 #111,
    1px -1px 0 #111,
    -1px -1px 0 #111,
    0 2px 3px rgba(0, 0, 0, 0.2);
  transform: translate(-50%, -50%);
  white-space: nowrap;
}

.fortune-tier-button__label--offer {
  left: 50%;
  top: 49%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(var(--fortune-modal-width) * 0.002);
}

.fortune-action-spinner {
  display: inline-block;
  width: calc(var(--fortune-modal-width) * 0.026);
  height: calc(var(--fortune-modal-width) * 0.026);
  border: calc(var(--fortune-modal-width) * 0.0035) solid rgba(255, 255, 255, 0.42);
  border-top-color: #fff;
  border-radius: 50%;
  animation: fortune-action-spin 0.72s linear infinite;
}

.fortune-tier-button__price {
  display: inline-flex;
  align-items: center;
  gap: calc(var(--fortune-modal-width) * 0.004);
  font-size: calc(var(--fortune-modal-width) * 0.025);
}

.fortune-tier-button__price-lock {
  display: block;
  width: calc(var(--fortune-modal-width) * 0.018);
  height: auto;
  flex: 0 0 auto;
  filter: drop-shadow(0 1px 2px rgba(20, 4, 48, 0.48));
}

.fortune-tier-button__bonus {
  display: inline-flex;
  align-items: baseline;
  gap: calc(var(--fortune-modal-width) * 0.003);
  font-family: Arial, Helvetica, sans-serif;
  font-weight: 950;
  line-height: 1;
}

.fortune-tier-button__bonus-prefix {
  color: #FFFFFF;
  font-size: calc(var(--fortune-modal-width) * 0.0125);
}

.fortune-tier-button__bonus-amount {
  color: #A0FA42;
  font-family: Arial, Helvetica, sans-serif;
  font-size: calc(var(--fortune-modal-width) * 0.018);
  font-weight: 950;
  line-height: 1;
}

.fortune-modal__rows {
  --fortune-lock-top-safe-area: calc(var(--fortune-modal-width) * 0.014);
  position: absolute;
  top: calc(var(--fortune-tier-buttons-top) + var(--fortune-tier-button-height) + var(--fortune-tier-rows-gap) - var(--fortune-lock-top-safe-area));
  bottom: var(--fortune-content-bottom);
  left: var(--fortune-grid-left);
  z-index: 4;
  width: var(--fortune-grid-width);
  height: auto;
  border-radius: 0 0 var(--fortune-lane-bottom-right-radius) var(--fortune-lane-radius);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--fortune-lock-top-safe-area) 0 2.2%;
  scrollbar-width: none;
}

.fortune-modal__rows::-webkit-scrollbar {
  display: none;
}

.fortune-modal__rail {
  position: absolute;
  top: 9.2%;
  left: 8.65%;
  width: 2.1%;
  height: 82.2%;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(221, 190, 255, 0.18) 0%, rgba(250, 239, 255, 0.54) 12%, rgba(250, 239, 255, 0.54) 88%, rgba(221, 190, 255, 0.18) 100%);
  opacity: 0;
  pointer-events: none;
}

.fortune-modal--show-data .fortune-modal__rail {
  animation: fortune-rail-fade-in 360ms ease-out both;
}

.fortune-modal--intro-done .fortune-modal__rail {
  opacity: 1;
  animation: none;
}

.fortune-day-row {
  position: relative;
  display: grid;
  min-height: calc(var(--fortune-modal-width) * 0.107);
  grid-template-columns: var(--fortune-reward-grid);
  column-gap: 0;
  align-items: center;
  padding: 0;
}

.fortune-day-row + .fortune-day-row {
  margin-top: 20px;
}

.fortune-day-row__day-cell {
  position: relative;
  z-index: 2;
  display: flex;
  grid-column: 1;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  justify-self: end;
  width: 60%;
}

.fortune-day-row__label-wrap {
  position: relative;
  z-index: 2;
  display: flex;
  width: 100%;
  justify-content: center;
  align-items: center;
  aspect-ratio: 123 / 106;
  color: #FFFFFF;
  font-family: Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif;
  font-size: calc(var(--fortune-modal-width) * 0.02);
  line-height: 1;
  text-shadow: 0 2px 0 rgba(75, 38, 151, 0.9), 0 3px 5px rgba(0, 0, 0, 0.2);
}

.fortune-day-row--today .fortune-day-row__label-wrap {
  aspect-ratio: 123 / 138;
  color: #FC6330;
  text-shadow: 0 2px 0 #FFFFFF, 0 3px 5px rgba(255, 134, 21, 0.25);
  transform: scale(1);
}

.fortune-day-row__label-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.fortune-day-row__label-text {
  position: relative;
  z-index: 2;
  transform: translateY(4%);
}

.fortune-day-row--today .fortune-day-row__label-text {
  transform: translateY(12%);
}

.fortune-day-row__countdown {
  display: block;
  min-width: max-content;
  margin-top: calc(var(--fortune-modal-width) * 0.006);
  color: #4B38A1;
  font-family: Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif;
  font-size: clamp(14px, calc(var(--fortune-modal-width) * 0.023), 19px);
  font-weight: 900;
  letter-spacing: -0.025em;
  line-height: 1;
  text-align: center;
  text-shadow:
    1px 0 0 #B494FE,
    -1px 0 0 #B494FE,
    0 1px 0 #B494FE,
    0 -1px 0 #B494FE,
    1px 1px 0 #B494FE,
    -1px 1px 0 #B494FE,
    1px -1px 0 #B494FE,
    -1px -1px 0 #B494FE,
    0 2px 3px rgba(75, 56, 161, 0.2);
  white-space: nowrap;
  animation: fortune-day-countdown-enter 260ms ease-out both;
}

.fortune-reward-card {
  position: relative;
  display: block;
  width: 70%;
  justify-self: center;
  aspect-ratio: 1;
  border-radius: 22%;
  cursor: pointer;
  transition: filter 0.18s ease;
}

.fortune-reward-card--basic {
  grid-column: 3;
}

.fortune-reward-card--premium {
  grid-column: 4;
}

.fortune-reward-card--ultimate {
  grid-column: 5;
}

.fortune-reward-card:disabled {
  cursor: default;
}

.fortune-reward-card--claimable {
  --fortune-border-angle: 0deg;
  box-shadow:
    0 0 calc(var(--fortune-modal-width) * 0.008) rgba(255, 218, 76, 0.7),
    0 0 calc(var(--fortune-modal-width) * 0.015) rgba(255, 184, 30, 0.4);
  filter: brightness(1);
}

.fortune-reward-card--claimable::before {
  content: '';
  position: absolute;
  inset: -1%;
  z-index: 3;
  border-radius: 23%;
  padding: calc(var(--fortune-modal-width) * 0.006);
  background: conic-gradient(
    from var(--fortune-border-angle),
    transparent 0deg 28deg,
    rgba(255, 218, 76, 0.46) 42deg,
    #FFE985 56deg,
    #FFE16A 70deg,
    #FFCB3F 86deg,
    rgba(255, 203, 63, 0.52) 102deg,
    transparent 118deg 208deg,
    rgba(255, 218, 76, 0.46) 222deg,
    #FFE985 236deg,
    #FFE16A 250deg,
    #FFCB3F 266deg,
    rgba(255, 203, 63, 0.52) 282deg,
    transparent 298deg 360deg
  );
  pointer-events: none;
  opacity: 0;
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  mask-composite: exclude;
}

.fortune-reward-card--claimable:not(:disabled):hover {
  filter: brightness(1.08);
}

.fortune-reward-card--locked:not(:disabled) {
  cursor: pointer;
}

.fortune-reward-card--locked:not(:disabled):hover {
  filter: brightness(1.08);
}

.fortune-reward-card--pending,
.fortune-reward-card--locked,
.fortune-reward-card--claimed {
  filter: none;
}

.fortune-reward-card--pending .fortune-reward-card__bg,
.fortune-reward-card--locked .fortune-reward-card__bg,
.fortune-reward-card--claimed .fortune-reward-card__bg,
.fortune-reward-card--pending .fortune-reward-card__content,
.fortune-reward-card--locked .fortune-reward-card__content,
.fortune-reward-card--claimed .fortune-reward-card__content {
  filter: saturate(0.5) brightness(0.55);
}

.fortune-reward-card__bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
}

.fortune-reward-card__content {
  position: absolute;
  inset: 16% 9% 14% 9%;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7.5%;
}

.fortune-reward-card__spinner {
  position: absolute;
  z-index: 6;
  top: 50%;
  left: 50%;
  width: calc(var(--fortune-modal-width) * 0.032);
  height: calc(var(--fortune-modal-width) * 0.032);
  transform: translate(-50%, -50%);
  animation-name: fortune-card-action-spin;
}

.fortune-reward-card--loading .fortune-reward-card__content {
  opacity: 0.34;
}

@keyframes fortune-action-spin {
  to { transform: rotate(360deg); }
}

@keyframes fortune-card-action-spin {
  to { transform: translate(-50%, -50%) rotate(360deg); }
}

.fortune-reward-card__content .fortune-reward-line {
  width: 74%;
  justify-content: flex-start;
}

.fortune-reward-line {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  color: #FFFFFF;
  font-family: Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif;
  font-size: calc(var(--fortune-modal-width) * 0.024);
  letter-spacing: 0.005em;
  line-height: 1;
  text-shadow:
    1px 0 0 #111,
    -1px 0 0 #111,
    0 1px 0 #111,
    0 -1px 0 #111,
    1px 1px 0 #111,
    -1px 1px 0 #111,
    1px -1px 0 #111,
    -1px -1px 0 #111,
    0 2px 3px rgba(0, 0, 0, 0.2);
}

.fortune-reward-line--gc .fortune-reward-line__label {
  color: #FFD22B;
}

.fortune-reward-line--sc .fortune-reward-line__label {
  color: #70FF31;
}


.fortune-reward-line__icon {
  width: calc(var(--fortune-modal-width) * 0.031);
  min-width: 0;
  margin-right: 6.5%;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.28));
}

.fortune-reward-line__label {
  white-space: nowrap;
}

.fortune-reward-card__claimed {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 4;
  transform: translate(-50%, -50%);
}

.fortune-reward-card__claimed {
  width: 48%;
  animation: fortune-claimed-pop 560ms cubic-bezier(0.18, 0.96, 0.24, 1.18) both;
  filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.24));
}

.fortune-reward-card__claimed img {
  width: 100%;
}

.fortune-reward-card__lock {
  position: absolute;
  top: -9%;
  right: -8%;
  z-index: 5;
  display: flex;
  width: 27%;
  aspect-ratio: 1;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.34));
}

.fortune-reward-card__lock img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.fortune-intro-cell {
  opacity: 0;
  transform: translateY(12px) scale(0.84);
}

.fortune-modal--show-data .fortune-intro-cell {
  animation: fortune-data-cell-enter 360ms var(--fortune-cell-delay, 0ms) cubic-bezier(0.18, 0.84, 0.24, 1.12) both;
}

.fortune-modal--show-data .fortune-day-row__label-wrap.fortune-intro-cell {
  animation: fortune-day-label-spin-in 420ms var(--fortune-day-label-delay, 0ms) cubic-bezier(0.16, 0.9, 0.22, 1.18) both;
  transform-origin: 50% 58%;
}

.fortune-modal--intro-done .fortune-intro-cell {
  opacity: 1;
  transform: none;
  animation: none;
}

.fortune-modal--intro-done .fortune-reward-card--claimable {
  animation: fortune-card-ready 1.45s ease-in-out infinite;
}

.fortune-modal--intro-done .fortune-reward-card--claimable::before {
  opacity: 1;
  animation: fortune-card-border-flow 1.55s linear infinite;
}

@property --fortune-border-angle {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@keyframes fortune-card-border-flow {
  to {
    --fortune-border-angle: 360deg;
  }
}

@keyframes fortune-stage-build {
  0% {
    opacity: 1;
    transform: scale(0.2);
  }
  18% {
    opacity: 1;
    transform: scale(0.2);
  }
  66% {
    opacity: 1;
    transform: scale(1.12);
  }
  84% {
    opacity: 1;
    transform: scale(0.998);
  }
  100% {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes fortune-countdown-pop {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(-16px);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}

@keyframes fortune-lane-base-enter {
  from {
    opacity: 0;
    transform: translateY(10px) scaleX(0.98);
  }
  to {
    opacity: 0.88;
    transform: translateY(0) scaleX(1);
  }
}

@keyframes fortune-lane-color-push {
  from {
    opacity: 1;
    clip-path: inset(0 0 0 100%);
  }
  to {
    opacity: 1;
    clip-path: inset(0);
  }
}

@keyframes fortune-data-cell-enter {
  from {
    opacity: 0;
    transform: translateY(12px) scale(0.84);
  }
  72% {
    opacity: 1;
    transform: translateY(-1px) scale(1.045);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes fortune-day-label-spin-in {
  from {
    opacity: 0;
    transform: rotate(30deg) scale(0.62);
  }
  to {
    opacity: 1;
    transform: rotate(0deg) scale(1);
  }
}

@keyframes fortune-day-countdown-enter {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes fortune-rail-fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes fortune-claimed-pop {
  from {
    opacity: 0;
    transform: translate(-50%, -50%) rotate(-12deg) scale(0.45);
  }
  68% {
    opacity: 1;
    transform: translate(-50%, -50%) rotate(2deg) scale(1.12);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) rotate(0deg) scale(1);
  }
}

@keyframes fortune-card-ready {
  0%, 100% {
    filter: brightness(1);
  }
  50% {
    filter: brightness(1.1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .fortune-modal--intro-done .fortune-reward-card--claimable::before {
    animation: none;
  }
}

@media (min-width: 1001px) {
  .fortune-modal__description {
    top: auto;
    bottom: 7.4%;
    font-size: clamp(16px, calc(var(--fortune-modal-width) * 0.024), 22px);
  }
}

@media (max-width: 1000px) {
  .fortune-modal {
    --fortune-grid-left: 13.8%;
    --fortune-grid-width: 69.2%;
    --fortune-content-bottom: 13%;
    --fortune-countdown-bottom: -3.2%;
    --fortune-tier-rows-gap: 10px;
  }

  .fortune-backdrop {
    align-items: center;
    padding: max(4px, env(safe-area-inset-top)) 12px max(4px, env(safe-area-inset-bottom));
  }

  .fortune-modal-motion {
    --fortune-modal-width: min(108vw, calc((100dvh - max(8px, env(safe-area-inset-top)) - max(8px, env(safe-area-inset-bottom))) * 0.98));
    width: var(--fortune-modal-width);
    min-width: var(--fortune-modal-width);
    max-width: none;
    flex: 0 0 var(--fortune-modal-width);
    overflow: visible;
  }

  .fortune-modal {
    width: var(--fortune-modal-width);
    min-width: var(--fortune-modal-width);
    max-width: none;
    flex: 0 0 var(--fortune-modal-width);
  }

  .fortune-modal__close {
    top: calc(6.15% - 8px);
    right: calc(9.85% - 8px);
    width: max(calc(10.5% + 16px), 58px);
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }

  .fortune-modal__close-icon {
    width: 28px;
    height: 28px;
  }

  .fortune-modal__countdown {
    height: 6%;
    gap: calc(var(--fortune-modal-width) * 0.009);
    padding-inline: calc(var(--fortune-modal-width) * 0.02);
    font-size: calc(var(--fortune-modal-width) * 0.035);
    border-width: 2px;
  }

  .fortune-modal__clock {
    width: calc(var(--fortune-modal-width) * 0.043);
  }

  .fortune-modal__description {
    top: 89.1%;
  }

  .fortune-modal__tier-buttons {
    grid-template-columns: var(--fortune-reward-grid);
    column-gap: 0;
  }

  .fortune-tier-button__label {
    font-size: calc(var(--fortune-modal-width) * 0.031);
  }

  .fortune-day-row {
    min-height: calc(var(--fortune-modal-width) * 0.111);
    grid-template-columns: var(--fortune-reward-grid);
    column-gap: 0;
  }

  .fortune-day-row__countdown {
    margin-top: calc(var(--fortune-modal-width) * 0.007);
    font-size: clamp(13px, calc(var(--fortune-modal-width) * 0.028), 16px);
  }

  .fortune-reward-line {
    font-size: calc(var(--fortune-modal-width) * 0.025);
  }

  .fortune-reward-line__icon {
    width: calc(var(--fortune-modal-width) * 0.033);
    min-width: 0;
  }

}
}
</style>

<style scoped src="./FortuneDayByDayModalV2.css"></style>
