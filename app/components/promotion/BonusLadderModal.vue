<script setup lang="ts">
import BonusLadderFinalFrame from '~/components/promotion/BonusLadderFinalFrame.vue'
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
const instanceId = useId().replace(/[^a-z0-9_-]/gi, '')
const titleOverlayId = `bonus-ladder-title-${instanceId}`

let titleElement: HTMLElement | null = null
let titleOverlayElement: HTMLElement | null = null
let titleMountId = 0
let countdownDeadline = 0
let countdownTimer: number | null = null
let cleanupViewportZoomProtection: (() => void) | null = null

const nodes = computed(() => props.modal.nodes.slice().sort((left, right) => left.id - right.id))
const countdownParts = computed(() => getCountdownParts(countdownSeconds.value))
const countdownLabel = computed(() => countdownParts.value.map(part => `${part.value}${part.unit}`).join(' '))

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
  if (rewardType === REWARD_TYPE.GC) return '/images/bonus-ladder/coin-gc.webp'
  if (rewardType === REWARD_TYPE.SC) return '/images/bonus-ladder/coin-sc.webp'
  return ''
}

function getVisibleNodeRewards(node: BonusLadderNode) {
  return node.rewards.filter(reward => isVisibleRewardType(reward.type))
}

function getNodeStyle(index: number) {
  const row = Math.floor(index / 2)
  const col = row % 2 === 0 ? index % 2 : 1 - index % 2
  return { gridColumn: String(col + 1), gridRow: String(row + 1) }
}

function getNodeButtonLabel(node: BonusLadderNode) {
  if (node.claimed) return 'CLAIMED'
  if (node.claimable) return node.cost === 0 ? 'FREE' : 'CLAIM'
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
  const element = document.createElement('spine-skeleton')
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
    titleOverlayElement = ensureBodySpineOverlay(titleOverlayId, {
      attributes: {
        'overflow-bottom': 0.2,
        'overflow-left': 0.2,
        'overflow-right': 0.2,
        'overflow-top': 0.2,
      },
      className: 'bonus-ladder-modal__spine-overlay',
      parent: stage,
    })
    allowSpineOverlayOverflow(titleOverlayElement)
    const element = createSpineElement(titleOverlayId, BONUS_LADDER_TITLE_SPINE_ASSET)
    titleElement = element
    stage.appendChild(element)
    await waitForSpineElementReady(element)
    if (mountId !== titleMountId || !props.open) return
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
}, { immediate: true })

watch(() => [props.modal.endAt, props.modal.remainingSeconds], () => {
  if (props.open) startCountdown()
})

function handleAfterLeave() {
  if (props.open) return
  destroyTitleSpine()
  setPageScrollLocked(false)
  emit('afterLeave')
}

onMounted(() => {
  cleanupViewportZoomProtection = onViewportZoomProtectionChange(syncViewportZoomProtection)
})

onBeforeUnmount(() => {
  cleanupViewportZoomProtection?.()
  stopCountdown()
  destroyTitleSpine()
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-enter="mountTitleSpine" @after-leave="handleAfterLeave">
      <div v-if="open" class="ladder-backdrop">
        <section ref="modalFrameRef" class="ladder" role="dialog" aria-modal="true" aria-label="Bonus Ladder">
          <button class="ladder__close activity-modal-close" :disabled="busy" aria-label="Close Bonus Ladder" @click="emit('close')"><img src="/images/daily-checkin/close.webp" alt=""></button>
          <header class="ladder__hero"><div ref="titleStageRef" class="ladder__animation" aria-hidden="true"></div></header>
          <div class="ladder__grid">
            <article
              v-for="(node,index) in nodes"
              :key="node.id"
              class="ladder__card"
              :class="{
                'ladder__card--actionable': isNodeActionable(node),
                'ladder__card--final': index === nodes.length - 1,
                'ladder__card--claimed': node.claimed,
              }"
              :style="getNodeStyle(index)"
              :role="isNodeActionable(node) ? 'button' : undefined"
              :tabindex="isNodeActionable(node) ? 0 : undefined"
              :aria-label="isNodeActionable(node) ? getNodeActionAriaLabel(node) : undefined"
              @click="handleNodeAction(node)"
              @keydown.enter.prevent="handleNodeAction(node)"
              @keydown.space.prevent="handleNodeAction(node)"
            >
              <img class="ladder__plate" :src="index === nodes.length - 1 ? '/images/bonus-ladder/card-final.webp' : '/images/bonus-ladder/card.webp'" alt="">
              <BonusLadderClaimableFrame v-if="node.claimable && !node.claimed && index !== nodes.length - 1" />
              <BonusLadderFinalFrame
                v-if="index === nodes.length - 1 && node.claimable && !node.claimed"
                class="ladder__final-animation"
              />
              <div class="ladder__rewards">
                <div v-for="reward in getVisibleNodeRewards(node)" :key="reward.type" class="ladder__reward"><img :src="getRewardIcon(reward.type)" alt=""><span>{{ formatAmount(reward.num) }}</span></div>
              </div>
              <button class="ladder__button" :class="{'ladder__button--paid':node.cost > 0}" :disabled="!isNodeActionable(node)" :aria-label="getNodeActionAriaLabel(node)" @click.stop="handleNodeAction(node)">{{ isNodePending(node) ? 'WAIT…' : getNodeButtonLabel(node) }}</button>
              <img v-if="index < nodes.length - 1" class="ladder__arrow" :class="index % 2 ? 'ladder__arrow--down' : Math.floor(index / 2) % 2 ? 'ladder__arrow--left' : 'ladder__arrow--right'" src="/images/bonus-ladder/arrow.webp" alt="">
            </article>
          </div>
          <p v-if="countdownSeconds > 0" class="ladder__timer" role="timer">{{ countdownLabel }}</p>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
<style scoped>
.ladder-backdrop { position:fixed; inset:0; z-index:160; overflow:auto; display:flex; padding:24px 20px; background:#000b; }
.ladder { position:relative; margin:auto; flex:none; width:min(660px,calc(100vw - 40px),calc((100dvh - 48px) * .72)); container-type:inline-size; color:white; }
.ladder:focus { outline:none!important; }
.ladder__close { position:absolute; right:0; top:22%; z-index:5; }
.ladder__hero { position:relative; height:42cqw; }
.ladder__animation { position:absolute; inset:-8% -5% 0; }
.ladder__animation :deep(spine-skeleton) { display:block; width:100%; height:100%; }
.ladder__grid { display:grid; grid-template-columns:repeat(2,31cqw); grid-auto-rows:27cqw; column-gap:10cqw; row-gap:9cqw; justify-content:center; padding-bottom:3cqw; }
.ladder__card { position:relative; isolation:isolate; }
.ladder__card--actionable { cursor:pointer; }
.ladder__card--actionable:focus-visible { outline:2px solid #fff; outline-offset:4px; border-radius:3cqw; }
.ladder__plate { position:absolute; inset:0; width:100%; height:100%; z-index:-1; }
.ladder__card--final .ladder__plate { width:148%; max-width:none; height:138%; top:-28%; }
.ladder__final-animation { position:absolute; width:176%; height:163%; top:calc(-40.5% - 1px); left:calc(-15% + 1px); z-index:-1; pointer-events:none; }
.ladder__final-animation :deep(spine-skeleton) { display:block; width:100%; height:100%; }
.ladder__rewards { position:absolute; z-index:2; inset:2cqw 3cqw 8cqw; display:flex; flex-direction:column; justify-content:center; gap:1.5cqw; }
.ladder__reward { display:flex; align-items:center; gap:2cqw; font-family:var(--font-body),sans-serif; font-weight:400; font-size:4cqw; line-height:1; }
.ladder__reward img { width:6cqw; height:6cqw; object-fit:contain; }
.ladder__button { position:absolute; z-index:3; bottom:-2cqw; left:10%; width:80%; height:8cqw; padding:0 1cqw .5cqw; border:0; background:transparent url('/images/savings-safari/button-blue.webp') center/100% 100% no-repeat; color:white; font-family:var(--font-display-condensed),sans-serif; font-size:4.8cqw; line-height:1; cursor:pointer; text-shadow:0 2px 2px #0006; transition:transform .18s cubic-bezier(.2,.8,.2,1); }
.ladder__button--paid { background-image:url('/images/savings-safari/button-green.webp'); }
.ladder__button:disabled { cursor:default; filter:saturate(.6) brightness(.8); }
.ladder__card--actionable:hover .ladder__button,
.ladder__button:not(:disabled):hover { transform:translateY(-2px); }
.ladder__button:focus-visible { outline:2px solid white; outline-offset:3px; }
.ladder__card--claimed .ladder__rewards { opacity:.6; }
.ladder__arrow { position:absolute; width:6cqw; height:6cqw; object-fit:contain; pointer-events:none; }
.ladder__arrow--right { right:-8cqw; top:10cqw; }
.ladder__arrow--left { left:-8cqw; top:10cqw; transform:rotate(180deg); }
.ladder__arrow--down { bottom:-8.5cqw; left:calc(50% - 3cqw); transform:rotate(90deg); }
.ladder__timer { text-align:center; font-size:2.5cqw; color:#cbb8e1; margin:3cqw 0 0; font-variant-numeric:tabular-nums; }
@media(max-width:767px) { .ladder { width:calc(100vw - 40px); } }
</style>
