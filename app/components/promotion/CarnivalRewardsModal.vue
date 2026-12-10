<script setup lang="ts">
import CarnivalChestSpine from './CarnivalChestSpine.vue'
import { isVisibleRewardType } from '~/constants/reward-types'
import type { CarnivalProgressNode, CarnivalSpinResult } from '~/api/useActivityInfo'
import type { CarnivalRewardsModal } from '~/mock/promotion-modals'
import { REWARD_TYPE } from '~/constants/reward-types'
import {
  CARNIVAL_V3_BUTTON_SPINE_ASSET,
  CARNIVAL_V3_CHEST_SPINE_ASSET,
  CARNIVAL_V3_SWITCH_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  onViewportZoomProtectionChange,
  preloadSpineAsset,
  shouldReduceSpineForViewportZoom,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'
import type { SpineAssetSource } from '~/utils/spineWebcomponents'

type SpinMode = 'normal' | 'premium'
type WheelRewardLine = {
  amount: string
  chest?: boolean
  icon: string
}
type WheelLabel = {
  mystery?: boolean
  price?: string
  rewards: WheelRewardLine[]
}
type CarnivalSpineElement = HTMLElement & {
  state?: {
    setAnimation: (trackIndex: number, animationName: string, loop: boolean) => unknown
    addAnimation: (trackIndex: number, animationName: string, loop: boolean, delay: number) => unknown
  }
}
type CarnivalTourTarget = 'milestones' | 'progress' | 'spin' | 'switch' | 'wheel'
type CarnivalTourRect = { height: number, left: number, top: number, width: number }
type CarnivalTourStep = {
  description: string
  eyebrow: string
  padding: number
  target: CarnivalTourTarget
  title: string
}

const props = defineProps<{
  busy?: boolean
  buyingNodeId?: number | null
  claimingNodeId?: number | null
  modal: CarnivalRewardsModal
  open: boolean
  spinning?: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  buy: [node: CarnivalProgressNode]
  claim: [node: CarnivalProgressNode]
  close: []
  countdownComplete: [modal: CarnivalRewardsModal]
  spin: [mode: SpinMode]
}>()

const { setPageScrollLocked } = usePageScrollLock()

const { runDebounced } = useClickDebounce()
const spinMode = ref<SpinMode>('normal')
const countdownSeconds = ref(0)
const wheelAnimating = ref(false)
const activeWheelCell = ref<number | null>(null)
const wheelTurn = ref(0)
const wheelStepDuration = ref(70)
const pointerPulled = ref(false)
const modeSwitchAnimating = ref(false)
const latestResult = ref<CarnivalSpinResult | null>(null)
const chestOpenReady = ref(false)
const activityTourStepIndex = ref(-1)
const activityTourTargetRects = ref<CarnivalTourRect[]>([])
const carnivalModalRef = ref<HTMLElement | null>(null)
// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: carnivalModalRef,
  onClose: () => { if (!props.busy) emit('close') },
  // 该弹层自身还要处理活动引导的 Esc/方向键，所以只接管焦点陷阱与返回键。
  closeOnEscape: false,
})

const carnivalResultRef = ref<HTMLElement | null>(null)
const wheelZoneRef = ref<HTMLElement | null>(null)
const wheelPointerRef = ref<HTMLImageElement | null>(null)
const resultCellIndex = ref<number | null>(null)
const chestStartOffset = ref({ x: 0, y: 0 })
const wheelButtonSpineStageRef = ref<HTMLElement | null>(null)
const wheelLightSpineStageRef = ref<HTMLElement | null>(null)
const wheelSpineReady = ref(false)
let countdownDeadline = 0
let countdownTimer: number | null = null
let countdownCompleted = false
let chestOpenTimer: number | null = null
let resolveChestOpening: (() => void) | null = null
let wheelButtonSpineElement: CarnivalSpineElement | null = null
let wheelButtonSpineOverlay: HTMLElement | null = null
let wheelLightSpineElement: CarnivalSpineElement | null = null
let pointerTickAnimation: Animation | null = null
let wheelLightSpineOverlay: HTMLElement | null = null
let wheelSpineMountId = 0
let modeTransitionId = 0
let stopViewportProtection: (() => void) | null = null

const activityTourSteps: CarnivalTourStep[] = [
  {
    eyebrow: 'BUILD PROGRESS',
    title: 'Win SC to move forward',
    description: 'Only winnings from bets placed with SC count toward progress. Completing a segment earns a Standard Spin.',
    target: 'progress',
    padding: 11,
  },
  {
    eyebrow: 'MILESTONES & PAID REWARDS',
    title: 'Each gift box unlocks a card',
    description: 'Reach a gift-box milestone to unlock its matching purchase card below. Buy the unlocked card, then claim it to receive the rewards and VIP Spin.',
    target: 'milestones',
    padding: 6,
  },
  {
    eyebrow: 'CHOOSE A WHEEL',
    title: 'Switch between Standard and VIP',
    description: 'Use the wheel switch to change spin type. You can spin only when you have an available chance for the selected wheel.',
    target: 'switch',
    padding: 5,
  },
  {
    eyebrow: 'START THE SPIN',
    title: 'Check your chances and spin',
    description: 'The GO button shows the available chances for the selected wheel. Tap it to use one chance and start the wheel.',
    target: 'spin',
    padding: 6,
  },
  {
    eyebrow: 'SPIN FOR REWARDS',
    title: 'The wheel reveals your reward',
    description: 'Standard and VIP wheels have different reward pools. The wheel stops on the reward confirmed for that spin.',
    target: 'wheel',
    padding: 10,
  },
]

const SPIN_ANIMATION_MS = 3000
const WHEEL_MIN_LAPS = 3
const WHEEL_STEP_MIN_MS = 24
const WHEEL_STEP_MAX_MS = 245
const POINTER_PULL_MS = 780
const POINTER_RETURN_MS = 820
const POINTER_REST_ANGLE = 24
const MODE_TRANSITION_SWAP_MS = 550
const MODE_TRANSITION_TOTAL_MS = 1100
const PROGRESS_FRAME_HEIGHT = 243
const PROGRESS_TRACK_TOP_Y = 11
const PROGRESS_TRACK_BOTTOM_Y = 216
const PROGRESS_LONG_TICK_Y = [204, 174, 144, 114, 84, 54, 24]
const PROGRESS_TRACK_BOTTOM_PERCENT = (PROGRESS_FRAME_HEIGHT - PROGRESS_TRACK_BOTTOM_Y) / PROGRESS_FRAME_HEIGHT * 100
const PROGRESS_TRACK_HEIGHT_RATIO = (PROGRESS_TRACK_BOTTOM_Y - PROGRESS_TRACK_TOP_Y) / PROGRESS_FRAME_HEIGHT
const progressLongTicks = PROGRESS_LONG_TICK_Y.map(frameY => ({
  frameY,
  bottomPercent: (PROGRESS_FRAME_HEIGHT - frameY) / PROGRESS_FRAME_HEIGHT * 100,
  thresholdPercent: (PROGRESS_TRACK_BOTTOM_Y - frameY) / (PROGRESS_TRACK_BOTTOM_Y - PROGRESS_TRACK_TOP_Y) * 100,
}))
const WHEEL_BUTTON_SPINE_OVERLAY_ID = 'carnival-wheel-button-spine'
const WHEEL_LIGHT_SPINE_OVERLAY_ID = 'carnival-wheel-light-spine'
const ASSET_ROOT = '/images/promos/carnival_v3'
const titleImage = `${ASSET_ROOT}/logo.webp`
const normalBoardImage = `${ASSET_ROOT}/wheel-normal.webp`
const premiumBoardImage = `${ASSET_ROOT}/wheel-vip.webp`
const wheelVisualImages = [
  normalBoardImage,
  premiumBoardImage,
  `${ASSET_ROOT}/case-normal.webp`,
  `${ASSET_ROOT}/case-vip.webp`,
]
const commonGiftBoxImage = `${ASSET_ROOT}/case-normal.webp`
const vipGiftBoxImages = [
  `${ASSET_ROOT}/case-vip.webp`,
  `${ASSET_ROOT}/case-vip.webp`,
]
const spinTicketImage = `${ASSET_ROOT}/case-normal.webp`
const vipSpinTicketImage = `${ASSET_ROOT}/case-vip.webp`
const scIcon = `${ASSET_ROOT}/coin-sc.webp`
const gcIcon = `${ASSET_ROOT}/coin-gc.webp`
const giftIcons = [
  `${ASSET_ROOT}/gift-orange.webp`,
  `${ASSET_ROOT}/gift-blue.webp`,
  `${ASSET_ROOT}/gift-purple.webp`,
  `${ASSET_ROOT}/gift-gold.webp`,
]
const nodeCardImages = [
  `${ASSET_ROOT}/offer-base.webp`,
  `${ASSET_ROOT}/offer-base.webp`,
  `${ASSET_ROOT}/offer-base.webp`,
  `${ASSET_ROOT}/offer-base.webp`,
]
const normalWheelLabels: WheelLabel[] = [
  { rewards: [{ icon: scIcon, amount: 'X1' }, { icon: gcIcon, amount: 'X6K' }] },
  { mystery: true, price: '6.99', rewards: [{ icon: commonGiftBoxImage, amount: '', chest: true }] },
  { rewards: [{ icon: scIcon, amount: 'X0.8' }, { icon: gcIcon, amount: 'X5K' }] },
  { rewards: [{ icon: scIcon, amount: 'X0.6' }, { icon: gcIcon, amount: 'X4K' }] },
  { rewards: [{ icon: scIcon, amount: 'X0.5' }, { icon: gcIcon, amount: 'X3K' }] },
  { rewards: [{ icon: scIcon, amount: 'X0.4' }, { icon: gcIcon, amount: 'X3K' }] },
  { rewards: [{ icon: scIcon, amount: 'X0.3' }, { icon: gcIcon, amount: 'X2K' }] },
  { rewards: [{ icon: scIcon, amount: 'X0.2' }, { icon: gcIcon, amount: 'X1K' }] },
]
const premiumWheelLabels: WheelLabel[] = [
  { rewards: [{ icon: scIcon, amount: 'X2.99' }, { icon: gcIcon, amount: 'X?' }] },
  { mystery: true, price: '12.99', rewards: [{ icon: vipGiftBoxImages[0]!, amount: '', chest: true }] },
  { rewards: [{ icon: scIcon, amount: 'X4.99' }, { icon: gcIcon, amount: 'X?' }] },
  { rewards: [{ icon: scIcon, amount: 'X6.99' }, { icon: gcIcon, amount: 'X?' }] },
  { rewards: [{ icon: scIcon, amount: 'X7.99' }, { icon: gcIcon, amount: 'X?' }] },
  { mystery: true, price: '19.99', rewards: [{ icon: vipGiftBoxImages[1]!, amount: '', chest: true }] },
  { rewards: [{ icon: scIcon, amount: 'X8.99' }, { icon: gcIcon, amount: 'X?' }] },
  { rewards: [{ icon: scIcon, amount: 'X9.99' }, { icon: gcIcon, amount: 'X?' }] },
]
const NORMAL_RESULT_SLOTS = [1, 0, 2, 3, 4, 5, 6, 7]
const PREMIUM_RESULT_SLOTS = [0, 1, 2, 5, 3, 4, 6, 7]
function getWheelCellStyle(index: number) {
  return { '--sector-index': index } as Record<string, number>
}

function getMysteryReward(item: WheelLabel) {
  return item.rewards[0] ?? { icon: commonGiftBoxImage, amount: '' }
}

const activity = computed(() => props.modal.activity)
const nodes = computed(() => activity.value.nodes.slice().sort((left, right) => left.processId - right.processId))
const paidNodes = computed(() => nodes.value.filter(node => node.rawCost > 0).slice(0, 4))
const availablePremiumSpinCount = computed(() => activity.value.premiumSpins.filter((spin) => {
  const sourceNode = nodes.value.find(node => node.processId === spin.processId)
  return !sourceNode || sourceNode.claimed
}).length)
const wheelLabels = computed(() => spinMode.value === 'premium' ? premiumWheelLabels : normalWheelLabels)
const spinCount = computed(() => spinMode.value === 'premium'
  ? availablePremiumSpinCount.value
  : activity.value.normalSpinRemaining)
const canSpin = computed(() => activity.value.open && spinCount.value > 0 && !props.busy && !props.spinning && !wheelAnimating.value && !modeSwitchAnimating.value)
const boardImage = computed(() => spinMode.value === 'premium' ? premiumBoardImage : normalBoardImage)
const countdownParts = computed(() => getCountdownParts(countdownSeconds.value))
const countdownLabel = computed(() => countdownParts.value.map(part => `${part.value}${part.unit}`).join(' '))
const activityTourOpen = computed(() => activityTourStepIndex.value >= 0)
const currentActivityTourStep = computed<CarnivalTourStep>(() => activityTourSteps[activityTourStepIndex.value] ?? activityTourSteps[0]!)
const activityTourTargetRect = computed<CarnivalTourRect>(() => {
  const rects = activityTourTargetRects.value
  if (!rects.length) return { height: 0, left: 0, top: 0, width: 0 }
  const left = Math.min(...rects.map(rect => rect.left))
  const top = Math.min(...rects.map(rect => rect.top))
  const right = Math.max(...rects.map(rect => rect.left + rect.width))
  const bottom = Math.max(...rects.map(rect => rect.top + rect.height))
  return { height: bottom - top, left, top, width: right - left }
})
const activityTourPanelPlacement = computed(() => {
  if (!import.meta.client) return 'bottom'
  const rect = activityTourTargetRect.value
  if (currentActivityTourStep.value.target === 'milestones' && window.innerWidth < 900) return 'middle'
  const centerY = rect.top + rect.height / 2
  const canFitBeside = centerY >= 145 && centerY <= window.innerHeight - 145
  if (window.innerWidth >= 900 && canFitBeside) {
    const rightSpace = window.innerWidth - rect.left - rect.width
    if (rightSpace >= 430) return 'right'
    if (rect.left >= 430) return 'left'
  }
  const topSpace = rect.top
  const bottomSpace = window.innerHeight - rect.top - rect.height
  return bottomSpace >= topSpace ? 'bottom' : 'top'
})
const activityTourTargetStyles = computed(() => activityTourTargetRects.value.map(rect => ({
  height: `${rect.height}px`,
  left: `${rect.left}px`,
  top: `${rect.top}px`,
  width: `${rect.width}px`,
})))
const activityTourConnectorStyle = computed(() => {
  const [from, to] = activityTourTargetRects.value
  if (!from || !to) return undefined
  const startX = from.left + from.width / 2
  const startY = from.top + from.height + 7
  const endX = to.left + to.width / 2
  const endY = to.top - 7
  const deltaX = endX - startX
  const deltaY = endY - startY
  return {
    left: `${startX}px`,
    top: `${startY}px`,
    width: `${Math.hypot(deltaX, deltaY)}px`,
    transform: `rotate(${Math.atan2(deltaY, deltaX)}rad)`,
  }
})
const activityTourArrowStyle = computed(() => {
  const rect = activityTourTargetRect.value
  const placement = activityTourPanelPlacement.value
  return {
    left: placement === 'right'
      ? `${rect.left + rect.width + 7}px`
      : placement === 'left'
        ? `${Math.max(7, rect.left - 43)}px`
        : `${rect.left + rect.width / 2}px`,
    top: placement === 'bottom'
      ? `${rect.top + rect.height + 7}px`
      : placement === 'top'
        ? `${Math.max(7, rect.top - 43)}px`
        : `${rect.top + rect.height / 2}px`,
  }
})
const activityTourPanelStyle = computed(() => {
  if (!import.meta.client) return undefined
  const rect = activityTourTargetRect.value
  const placement = activityTourPanelPlacement.value
  if (placement === 'right') {
    return {
      left: `${Math.min(window.innerWidth - 414, rect.left + rect.width + 14)}px`,
      top: `${rect.top + rect.height / 2}px`,
    }
  }
  if (placement === 'left') {
    return {
      left: `${Math.max(14, rect.left - 414)}px`,
      top: `${rect.top + rect.height / 2}px`,
    }
  }
  if (placement === 'middle') {
    const [from, to] = activityTourTargetRects.value
    const gapCenter = from && to
      ? (from.top + from.height + to.top) / 2
      : rect.top + rect.height / 2
    return { top: `${gapCenter}px` }
  }
  return undefined
})

watch(() => props.open, (open) => {
  if (!import.meta.client) return
  activityTourStepIndex.value = -1
  if (!open) {
    pointerTickAnimation?.cancel()
    pointerTickAnimation = null
    pointerPulled.value = false
    cancelModeTransition()
    stopCountdown()
    clearLatestResultTimer()
    destroyWheelSpines()
    return
  }

  clearLatestResultTimer()
  latestResult.value = null
  resultCellIndex.value = null
  spinMode.value = activity.value.normalSpinRemaining > 0
    ? 'normal'
    : availablePremiumSpinCount.value > 0 ? 'premium' : 'normal'
  setPageScrollLocked(true)
  startCountdown()
  preloadWheelModeAssets()
  void mountWheelSpines()
}, { immediate: true })

watch([activityTourStepIndex, spinMode], async ([stepIndex]) => {
  if (stepIndex < 0) return
  await nextTick()
  updateActivityTourTarget()
}, { flush: 'post' })

watch(spinMode, () => {
  pointerTickAnimation?.cancel()
  pointerTickAnimation = null
  activeWheelCell.value = null
  wheelTurn.value = 0
  wheelStepDuration.value = 70
  pointerPulled.value = false
  if (props.open && !modeSwitchAnimating.value) void mountWheelSpines()
})

watch(() => [activity.value.endAt, activity.value.remainingSeconds], () => {
  if (props.open) startCountdown()
})

function formatNumber(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

function showLatestSpinResult(result: CarnivalSpinResult) {
  clearLatestResultTimer()
  latestResult.value = result
  chestOpenTimer = window.setTimeout(() => {
    chestOpenReady.value = true
    chestOpenTimer = null
  }, 650)
  return new Promise<void>((resolve) => {
    resolveChestOpening = resolve
  })
}

function handleChestGlow() {
  if (!resolveChestOpening) return
  resolveChestOpening()
  resolveChestOpening = null
}

function handleChestOpened() {
  handleChestGlow()
}

function finishRewardReveal() {
  latestResult.value = null
  chestOpenReady.value = false
}

function captureChestStart(segmentIndex: number) {
  const sourceCell = wheelZoneRef.value?.querySelector<HTMLElement>(`[data-wheel-index="${segmentIndex}"]`)
  const disc = wheelZoneRef.value?.querySelector<HTMLElement>('.carnival-board__disc')
  if (!sourceCell || !disc) return

  const cellRect = sourceCell.getBoundingClientRect()
  const discRect = disc.getBoundingClientRect()
  chestStartOffset.value = {
    x: cellRect.left + cellRect.width / 2 - (discRect.left + discRect.width / 2),
    y: cellRect.top + cellRect.height / 2 - (discRect.top + discRect.height / 2),
  }
}

function destroyWheelSpines() {
  wheelSpineMountId += 1
  wheelSpineReady.value = false
  disposeSpineElement(wheelButtonSpineElement)
  disposeSpineElement(wheelLightSpineElement)
  wheelButtonSpineElement = null
  wheelLightSpineElement = null
  disposeSpineOverlay(WHEEL_BUTTON_SPINE_OVERLAY_ID, wheelButtonSpineOverlay)
  disposeSpineOverlay(WHEEL_LIGHT_SPINE_OVERLAY_ID, wheelLightSpineOverlay)
  wheelButtonSpineOverlay = null
  wheelLightSpineOverlay = null
  wheelButtonSpineStageRef.value?.replaceChildren()
  wheelLightSpineStageRef.value?.replaceChildren()
}

function createWheelSpineElement(asset: SpineAssetSource, overlayId: string, animation?: string, xAxis = 0, padding = 0) {
  const element = document.createElement('spine-skeleton') as CarnivalSpineElement
  element.setAttribute('overlay-id', overlayId)
  element.setAttribute('atlas', asset.atlasUrl)
  element.setAttribute('skeleton', asset.skeletonUrl)
  element.setAttribute('animation-bounds', asset.animationBounds || asset.animation || 'Zhuan')
  element.setAttribute('fit', 'contain')
  element.setAttribute('pad-left', String(padding))
  element.setAttribute('pad-right', String(padding))
  element.setAttribute('pad-top', String(padding))
  element.setAttribute('pad-bottom', String(padding))
  element.setAttribute('x-axis', String(xAxis))
  element.setAttribute('clip', 'false')
  if (animation) element.setAttribute('animation', animation)
  element.style.width = '100%'
  element.style.height = '100%'
  return element
}

function preloadWheelModeAssets() {
  if (!import.meta.client) return

  wheelVisualImages.forEach((src) => {
    const image = new Image()
    image.decoding = 'async'
    image.src = src
    void image.decode?.().catch(() => {})
  })

  void Promise.all([
    CARNIVAL_V3_BUTTON_SPINE_ASSET,
    CARNIVAL_V3_CHEST_SPINE_ASSET,
    CARNIVAL_V3_SWITCH_SPINE_ASSET,
  ].map(asset => preloadSpineAsset(asset))).catch(() => {})
}

async function mountWheelSpines() {
  destroyWheelSpines()
  if (!props.open || shouldReduceSpineForViewportZoom()) return
  const mountId = wheelSpineMountId
  const mode = spinMode.value
  const buttonAsset = CARNIVAL_V3_BUTTON_SPINE_ASSET
  const lightAsset = CARNIVAL_V3_SWITCH_SPINE_ASSET

  try {
    await Promise.all([loadSpineRuntime(), preloadSpineAsset(buttonAsset), preloadSpineAsset(lightAsset)])
    await nextTick()
    const buttonStage = wheelButtonSpineStageRef.value
    const lightStage = wheelLightSpineStageRef.value
    if (mountId !== wheelSpineMountId || !props.open || !buttonStage || !lightStage) return

    wheelButtonSpineOverlay = ensureBodySpineOverlay(WHEEL_BUTTON_SPINE_OVERLAY_ID, {
      className: 'carnival-board__button-spine-overlay',
      parent: buttonStage,
    })
    wheelLightSpineOverlay = ensureBodySpineOverlay(WHEEL_LIGHT_SPINE_OVERLAY_ID, {
      className: 'carnival-board__light-spine-overlay',
      parent: lightStage,
    })

    const buttonElement = createWheelSpineElement(buttonAsset, WHEEL_BUTTON_SPINE_OVERLAY_ID, '1Idle')
    const lightElement = createWheelSpineElement(lightAsset, WHEEL_LIGHT_SPINE_OVERLAY_ID, mode === 'premium' ? '3VIP_Idle' : '1Normal_Idle')
    wheelButtonSpineElement = buttonElement
    wheelLightSpineElement = lightElement
    buttonStage.appendChild(buttonElement)
    lightStage.appendChild(lightElement)

    await Promise.all([waitForSpineElementReady(buttonElement), waitForSpineElementReady(lightElement)])
    if (mountId !== wheelSpineMountId || !props.open) return
    buttonElement.state?.setAnimation(0, '1Idle', true)
    lightElement.state?.setAnimation(0, mode === 'premium' ? '3VIP_Idle' : '1Normal_Idle', true)
    wheelSpineReady.value = true
  } catch (error) {
    if (import.meta.dev) console.warn('[Carnival] Wheel Spine failed to mount:', error)
    if (mountId === wheelSpineMountId) destroyWheelSpines()
  }
}

function playWheelSpines() {
  wheelButtonSpineElement?.state?.setAnimation(0, '2AnXia', false)
}

function settleWheelSpines() {
  wheelButtonSpineElement?.state?.setAnimation(0, '1Idle', true)
}

function getWheelStepDelays(stepCount: number) {
  const rawDelays = Array.from({ length: stepCount }, (_, index) => {
    const distanceFromMiddle = Math.abs((index + 0.5) / stepCount * 2 - 1)
    return WHEEL_STEP_MIN_MS + (WHEEL_STEP_MAX_MS - WHEEL_STEP_MIN_MS) * distanceFromMiddle ** 2.3
  })
  const rawDuration = rawDelays.reduce((total, delay) => total + delay, 0)
  const durationScale = rawDuration > 0 ? SPIN_ANIMATION_MS / rawDuration : 1
  return rawDelays.map(delay => Math.max(1, Math.round(delay * durationScale)))
}

function getPointerTickFrames(stepDelays: number[]): Keyframe[] {
  const totalDuration = stepDelays.reduce((total, delay) => total + delay, 0)
  const frames: Keyframe[] = [{ transform: 'rotate(0deg)', offset: 0 }]
  let elapsed = 0

  for (const delay of stepDelays) {
    const amplitude = Math.min(5.5, 1.5 + delay / 65)
    frames.push(
      { transform: 'rotate(0deg)', offset: (elapsed + delay * 0.4) / totalDuration, easing: 'ease-in-out' },
      { transform: `rotate(${amplitude}deg)`, offset: (elapsed + delay * 0.72) / totalDuration, easing: 'ease-in-out' },
      { transform: 'rotate(0deg)', offset: (elapsed + delay) / totalDuration },
    )
    elapsed += delay
  }

  return frames
}

function getPointerReturnFrames(): Keyframe[] {
  return [
    { transform: 'rotate(0deg)', offset: 0, easing: 'cubic-bezier(0.22, 0.82, 0.28, 1)' },
    { transform: 'rotate(6deg)', offset: 0.18, easing: 'cubic-bezier(0.28, 0.04, 0.42, 1)' },
    { transform: 'rotate(28deg)', offset: 0.58, easing: 'cubic-bezier(0.2, 0.72, 0.3, 1)' },
    { transform: 'rotate(22.5deg)', offset: 0.8, easing: 'cubic-bezier(0.28, 0.06, 0.42, 1)' },
    { transform: `rotate(${POINTER_REST_ANGLE}deg)`, offset: 1 },
  ]
}

async function chaseWheelTo(targetIndex: number, cellCount: number) {
  if (cellCount <= 0) return false

  const startTurn = wheelTurn.value
  const currentSector = ((startTurn % cellCount) + cellCount) % cellCount
  const landingOffset = ((1 - targetIndex - currentSector) % cellCount + cellCount) % cellCount
  const totalSteps = WHEEL_MIN_LAPS * cellCount + landingOffset
  const stepDelays = getWheelStepDelays(totalSteps)
  activeWheelCell.value = (1 - currentSector + cellCount) % cellCount
  pointerPulled.value = true
  await new Promise<void>(resolve => window.setTimeout(resolve, POINTER_PULL_MS))
  if (!props.open) return false

  const totalDuration = stepDelays.reduce((total, delay) => total + delay, 0)
  pointerTickAnimation = wheelPointerRef.value?.animate(getPointerTickFrames(stepDelays), {
    duration: totalDuration,
    fill: 'both',
  }) ?? null
  const startedAt = performance.now()
  let elapsed = 0

  for (let step = 1; step <= totalSteps; step += 1) {
    const stepDuration = stepDelays[step - 1]!
    wheelStepDuration.value = stepDuration
    wheelTurn.value += 1
    activeWheelCell.value = ((1 - wheelTurn.value) % cellCount + cellCount) % cellCount
    elapsed += stepDuration
    await new Promise<void>(resolve => window.setTimeout(resolve, Math.max(0, startedAt + elapsed - performance.now())))
    if (!props.open) return false
  }

  return activeWheelCell.value === targetIndex
}

function getCountdownParts(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds || 0))
  const days = Math.floor(safe / 86400)
  const hours = Math.floor((safe % 86400) / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  return [
    { unit: 'D', value: pad(days) },
    { unit: 'H', value: pad(hours) },
    { unit: 'M', value: pad(minutes) },
    { unit: 'S', value: pad(secs) },
  ]
}

function getInitialCountdownSeconds() {
  if (activity.value.endAt > 0) {
    return Math.max(0, Math.ceil(activity.value.endAt - Date.now() / 1000))
  }
  return Math.max(0, Math.floor(activity.value.remainingSeconds))
}

function stopCountdown() {
  if (countdownTimer === null) return
  window.clearInterval(countdownTimer)
  countdownTimer = null
}

function clearLatestResultTimer() {
  if (chestOpenTimer !== null) window.clearTimeout(chestOpenTimer)
  chestOpenTimer = null
  resolveChestOpening?.()
  resolveChestOpening = null
  chestOpenReady.value = false
}

function updateCountdown() {
  countdownSeconds.value = Math.max(0, Math.ceil((countdownDeadline - Date.now()) / 1000))
  if (countdownSeconds.value > 0) return
  stopCountdown()
  if (countdownCompleted) return
  countdownCompleted = true
  emit('countdownComplete', props.modal)
}

function startCountdown() {
  if (!import.meta.client) return
  stopCountdown()
  const initialSeconds = getInitialCountdownSeconds()
  countdownSeconds.value = initialSeconds
  countdownDeadline = Date.now() + initialSeconds * 1000
  countdownCompleted = false
  if (initialSeconds <= 0) return
  countdownTimer = window.setInterval(updateCountdown, 1000)
}

const progressSegmentPercents = computed(() => {
  const currentProgress = Math.max(0, activity.value.rawProgress)
  let previousTotals = 0

  return nodes.value.map((node) => {
    const currentTotal = Math.max(0, node.rawProcess)
    const segmentProgress = currentProgress - previousTotals
    previousTotals += currentTotal

    if (currentTotal <= 0) return segmentProgress > 0 ? 100 : 0

    return Math.min(100, Math.max(0, segmentProgress / currentTotal * 100))
  })
})

const continuousProgressPercent = computed(() => {
  if (activity.value.rawProgressTarget > 0) {
    return Math.min(100, Math.max(0, activity.value.rawProgress / activity.value.rawProgressTarget * 100))
  }
  const segmentPercents = progressSegmentPercents.value
  if (!segmentPercents.length) return 0
  return segmentPercents.reduce((total, percent) => total + percent, 0) / segmentPercents.length
})
const progressFillHeightPercent = computed(() => continuousProgressPercent.value * PROGRESS_TRACK_HEIGHT_RATIO)
const progressHeadBottomPercent = computed(() => PROGRESS_TRACK_BOTTOM_PERCENT + progressFillHeightPercent.value)

function getGiftIcon(index: number) {
  return giftIcons[Math.max(0, Math.min(index, giftIcons.length - 1))]
}

function getNodeCardImage(index: number) {
  return nodeCardImages[Math.min(index, nodeCardImages.length - 1)]
}

function getRewardIcon(type: number | string | undefined) {
  const numericType = Number(type)
  if (numericType === REWARD_TYPE.SC) return '/icons/icon-sc.webp'
  if (numericType === REWARD_TYPE.GC) return '/icons/icon-gc.webp'
  return ''
}

function getRewardSuffix(type: number | string | undefined) {
  const numericType = Number(type)
  if (numericType === REWARD_TYPE.SC) return 'SC'
  if (numericType === REWARD_TYPE.GC) return 'GC'
  return ''
}

function getOrderedFixedRewards(node: CarnivalProgressNode) {
  const priority = (type: number | string | undefined) => {
    const numericType = Number(type)
    if (numericType === REWARD_TYPE.GC) return 0
    if (numericType === REWARD_TYPE.SC) return 1
    return 2
  }

  return node.fixedRewards
    .filter(reward => isVisibleRewardType(reward.type))
    .sort((left, right) => priority(left.type) - priority(right.type))
}

function isNodePurchaseUnlocked(node: CarnivalProgressNode) {
  return node.rawProcess <= 0 || activity.value.rawProgress >= node.rawProcess
}

function isNodePurchaseLocked(node: CarnivalProgressNode) {
  return !node.paid && !node.claimable && (node.locked || !isNodePurchaseUnlocked(node))
}

function isNodeActionable(node: CarnivalProgressNode) {
  if (props.busy || node.claimed) return false
  if (node.claimable) return true
  return !isNodePurchaseLocked(node) && node.rawCost > 0 && !node.paid
}

function isNodePending(node: CarnivalProgressNode) {
  return props.claimingNodeId === node.processId || props.buyingNodeId === node.processId
}

function getActivityTourTargetGroups(target: CarnivalTourTarget) {
  const root = carnivalModalRef.value
  if (!root) return []

  const selectors: Record<CarnivalTourTarget, string[]> = {
    milestones: ['.carnival-progress__milestone', '.carnival-nodes'],
    progress: ['.carnival-progress'],
    spin: ['.carnival-board__go'],
    switch: ['.carnival-mode-switch'],
    wheel: ['.carnival-board'],
  }

  return selectors[target].map(selector => Array.from(root.querySelectorAll<HTMLElement>(selector)))
}

function updateActivityTourTarget() {
  if (!import.meta.client || !activityTourOpen.value) return
  const step = currentActivityTourStep.value
  const targetRects = getActivityTourTargetGroups(step.target).map((elements) => {
    const rects = elements
      .map(element => element.getBoundingClientRect())
      .filter(rect => rect.width > 0 && rect.height > 0)
    if (!rects.length) return null

    const padding = step.padding
    const left = Math.max(4, Math.min(...rects.map(rect => rect.left)) - padding)
    const top = Math.max(4, Math.min(...rects.map(rect => rect.top)) - padding)
    const right = Math.min(window.innerWidth - 4, Math.max(...rects.map(rect => rect.right)) + padding)
    const bottom = Math.min(window.innerHeight - 4, Math.max(...rects.map(rect => rect.bottom)) + padding)
    return { height: Math.max(1, bottom - top), left, top, width: Math.max(1, right - left) }
  }).filter((rect): rect is CarnivalTourRect => Boolean(rect))

  if (targetRects.length) activityTourTargetRects.value = targetRects
}

function openActivityTour(stepIndex = 0) {
  if (!activityTourOpen.value) activityTourTargetRects.value = []
  activityTourStepIndex.value = Math.max(0, Math.min(stepIndex, activityTourSteps.length - 1))
  void nextTick(updateActivityTourTarget)
}

function closeActivityTour() {
  activityTourStepIndex.value = -1
}

function showPreviousActivityTourStep() {
  if (activityTourStepIndex.value <= 0) return
  activityTourStepIndex.value -= 1
  void nextTick(updateActivityTourTarget)
}

function showNextActivityTourStep() {
  if (activityTourStepIndex.value >= activityTourSteps.length - 1) {
    closeActivityTour()
    return
  }
  activityTourStepIndex.value += 1
  void nextTick(updateActivityTourTarget)
}

function handleNodeAction(node: CarnivalProgressNode) {
  if (!isNodeActionable(node)) return
  runDebounced(`carnival-node-${node.processId}`, () => {
    if (node.claimable) emit('claim', node)
    else emit('buy', node)
  })
}

function handleNodeCardAction(node: CarnivalProgressNode) {
  if (isNodeActionable(node)) {
    handleNodeAction(node)
    return
  }
  if (isNodePurchaseLocked(node)) openActivityTour(1)
}

function cancelModeTransition() {
  modeTransitionId += 1
  modeSwitchAnimating.value = false
}

async function toggleSpinMode() {
  if (props.busy || wheelAnimating.value || modeSwitchAnimating.value) return
  clearLatestResultTimer()
  const sourceMode = spinMode.value
  const targetMode = sourceMode === 'normal' ? 'premium' : 'normal'
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    spinMode.value = targetMode
    activeWheelCell.value = null
    latestResult.value = null
    return
  }
  const transitionId = ++modeTransitionId
  modeSwitchAnimating.value = true
  activeWheelCell.value = null
  latestResult.value = null
  const switchState = wheelLightSpineElement?.state
  switchState?.setAnimation(0, sourceMode === 'normal' ? '2Normal-VIP' : '4VIP_Normal', false)
  switchState?.addAnimation(0, targetMode === 'premium' ? '3VIP_Idle' : '1Normal_Idle', true, 0)

  await new Promise<void>(resolve => window.setTimeout(resolve, MODE_TRANSITION_SWAP_MS))
  if (transitionId !== modeTransitionId || !props.open) return
  spinMode.value = targetMode

  await new Promise<void>(resolve => window.setTimeout(resolve, MODE_TRANSITION_TOTAL_MS - MODE_TRANSITION_SWAP_MS))
  if (transitionId !== modeTransitionId || !props.open) return
  if (!wheelSpineReady.value) await mountWheelSpines()
  if (transitionId !== modeTransitionId || !props.open) return
  modeSwitchAnimating.value = false
}

function handleSpin() {
  if (!canSpin.value) return
  const mode = spinMode.value
  runDebounced(`carnival-spin-${mode}`, () => {
    wheelButtonSpineElement?.state?.setAnimation(0, '2AnXia', false)
    emit('spin', mode)
  })
}

async function playSpinResult(result: CarnivalSpinResult) {
  clearLatestResultTimer()
  const mode = spinMode.value
  const segmentCount = mode === 'premium' ? premiumWheelLabels.length : normalWheelLabels.length
  const rawIndex = mode === 'premium' ? result.segmentIndex : result.segmentIndex - 1
  const normalizedIndex = ((rawIndex % segmentCount) + segmentCount) % segmentCount
  const resultSlots = mode === 'premium' ? PREMIUM_RESULT_SLOTS : NORMAL_RESULT_SLOTS
  const segmentIndex = resultSlots[normalizedIndex] ?? normalizedIndex
  const landedWheelLabels = mode === 'premium' ? premiumWheelLabels : normalWheelLabels
  const landedOnChest = landedWheelLabels[segmentIndex]?.mystery === true
  const displayResult = result.mystery === landedOnChest
    ? result
    : { ...result, mystery: landedOnChest }
  latestResult.value = null
  wheelAnimating.value = true
  playWheelSpines()
  try {
    await chaseWheelTo(segmentIndex, landedWheelLabels.length)
  } finally {
    pointerTickAnimation?.cancel()
    pointerTickAnimation = null
    pointerPulled.value = false
    if (props.open && wheelPointerRef.value) {
      const release = wheelPointerRef.value.animate(getPointerReturnFrames(), {
        duration: POINTER_RETURN_MS,
        easing: 'linear',
        fill: 'forwards',
      })
      pointerTickAnimation = release
      release.onfinish = () => {
        if (pointerTickAnimation === release) pointerTickAnimation = null
      }
    }
    settleWheelSpines()
    wheelAnimating.value = false
  }
  if (!props.open) return
  await new Promise<void>(resolve => window.setTimeout(resolve, 320))
  if (!props.open) return
  resultCellIndex.value = segmentIndex
  if (displayResult.mystery) {
    captureChestStart(segmentIndex)
    await showLatestSpinResult(displayResult)
  }
}

function handleAfterLeave() {
  if (props.open) return
  stopCountdown()
  clearLatestResultTimer()
  latestResult.value = null
  setPageScrollLocked(false)
  emit('afterLeave')
}

function getRewardOrigin() {
  return carnivalResultRef.value
    ?? (resultCellIndex.value === null
      ? wheelZoneRef.value
      : wheelZoneRef.value?.querySelector<HTMLElement>(`[data-wheel-index="${resultCellIndex.value}"]`))
}

defineExpose({ finishRewardReveal, getRewardOrigin, playSpinResult })

function handleKeydown(event: KeyboardEvent) {
  if (!props.open) return
  if (activityTourOpen.value) {
    if (event.key === 'Escape') closeActivityTour()
    else if (event.key === 'ArrowLeft') showPreviousActivityTourStep()
    else if (event.key === 'ArrowRight') showNextActivityTourStep()
    return
  }
  if (event.key === 'Escape' && !props.busy) emit('close')
}

function handleTourViewportChange() {
  if (activityTourOpen.value) window.requestAnimationFrame(updateActivityTourTarget)
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', handleTourViewportChange, { passive: true })
  window.addEventListener('orientationchange', handleTourViewportChange, { passive: true })
  window.visualViewport?.addEventListener('resize', handleTourViewportChange, { passive: true })
  stopViewportProtection = onViewportZoomProtectionChange(() => {
    destroyWheelSpines()
    handleTourViewportChange()
    if (props.open && !shouldReduceSpineForViewportZoom()) {
      void mountWheelSpines()
    }
  })
})

onBeforeUnmount(() => {
  pointerTickAnimation?.cancel()
  pointerTickAnimation = null
  stopCountdown()
  clearLatestResultTimer()
  destroyWheelSpines()
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('resize', handleTourViewportChange)
  window.removeEventListener('orientationchange', handleTourViewportChange)
  window.visualViewport?.removeEventListener('resize', handleTourViewportChange)
  stopViewportProtection?.()
  stopViewportProtection = null
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="carnival-modal" appear @after-leave="handleAfterLeave">
      <div v-if="open" class="carnival-modal__backdrop promo-copy-locked">
        <section ref="carnivalModalRef" class="carnival-modal" role="dialog" aria-modal="true" aria-label="Carnival of Rewards">
          <button
            type="button"
            class="carnival-modal__close activity-modal-close"
            :aria-label="modal.closeLabel || 'Close Carnival of Rewards'"
            :disabled="busy || wheelAnimating"
            @click="emit('close')"
          >
            <img src="/images/daily-checkin/close.webp" alt="" aria-hidden="true">
          </button>

          <div class="carnival-stage">
            <img :src="titleImage" alt="Carnival of Rewards" class="carnival-stage__title" draggable="false">

            <div class="carnival-progress">
              <img class="carnival-progress__frame" :src="`${ASSET_ROOT}/progress-frame.webp`" alt="" draggable="false">
              <span class="carnival-progress__fill" :style="{ bottom: `${PROGRESS_TRACK_BOTTOM_PERCENT}%`, height: `${progressFillHeightPercent}%` }" aria-hidden="true"></span>
              <img
                v-for="tick in progressLongTicks"
                v-show="continuousProgressPercent >= tick.thresholdPercent"
                :key="`progress-tick-${tick.frameY}`"
                class="carnival-progress__tick"
                :src="`${ASSET_ROOT}/progress-light.webp`"
                :style="{ bottom: `${tick.bottomPercent}%` }"
                alt=""
                draggable="false"
              >
              <span
                v-for="(node, index) in paidNodes"
                :key="node.processId"
                class="carnival-progress__milestone"
                :style="{ bottom: `${progressLongTicks[index + 3]?.bottomPercent ?? 0}%` }"
                :title="`Milestone ${formatNumber(node.process)}`"
              >
                <img :src="getGiftIcon(index)" alt="" draggable="false">
              </span>
              <img class="carnival-progress__thumb" :src="`${ASSET_ROOT}/progress-thumb.webp`" alt="" :style="{ bottom: `calc(${progressHeadBottomPercent}% - 4.38cqw)` }" draggable="false">
              <span class="sr-only" role="progressbar" aria-label="Carnival pitch progress" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(continuousProgressPercent)"></span>
              <div
                class="carnival-stage__timer"
                :class="{ 'carnival-stage__timer--ended': countdownSeconds <= 0 }"
                role="timer"
                :aria-label="countdownSeconds > 0 ? `Activity time remaining: ${countdownLabel}` : 'Event ended'"
              >
                <span v-if="countdownSeconds > 0" class="carnival-stage__timer-parts" aria-hidden="true">
                  <span
                    v-for="part in countdownParts"
                    :key="part.unit"
                    class="carnival-stage__timer-part"
                  >
                    <strong>{{ part.value }}</strong><small>{{ part.unit }}</small>
                  </span>
                </span>
                <span v-else class="carnival-stage__timer-ended-label">EVENT ENDED</span>
              </div>
            </div>

            <div
              ref="wheelZoneRef"
              class="carnival-wheel-zone"
              :class="{
                'carnival-wheel-zone--normal': spinMode === 'normal',
                'carnival-wheel-zone--premium': spinMode === 'premium',
                'carnival-wheel-zone--mode-switching': modeSwitchAnimating,
              }"
            >
              <span class="carnival-wheel-zone__floor" aria-hidden="true"></span>
              <div class="carnival-rules-control">
                <button
                  type="button"
                  class="carnival-rules-trigger"
                  aria-label="Start activity guide"
                  :aria-expanded="activityTourOpen"
                  @click.stop="openActivityTour(0)"
                ><span class="carnival-rules-trigger__glyph" aria-hidden="true">?</span></button>
              </div>
              <img :src="`${ASSET_ROOT}/wheel-base.webp`" class="carnival-wheel-zone__base" alt="" draggable="false">
              <button
                type="button"
                class="carnival-mode-switch"
                :class="{ 'carnival-mode-switch--ready': wheelSpineReady }"
                :aria-label="`Switch to ${spinMode === 'normal' ? 'VIP' : 'normal'} wheel`"
                :disabled="busy || spinning || wheelAnimating || modeSwitchAnimating || !!latestResult?.mystery"
                @click="toggleSpinMode"
              >
                <span ref="wheelLightSpineStageRef" class="carnival-board__light-spine" :class="{ 'carnival-board__light-spine--ready': wheelSpineReady }" aria-hidden="true"></span>
                <span class="sr-only">{{ spinMode === 'normal' ? 'Switch to VIP' : 'Switch to Standard' }}</span>
              </button>

              <div
                class="carnival-board"
                :class="[`carnival-board--${spinMode}`, { 'carnival-board--spinning': wheelAnimating }]"
              >
                <div class="carnival-board__disc" :style="{ '--wheel-turn': wheelTurn, '--wheel-step-duration': `${wheelStepDuration}ms` }">
                  <img :src="boardImage" alt="" class="carnival-board__base" draggable="false">
                  <div class="carnival-board__grid">
                  <div
                    v-for="(item, index) in wheelLabels"
                    :key="`wheel-cell-${index}`"
                    :data-wheel-index="index"
                    class="carnival-board__cell"
                    :class="{
                      'carnival-board__cell--active': activeWheelCell === index,
                      'carnival-board__cell--mystery': item.mystery,
                    }"
                    :style="getWheelCellStyle(index)"
                  >
                    <div
                      class="carnival-board__cell-content"
                      :class="item.mystery ? 'carnival-board__cell-content--mystery' : 'carnival-board__cell-content--currencies'"
                    >
                      <template v-if="item.mystery">
                        <img
                          :src="getMysteryReward(item).icon"
                          alt=""
                          class="carnival-board__mystery-chest"
                          draggable="false"
                        >
                        <strong class="carnival-board__max">MAX</strong>
                        <span class="carnival-board__mystery-price">
                          <img :src="scIcon" alt="" draggable="false">
                          <strong>{{ item.price }}</strong>
                        </span>
                      </template>
                      <template v-else>
                        <span class="carnival-board__currency-icons">
                          <span
                            v-for="reward in item.rewards"
                            :key="`icon-${reward.icon}`"
                            class="carnival-board__reward-line"
                          >
                            <img :src="reward.icon" alt="" class="carnival-board__reward-icon" draggable="false">
                            <strong><span v-if="reward.amount.startsWith('X')" class="carnival-board__multiplier">x</span>{{ reward.amount.startsWith('X') ? reward.amount.slice(1) : reward.amount }}</strong>
                          </span>
                        </span>
                      </template>
                    </div>
                  </div>
                  </div>
                </div>
                <img :src="`${ASSET_ROOT}/wheel-center.webp`" alt="" class="carnival-board__center" draggable="false">
              </div>
              <img ref="wheelPointerRef" :src="`${ASSET_ROOT}/wheel-pointer.webp`" alt="" class="carnival-board__pointer" :class="{ 'carnival-board__pointer--pulled': pointerPulled }" draggable="false">
                  <button
                    type="button"
                    class="carnival-board__go"
                    :class="{ 'carnival-board__go--copy-animating': spinning || wheelAnimating, 'carnival-board__go--ready': wheelSpineReady }"
                    :disabled="!canSpin"
                    :aria-label="`Spin Carnival wheel, ${spinCount} available`"
                    @click="handleSpin"
                  >
                    <span
                      ref="wheelButtonSpineStageRef"
                      class="carnival-board__button-spine"
                      :class="{ 'carnival-board__button-spine--ready': wheelSpineReady }"
                      aria-hidden="true"
                    ></span>
                    <span class="carnival-board__button-copy" aria-hidden="true">
                      <span class="carnival-board__go-fallback">SPIN!</span>
                      <span class="carnival-board__ticket-row">
                        <img :src="spinMode === 'premium' ? vipSpinTicketImage : spinTicketImage" alt="" draggable="false">
                        <b>x{{ formatNumber(spinCount) }}</b>
                      </span>
                    </span>
                    <span class="carnival-board__go-count" aria-hidden="true">x{{ formatNumber(spinCount) }}</span>
                    <span v-if="spinning || wheelAnimating" class="carnival-spinner"></span>
                  </button>

            </div>

            <div class="carnival-nodes">
              <article
                v-for="(node, index) in paidNodes"
                :key="node.processId"
                class="carnival-node"
                :class="{
                  'carnival-node--actionable': isNodeActionable(node),
                  'carnival-node--claimable': node.claimable && !node.claimed,
                  'carnival-node--claimed': node.claimed,
                  'carnival-node--locked': isNodePurchaseLocked(node),
                  'carnival-node--loading': isNodePending(node),
                  'carnival-node--purchased': node.paid && !node.claimed,
                }"
                :style="{ '--carnival-node-mask': `url('${getNodeCardImage(index)}')` }"
                :role="isNodeActionable(node) || isNodePurchaseLocked(node) ? 'button' : undefined"
                :tabindex="isNodeActionable(node) || isNodePurchaseLocked(node) ? 0 : undefined"
                :aria-busy="isNodePending(node)"
                @click="handleNodeCardAction(node)"
                @keydown.enter.prevent="handleNodeCardAction(node)"
                @keydown.space.prevent="handleNodeCardAction(node)"
              >
                <img :src="getNodeCardImage(index)" alt="" class="carnival-node__background" draggable="false">
                <img :src="getGiftIcon(index)" alt="" class="carnival-node__gift" draggable="false">
                <img v-if="isNodePurchaseLocked(node)" src="/images/promos/carnival_of_rewards/lock.svg" alt="Locked" class="carnival-node__lock" draggable="false">
                <span v-if="node.claimed" class="carnival-node__claimed-check" aria-label="Claimed"></span>
                <span v-if="isNodePending(node)" class="carnival-node__spinner" aria-hidden="true"></span>
                <div class="carnival-node__rewards">
                  <span v-for="reward in getOrderedFixedRewards(node)" :key="`${node.processId}-${reward.type}`">
                    <img :src="getRewardIcon(reward.type)" alt="" draggable="false">
                    <strong>x{{ formatNumber(Number(reward.num || 0)) }}<b v-if="getRewardSuffix(reward.type) === 'SC'"> + VIP</b></strong>
                    <small class="sr-only">{{ getRewardSuffix(reward.type) }}</small>
                  </span>
                  <em v-if="!node.fixedRewards.length">PREMIUM SPIN</em>
                </div>
                <div v-if="!node.claimed" class="carnival-node__price-tag">
                  {{ node.claimable ? 'CLAIM' : node.paid ? 'PAID' : `$${formatNumber(node.cost)}` }}
                </div>
              </article>
            </div>

            <div v-if="latestResult?.mystery" class="carnival-chest-reveal" role="status" aria-live="polite">
              <span class="carnival-chest-reveal__shade" aria-hidden="true"></span>
              <span
                ref="carnivalResultRef"
                class="carnival-chest-reveal__stage"
                :style="{ '--chest-origin-x': `${chestStartOffset.x}px`, '--chest-origin-y': `${chestStartOffset.y}px` }"
              >
                <img
                  v-if="!chestOpenReady"
                  :src="spinMode === 'premium' ? vipSpinTicketImage : spinTicketImage"
                  class="carnival-chest-reveal__closed"
                  alt=""
                  draggable="false"
                >
                <CarnivalChestSpine v-else :mode="spinMode" class="carnival-chest-reveal__spine" @complete="handleChestOpened" @glow="handleChestGlow" />
              </span>
              <span class="sr-only">Mystery chest opening</span>
            </div>

          </div>
        </section>

        <Transition name="carnival-tour">
          <div
            v-if="activityTourOpen"
            class="carnival-tour"
            role="dialog"
            aria-modal="true"
            aria-labelledby="carnival-tour-title"
            aria-describedby="carnival-tour-description"
            @click="closeActivityTour"
          >
            <svg class="carnival-tour__shade" width="100%" height="100%" aria-hidden="true">
              <defs>
                <mask id="carnival-tour-spotlight-mask" maskUnits="userSpaceOnUse">
                  <rect width="100%" height="100%" fill="white"></rect>
                  <rect
                    v-for="(rect, index) in activityTourTargetRects"
                    :key="`tour-mask-${index}`"
                    :x="rect.left"
                    :y="rect.top"
                    :width="rect.width"
                    :height="rect.height"
                    rx="8"
                    fill="black"
                  ></rect>
                </mask>
              </defs>
              <rect width="100%" height="100%" fill="rgba(3, 4, 16, 0.74)" mask="url(#carnival-tour-spotlight-mask)"></rect>
            </svg>
            <span
              v-for="(targetStyle, index) in activityTourTargetStyles"
              :key="`tour-focus-${index}`"
              class="carnival-tour__focus"
              :style="targetStyle"
              aria-hidden="true"
            ></span>
            <span
              v-if="currentActivityTourStep.target === 'milestones' && activityTourConnectorStyle"
              class="carnival-tour__connector"
              :style="activityTourConnectorStyle"
              aria-hidden="true"
            ></span>
            <span
              v-if="activityTourTargetRect.width > 0 && currentActivityTourStep.target !== 'milestones'"
              class="carnival-tour__arrow"
              :class="`carnival-tour__arrow--${activityTourPanelPlacement}`"
              :style="activityTourArrowStyle"
              aria-hidden="true"
            ></span>

            <section
              class="carnival-tour__panel"
              :class="`carnival-tour__panel--${activityTourPanelPlacement}`"
              :style="activityTourPanelStyle"
              @click.stop
            >
              <button type="button" class="carnival-tour__close" aria-label="Close activity guide" @click="closeActivityTour">
                <img src="/images/daily-checkin/close.webp" alt="" aria-hidden="true">
              </button>

              <div class="carnival-tour__step-row" aria-live="polite">
                <span>STEP {{ activityTourStepIndex + 1 }} OF {{ activityTourSteps.length }}</span>
                <span class="carnival-tour__dots" aria-label="Guide steps">
                  <button
                    v-for="(_, index) in activityTourSteps"
                    :key="`tour-dot-${index}`"
                    type="button"
                    class="carnival-tour__dot"
                    :class="{ 'is-active': index === activityTourStepIndex }"
                    :aria-label="`Go to guide step ${index + 1}`"
                    :aria-current="index === activityTourStepIndex ? 'step' : undefined"
                    @click.stop="openActivityTour(index)"
                  ></button>
                </span>
              </div>
              <Transition name="carnival-tour-content" mode="out-in">
                <div :key="activityTourStepIndex" class="carnival-tour__content">
                  <span class="carnival-tour__eyebrow">{{ currentActivityTourStep.eyebrow }}</span>
                  <h2 id="carnival-tour-title" class="carnival-tour__title">{{ currentActivityTourStep.title }}</h2>
                  <p id="carnival-tour-description" class="carnival-tour__description">{{ currentActivityTourStep.description }}</p>
                </div>
              </Transition>

              <div class="carnival-tour__actions">
                <button
                  type="button"
                  class="carnival-tour__button carnival-tour__button--back"
                  :disabled="activityTourStepIndex === 0"
                  aria-label="Previous guide step"
                  @click="showPreviousActivityTourStep"
                >
                  Back
                </button>
                <button type="button" class="carnival-tour__button carnival-tour__button--next" :aria-label="activityTourStepIndex === activityTourSteps.length - 1 ? 'Finish activity guide' : 'Next guide step'" @click="showNextActivityTourStep">
                  <span>{{ activityTourStepIndex === activityTourSteps.length - 1 ? 'Done' : 'Next' }}</span>
                  <span v-if="activityTourStepIndex < activityTourSteps.length - 1" class="carnival-tour__button-arrow" aria-hidden="true">→</span>
                </button>
              </div>
            </section>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.carnival-modal__backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  overflow: clip;
  padding: 4px;
  background: rgba(0, 0, 0, 0.64);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.carnival-modal {
  position: relative;
  width: min(760px, calc(100vw - 8px), calc((100dvh - 12px) / 1.51));
  aspect-ratio: 100 / 151;
  overflow: visible;
  border: 0;
  background: transparent;
  container-type: inline-size;
}

.carnival-stage {
  position: absolute;
  z-index: 1;
  top: 0;
  left: -70%;
  width: 240%;
  aspect-ratio: 10 / 7;
  overflow: visible;
  isolation: isolate;
  container-type: inline-size;
}

.carnival-modal__close {
  position: absolute;
  top: 1.6%;
  right: -2%;
  z-index: 30;
  display: grid;
  width: clamp(34px, 6cqw, 46px);
  aspect-ratio: 1;
  place-items: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  transition: transform 180ms ease, opacity 180ms ease;
}

.carnival-modal__close:hover { transform: scale(1.07); }
.carnival-modal__close:disabled { cursor: wait; opacity: 0.55; }
.carnival-modal__close img { width: 56%; height: 56%; filter: drop-shadow(0 3px 7px rgba(0, 0, 0, 0.65)); }

.carnival-stage__title {
  position: absolute;
  z-index: 10;
  top: 1cqw;
  left: 50%;
  width: 40.3125cqw;
  height: auto;
  object-fit: contain;
  pointer-events: none;
  transform: translateX(-50%);
}

.carnival-stage__timer {
  position: absolute;
  z-index: 11;
  top: -10%;
  left: 50%;
  padding: 0.28cqw 0.82cqw;
  border: 1px solid rgba(255, 255, 255, 0.42);
  border-radius: 999px;
  background: rgba(28, 10, 72, 0.82);
  box-shadow: 0 0 14px rgba(194, 89, 255, 0.35);
  color: #fff8c9;
  font-size: 1.08cqw;
  font-weight: 900;
  line-height: 1;
  transform: translate(-50%, -86%);
}

.carnival-stage__timer--ended { color: #ffd0dc; }

.carnival-progress {
  position: absolute;
  z-index: 9;
  top: 6.8cqw;
  left: 50%;
  width: 29cqw;
  height: 4.166667cqw;
  transform: translateX(-50%);
}

.carnival-wheel-zone {
  position: absolute;
  z-index: 2;
  top: 14.2cqw;
  left: 4%;
  width: 92%;
  height: 32.5cqw;
}

.carnival-wheel-zone__floor {
  position: absolute;
  z-index: -1;
  top: 15.5cqw;
  left: 50%;
  width: 45.755208cqw;
  max-width: none;
  height: 15.416667cqw;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(207, 74, 255, 0.22), rgba(75, 18, 146, 0.12) 48%, transparent 72%);
  opacity: 0.78;
  transform: translateX(-50%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 20%);
}

.carnival-board {
  position: absolute;
  top: 0;
  left: 50%;
  width: 29.8cqw;
  aspect-ratio: 507 / 457;
  transform: translateX(-50%);
  transform-origin: 50% 50%;
  animation: none;
}

.carnival-board--premium {
  width: 30.15cqw;
  aspect-ratio: 512 / 456;
}

.carnival-board__base {
  position: absolute;
  z-index: 1;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  object-fit: fill;
  pointer-events: none;
}

.carnival-board__grid {
  position: absolute;
  z-index: 4;
  top: 11.9%;
  left: 12.9%;
  display: grid;
  width: 72.4%;
  aspect-ratio: 1;
  grid-template-columns: repeat(3, 1fr);
  grid-template-rows: repeat(3, 1fr);
  gap: 2.55%;
}

.carnival-board--premium .carnival-board__grid {
  top: 12.8%;
  left: 13.2%;
  width: 72.8%;
  gap: 2.35%;
}

.carnival-board__cell {
  position: relative;
  display: grid;
  min-width: 0;
  min-height: 0;
  place-items: center;
  isolation: isolate;
  transition: filter 120ms ease, transform 120ms ease;
}

.carnival-board--spinning .carnival-board__cell {
  transition: none;
}

.carnival-board--spinning .carnival-board__light-spine {
  filter: brightness(1.22) saturate(1.16);
}

.carnival-board__cell-bg {
  position: absolute;
  z-index: -1;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  object-fit: fill;
}

.carnival-board__cell--active {
  z-index: 5;
  filter: brightness(1.32) saturate(1.18) drop-shadow(0 0 0.42cqw #fff) drop-shadow(0 0 0.72cqw #ff31eb);
  transform: scale(1.055);
}

.carnival-board--premium .carnival-board__cell--active {
  filter: brightness(1.22) saturate(1.12) drop-shadow(0 0 0.42cqw #fff1a4) drop-shadow(0 0 0.7cqw #ff9e1c);
}

.carnival-board__cell-content {
  display: flex;
  width: 96%;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 0.22cqw;
  transform: translateY(0.12cqw);
}

.carnival-board__reward-line {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.16cqw;
  white-space: nowrap;
}

.carnival-board__reward-icon {
  width: 1.66cqw;
  height: 1.66cqw;
  max-width: none;
  flex: none;
  object-fit: contain;
}

.carnival-board__reward-line strong,
.carnival-board__max {
  color: #fff;
  font-size: 1.06cqw;
  font-weight: 1000;
  line-height: 1;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.085cqw rgba(45, 6, 92, 0.94);
  text-shadow: 0 0.12cqw 0.15cqw rgba(11, 1, 32, 0.72);
}

.carnival-board__multiplier { font-size: 0.72em; }
.carnival-board__reward-line--chest { flex-direction: column; gap: 0; }
.carnival-board__reward-line--chest .carnival-board__reward-icon { width: 3.6cqw; height: 3.05cqw; }
.carnival-board__max { margin-top: -0.28cqw; font-size: 0.95cqw; }
.carnival-board--premium .carnival-board__reward-icon { width: 1.56cqw; height: 1.56cqw; }
.carnival-board--premium .carnival-board__reward-line strong { font-size: 0.97cqw; }
.carnival-board--premium .carnival-board__reward-line--chest .carnival-board__reward-icon { width: 3.65cqw; height: 3.05cqw; }

.carnival-board__go {
  position: relative;
  z-index: 6;
  display: grid;
  min-width: 0;
  min-height: 0;
  place-items: center;
  grid-column: 2;
  grid-row: 2;
  overflow: visible;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.carnival-board__go:disabled { cursor: not-allowed; }
.carnival-board__go:disabled .carnival-board__button-spine { filter: none; }
.carnival-board__button-copy {
  position: absolute;
  z-index: 4;
  inset: 0;
  display: block;
  transform-origin: 50% 46%;
  transition: opacity 140ms ease;
  pointer-events: none;
  will-change: filter, transform;
}

.carnival-wheel-zone--mode-switching .carnival-board__button-copy {
  opacity: 0;
  transition-duration: 60ms;
}

.carnival-board__go--copy-animating .carnival-board__button-copy {
  animation: carnival-go-copy-press 0.72s cubic-bezier(0.2, 0.78, 0.22, 1) both;
}

.carnival-board__button-spine {
  position: absolute;
  z-index: 1;
  inset: -2%;
  pointer-events: none;
}

.carnival-board__button-spine :deep(.carnival-board__button-spine-overlay),
.carnival-board__button-spine :deep(spine-skeleton),
.carnival-board__light-spine :deep(.carnival-board__light-spine-overlay),
.carnival-board__light-spine :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.carnival-board__button-spine :deep(canvas),
.carnival-board__light-spine :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.carnival-board__go-fallback {
  position: relative;
  z-index: 4;
  color: #fff;
  font-size: 2.65cqw;
  font-weight: 1000;
  line-height: 1;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.13cqw rgba(126, 23, 156, 0.6);
}

.carnival-board__ticket-row {
  position: absolute;
  z-index: 3;
  bottom: 8%;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 0.12cqw;
  color: #fff;
  transform: translateX(-50%);
}

.carnival-board__ticket-row img { width: 1.35cqw; height: 1.18cqw; object-fit: contain; }
.carnival-board__ticket-row b { font-size: 1.02cqw; font-weight: 1000; paint-order: stroke fill; -webkit-text-stroke: 0.07cqw rgba(48, 8, 85, 0.85); }
.carnival-board__go .carnival-spinner { position: relative; z-index: 5; }

.carnival-board__light-spine {
  position: absolute;
  z-index: 3;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.carnival-board--premium .carnival-board__light-spine { inset: 0; width: 100%; height: 100%; }
.carnival-board__vip-badge { position: absolute; z-index: 6; top: -7.6%; left: 50%; width: 21.1%; transform: translateX(-50%); pointer-events: none; }
.carnival-board__vip-gem { position: absolute; z-index: 6; max-width: none; pointer-events: none; }
.carnival-board__vip-gem--left { top: 55%; left: -0.3%; width: 8.2%; }
.carnival-board__vip-gem--bottom { bottom: -1.5%; left: 50%; width: 10.4%; transform: translateX(-50%); }

.carnival-mode-switch {
  position: absolute;
  z-index: 10;
  top: 13.6cqw;
  left: calc(50% + 12.45cqw);
  width: 3.65cqw;
  aspect-ratio: 1;
  border: 0;
  background: transparent;
}

.carnival-mode-switch:disabled { cursor: default; }
.carnival-mode-switch__image { position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; object-fit: contain; }
.carnival-mode-switch__count {
  position: absolute;
  z-index: 8;
  right: -12%;
  bottom: -10%;
  min-width: 1.75cqw;
  padding: 0.16cqw 0.32cqw;
  border: 0.1cqw solid rgba(255, 245, 179, 0.88);
  border-radius: 999px;
  background: linear-gradient(180deg, #8b34ef, #4b0eaa);
  box-shadow: 0 0.35cqw 0.7cqw rgba(20, 0, 45, 0.46);
  color: #fff;
  font-size: 0.7cqw;
  font-weight: 1000;
  line-height: 1;
  text-align: center;
}

.carnival-spinner {
  display: inline-block;
  width: 1.4cqw;
  height: 1.4cqw;
  border: 0.22cqw solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  border-radius: 50%;
  animation: carnival-spin 0.7s linear infinite;
}

.carnival-chest-reveal {
  position: absolute;
  z-index: 25;
  inset: 0;
  pointer-events: none;
}

.carnival-chest-reveal__shade {
  position: absolute;
  inset: 0;
  border-radius: 1.5cqw;
  background: rgba(7, 11, 28, 0.28);
  animation: carnival-chest-shade-in 300ms ease-out both;
}

.carnival-chest-reveal__stage {
  position: absolute;
  top: 44%;
  left: 45.5%;
  display: block;
  width: 110cqw;
  height: 110cqw;
  transform: translate(-50%, -50%);
  animation: carnival-chest-grow 650ms cubic-bezier(0.18, 0.82, 0.3, 1) both;
}

.carnival-chest-reveal__stage::before {
  position: absolute;
  inset: 8%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(252, 229, 176, 0.27), rgba(131, 206, 255, 0.1) 42%, transparent 72%);
  content: '';
  filter: blur(2cqw);
}

.carnival-chest-reveal__spine {
  position: absolute;
  inset: 0;
  display: block;
}

.carnival-chest-reveal__closed {
  position: absolute;
  top: 58%;
  left: 50%;
  width: 28%;
  height: auto;
  filter: drop-shadow(0 1cqw 1.5cqw rgba(0, 0, 0, 0.5));
  transform: translate(-50%, -50%);
}

@keyframes carnival-chest-shade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes carnival-chest-grow {
  from {
    opacity: 0.8;
    transform: translate(calc(-50% + var(--chest-origin-x)), calc(-50% + var(--chest-origin-y))) scale(0.34);
  }
  70% { opacity: 1; transform: translate(-50%, -50%) scale(1.06); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

.carnival-rules-control {
  position: absolute;
  z-index: 30;
  top: -8%;
  right: -1.5cqw;
}

.carnival-rules-trigger {
  position: relative;
  z-index: 1;
  display: grid;
  width: clamp(20px, 1.9cqw, 28px);
  aspect-ratio: 1;
  place-items: center;
  margin: 0;
  padding: 0;
  border: 0.09cqw solid rgba(255, 226, 112, 0.82);
  border-radius: 50%;
  background: linear-gradient(180deg, rgba(111, 42, 180, 0.98), rgba(44, 12, 99, 0.98));
  box-shadow: inset 0 0.08cqw 0 rgba(255, 255, 255, 0.28), 0 0.2cqw 0.5cqw rgba(10, 2, 35, 0.5);
  color: #fff2a9;
  font-size: clamp(13px, 1.12cqw, 17px);
  font-weight: 1000;
  line-height: 1;
}

.carnival-rules-trigger::after {
  position: absolute;
  inset: -0.75cqw;
  border-radius: 50%;
  content: '';
}

.carnival-nodes {
  position: absolute;
  z-index: 8;
  top: 47.8cqw;
  left: 50%;
  display: grid;
  grid-template-columns: repeat(2, 13.2cqw);
  gap: 1.7cqw 0.8cqw;
  transform: translateX(-50%);
}

.carnival-node {
  position: relative;
  width: 13.2cqw;
  height: 6.6cqw;
  cursor: default;
  transition: transform 180ms ease;
}

.carnival-node--actionable,
.carnival-node--locked { cursor: pointer; }
.carnival-node--actionable:hover {
  z-index: 8;
  transform: translateY(-0.6cqw) scale(1.02);
}
.carnival-node--purchased::before {
  position: absolute;
  z-index: 3;
  inset: 0;
  background: linear-gradient(110deg, transparent 38%, rgba(255, 246, 191, 0.62) 47%, rgba(137, 232, 255, 0.46) 52%, transparent 62%) no-repeat -220% 0 / 42% 100%;
  content: '';
  filter: drop-shadow(0 0 0.12cqw rgba(255, 225, 132, 0.5));
  -webkit-mask: var(--carnival-node-mask) center / 100% 100% no-repeat;
  mask: var(--carnival-node-mask) center / 100% 100% no-repeat;
  mix-blend-mode: screen;
  opacity: 0;
  pointer-events: none;
  animation: carnival-node-purchased-shine 2.4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}
.carnival-node--loading {
  pointer-events: none;
}
.carnival-node--loading .carnival-node__rewards,
.carnival-node--loading .carnival-node__price-tag {
  opacity: 0.28;
}
.carnival-node__spinner {
  position: absolute;
  z-index: 7;
  top: 50%;
  left: 50%;
  width: 2.1cqw;
  height: 2.1cqw;
  border: 0.28cqw solid rgba(255, 255, 255, 0.42);
  border-top-color: #fff;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  animation: carnival-node-spin 0.72s linear infinite;
}
.carnival-node--locked::after,
.carnival-node--claimed::after {
  position: absolute;
  z-index: 3;
  inset: 0;
  background: rgba(8, 4, 24, 0.48);
  content: '';
  -webkit-mask: var(--carnival-node-mask) center / 100% 100% no-repeat;
  mask: var(--carnival-node-mask) center / 100% 100% no-repeat;
  pointer-events: none;
}
.carnival-node--claimed::after { background: rgba(8, 4, 24, 0.58); }
.carnival-node__background { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: fill; }
.carnival-node__claimed-check {
  position: absolute;
  z-index: 5;
  top: 50%;
  left: 50%;
  display: grid;
  width: 3.5cqw;
  height: 3.5cqw;
  place-items: center;
  transform: translate(-50%, -50%);
  pointer-events: none;
  animation: carnival-claimed-check-in 0.32s ease-out both;
}

.carnival-node__claimed-check::before {
  width: 1.2cqw;
  height: 1.95cqw;
  margin-top: -0.42cqw;
  border-right: 0.34cqw solid #fff3a6;
  border-bottom: 0.34cqw solid #fff3a6;
  content: '';
  filter:
    drop-shadow(0 0.12cqw 0.08cqw rgba(25, 2, 51, 0.94))
    drop-shadow(0 0 0.24cqw rgba(255, 218, 83, 0.62));
  transform: rotate(45deg);
}
.carnival-node--purchased .carnival-node__background {
  will-change: filter;
  animation: carnival-node-purchased-glow 2.4s cubic-bezier(0.45, 0, 0.55, 1) infinite;
}

.carnival-node__rewards {
  position: absolute;
  z-index: 2;
  top: 23%;
  right: 2%;
  display: flex;
  width: 62%;
  align-items: flex-start;
  flex-direction: column;
  gap: 0.28cqw;
}

.carnival-node__rewards > span { display: flex; align-items: center; width: 100%; color: #fff; line-height: 1; }
.carnival-node__rewards img { width: 1.68cqw; height: 1.68cqw; flex: none; object-fit: contain; }
.carnival-node__rewards strong { margin-left: 0.18cqw; font-size: 1.07cqw; font-weight: 1000; }
.carnival-node__rewards small { margin-left: 0.2cqw; font-size: 0.72cqw; font-weight: 1000; }
.carnival-node__rewards em { color: #fff; font-size: 0.89cqw; font-style: normal; font-weight: 1000; }
.carnival-node__vip-count { margin-left: 0.17cqw; font-size: 0.64cqw; font-weight: 1000; }
.carnival-node__rewards strong,
.carnival-node__rewards em,
.carnival-node__vip-count {
  paint-order: stroke fill;
  -webkit-text-stroke: 0.09cqw rgba(63, 13, 93, 0.96);
  text-shadow: none;
}
.carnival-node__rewards .carnival-node__vip-icon { width: 2.04cqw; height: 1.83cqw; margin-left: 0.22cqw; object-fit: contain; }

.carnival-node__price-tag {
  position: absolute;
  z-index: 4;
  top: -1.39cqw;
  left: 54%;
  width: 6.9cqw;
  height: 2.49cqw;
  display: grid;
  place-items: center;
  overflow: hidden;
  transform: translateX(-50%);
  border: 0.08cqw solid rgba(198, 255, 145, 0.74);
  border-radius: 999px;
  background: linear-gradient(180deg, #54ed31, #16a90a);
  box-shadow: inset 0 0.1cqw 0 rgba(255, 255, 255, 0.55), 0 0.2cqw 0.46cqw rgba(6, 61, 2, 0.45);
  color: #fff;
  font-size: 1.15cqw;
  font-weight: 1000;
  line-height: 1;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.07cqw rgba(22, 91, 2, 0.88);
}

.carnival-node__price-tag::after {
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent, rgba(255, 246, 190, 0.8), transparent) no-repeat -62% 0 / 38% 100%;
  content: '';
  border-radius: inherit;
  mix-blend-mode: screen;
  pointer-events: none;
  animation: carnival-price-shine 2.2s ease-in-out infinite;
}

.carnival-node--locked .carnival-node__price-tag::before,
.carnival-node--claimed .carnival-node__price-tag::before {
  position: absolute;
  z-index: 2;
  inset: 0;
  background: rgba(8, 4, 24, 0.58);
  content: '';
  -webkit-mask: var(--carnival-price-mask) center / 100% 100% no-repeat;
  mask: var(--carnival-price-mask) center / 100% 100% no-repeat;
  pointer-events: none;
}

.carnival-node--locked .carnival-node__price-tag::after,
.carnival-node--claimed .carnival-node__price-tag::after {
  animation: none;
  opacity: 0;
}

.carnival-modal-enter-active,
.carnival-modal-leave-active { transition: opacity 0.22s ease; }
.carnival-modal-enter-active .carnival-modal,
.carnival-modal-leave-active .carnival-modal { transition: transform 0.28s cubic-bezier(0.18, 0.88, 0.22, 1), opacity 0.22s ease; }
.carnival-modal-enter-from,
.carnival-modal-leave-to { opacity: 0; }
.carnival-modal-enter-from .carnival-modal { opacity: 0; transform: translateY(18px); }
.carnival-modal-leave-to .carnival-modal { opacity: 0; transform: translateY(8px); }

@keyframes carnival-spin { to { transform: rotate(360deg); } }
@keyframes carnival-node-spin { to { transform: translate(-50%, -50%) rotate(360deg); } }
@keyframes carnival-node-purchased-shine {
  0%, 8% { background-position: -220% 0; opacity: 0; }
  14% { opacity: 0.68; }
  50% { background-position: 340% 0; opacity: 0.68; }
  58%, 100% { background-position: 340% 0; opacity: 0; }
}
@keyframes carnival-node-purchased-glow {
  0%, 100% {
    filter:
      brightness(1.01)
      drop-shadow(0 0 0.12cqw rgba(255, 218, 94, 0.68))
      drop-shadow(0 0 0.24cqw rgba(188, 72, 255, 0.42));
  }
  50% {
    filter:
      brightness(1.09)
      drop-shadow(0 0 0.25cqw rgba(255, 240, 166, 0.98))
      drop-shadow(0 0 0.5cqw rgba(211, 108, 255, 0.76));
  }
}
@keyframes carnival-claimed-check-in {
  from { opacity: 0; transform: translate(-50%, -50%) scale(0.72); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}
@keyframes carnival-rules-attention {
  0%, 48%, 100% {
    filter: brightness(1);
    transform: translateY(0);
  }
  58% {
    filter: brightness(1.2);
    transform: translateY(-0.12cqw);
  }
  68% {
    filter: brightness(1.06);
    transform: translateY(0.05cqw);
  }
  78% {
    filter: brightness(1.12);
    transform: translateY(-0.06cqw);
  }
  88% {
    filter: brightness(1);
    transform: translateY(0);
  }
}
@keyframes carnival-rules-ring {
  0%, 42% {
    opacity: 0;
    transform: scale(0.72);
  }
  54% { opacity: 0.96; }
  82%, 100% {
    opacity: 0;
    transform: scale(1.72);
  }
}
@keyframes carnival-wheel-mode-swap {
  0%, 100% { opacity: 1; filter: brightness(1); transform: scale(1); }
  40% { opacity: 1; filter: brightness(1.08); transform: scale(0.9); }
  48%, 52% { opacity: 0; filter: brightness(1.18); transform: scale(0.78); }
  60% { opacity: 1; filter: brightness(1.08); transform: scale(0.9); }
  90% { opacity: 1; filter: brightness(1.02); transform: scale(1.015); }
}
@keyframes carnival-go-copy-press {
  0% {
    filter: brightness(1);
    transform: translateY(0) scale(1);
  }
  20% {
    filter: brightness(0.92);
    transform: translateY(7%) scale(0.9);
  }
  48% {
    filter: brightness(1.24);
    transform: translateY(-6%) scale(1.08);
  }
  72% {
    filter: brightness(1.05);
    transform: translateY(2%) scale(0.98);
  }
  100% {
    filter: brightness(1);
    transform: translateY(0) scale(1);
  }
}
@keyframes carnival-board-mode-in {
  from { opacity: 0; transform: translateX(-50%) translateY(0.5cqw) scale(0.96); }
  to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
}
@keyframes carnival-price-shine {
  0%, 55% { background-position: -62% 0; opacity: 0; }
  64% { opacity: 1; }
  90%, 100% { background-position: 162% 0; opacity: 0; }
}

@media (max-width: 1000px) {
  .carnival-modal { width: min(calc(100vw - 12px), calc((100dvh - 12px) / 1.51)); }
  .carnival-modal__close {
    top: -5.2cqw;
    right: 0.8cqw;
    width: 8cqw;
  }
}

@media (max-height: 640px) and (orientation: landscape) {
  .carnival-modal__close {
    top: 1.5%;
    right: -5.4cqw;
  }
}

@media (prefers-reduced-motion: reduce) {
  .carnival-board__cell { transition-duration: 0.01ms !important; }
  .carnival-modal-enter-active,
  .carnival-modal-leave-active,
  .carnival-modal-enter-active .carnival-modal,
  .carnival-modal-leave-active .carnival-modal { transition-duration: 0.01ms; }
  .carnival-node--purchased::before,
  .carnival-node--purchased .carnival-node__background,
  .carnival-node__price-tag::after { animation: none; }
  .carnival-node__claimed-check { animation: none; }
  .carnival-board__button-copy { animation: none !important; }
  .carnival-chest-reveal__shade,
  .carnival-chest-reveal__stage { animation-duration: 0.01ms; }
}

/* Carnival v2: one responsive coordinate system for the title, progress, wheel and offers. */
.carnival-modal__backdrop {
  align-items: center;
  overflow: hidden;
  padding: 8px;
  background: rgba(1, 2, 10, 0.7);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.carnival-modal {
  width: min(600px, calc(100vw - 16px), calc((100vh - 24px) / 1.95));
  width: min(600px, calc(100vw - 16px), calc((100dvh - 24px) / 1.95));
  aspect-ratio: auto;
  max-height: none;
  container-type: inline-size;
}

.carnival-stage {
  position: relative;
  top: auto;
  left: auto;
  display: flex;
  width: 100%;
  aspect-ratio: auto;
  align-items: center;
  flex-direction: column;
  overflow: visible;
}

.carnival-modal__close {
  top: 8.5cqw;
  right: 1.5cqw;
  width: 6.5cqw;
}

.carnival-modal__close img {
  width: 100%;
  height: 100%;
  filter: drop-shadow(0 0.8cqw 1.3cqw rgba(0, 0, 0, 0.6));
}

.carnival-stage__title {
  position: relative;
  top: auto;
  left: auto;
  z-index: 10;
  width: 100%;
  margin: -10cqw 0 -3cqw;
  transform: translateY(-8.5cqw);
}

.carnival-progress {
  position: relative;
  top: auto;
  left: auto;
  z-index: 12;
  width: 96%;
  height: 11.5cqw;
  margin: 0 auto 1cqw;
  transform: translateY(-2.2cqw);
}

.carnival-stage__timer {
  top: -8cqw;
  left: 50%;
  display: flex;
  width: 33.333cqw;
  min-width: 0;
  height: 5.6cqw;
  box-sizing: border-box;
  align-items: center;
  justify-content: center;
  isolation: isolate;
  padding: 0 1.8cqw 0 5.8cqw;
  border: 1px solid rgba(128, 245, 255, 0.9);
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(2, 169, 255, 0.95) 0%, rgba(101, 87, 255, 0.95) 100%);
  box-shadow: 0 0 8px rgba(31, 209, 255, 0.5);
  color: #fff;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  text-shadow: 0 0.27cqw 0.4cqw rgba(19, 5, 72, 0.72), 0 0 0.67cqw rgba(126, 250, 255, 0.42);
  white-space: nowrap;
  transform: translateX(-50%);
}

.carnival-stage__timer::before {
  position: absolute;
  top: calc(50% - 0.5cqw);
  left: -1.05cqw;
  z-index: 2;
  width: 6.2cqw;
  aspect-ratio: 24 / 29;
  background: url('/images/promos/bouns_ladder/clock.svg') center / contain no-repeat;
  content: '';
  transform: translate(-2.8cqw, -50%);
}

.carnival-progress__continuous-track {
  position: absolute;
  inset: 2px;
  overflow: hidden;
  border-radius: inherit;
}

.carnival-progress__continuous-fill {
  display: block;
  width: 0;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(93.58deg, #19d9ff 0%, #7354ff 47.06%, #ff36d1 98.04%);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.5);
  transition: width 420ms cubic-bezier(0.22, 0.72, 0.28, 1);
}

.carnival-stage__timer::after {
  position: absolute;
  top: 50%;
  left: -0.25cqw;
  z-index: 1;
  width: 4.8cqw;
  height: calc(100% + 2px);
  border-radius: 999px;
  background: rgba(2, 169, 255, 0.98);
  content: '';
  transform: translateY(-50%);
}

.carnival-stage__timer-parts {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 1.07cqw;
}

.carnival-stage__timer-part {
  display: inline-flex;
  align-items: baseline;
  gap: 0.13cqw;
  line-height: 1;
}

.carnival-stage__timer-part strong {
  font-size: 2.93cqw;
  font-weight: 400;
}

.carnival-stage__timer-part small {
  font-size: 2cqw;
  font-weight: 800;
}

.carnival-stage__timer-ended-label {
  position: relative;
  z-index: 3;
  font-size: 2.4cqw;
  font-weight: 800;
}

.carnival-rules-control {
  top: 16cqw;
  right: 0.5cqw;
  left: auto;
}

.carnival-rules-trigger {
  isolation: isolate;
  width: 6.2cqw;
  border: 0.16cqw solid transparent;
  background:
    linear-gradient(145deg, rgba(10, 31, 62, 0.94), rgba(41, 18, 72, 0.96)) padding-box,
    linear-gradient(135deg, rgba(95, 238, 255, 0.94), rgba(134, 91, 255, 0.84) 52%, rgba(255, 92, 208, 0.88)) border-box;
  box-shadow:
    inset 0 0.12cqw 0 rgba(255, 255, 255, 0.32),
    0 0 1.05cqw rgba(55, 214, 255, 0.34),
    0 0.35cqw 0.9cqw rgba(7, 3, 28, 0.42);
  color: rgba(242, 250, 255, 0.98);
  font-size: 0;
  animation: carnival-rules-attention 2.5s cubic-bezier(0.34, 1.56, 0.64, 1) 3;
  transition: transform 160ms ease, filter 160ms ease, box-shadow 160ms ease;
  will-change: filter, transform;
}

.carnival-rules-trigger::before {
  position: absolute;
  z-index: -1;
  inset: -0.5cqw;
  border: max(1px, 0.12cqw) solid rgba(106, 239, 255, 0.94);
  border-radius: 50%;
  box-shadow:
    0 0 0.6cqw rgba(61, 225, 255, 0.76),
    0 0 1.25cqw rgba(255, 66, 207, 0.62);
  content: '';
  opacity: 0;
  pointer-events: none;
  animation: carnival-rules-ring 2.5s ease-out 3;
}

.carnival-rules-trigger:hover {
  box-shadow:
    inset 0 0.12cqw 0 rgba(255, 255, 255, 0.38),
    0 0 1.15cqw rgba(55, 214, 255, 0.36),
    0 0.4cqw 1cqw rgba(7, 3, 28, 0.44);
  filter: brightness(1.08);
  transform: translateY(-0.15cqw);
}

.carnival-rules-trigger:active { transform: translateY(0) scale(0.95); }

.carnival-rules-trigger[aria-expanded='true'] {
  box-shadow:
    inset 0 0 0.8cqw rgba(105, 104, 255, 0.22),
    0 0 1.2cqw rgba(255, 74, 207, 0.32);
}

.carnival-rules-trigger[aria-expanded='true'],
.carnival-rules-trigger[aria-expanded='true']::before {
  animation: none;
}

.carnival-rules-trigger[aria-expanded='true']::before { opacity: 0; }

.carnival-rules-trigger__glyph {
  display: block;
  font-size: 3.65cqw;
  font-weight: 850;
  line-height: 1;
  text-shadow: 0 0 0.7cqw rgba(89, 225, 255, 0.72);
  transform: translateY(-0.12cqw);
}

.carnival-tour {
  position: fixed;
  z-index: 220;
  inset: 0;
  overflow: hidden;
}

.carnival-tour__shade {
  position: fixed;
  z-index: 220;
  inset: 0;
  display: block;
  pointer-events: none;
}

.carnival-tour__focus {
  position: fixed;
  z-index: 221;
  border: 2px solid rgba(98, 239, 255, 0.96);
  border-radius: 8px;
  box-shadow:
    0 0 8px rgba(93, 231, 255, 0.88),
    0 0 24px rgba(221, 65, 255, 0.72);
  pointer-events: none;
  transition: top 0.32s cubic-bezier(0.22, 0.72, 0.28, 1), left 0.32s cubic-bezier(0.22, 0.72, 0.28, 1), width 0.32s cubic-bezier(0.22, 0.72, 0.28, 1), height 0.32s cubic-bezier(0.22, 0.72, 0.28, 1);
}

.carnival-tour__arrow {
  position: fixed;
  z-index: 222;
  width: 3px;
  height: 36px;
  border-radius: 999px;
  background: linear-gradient(180deg, #7df5ff, #cc54ff);
  box-shadow: 0 0 8px rgba(166, 103, 255, 0.78);
  pointer-events: none;
  transform: translateX(-50%);
  transition: top 0.32s cubic-bezier(0.22, 0.72, 0.28, 1), left 0.32s cubic-bezier(0.22, 0.72, 0.28, 1);
}

.carnival-tour__arrow::before {
  position: absolute;
  left: 50%;
  width: 0;
  height: 0;
  border-right: 7px solid transparent;
  border-left: 7px solid transparent;
  content: '';
  filter: drop-shadow(0 0 4px rgba(103, 236, 255, 0.72));
  transform: translateX(-50%);
}

.carnival-tour__arrow--bottom::before {
  top: -5px;
  border-bottom: 10px solid #7df5ff;
}

.carnival-tour__arrow--top::before {
  bottom: -5px;
  border-top: 10px solid #7df5ff;
}

.carnival-tour__arrow--right,
.carnival-tour__arrow--left {
  width: 36px;
  height: 3px;
  transform: translateY(-50%);
}

.carnival-tour__arrow--right::before,
.carnival-tour__arrow--left::before {
  top: 50%;
  bottom: auto;
  border-top: 7px solid transparent;
  border-bottom: 7px solid transparent;
  transform: translateY(-50%);
}

.carnival-tour__arrow--right::before {
  left: -5px;
  border-right: 10px solid #7df5ff;
  border-left: 0;
}

.carnival-tour__arrow--left::before {
  right: -5px;
  left: auto;
  border-right: 0;
  border-left: 10px solid #7df5ff;
}

.carnival-tour__connector {
  position: fixed;
  z-index: 222;
  height: 3px;
  border-radius: 999px;
  background: repeating-linear-gradient(90deg, #7df5ff 0 9px, rgba(202, 79, 255, 0.5) 9px 15px);
  box-shadow: 0 0 7px rgba(169, 103, 255, 0.72);
  pointer-events: none;
  transform-origin: 0 50%;
}

.carnival-tour__connector::after {
  position: absolute;
  top: 50%;
  right: -6px;
  width: 0;
  height: 0;
  border-top: 7px solid transparent;
  border-bottom: 7px solid transparent;
  border-left: 11px solid #7df5ff;
  content: '';
  filter: drop-shadow(0 0 4px rgba(103, 236, 255, 0.72));
  transform: translateY(-50%);
}

.carnival-tour__panel {
  position: fixed;
  z-index: 223;
  left: 50%;
  display: flex;
  width: min(400px, calc(100vw - 28px));
  max-height: calc(100dvh - 28px);
  flex-direction: column;
  overflow-y: auto;
  padding: 22px 22px 18px;
  border: 1px solid transparent;
  border-radius: 8px;
  background:
    linear-gradient(145deg, rgba(10, 32, 64, 0.98), rgba(30, 18, 64, 0.98) 58%, rgba(49, 12, 56, 0.98)) padding-box,
    linear-gradient(135deg, rgba(83, 238, 255, 0.78), rgba(136, 83, 255, 0.62) 52%, rgba(255, 68, 207, 0.72)) border-box;
  box-shadow:
    0 22px 60px rgba(0, 0, 0, 0.58),
    inset 0 1px 0 rgba(255, 255, 255, 0.13),
    0 0 28px rgba(120, 55, 255, 0.22);
  color: #fff;
  scrollbar-width: none;
  transform: translateX(-50%);
}

.carnival-tour__panel--top { top: 14px; }
.carnival-tour__panel--bottom { bottom: 14px; }
.carnival-tour__panel--right,
.carnival-tour__panel--left { transform: translateY(-50%); }
.carnival-tour__panel--middle { transform: translate(-50%, -50%); }
.carnival-tour__panel::-webkit-scrollbar { display: none; }

.carnival-tour__close {
  position: absolute;
  top: 8px;
  right: 8px;
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  padding: 0;
  border: 0;
  background: transparent;
}

.carnival-tour__close img {
  width: 20px;
  height: 20px;
  filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.5));
}

.carnival-tour__step-row {
  display: flex;
  min-height: 18px;
  align-items: center;
  justify-content: space-between;
  padding-right: 34px;
  color: rgba(212, 225, 245, 0.54);
  font-size: 10px;
  font-weight: 800;
}

.carnival-tour__dots {
  display: flex;
  align-items: center;
  gap: 5px;
}

.carnival-tour__eyebrow {
  display: block;
  margin-top: 11px;
  color: #77eefa;
  font-size: 11px;
  font-weight: 900;
}

.carnival-tour__title {
  margin: 4px 0 0;
  padding-right: 24px;
  color: #f5faff;
  font-size: 22px;
  font-weight: 900;
  line-height: 1.15;
}

.carnival-tour__description {
  min-height: 42px;
  margin: 9px 0 0;
  color: rgba(220, 230, 244, 0.78);
  font-size: 13px;
  line-height: 1.48;
}

.carnival-tour__actions {
  display: grid;
  grid-template-columns: 1fr 1.45fr;
  gap: 10px;
  margin-top: 17px;
}

.carnival-tour__button {
  display: flex;
  width: 100%;
  height: 40px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 8px;
  color: #fff;
  font-size: 14px;
  font-weight: 900;
  transition: background 0.18s ease, color 0.18s ease, filter 0.18s ease, transform 0.18s ease;
}

.carnival-tour__button--back { background: rgba(14, 27, 56, 0.82); }
.carnival-tour__button--next {
  border-color: transparent;
  background:
    linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%) padding-box,
    linear-gradient(90deg, rgba(140, 250, 255, 0.74), rgba(184, 138, 255, 0.59), rgba(255, 148, 240, 0.74)) border-box;
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.28), 0 5px 15px rgba(87, 0, 217, 0.28);
}
.carnival-tour__button:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}
.carnival-tour__button:disabled {
  cursor: default;
  background: rgba(12, 24, 48, 0.42);
  color: rgba(174, 189, 211, 0.42);
}

.carnival-tour-enter-active,
.carnival-tour-leave-active { transition: opacity 0.2s ease; }

.carnival-tour-enter-active .carnival-tour__panel,
.carnival-tour-leave-active .carnival-tour__panel {
  transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.2, 0.88, 0.24, 1);
}

.carnival-tour-enter-from,
.carnival-tour-leave-to { opacity: 0; }

.carnival-tour-enter-from .carnival-tour__panel,
.carnival-tour-leave-to .carnival-tour__panel {
  opacity: 0;
  transform: translateX(-50%) translateY(8px) scale(0.97);
}

.carnival-tour-enter-from .carnival-tour__panel--right,
.carnival-tour-enter-from .carnival-tour__panel--left,
.carnival-tour-leave-to .carnival-tour__panel--right,
.carnival-tour-leave-to .carnival-tour__panel--left {
  transform: translateY(calc(-50% + 8px)) scale(0.97);
}

.carnival-tour-enter-from .carnival-tour__panel--middle,
.carnival-tour-leave-to .carnival-tour__panel--middle {
  transform: translate(-50%, calc(-50% + 8px)) scale(0.97);
}

.carnival-wheel-zone {
  position: relative;
  top: auto;
  left: auto;
  z-index: 4;
  width: 86%;
  height: auto;
  margin: 4cqw auto 0;
  transform: translate(5.7%, -1.5cqw);
}

.carnival-wheel-zone--mode-switching .carnival-board {
  transform-origin: 40.5cqw 44.5cqw;
  will-change: filter, opacity, transform;
  animation: carnival-wheel-mode-swap 1.1s ease-in-out both;
}

.carnival-wheel-zone__floor {
  top: 62%;
  width: 108%;
  height: 34%;
}

.carnival-board,
.carnival-board--premium {
  position: relative;
  top: auto;
  left: auto;
  width: 100%;
  aspect-ratio: 507 / 457;
  margin: 0 auto;
  transform: none;
}

.carnival-board--premium { aspect-ratio: 507 / 457; }

.carnival-board__base {
  object-fit: contain;
  transform: scale(1.04);
  transform-origin: center;
}

.carnival-board__switch-base { display: none; }

.carnival-board__grid {
  top: 11.7%;
  left: 10.8%;
  width: 66.2%;
  gap: 3.2%;
}

.carnival-board--premium .carnival-board__grid {
  top: 13.1%;
  left: 11.1%;
  width: 66.2%;
  gap: 3.2%;
}

.carnival-board__cell-content {
  position: relative;
  z-index: 2;
  display: block;
  width: 100%;
  height: 100%;
  transform: none;
}

.carnival-board__currency-icons,
.carnival-board__currency-values {
  position: absolute;
  left: 50%;
  display: grid;
  width: 78%;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  place-items: center;
  transform: translateX(-50%);
}

.carnival-board__currency-icons { top: 19%; }
.carnival-board__currency-values { top: 60.5%; width: 86%; }

.carnival-board__reward-icon,
.carnival-board--premium .carnival-board__reward-icon {
  width: 5.35cqw;
  height: 5.35cqw;
  object-fit: contain;
  filter: drop-shadow(0 0.35cqw 0.28cqw rgba(17, 2, 46, 0.32));
}

.carnival-board__currency-values strong {
  color: #fff;
  font-size: 2.6cqw;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.1cqw rgba(30, 4, 68, 0.78);
  text-shadow: 0 0.25cqw 0.35cqw rgba(18, 2, 52, 0.7);
}

.carnival-board__multiplier { font-size: 1em; }

.carnival-board--premium .carnival-board__currency-icons { top: 20%; }
.carnival-board--premium .carnival-board__currency-values { top: 61.5%; left: 52%; width: 80%; }
.carnival-board--premium .carnival-board__currency-values strong {
  font-size: 2.5cqw;
  -webkit-text-stroke: 0.08cqw rgba(165, 66, 1, 0.72);
  text-shadow: 0 0.22cqw 0.28cqw rgba(142, 56, 0, 0.52);
}

.carnival-board__mystery-chest {
  position: absolute;
  top: 8%;
  left: 50%;
  width: 10.2cqw;
  height: 9cqw;
  object-fit: contain;
  filter: drop-shadow(0 0.35cqw 0.35cqw rgba(26, 2, 56, 0.36));
  transform: translateX(-50%);
}

.carnival-board__max {
  position: absolute;
  top: 57%;
  left: 50%;
  margin: 0;
  color: #fff;
  font-size: 2.2cqw;
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.1cqw rgba(34, 4, 72, 0.82);
  text-shadow: 0 0.22cqw 0.28cqw rgba(20, 2, 56, 0.72);
  transform: translateX(-50%);
}

.carnival-board__mystery-price {
  position: absolute;
  top: 72%;
  left: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45cqw;
  color: #fff;
  transform: translateX(-50%);
  white-space: nowrap;
}

.carnival-board__mystery-price img {
  width: 3.1cqw;
  height: 3.1cqw;
  object-fit: contain;
}

.carnival-board__mystery-price strong {
  font-size: 2.9cqw;
  font-weight: 900;
  line-height: 1;
  paint-order: stroke fill;
  -webkit-text-stroke: 0.1cqw rgba(62, 4, 91, 0.82);
  text-shadow: 0 0.25cqw 0.35cqw rgba(20, 2, 56, 0.68);
}

.carnival-board--premium .carnival-board__mystery-chest {
  top: 7%;
  width: 9.4cqw;
  height: 8.5cqw;
}

.carnival-board--premium .carnival-board__max {
  top: 57%;
  font-size: 2.1cqw;
  -webkit-text-stroke-color: rgba(159, 58, 0, 0.78);
}

.carnival-board--premium .carnival-board__mystery-price { top: 72%; }
.carnival-board--premium .carnival-board__mystery-price img { width: 2.9cqw; height: 2.9cqw; }
.carnival-board--premium .carnival-board__mystery-price strong {
  font-size: 2.75cqw;
  -webkit-text-stroke-color: rgba(159, 58, 0, 0.78);
}

.carnival-board__go { isolation: isolate; }
.carnival-board__go-fallback {
  position: absolute;
  top: 15%;
  left: 50%;
  font-size: 7.2cqw;
  line-height: 1;
  text-shadow: 0 0.35cqw 0.4cqw rgba(84, 7, 105, 0.42);
  transform: translateX(-50%);
}

.carnival-board--premium .carnival-board__go-fallback {
  top: 16%;
  font-size: 7cqw;
  -webkit-text-stroke-color: rgba(173, 70, 0, 0.42);
  text-shadow: 0 0.35cqw 0.38cqw rgba(126, 45, 0, 0.42);
}

.carnival-board__ticket-row { z-index: 5; bottom: 21%; gap: 0.55cqw; }
.carnival-board__ticket-row img { width: 4.2cqw; height: 4cqw; }
.carnival-board__ticket-row b { font-size: 2.2cqw; }

.carnival-board__button-spine {
  inset: -2%;
  opacity: 0;
  transition: opacity 80ms ease-out;
}
.carnival-board--premium .carnival-board__button-spine { inset: -4%; }
.carnival-board__button-spine--ready { opacity: 1; }
.carnival-board__light-spine {
  inset: 0;
  opacity: 0;
  transition: opacity 80ms ease-out;
}

.carnival-board__light-spine--ready { opacity: 1; }

.carnival-board--premium .carnival-board__light-spine {
  inset: auto;
  top: calc(-0.5% - 0.5cqw);
  left: calc(-0.5% - 0.5cqw);
  width: 101%;
  height: 101%;
  transform: none;
}

.carnival-board__cell--active {
  filter: brightness(1.3) saturate(1.18) drop-shadow(0 0 1.2cqw #fff) drop-shadow(0 0 2cqw #ff31eb);
}

.carnival-board--premium .carnival-board__cell--active {
  filter: brightness(1.22) saturate(1.12) drop-shadow(0 0 1.2cqw #fff1a4) drop-shadow(0 0 2cqw #ff9e1c);
}

.carnival-board__vip-badge { top: -7%; left: 45.5%; width: 20%; }
.carnival-board__vip-gem--left { top: 40.6%; left: -4.2%; width: 6.8%; }
.carnival-board__vip-gem--bottom { bottom: -2.5%; left: 45.5%; width: 10%; }
.carnival-mode-switch {
  top: 49.2%;
  left: auto;
  right: 3%;
  width: 9.6%;
  transition: top 180ms ease, opacity 180ms ease;
}

.carnival-wheel-zone--normal .carnival-mode-switch { top: 50.4%; }
.carnival-wheel-zone--premium .carnival-mode-switch { top: 49%; }

.carnival-nodes {
  position: relative;
  top: auto;
  left: auto;
  z-index: 8;
  display: grid;
  width: 84%;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2.4cqw 2.2cqw;
  margin: 5cqw auto 0;
  transform: none;
}

.carnival-node {
  width: 100%;
  height: auto;
  aspect-ratio: 592 / 328;
}

.carnival-node--actionable:hover { transform: translateY(-0.8cqw) scale(1.015); }
.carnival-node__background { object-fit: contain; }

.carnival-node__gift {
  position: absolute;
  z-index: 2;
  top: 7%;
  right: 8.5%;
  width: 36%;
  height: 73%;
  object-fit: contain;
  filter: drop-shadow(0 1cqw 1cqw rgba(28, 4, 58, 0.28));
}

.carnival-node--claimable .carnival-node__gift {
  transform-origin: 50% 82%;
  animation: carnival-claimable-gift-bounce 2.4s cubic-bezier(0.22, 0.8, 0.3, 1) infinite;
  will-change: transform;
}

@keyframes carnival-claimable-gift-bounce {
  0%, 14%, 60%, 100% { transform: scale(1); }
  22% { transform: scale(0.92, 1.16) skewX(-2.4deg); }
  31% { transform: scale(1.11, 0.9) skewX(1.7deg); }
  40% { transform: scale(0.97, 1.075) skewX(-0.9deg); }
  48% { transform: scale(1.035, 0.98) skewX(0.45deg); }
  55% { transform: scale(0.995, 1.018); }
}

.carnival-node__rewards {
  top: 22%;
  right: auto;
  left: 7%;
  width: 51%;
  gap: 1.1cqw;
}

.carnival-node__rewards img { width: 4.3cqw; height: 4.3cqw; }
.carnival-node__rewards strong { margin-left: 0.55cqw; font-size: 2.5cqw; }
.carnival-node__rewards .carnival-node__vip-icon { width: 4.3cqw; height: 4.3cqw; margin-left: 0; }
.carnival-node__spin-reward strong { margin-left: 0.55cqw; }
.carnival-node__rewards em { font-size: 2.2cqw; }

.carnival-node__price-tag {
  top: auto;
  right: 7.9%;
  bottom: 7.2%;
  left: auto;
  width: 35.2%;
  height: 17.6%;
  border: 0;
  border-image: none;
  font-size: 2.8cqw;
  transform: none;
}

.carnival-node__lock {
  position: absolute;
  z-index: 6;
  top: 50%;
  left: 50%;
  width: 19.2%;
  aspect-ratio: 1;
  transform: translate(-50%, -50%);
}

.carnival-node__claimed-check { width: 8cqw; height: 8cqw; }
.carnival-node__claimed-check::before { width: 2.7cqw; height: 4.4cqw; border-width: 0 0.8cqw 0.8cqw 0; }
.carnival-node__spinner { width: 4.8cqw; height: 4.8cqw; border-width: 0.64cqw; }

@keyframes carnival-board-mode-in {
  from { opacity: 0; transform: translateY(1.2cqw) scale(0.96); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

@media (max-width: 1000px) {
  .carnival-modal__backdrop {
    padding:
      max(12px, env(safe-area-inset-top))
      8px
      max(12px, env(safe-area-inset-bottom));
  }

  .carnival-modal {
    width: min(calc(100vw - 36px), calc((100vh - 28px) / 2.08));
    width: min(
      calc(100vw - 36px),
      calc((100svh - 28px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 2.08)
    );
    max-height: none;
  }

  .carnival-modal__close { top: 8.5cqw; right: 1.5cqw; width: 6.5cqw; }

  .carnival-tour__panel {
    width: calc(100vw - 20px);
    max-height: calc(100dvh - 20px);
    padding: 18px 16px 14px;
  }

  .carnival-tour__panel--top { top: 10px; }
  .carnival-tour__panel--bottom { bottom: 10px; }
  .carnival-tour__eyebrow { margin-top: 8px; font-size: 10px; }
  .carnival-tour__title { font-size: 19px; }
  .carnival-tour__description { min-height: 39px; font-size: 12px; }
  .carnival-tour__actions { margin-top: 13px; }
  .carnival-tour__button { height: 38px; font-size: 13px; }
}

@media (max-height: 640px) and (orientation: landscape) {
  .carnival-modal__close { top: 8.5cqw; right: 1.5cqw; }
}

@media (prefers-reduced-motion: reduce) {
  .carnival-rules-trigger,
  .carnival-rules-trigger::before { animation: none; }
  .carnival-node--claimable .carnival-node__gift { animation: none; }
  .carnival-tour__focus,
  .carnival-tour__arrow,
  .carnival-tour-enter-active,
  .carnival-tour-leave-active,
  .carnival-tour-enter-active .carnival-tour__panel,
  .carnival-tour-leave-active .carnival-tour__panel { transition-duration: 0.01ms; }
}

.carnival-modal__backdrop {
  align-items: flex-start;
  overflow-y: auto;
  padding: clamp(48px, 9.5vh, 120px) 8px 24px 108px;
}

.carnival-modal {
  width: min(550px, calc(100vw - 132px), calc((100svh - 80px) / 1.65));
  flex: 0 0 auto;
}

.carnival-stage__title {
  width: 90%;
  margin: 0 auto -3cqw;
  transform: none;
}

.carnival-modal__close {
  top: 0;
  right: -1cqw;
  width: 7cqw;
}

.carnival-progress {
  position: absolute;
  z-index: 14;
  top: 66cqw;
  left: 93%;
  width: 14cqw;
  height: 58cqw;
  margin: 0;
  transform: translateY(3cqw);
}

.carnival-progress__frame { position: absolute; inset: 0; width: 100%; height: 100%; }
.carnival-progress__fill {
  position: absolute;
  right: 23%;
  width: 9%;
  border-radius: 999px;
  background: linear-gradient(#c1ff60, #4bea21);
  box-shadow: 0 0 0.9cqw #56f731;
  transition: height 450ms ease;
}
.carnival-progress__milestone {
  position: absolute;
  right: -35%;
  width: 64%;
  height: 13%;
  transform: translateY(50%);
}
.carnival-progress__tick { position: absolute; z-index: 1; left: 13%; width: 44%; transform: translateY(50%); }
.carnival-progress__milestone img { position: absolute; top: 0; right: -34%; width: 100%; height: 100%; object-fit: contain; }
.carnival-progress__thumb { position: absolute; right: 2%; width: 47%; transition: bottom 450ms ease; }
.carnival-stage__timer { top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; padding: 0; border: 0; clip-path: inset(50%); white-space: nowrap; }
.carnival-rules-control { top: -9cqw; right: 0; }

.carnival-wheel-zone {
  position: relative;
  width: 100%;
  height: 98cqw;
  margin: 5cqw auto 0;
}
.carnival-wheel-zone__floor { display: none; }
.carnival-wheel-zone__base { position: absolute; top: 0; left: -4cqw; width: 100cqw; max-width: none; height: auto; pointer-events: none; }
.carnival-board,
.carnival-board--premium { position: absolute; top: 0; left: 0; width: 100%; height: 100%; aspect-ratio: auto; margin: 0; pointer-events: none; }
.carnival-board__disc {
  position: absolute;
  z-index: 2;
  top: 3cqw;
  left: -1cqw;
  width: 81cqw;
  height: 81cqw;
  transform: rotate(calc(var(--wheel-turn) * 45deg));
  transition: transform var(--wheel-step-duration, 70ms) linear;
}
.carnival-board__base { position: absolute; inset: 1px; width: calc(100% - 2px); height: calc(100% - 2px); transform: none; }
.carnival-board__grid,
.carnival-board--premium .carnival-board__grid {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  transform: none;
}
.carnival-board__cell {
  position: absolute;
  top: 50%;
  left: 50%;
  display: block;
  width: 22%;
  height: 22%;
  transform: translate(-50%, -50%) rotate(calc((var(--sector-index) - 1) * 45deg)) translateY(-28cqw);
}
.carnival-board__cell-bg { display: none; }
.carnival-board__cell-content { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.carnival-board__cell-content--currencies { transform: none; }
.carnival-board__currency-icons,
.carnival-board--premium .carnival-board__currency-icons {
  position: absolute;
  inset: 0;
  display: grid;
  width: 100%;
  height: 100%;
  grid-template-columns: 3.4cqw max-content;
  column-gap: 0.4cqw;
  row-gap: 0.65cqw;
  align-content: center;
  align-items: center;
  justify-content: center;
  justify-items: start;
  transform: none;
}
.carnival-board__currency-icons .carnival-board__reward-line { display: contents; }
.carnival-board__reward-icon,
.carnival-board--premium .carnival-board__reward-icon { width: 3.4cqw; height: 3.4cqw; }
.carnival-board__currency-icons strong,
.carnival-board--premium .carnival-board__currency-icons strong { color: #edf5ff; font-size: 3.8cqw; font-weight: 400; line-height: 1; text-align: left; white-space: nowrap; text-shadow: 0 1px 3px #0b1529; -webkit-text-stroke: 0; }
.carnival-board__currency-icons .carnival-board__multiplier { font-size: 3.4cqw; font-weight: 400; }
.carnival-board__mystery-chest,
.carnival-board--premium .carnival-board__mystery-chest { top: 50%; left: 50%; width: 82%; height: 80%; object-fit: contain; transform: translate(-50%, -50%); }
.carnival-board__max,
.carnival-board__mystery-price { display: none; }
.carnival-board__cell--active,
.carnival-board--premium .carnival-board__cell--active { filter: drop-shadow(0 0 0.8cqw #9cfaff); }
.carnival-board__pointer { position: absolute; z-index: 5; top: 9.4cqw; left: 37cqw; width: 61cqw; max-width: none; pointer-events: none; transform: rotate(24deg); transform-origin: 72% 45%; transition: transform 720ms cubic-bezier(0.22, 0.86, 0.3, 1); will-change: transform; }
.carnival-board__pointer--pulled { transform: rotate(0deg); transition-duration: 780ms; transition-timing-function: cubic-bezier(0.65, 0.05, 0.35, 1); }
.carnival-board__center { position: absolute; z-index: 6; top: 43cqw; left: 39.5cqw; width: 5.7cqw; pointer-events: none; transform: translate(-50%, -50%); }
.carnival-mode-switch,
.carnival-wheel-zone--normal .carnival-mode-switch,
.carnival-wheel-zone--premium .carnival-mode-switch {
  position: absolute;
  z-index: 7;
  top: 49cqw;
  right: auto;
  left: -23cqw;
  width: 18cqw;
  height: 18cqw;
  border: 0;
  border-radius: 50%;
  background: transparent;
}
.carnival-board__light-spine,
.carnival-board--premium .carnival-board__light-spine { position: absolute; inset: 0; width: 100%; height: 100%; transform: none; }
.carnival-mode-switch--ready { background: transparent; }
.carnival-board__go {
  position: absolute;
  z-index: 8;
  top: 74cqw;
  left: -20cqw;
  display: block;
  width: 19cqw;
  height: 19cqw;
  border: 0;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f8fcff, #728aaa 46%, #233655 71%, #080f20);
  box-shadow: 0 0 0 0.45cqw #a6bdd3, 0 0 0 0.85cqw #ff8dbf, 0 0 2cqw #e475db;
}
.carnival-board__button-spine,
.carnival-board--premium .carnival-board__button-spine { position: absolute; inset: -15%; width: 130%; height: 130%; }
.carnival-board__go--ready { background: transparent; box-shadow: none; }
.carnival-board__go--ready .carnival-board__button-copy { opacity: 0; }
.carnival-board__go-count {
  position: absolute;
  z-index: 4;
  bottom: 35%;
  left: 50%;
  color: #293548;
  font-size: 3.4cqw;
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 1px #fff;
  white-space: nowrap;
  pointer-events: none;
  transform: translateX(-50%);
}
.carnival-board__go-fallback,
.carnival-board--premium .carnival-board__go-fallback { position: absolute; top: 34%; left: 0; width: 100%; color: #293548; font-size: 3.5cqw; font-weight: 900; text-align: center; text-shadow: 0 1px #fff; transform: none; }
.carnival-board__ticket-row { display: none; }
.carnival-nodes {
  position: relative;
  z-index: 10;
  width: 94%;
  gap: 2.5cqw 5cqw;
  margin: 0 auto;
}
.carnival-node { aspect-ratio: 572 / 258; overflow: visible; }
.carnival-node__background { position: absolute; inset: 0; width: 100%; height: 100%; }
.carnival-node__gift { top: 3%; right: auto; left: 7%; width: 28%; height: 67%; }
.carnival-node__rewards { top: 19%; right: 3%; left: auto; width: 49%; gap: 0.3cqw; }
.carnival-node__rewards span { white-space: nowrap; }
.carnival-node__rewards img,
.carnival-node__rewards .carnival-node__vip-icon { width: 3.3cqw; height: 3.3cqw; }
.carnival-node__rewards strong,
.carnival-node__spin-reward strong { margin-left: 0.3cqw; font-size: 2.6cqw; }
.carnival-node__rewards strong b { font-size: 0.85em; font-weight: inherit; }
.carnival-node__spin-reward { display: none; }
.carnival-node__price-tag { right: 26%; bottom: 2%; width: 48%; height: 26%; border-radius: 999px; background: linear-gradient(#aaff73 0%, #54dc22 53%, #259c08 54%, #3cbb13 100%); box-shadow: inset 0 1px #ddffaf, 0 2px 1px #124715; color: #fff; font-size: 3.8cqw; text-shadow: 0 1px 2px #236018; }
.carnival-node__lock { width: 11%; }

@media (max-width: 1000px) {
  .carnival-modal__backdrop { padding: max(36px, env(safe-area-inset-top)) 8px max(20px, env(safe-area-inset-bottom)); }
  .carnival-modal { width: min(calc(100vw - 24px), calc((100svh - 70px) / 1.65)); }
  .carnival-progress { left: 79%; }
  .carnival-mode-switch,
  .carnival-wheel-zone--normal .carnival-mode-switch,
  .carnival-wheel-zone--premium .carnival-mode-switch,
  .carnival-board__go { left: -5cqw; }
}

@media (max-width: 600px) {
  .carnival-wheel-zone {
    height: 86cqw;
    transform: translate(5.7%, -1.5cqw) scale(0.8);
    transform-origin: 50% 0;
  }
  .carnival-progress { top: 59cqw; left: 82.5%; height: 50cqw; transform: translateY(18cqw) scale(0.86); transform-origin: top left; }
  .carnival-progress__milestone { right: -64%; }
  .carnival-progress__milestone img { right: 0; }
  .carnival-mode-switch,
  .carnival-wheel-zone--normal .carnival-mode-switch,
  .carnival-wheel-zone--premium .carnival-mode-switch {
    top: 56cqw;
    left: -18cqw;
    width: 28cqw;
    height: 28cqw;
  }
  .carnival-board__go { top: 83cqw; left: -11cqw; width: 26cqw; height: 26cqw; }
  .carnival-board__go-count { bottom: 43%; left: 43%; }
  .carnival-nodes { margin-top: 5cqw; }
}

.carnival-wheel-zone .carnival-rules-control {
  top: -4cqw;
  right: auto;
  left: -5cqw;
  z-index: 20;
}

.carnival-wheel-zone .carnival-rules-trigger {
  position: relative;
  isolation: isolate;
  width: 7.2cqw;
  min-width: 34px;
  border: 0.14cqw solid transparent;
  border-radius: 50%;
  background:
    radial-gradient(circle at 34% 27%, rgba(71, 88, 145, 0.98), rgba(24, 25, 59, 0.98) 62%, rgba(46, 15, 66, 0.98)) padding-box,
    linear-gradient(135deg, rgba(255, 248, 108, 0.76), rgba(164, 31, 253, 0.9) 48%, rgba(0, 245, 255, 0.78)) border-box;
  box-shadow:
    inset 0 0.14cqw 0 rgba(255, 255, 255, 0.22),
    inset 0 -0.22cqw 0.5cqw rgba(5, 6, 27, 0.6),
    0 0.38cqw 0.9cqw rgba(5, 4, 28, 0.52),
    0 0 1.15cqw rgba(164, 31, 253, 0.26);
  color: #fff86c;
  animation: carnival-rules-attention 3.2s ease-in-out 2;
  transition: border-color 180ms ease, box-shadow 180ms ease, filter 180ms ease, transform 180ms ease;
  will-change: filter, transform;
}

.carnival-wheel-zone .carnival-rules-trigger::before {
  position: absolute;
  z-index: -1;
  inset: -0.42cqw;
  border: max(1px, 0.08cqw) solid rgba(164, 31, 253, 0.44);
  border-radius: 50%;
  box-shadow: 0 0 0.7cqw rgba(164, 31, 253, 0.54), 0 0 1.25cqw rgba(0, 245, 255, 0.2);
  content: '';
  opacity: 0.78;
  pointer-events: none;
}

.carnival-wheel-zone .carnival-rules-trigger::after {
  position: absolute;
  inset: 0.24cqw;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 50%;
  background: radial-gradient(circle at 30% 24%, rgba(255, 255, 255, 0.1), transparent 48%);
  content: '';
  pointer-events: none;
}

.carnival-wheel-zone .carnival-rules-trigger__glyph {
  position: relative;
  z-index: 1;
  font-size: 4cqw;
  font-weight: 850;
  line-height: 1;
  text-shadow: 0 1px 0 rgba(20, 9, 51, 0.9), 0 0 0.65cqw rgba(255, 248, 108, 0.42);
}

.carnival-wheel-zone .carnival-rules-trigger:hover {
  filter: brightness(1.08);
  box-shadow:
    inset 0 0.14cqw 0 rgba(255, 255, 255, 0.28),
    inset 0 -0.22cqw 0.5cqw rgba(5, 6, 27, 0.6),
    0 0.38cqw 0.9cqw rgba(5, 4, 28, 0.52),
    0 0 1.35cqw rgba(0, 245, 255, 0.34);
  transform: translateY(-0.1cqw);
}

.carnival-wheel-zone .carnival-rules-trigger[aria-expanded='true'] {
  background:
    linear-gradient(145deg, rgba(51, 43, 95, 0.98), rgba(43, 20, 72, 0.98) 62%, rgba(69, 23, 71, 0.98)) padding-box,
    linear-gradient(135deg, rgba(255, 248, 108, 0.98), rgba(164, 31, 253, 0.98) 48%, rgba(0, 245, 255, 0.94)) border-box;
  box-shadow:
    inset 0 0.14cqw 0 rgba(255, 255, 255, 0.28),
    0 0 1.25cqw rgba(255, 248, 108, 0.28),
    0 0 1.8cqw rgba(164, 31, 253, 0.42),
    0 0.38cqw 0.9cqw rgba(5, 4, 28, 0.52);
}

.carnival-tour__shade rect {
  fill: rgba(4, 5, 18, 0.72);
}

.carnival-tour__focus {
  border-width: 1px;
  border-color: rgba(0, 245, 255, 0.92);
  border-radius: 10px;
  box-shadow:
    0 0 0 1px rgba(164, 31, 253, 0.48),
    0 0 9px rgba(0, 245, 255, 0.78),
    0 0 22px rgba(164, 31, 253, 0.42),
    inset 0 0 12px rgba(0, 245, 255, 0.08);
}

.carnival-tour__panel {
  width: min(420px, calc(100vw - 32px));
  padding: 22px 22px 18px;
  border-radius: 16px;
  background:
    linear-gradient(145deg, rgba(24, 29, 61, 0.985), rgba(13, 16, 39, 0.99) 58%, rgba(35, 15, 52, 0.985)) padding-box,
    linear-gradient(135deg, rgba(255, 248, 108, 0.55), rgba(164, 31, 253, 0.82) 46%, rgba(0, 245, 255, 0.68)) border-box;
  box-shadow:
    0 22px 58px rgba(0, 0, 0, 0.62),
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    inset 0 -1px 0 rgba(5, 5, 21, 0.72),
    0 0 28px rgba(164, 31, 253, 0.24);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.carnival-tour__panel::before {
  position: absolute;
  top: 0;
  left: 22px;
  width: 112px;
  height: 2px;
  border-radius: 999px;
  background: linear-gradient(90deg, #fff86c, #a41ffd 52%, #00f5ff);
  box-shadow: 0 0 10px rgba(164, 31, 253, 0.72);
  content: '';
}

.carnival-tour__close {
  top: 14px;
  right: 14px;
  width: 30px;
  height: 30px;
  border: 1px solid rgba(217, 184, 255, 0.18);
  border-radius: 9px;
  background: rgba(10, 12, 31, 0.58);
  box-shadow: inset 0 1px rgba(255, 255, 255, 0.1), 0 0 10px rgba(164, 31, 253, 0.18);
}

.carnival-tour__close:hover {
  border-color: rgba(255, 248, 108, 0.46);
  background: rgba(52, 25, 84, 0.74);
  filter: brightness(1.1);
  transform: translateY(-1px);
}

.carnival-tour__close img { width: 16px; height: 16px; }

.carnival-tour__step-row {
  min-height: 20px;
  padding-right: 38px;
  color: rgba(255, 255, 255, 0.52);
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.carnival-tour__dots { gap: 6px; }
.carnival-tour__dot {
  width: 9px;
  height: 9px;
  padding: 0;
  border: 1px solid rgba(217, 184, 255, 0.26);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.1);
  box-shadow: inset 0 1px rgba(255, 255, 255, 0.16);
  cursor: pointer;
  transition: width 180ms ease, border-color 180ms ease, background 180ms ease, box-shadow 180ms ease, transform 180ms ease;
}
.carnival-tour__dot:hover { border-color: rgba(0, 245, 255, 0.78); background: rgba(0, 245, 255, 0.16); transform: scale(1.12); }
.carnival-tour__dot.is-active {
  width: 24px;
  border-color: transparent;
  border-radius: 999px;
  background: linear-gradient(90deg, #fff86c, #a41ffd 54%, #00f5ff);
  box-shadow: 0 0 8px rgba(164, 31, 253, 0.56);
}

.carnival-tour__content { min-height: 126px; }
.carnival-tour-content-enter-active,
.carnival-tour-content-leave-active { transition: opacity 160ms ease, transform 190ms cubic-bezier(0.22, 0.72, 0.28, 1); }
.carnival-tour-content-enter-from { opacity: 0; transform: translateY(7px); }
.carnival-tour-content-leave-to { opacity: 0; transform: translateY(-5px); }

.carnival-tour__eyebrow {
  margin-top: 16px;
  color: #fff86c;
  font-size: 10px;
  font-weight: 950;
  letter-spacing: 0.16em;
}

.carnival-tour__title {
  margin-top: 7px;
  padding-right: 28px;
  color: #ffffff;
  font-size: 23px;
  line-height: 1.16;
  text-shadow: 0 2px 14px rgba(164, 31, 253, 0.2);
}

.carnival-tour__description {
  min-height: 48px;
  margin-top: 11px;
  color: rgba(255, 255, 255, 0.68);
  font-size: 13px;
  line-height: 1.55;
}

.carnival-tour__actions { gap: 11px; margin-top: 21px; }

.carnival-tour__button {
  height: 44px;
  border-radius: 12px;
  font-size: 13px;
  letter-spacing: 0.03em;
  outline: none;
}

.carnival-tour__button--back {
  border-color: rgba(217, 184, 255, 0.18);
  background: linear-gradient(180deg, rgba(33, 39, 78, 0.88), rgba(13, 16, 39, 0.9));
  box-shadow: inset 0 1px rgba(255, 255, 255, 0.08);
}

.carnival-tour__button--next {
  background:
    linear-gradient(180deg, rgba(164, 31, 253, 0.96), rgba(87, 0, 217, 0.98)) padding-box,
    linear-gradient(90deg, rgba(255, 248, 108, 0.62), rgba(217, 184, 255, 0.48), rgba(0, 245, 255, 0.58)) border-box;
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.28), 0 6px 16px rgba(87, 0, 217, 0.3);
}
.carnival-tour__button--next { gap: 8px; }
.carnival-tour__button-arrow { font-size: 18px; font-weight: 500; line-height: 1; transition: transform 180ms ease; }
.carnival-tour__button--next:hover .carnival-tour__button-arrow { transform: translateX(3px); }

.carnival-tour__button:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.carnival-tour__button:active:not(:disabled) { transform: translateY(0); }

.carnival-tour__button:focus-visible,
.carnival-tour__close:focus-visible,
.carnival-tour__dot:focus-visible {
  outline: 2px solid rgba(255, 248, 108, 0.82);
  outline-offset: 3px;
}

@media (max-width: 600px) {
  .carnival-wheel-zone .carnival-rules-control { top: -5cqw; left: -5cqw; }
  .carnival-wheel-zone .carnival-rules-trigger { width: 8.2cqw; }
  .carnival-wheel-zone .carnival-rules-trigger__glyph { font-size: 4.55cqw; }
  .carnival-tour__panel { width: calc(100vw - 24px); padding: 20px 18px 16px; border-radius: 14px; }
  .carnival-tour__panel::before { left: 18px; width: 92px; }
  .carnival-tour__close { top: 12px; right: 12px; width: 28px; height: 28px; border-radius: 8px; }
  .carnival-tour__title { font-size: 20px; }
  .carnival-tour__description { min-height: 44px; font-size: 12px; }
  .carnival-tour__content { min-height: 116px; }
  .carnival-tour__actions { margin-top: 17px; }
  .carnival-tour__button { height: 40px; }
}
</style>
