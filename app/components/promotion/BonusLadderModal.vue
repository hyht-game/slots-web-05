<script setup lang="ts">
import { isVisibleRewardType } from '~/constants/reward-types'
import type { BonusLadderNode } from '~/api/useActivityInfo'
import type { BonusLadderModal } from '~/mock/promotion-modals'
import type { SpineAssetSource } from '~/utils/spineWebcomponents'
import { REWARD_TYPE } from '~/constants/reward-types'
import {
  BONUS_LADDER_TITLE_SPINE_ASSET,
  disposeSpineElement,
  disposeSpineOverlay,
  ensureBodySpineOverlay,
  loadSpineRuntime,
  onViewportZoomProtectionChange,
  shouldReduceSpineForViewportZoom,
  waitForSpineElementReady,
} from '~/utils/spineWebcomponents'

const props = defineProps<{
  busy?: boolean
  buyingNodeId?: number | null
  claimingNodeId?: number | null
  modal: BonusLadderModal
  open: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  buy: [node: BonusLadderNode]
  claim: [node: BonusLadderNode]
  close: []
  countdownComplete: [modal: BonusLadderModal]
}>()

const DESIGN_WIDTH = 720
const HERO_HEIGHT = 282
const CARD_WIDTH = 291
const CARD_HEIGHT = 205
const NODE_STEP = 140
const PATH_TOP_OFFSET = 24
const PATH_BOTTOM_SPACE = 40
const SCALE_EPSILON = 0.002
const MODAL_CONTENT_SCALE = 0.92
const MODAL_POSITION_OFFSET_Y = 16
const TITLE_REFERENCE_CANVAS_SCALE = 7 / 6
const TITLE_CANVAS_SCALE = 1.35
const TITLE_CONTENT_ZOOM = 0.93
const TITLE_CONTENT_OFFSET_X = 0
const TITLE_POSITION_OFFSET_Y = -40

interface SpineBounds {
  x: number
  y: number
  width: number
  height: number
}

type BonusLadderSpineElement = HTMLElement & {
  bounds?: SpineBounds
  calculateAnimationViewport?: (animation?: unknown) => SpineBounds
}

const { setPageScrollLocked } = usePageScrollLock()

const { runDebounced } = useClickDebounce()
const modalFrameRef = ref<HTMLElement | null>(null)
// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: modalFrameRef,
  // 播放/领取过程中不允许关闭，与原 Esc 行为一致。
  onClose: () => { if (!props.busy) emit('close') },
})

const titleStageRef = ref<HTMLElement | null>(null)
const countdownSeconds = ref(0)
const modalScale = ref(getInitialModalScale())
const instanceId = useId().replace(/[^a-z0-9_-]/gi, '')
const titleOverlayId = `bonus-ladder-title-${instanceId}`

let titleElement: HTMLElement | null = null
let titleOverlayElement: HTMLElement | null = null
let titleMountId = 0
let countdownDeadline = 0
let countdownTimer: number | null = null
let fitFrame: number | null = null
let cleanupViewportZoomProtection: (() => void) | null = null

const nodes = computed(() => props.modal.nodes.slice().sort((left, right) => left.id - right.id))
const modalDesignHeight = computed(() => (
  HERO_HEIGHT
  + PATH_TOP_OFFSET
  + CARD_HEIGHT
  + Math.max(0, nodes.value.length - 1) * NODE_STEP
  + PATH_BOTTOM_SPACE
))
const modalFrameStyle = computed(() => ({
  width: `${DESIGN_WIDTH * modalScale.value}px`,
  height: `${modalDesignHeight.value * modalScale.value}px`,
  top: `${MODAL_POSITION_OFFSET_Y * modalScale.value}px`,
}))
const modalStageStyle = computed(() => ({
  width: `${DESIGN_WIDTH}px`,
  height: `${modalDesignHeight.value}px`,
  transform: `scale(${modalScale.value})`,
}))
const pathStyle = computed(() => ({
  height: `${modalDesignHeight.value - HERO_HEIGHT - PATH_TOP_OFFSET}px`,
  marginTop: `${PATH_TOP_OFFSET}px`,
}))
const railStyle = computed(() => ({
  height: `${Math.max(0, nodes.value.length - 1) * NODE_STEP}px`,
}))
const titleSpineStyle = {
  '--title-spine-canvas-size': `${TITLE_CANVAS_SCALE * 100}%`,
  '--title-spine-offset-x': `${((1 - TITLE_CANVAS_SCALE) / 2) * 100}%`,
  '--title-spine-offset-y': `${(((-24 + TITLE_POSITION_OFFSET_Y) / HERO_HEIGHT) + (TITLE_REFERENCE_CANVAS_SCALE - TITLE_CANVAS_SCALE) / 2) * 100}%`,
}
const countdownParts = computed(() => getCountdownParts(countdownSeconds.value))
const countdownLabel = computed(() => countdownParts.value.map(part => `${part.value}${part.unit}`).join(' '))

function getInitialModalScale() {
  if (!import.meta.client) return 0.5
  return calculateModalScale(window.innerWidth, window.innerHeight, HERO_HEIGHT + PATH_TOP_OFFSET + CARD_HEIGHT + 5 * NODE_STEP + PATH_BOTTOM_SPACE)
}

function calculateModalScale(viewportWidth: number, viewportHeight: number, designHeight = modalDesignHeight.value) {
  const compact = viewportWidth <= 1000
  const horizontalGap = compact ? 16 : 32
  const verticalGap = compact ? 16 : 28
  const widthScale = Math.max(0, viewportWidth - horizontalGap) / DESIGN_WIDTH
  if (compact) return Math.max(0.1, Math.min(1, widthScale) * MODAL_CONTENT_SCALE)

  return Math.max(0.1, Math.min(
    0.9,
    widthScale,
    Math.max(0, viewportHeight - verticalGap) / designHeight,
  ) * MODAL_CONTENT_SCALE)
}

function updateModalFit() {
  fitFrame = null
  if (!props.open) return
  const viewport = window.visualViewport
  const nextScale = calculateModalScale(
    viewport?.width ?? window.innerWidth,
    viewport?.height ?? window.innerHeight,
  )
  if (Math.abs(nextScale - modalScale.value) >= SCALE_EPSILON) modalScale.value = nextScale
}

function scheduleModalFit() {
  if (!import.meta.client) return
  if (fitFrame !== null) window.cancelAnimationFrame(fitFrame)
  fitFrame = window.requestAnimationFrame(updateModalFit)
}

function formatAmount(value: unknown) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '0'
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}

function formatPrice(value: unknown) {
  const amount = Number(value) / 100
  if (!Number.isFinite(amount)) return '$0.00'
  return `$${amount.toFixed(2)}`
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

function getRewardIcon(type: unknown) {
  const rewardType = Number(type)
  if (rewardType === REWARD_TYPE.GC) return '/icons/icon-gc.webp'
  if (rewardType === REWARD_TYPE.SC) return '/icons/icon-sc.webp'
  return ''
}

function getVisibleNodeRewards(node: BonusLadderNode) {
  return node.rewards.filter(reward => isVisibleRewardType(reward.type))
}

function getNodeStyle(index: number) {
  return {
    left: index % 2 === 0 ? '28px' : '400px',
    top: `${index * NODE_STEP}px`,
  }
}

function getNodeBackground(index: number) {
  const node = index === nodes.value.length - 1 && index > 0
    ? nodes.value[index - 1]
    : nodes.value[index]
  return node?.cost && node.cost > 0
    ? '/images/promos/bouns_ladder/bg-pay.webp'
    : '/images/promos/bouns_ladder/bg-free.webp'
}

function getNodeButtonLabel(node: BonusLadderNode) {
  if (node.claimed) return 'CLAIMED'
  if (node.claimable) return 'CLAIM'
  if (node.paid) return 'PAID'
  if (node.cost > 0) return formatPrice(node.cost)
  return 'FREE'
}

function getNodeActionAriaLabel(node: BonusLadderNode) {
  if (node.claimable) return `Claim node ${node.id} rewards`
  return `Purchase node ${node.id} for ${formatPrice(node.cost)}`
}

function isNodePending(node: BonusLadderNode) {
  return props.claimingNodeId === node.id || props.buyingNodeId === node.id
}

function isNodeActionable(node: BonusLadderNode) {
  if (props.busy || isNodePending(node) || node.claimed || node.locked) return false
  return node.claimable || (node.cost > 0 && !node.paid)
}

function shouldShowLock(node: BonusLadderNode) {
  return !node.claimed && !node.claimable && !node.paid
}

function handleNodeAction(node: BonusLadderNode) {
  if (!isNodeActionable(node)) return
  runDebounced(`bonus-ladder-node-${node.id}`, () => {
    if (node.claimable) emit('claim', node)
    else emit('buy', node)
  })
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

function createSpineElement(
  overlayId: string,
  asset: SpineAssetSource,
  fit: 'contain' | 'fill' = 'contain',
) {
  const element = document.createElement('spine-skeleton') as BonusLadderSpineElement
  element.setAttribute('overlay-id', overlayId)
  element.setAttribute('atlas', asset.atlasUrl)
  element.setAttribute('skeleton', asset.skeletonUrl)
  if (asset.animation) element.setAttribute('animation', asset.animation)
  if (asset.animationBounds) element.setAttribute('animation-bounds', asset.animationBounds)
  element.setAttribute('fit', fit)
  element.setAttribute('clip', 'false')
  element.setAttribute('start-when-visible', '')
  element.style.width = '100%'
  element.style.height = '100%'
  return element
}

function allowSpineOverlayOverflow(overlay: HTMLElement | null) {
  const renderingSurface = overlay?.shadowRoot?.querySelector<HTMLElement>('div')
  if (renderingSurface) renderingSurface.style.overflow = 'visible'
}

function fitSpineSetupPoseToHost(
  element: BonusLadderSpineElement,
  zoom = 1,
  offsetXRatio = 0,
  targetAspectRatio = 0,
  offsetYRatio = 0,
) {
  const bounds = element.calculateAnimationViewport?.()
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) return
  let fittedWidth = bounds.width
  let fittedHeight = bounds.height
  if (targetAspectRatio > 0) {
    if (fittedWidth / fittedHeight > targetAspectRatio) fittedWidth = fittedHeight * targetAspectRatio
    else fittedHeight = fittedWidth / targetAspectRatio
  }
  const width = fittedWidth / zoom
  const height = fittedHeight / zoom
  element.bounds = {
    x: bounds.x + (bounds.width - width) / 2 - width * offsetXRatio,
    y: bounds.y + (bounds.height - height) / 2 - height * offsetYRatio,
    width,
    height,
  }
}

function destroyTitleSpine() {
  titleMountId += 1
  disposeSpineElement(titleElement)
  titleElement = null
  disposeSpineOverlay(titleOverlayId, titleOverlayElement)
  titleOverlayElement = null
  titleStageRef.value?.replaceChildren()
}

async function mountTitleSpine() {
  if (!props.open || shouldReduceSpineForViewportZoom()) return
  const mountId = ++titleMountId
  try {
    await loadSpineRuntime()
    await nextTick()
    const stage = titleStageRef.value
    const frame = modalFrameRef.value
    if (mountId !== titleMountId || !props.open || !stage || !frame) return
    // Keep the renderer outside the scaled modal stage. The Spine runtime
    // already reads the transformed host rect, so nesting its canvas here
    // would apply the responsive scale twice.
    titleOverlayElement = ensureBodySpineOverlay(titleOverlayId, {
      attributes: {
        'overflow-bottom': 0.2,
        'overflow-left': 0.2,
        'overflow-right': 0.2,
        'overflow-top': 0.2,
      },
      className: 'bonus-ladder-modal__spine-overlay',
      parent: frame,
    })
    allowSpineOverlayOverflow(titleOverlayElement)
    const element = createSpineElement(titleOverlayId, BONUS_LADDER_TITLE_SPINE_ASSET)
    titleElement = element
    stage.appendChild(element)
    await waitForSpineElementReady(element)
    fitSpineSetupPoseToHost(element, TITLE_CONTENT_ZOOM, TITLE_CONTENT_OFFSET_X)
  } catch {
    if (mountId === titleMountId) destroyTitleSpine()
  }
}

function syncViewportZoomProtection() {
  if (!import.meta.client || !props.open) return
  destroyTitleSpine()
  if (shouldReduceSpineForViewportZoom()) return
  void nextTick(() => {
    void mountTitleSpine()
  })
}

watch(() => props.open, async (open) => {
  if (!import.meta.client) return
  if (!open) {
    stopCountdown()
    return
  }
  setPageScrollLocked(true)
  startCountdown()
  await nextTick()
  updateModalFit()
  void mountTitleSpine()
}, { immediate: true })

watch(() => [props.modal.endAt, props.modal.remainingSeconds], () => {
  if (props.open) startCountdown()
})

watch(() => nodes.value.length, () => {
  if (props.open) scheduleModalFit()
})

function handleBeforeLeave(element: Element) {
  element.querySelectorAll<HTMLElement>('.bonus-ladder-modal__title-stage')
    .forEach(stage => { stage.style.visibility = 'hidden' })
}

function handleAfterLeave() {
  if (props.open) return
  destroyTitleSpine()
  setPageScrollLocked(false)
  emit('afterLeave')
}

onMounted(() => {
  window.addEventListener('resize', scheduleModalFit)
  window.visualViewport?.addEventListener('resize', scheduleModalFit)
  cleanupViewportZoomProtection = onViewportZoomProtectionChange(syncViewportZoomProtection)
})

onBeforeUnmount(() => {
  if (fitFrame !== null) window.cancelAnimationFrame(fitFrame)
  window.removeEventListener('resize', scheduleModalFit)
  window.visualViewport?.removeEventListener('resize', scheduleModalFit)
  cleanupViewportZoomProtection?.()
  stopCountdown()
  destroyTitleSpine()
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="bonus-ladder-modal" appear @before-leave="handleBeforeLeave" @after-leave="handleAfterLeave">
      <div v-if="open" class="bonus-ladder-modal__backdrop promo-copy-locked">
        <section
          ref="modalFrameRef"
          class="app-modal-motion bonus-ladder-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Bonus Ladder"
          :style="modalFrameStyle"
          @click.stop
        >
          <button
            type="button"
            class="bonus-ladder-modal__close activity-modal-close"
            :aria-label="modal.closeLabel || 'Close Bonus Ladder'"
            :disabled="busy"
            @click="emit('close')"
          >
            <img src="/images/promos/checkIn/icon-close.svg" alt="" aria-hidden="true">
          </button>

          <div class="bonus-ladder-modal__scale-stage" :style="modalStageStyle">
            <header class="bonus-ladder-modal__hero">
              <div
                ref="titleStageRef"
                class="bonus-ladder-modal__title-stage"
                :style="titleSpineStyle"
                aria-hidden="true"
              ></div>
              <div
                class="bonus-ladder-modal__countdown"
                role="timer"
                :aria-label="`Activity time remaining: ${countdownLabel}`"
              >
                <span class="bonus-ladder-modal__countdown-parts" aria-hidden="true">
                  <span
                    v-for="part in countdownParts"
                    :key="part.unit"
                    class="bonus-ladder-modal__countdown-part"
                  >
                    <strong>{{ part.value }}</strong><small>{{ part.unit }}</small>
                  </span>
                </span>
              </div>
            </header>

            <div v-if="nodes.length" class="bonus-ladder-modal__path" :style="pathStyle" aria-label="Bonus Ladder reward path">
              <div class="bonus-ladder-modal__rail" :style="railStyle" aria-hidden="true"></div>

              <article
                v-for="(node, index) in nodes"
                :key="node.id"
                class="bonus-ladder-node"
                :class="{
                  'bonus-ladder-node--actionable': isNodeActionable(node),
                  'bonus-ladder-node--claimable': node.claimable && !node.claimed,
                  'bonus-ladder-node--claimed': node.claimed,
                  'bonus-ladder-node--paid': node.cost > 0,
                }"
                :style="getNodeStyle(index)"
              >
                <span class="bonus-ladder-node__step" aria-hidden="true">{{ index + 1 }}</span>

                <div class="bonus-ladder-node__card">
                  <img
                    :src="getNodeBackground(index)"
                    alt=""
                    class="bonus-ladder-node__background"
                    draggable="false"
                  >
                  <button
                    v-if="isNodeActionable(node)"
                    type="button"
                    class="bonus-ladder-node__card-action"
                    :aria-label="getNodeActionAriaLabel(node)"
                    @click="handleNodeAction(node)"
                  ></button>

                  <div
                    class="bonus-ladder-node__rewards"
                    :class="{ 'bonus-ladder-node__rewards--single': getVisibleNodeRewards(node).length === 1 }"
                  >
                    <div v-if="getVisibleNodeRewards(node)[0]" class="bonus-ladder-node__reward bonus-ladder-node__reward--primary">
                      <img :src="getRewardIcon(getVisibleNodeRewards(node)[0]?.type)" alt="" draggable="false">
                      <strong>{{ formatAmount(getVisibleNodeRewards(node)[0]?.num) }}</strong>
                    </div>
                    <div v-if="getVisibleNodeRewards(node).length > 1" class="bonus-ladder-node__reward bonus-ladder-node__reward--secondary">
                      <span v-for="(reward, rewardIndex) in getVisibleNodeRewards(node).slice(1)" :key="`${node.id}-${rewardIndex + 1}`">
                        <img :src="getRewardIcon(reward.type)" alt="" draggable="false">
                        <strong>{{ formatAmount(reward.num) }}</strong>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    class="bonus-ladder-node__button"
                    :class="{ 'bonus-ladder-node__button--disabled': !isNodeActionable(node) }"
                    :disabled="!isNodeActionable(node)"
                    @click.stop="handleNodeAction(node)"
                  >
                    <span v-if="isNodePending(node)" class="bonus-ladder-node__spinner"></span>
                    <template v-else>
                      <img v-if="shouldShowLock(node)" src="/images/promos/bouns_ladder/lock.svg" alt="" aria-hidden="true">
                      <svg v-else-if="node.claimed" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m5 12 4 4L19 6" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3" />
                      </svg>
                      <span>{{ getNodeButtonLabel(node) }}</span>
                    </template>
                  </button>
                </div>
              </article>

              <p class="bonus-ladder-modal__hint">
                Complete each step to unlock the next reward.
              </p>
            </div>

            <div v-else class="bonus-ladder-modal__empty">
              Loading your reward path...
            </div>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.bonus-ladder-modal__backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: grid;
  width: 100vw;
  min-height: 100vh;
  min-height: 100dvh;
  place-items: center;
  overflow: hidden;
  padding: 8px;
  background: rgba(1, 2, 8, 0.76);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.bonus-ladder-modal {
  position: relative;
  flex: none;
  overflow: visible;
  border: 0;
  background: transparent;
  font-family: InterLocal, Inter, Arial, sans-serif;
}

.bonus-ladder-modal__scale-stage {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  overflow: visible;
  transform-origin: left top;
}

:global(spine-overlay.bonus-ladder-modal__spine-overlay) {
  position: absolute !important;
  inset: 0 !important;
  z-index: 0 !important;
  display: block !important;
  width: 100% !important;
  height: 100% !important;
  pointer-events: none !important;
}

.bonus-ladder-modal__close {
  position: absolute;
  top: 4px;
  right: -2px;
  z-index: 20;
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 0;
  background: transparent;
  transition: filter 0.18s ease, transform 0.18s ease;
}

.bonus-ladder-modal__close img {
  width: 23px;
  height: 23px;
  filter: drop-shadow(0 2px 7px rgba(0, 0, 0, 0.65));
}

.bonus-ladder-modal__close:not(:disabled):hover {
  filter: brightness(1.18);
  transform: scale(1.08);
}

.bonus-ladder-modal__close:disabled {
  cursor: wait;
}

.bonus-ladder-modal__hero {
  position: relative;
  width: 720px;
  height: 282px;
}

.bonus-ladder-modal__title-stage,
.bonus-ladder-modal__title-stage :deep(.bonus-ladder-modal__spine-overlay),
.bonus-ladder-modal__title-stage :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.bonus-ladder-modal__title-stage {
  inset: auto;
  top: var(--title-spine-offset-y);
  left: var(--title-spine-offset-x);
  width: var(--title-spine-canvas-size);
  height: var(--title-spine-canvas-size);
  filter:
    drop-shadow(0 0 10px rgba(99, 235, 255, 0.34))
    drop-shadow(0 12px 18px rgba(127, 28, 255, 0.34));
}

.bonus-ladder-modal__countdown {
  position: absolute;
  top: 230px;
  left: 255px;
  z-index: 6;
  display: flex;
  width: 250px;
  height: 42px;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  letter-spacing: 0;
  pointer-events: none;
  text-shadow:
    0 2px 3px rgba(19, 5, 72, 0.72),
    0 0 5px rgba(126, 250, 255, 0.42);
  white-space: nowrap;
}

.bonus-ladder-modal__countdown-parts {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
}

.bonus-ladder-modal__countdown-part {
  display: inline-flex;
  align-items: baseline;
  gap: 1px;
  line-height: 1;
}

.bonus-ladder-modal__countdown-part strong {
  font-size: 22px;
  font-weight: 400;
}

.bonus-ladder-modal__countdown-part small {
  font-size: 15px;
  font-weight: 800;
}

.bonus-ladder-modal__path {
  position: relative;
  width: 720px;
}

.bonus-ladder-modal__rail {
  position: absolute;
  top: 103px;
  left: 357px;
  z-index: 0;
  width: 6px;
  border-radius: 999px;
  background: repeating-linear-gradient(
    to bottom,
    #73efff 0 13px,
    transparent 13px 24px
  );
  filter:
    drop-shadow(0 0 4px rgba(82, 231, 255, 0.92))
    drop-shadow(0 0 8px rgba(157, 69, 255, 0.48));
}

.bonus-ladder-node {
  position: absolute;
  z-index: 1;
  width: 291px;
  height: 205px;
}

.bonus-ladder-node__step {
  position: absolute;
  top: 77px;
  z-index: 9;
  display: grid;
  width: 52px;
  height: 52px;
  place-items: center;
  border: 2.5px solid transparent;
  border-radius: 50%;
  background:
    linear-gradient(90deg, #8c31e8 0%, #5112a8 50%, #210d72 100%) padding-box,
    linear-gradient(134.19deg, #fff6ff 15.49%, #ff8cf6 47.18%, #7befff 85.92%) border-box;
  box-shadow: 0 1px 4px rgba(255, 255, 255, 0.35) inset;
  color: #fff;
  font-size: 31px;
  font-weight: 900;
  line-height: 1;
  text-shadow: 0 2px 3px rgba(34, 0, 72, 0.55);
}

.bonus-ladder-node:nth-of-type(odd) .bonus-ladder-node__step {
  left: 306px;
}

.bonus-ladder-node:nth-of-type(even) .bonus-ladder-node__step {
  right: auto;
  left: -66px;
}

.bonus-ladder-node__card {
  position: absolute;
  inset: 0;
  isolation: isolate;
}

.bonus-ladder-node__background {
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  height: 100%;
  object-fit: fill;
  pointer-events: none;
  filter: drop-shadow(0 8px 13px rgba(23, 2, 62, 0.48));
}

.bonus-ladder-node--paid .bonus-ladder-node__background {
  filter:
    drop-shadow(0 0 8px rgba(255, 214, 32, 0.42))
    drop-shadow(0 8px 13px rgba(23, 2, 62, 0.48));
}

.bonus-ladder-node--claimable .bonus-ladder-node__background {
  animation: bonus-ladder-card-ready 1.65s ease-in-out infinite;
}

.bonus-ladder-node--claimed .bonus-ladder-node__card {
  filter: saturate(0.55) brightness(0.75);
}

.bonus-ladder-node__card-action {
  position: absolute;
  inset: 8px;
  z-index: 3;
  border: 0;
  border-radius: 28px;
  background: transparent;
  cursor: pointer;
}

.bonus-ladder-node__card-action:focus-visible {
  outline: 3px solid #7efaff;
  outline-offset: -7px;
}

.bonus-ladder-node__rewards {
  position: absolute;
  top: 45px;
  right: 42px;
  left: 67px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 10px;
  color: #fff;
  pointer-events: none;
  text-shadow:
    0 2px 2px rgba(29, 2, 77, 0.72),
    0 0 4px rgba(50, 13, 105, 0.44);
}

.bonus-ladder-node__rewards--single {
  top: 34px;
  bottom: 72px;
  justify-content: center;
}

.bonus-ladder-node__reward {
  display: flex;
  align-items: center;
}

.bonus-ladder-node__reward--primary {
  gap: 10px;
}

.bonus-ladder-node__reward--secondary {
  justify-content: flex-start;
  gap: 22px;
}

.bonus-ladder-node__reward--secondary > span {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
}

.bonus-ladder-node__reward img {
  width: 33px;
  height: 33px;
  flex: none;
  object-fit: contain;
  filter: drop-shadow(0 2px 3px rgba(25, 0, 63, 0.42));
}

.bonus-ladder-node__reward strong {
  font-size: 27px;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0;
  white-space: nowrap;
}

.bonus-ladder-node__button {
  position: absolute;
  bottom: 27px;
  left: 50%;
  z-index: 7;
  display: flex;
  width: 196px;
  height: 41px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transform: translateX(-50%);
  border: 2px solid rgba(198, 255, 116, 0.96);
  border-radius: 14px;
  background: linear-gradient(180deg, #62ff16 0%, #26d500 54%, #0dac00 100%);
  box-shadow:
    0 0 8px rgba(74, 255, 20, 0.48),
    inset 0 2px 2px rgba(255, 255, 255, 0.52),
    inset 0 -3px 5px rgba(4, 100, 0, 0.48),
    0 4px 6px rgba(27, 0, 65, 0.4);
  color: #fff;
  font-size: 26px;
  font-weight: 900;
  line-height: 1;
  text-shadow:
    0 2px 2px rgba(8, 77, 0, 0.76),
    0 0 3px rgba(14, 56, 0, 0.52);
  white-space: nowrap;
}

.bonus-ladder-node__button > img,
.bonus-ladder-node__button > svg {
  width: 25px;
  height: 25px;
  flex: none;
  object-fit: contain;
}

.bonus-ladder-node__button:not(:disabled):hover {
  filter: brightness(1.1) saturate(1.08);
}

.bonus-ladder-node__button--disabled {
  cursor: default;
  border-color: rgba(225, 232, 246, 0.72);
  background: linear-gradient(180deg, #aab4c9 0%, #7f899f 54%, #606a82 100%);
  box-shadow:
    inset 0 2px 2px rgba(255, 255, 255, 0.28),
    inset 0 -3px 5px rgba(35, 42, 61, 0.3),
    0 3px 6px rgba(4, 7, 20, 0.26);
  color: rgba(250, 252, 255, 0.92);
  text-shadow: 0 2px 2px rgba(25, 31, 48, 0.58);
}

.bonus-ladder-modal__hint {
  position: absolute;
  right: 54px;
  bottom: -2px;
  left: 54px;
  z-index: 4;
  margin: 0;
  color: rgba(220, 226, 255, 0.76);
  font-size: 20px;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  text-shadow: 0 2px 5px rgba(25, 2, 65, 0.72);
}

.bonus-ladder-node__spinner {
  width: 22px;
  height: 22px;
  border: 3px solid rgba(255, 255, 255, 0.42);
  border-top-color: #fff;
  border-radius: 50%;
  animation: bonus-ladder-spin 0.65s linear infinite;
}

.bonus-ladder-modal__empty {
  display: grid;
  width: 720px;
  height: 260px;
  place-items: center;
  color: rgba(255, 255, 255, 0.72);
  font-size: 22px;
  font-weight: 700;
}

.bonus-ladder-modal-enter-active,
.bonus-ladder-modal-leave-active {
  transition: opacity 0.24s ease;
}

.bonus-ladder-modal-enter-active .bonus-ladder-modal,
.bonus-ladder-modal-leave-active .bonus-ladder-modal {
  transition: opacity 0.22s ease, transform 0.32s cubic-bezier(0.2, 0.86, 0.2, 1);
}

.bonus-ladder-modal-enter-from,
.bonus-ladder-modal-leave-to,
.bonus-ladder-modal-enter-from .bonus-ladder-modal,
.bonus-ladder-modal-leave-to .bonus-ladder-modal {
  opacity: 0;
}

.bonus-ladder-modal-enter-from .bonus-ladder-modal,
.bonus-ladder-modal-leave-to .bonus-ladder-modal {
  transform: translateY(16px) scale(0.98);
}

@keyframes bonus-ladder-card-ready {
  0%, 100% {
    filter:
      drop-shadow(0 0 2px rgba(255, 87, 245, 0.5))
      drop-shadow(0 3px 6px rgba(23, 2, 62, 0.36));
  }
  50% {
    filter:
      brightness(1.1)
      drop-shadow(0 0 5px rgba(255, 114, 247, 0.78))
      drop-shadow(0 0 8px rgba(104, 222, 255, 0.36));
  }
}

@keyframes bonus-ladder-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 1000px) {
  .bonus-ladder-modal__close {
    top: 1px;
    right: -1px;
    width: 34px;
    height: 34px;
  }

  .bonus-ladder-modal__close img {
    width: 21px;
    height: 21px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bonus-ladder-node--claimable .bonus-ladder-node__background,
  .bonus-ladder-node__spinner {
    animation: none;
  }

  .bonus-ladder-modal-enter-active,
  .bonus-ladder-modal-leave-active,
  .bonus-ladder-modal-enter-active .bonus-ladder-modal,
  .bonus-ladder-modal-leave-active .bonus-ladder-modal {
    transition-duration: 0.01ms;
  }
}
</style>
