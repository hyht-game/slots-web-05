<script setup lang="ts">
import type { TreasureVaultModal } from '~/mock/promotion-modals'
import { TREASURE_VAULT_SPINE_ASSET, disposeSpineElement, disposeSpineOverlay, ensureBodySpineOverlay, loadSpineRuntime, onViewportZoomProtectionChange, shouldReduceSpineForViewportZoom, waitForSpineElementReady } from '~/utils/spineWebcomponents'

const props = defineProps<{
  busy?: boolean
  modal: TreasureVaultModal
  open: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  claim: [modal: TreasureVaultModal]
  close: []
  openBox: [modal: TreasureVaultModal]
  recharge: [modal: TreasureVaultModal]
}>()

type TreasureVaultTrackEntry = {
  animationEnd?: number
  listener?: { complete?: () => void }
}

type TreasureVaultSpineElement = HTMLElement & {
  state?: {
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => TreasureVaultTrackEntry | undefined
  }
}

const { setPageScrollLocked } = usePageScrollLock()

const panelRef = ref<HTMLElement | null>(null)
// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: panelRef,
  onClose: close,
})

const { runDebounced } = useClickDebounce()

const isCtaDisabled = computed(() => props.busy || props.modal.ctaDisabled || isMachineAnimationPlaying.value || isPoolRolling.value)
const shouldShowCtaIcon = computed(() => props.modal.ctaAction === 'claim')
const shouldShowRechargeShortcut = computed(() => props.modal.activated && !props.modal.canClaim && !props.modal.completed)
const shouldShowActions = computed(() => !isPoolRolling.value)
const primaryActionLabel = computed(() => props.modal.ctaAction === 'open-box' ? 'OPEN' : props.modal.ctaLabel)
const claimButtonAmountLabel = computed(() => props.modal.claimableRebateLabel.replace(/\s*SC\s*$/i, ''))
const activationPriceLabel = computed(() => props.modal.priceLabel.replace(/^Only\s*/i, '').trim())
const offerDescription = computed(() => props.modal.boxOpened && !props.modal.activated
  ? `Deposit ${activationPriceLabel.value} to unlock your ${props.modal.poolLabel} SC bonus. Get ${props.modal.initialRewardLabel} SC now and ${props.modal.rateLabel} back on purchases from your ${props.modal.reserveLabel} SC reserve.`
  : props.modal.description)
const isMachineClickable = computed(() => !props.modal.boxOpened && !props.busy && !isMachineAnimationPlaying.value && !isPoolRolling.value)

const treasureVaultSpineStageRef = ref<HTMLElement | null>(null)
const isTreasureVaultSpineReady = ref(false)
const isViewportZoomProtected = ref(false)
const isMachineAnimationPlaying = ref(false)
const isPoolRolling = ref(false)

const TREASURE_VAULT_SPINE_OVERLAY_ID = 'treasure-vault-modal-spine'
const TREASURE_VAULT_CLICK_ANIMATION = '2_Open'
const TREASURE_VAULT_PURCHASED_ANIMATION = '3_Open_Keep'

let treasureVaultSpineElement: TreasureVaultSpineElement | null = null
let treasureVaultSpineMountId = 0
let machineAnimationTimer: ReturnType<typeof setTimeout> | null = null
let openResultFallbackTimer: ReturnType<typeof setTimeout> | null = null
let pendingMachineClick = false
let waitingForOpenResult = false
let requestBecameBusy = false
let machineAnimationFinished = true
let activeSpineAnimation = ''
let cleanupViewportZoomProtection: (() => void) | null = null

function clearMachineAnimationTimer() {
  if (!machineAnimationTimer) return
  clearTimeout(machineAnimationTimer)
  machineAnimationTimer = null
}

function clearOpenResultFallbackTimer() {
  if (!openResultFallbackTimer) return
  clearTimeout(openResultFallbackTimer)
  openResultFallbackTimer = null
}

function resetPendingOpenResult() {
  clearOpenResultFallbackTimer()
  waitingForOpenResult = false
  requestBecameBusy = false
  if (!props.modal.boxOpened) isPoolRolling.value = false
}

function revealOpenResultWhenReady() {
  if (!waitingForOpenResult || !machineAnimationFinished || !props.modal.boxOpened) return false

  clearOpenResultFallbackTimer()
  waitingForOpenResult = false
  requestBecameBusy = false
  isPoolRolling.value = false
  return true
}

function setTreasureVaultStaticPose() {
  treasureVaultSpineElement?.state?.setAnimation?.(0, '1_Close', true)
  activeSpineAnimation = '1_Close'
}

function playPurchasedLoop() {
  const state = treasureVaultSpineElement?.state
  if (!state?.setAnimation) return false
  const animation = props.modal.activated ? '3_Open_Keep2' : TREASURE_VAULT_PURCHASED_ANIMATION
  if (activeSpineAnimation === animation) return true

  state.setAnimation(0, animation, true)
  activeSpineAnimation = animation
  return true
}

function syncTreasureVaultPlayback() {
  if (!treasureVaultSpineElement || isMachineAnimationPlaying.value) return
  if (props.modal.boxOpened) {
    playPurchasedLoop()
    return
  }
  if (activeSpineAnimation !== '1_Close') setTreasureVaultStaticPose()
}

function finishMachineAnimation() {
  clearMachineAnimationTimer()
  isMachineAnimationPlaying.value = false
  pendingMachineClick = false
  machineAnimationFinished = true
  activeSpineAnimation = ''
  revealOpenResultWhenReady()
  syncTreasureVaultPlayback()
}

function scheduleMachineAnimationFallback(trackEntry?: TreasureVaultTrackEntry) {
  clearMachineAnimationTimer()
  const animationSeconds = Number(trackEntry?.animationEnd)
  const fallbackMs = Number.isFinite(animationSeconds) && animationSeconds > 0
    ? Math.ceil(animationSeconds * 1000) + 100
    : 1800

  machineAnimationTimer = setTimeout(finishMachineAnimation, fallbackMs)
}

function playMachineClickAnimation() {
  const state = treasureVaultSpineElement?.state
  if (!state?.setAnimation) {
    pendingMachineClick = true
    isMachineAnimationPlaying.value = true
    scheduleMachineAnimationFallback()
    return false
  }

  pendingMachineClick = false
  isMachineAnimationPlaying.value = true
  const trackEntry = state.setAnimation(0, TREASURE_VAULT_CLICK_ANIMATION, false)
  activeSpineAnimation = TREASURE_VAULT_CLICK_ANIMATION
  if (trackEntry) {
    trackEntry.listener = {
      ...trackEntry.listener,
      complete: finishMachineAnimation,
    }
  }
  scheduleMachineAnimationFallback(trackEntry)
  return true
}

function clearTreasureVaultSpine() {
  clearMachineAnimationTimer()
  disposeSpineElement(treasureVaultSpineElement)
  treasureVaultSpineElement = null
  activeSpineAnimation = ''
  disposeSpineOverlay(TREASURE_VAULT_SPINE_OVERLAY_ID)
  treasureVaultSpineStageRef.value?.replaceChildren()
  isTreasureVaultSpineReady.value = false
}

function destroyTreasureVaultSpine() {
  const interruptedOpeningAnimation = props.open && waitingForOpenResult && !machineAnimationFinished
  treasureVaultSpineMountId += 1
  pendingMachineClick = false
  isMachineAnimationPlaying.value = false
  clearTreasureVaultSpine()
  if (interruptedOpeningAnimation) {
    machineAnimationFinished = true
    revealOpenResultWhenReady()
  }
}

async function mountTreasureVaultSpine() {
  if (!import.meta.client || !props.open) return
  if (shouldReduceSpineForViewportZoom()) {
    isViewportZoomProtected.value = true
    destroyTreasureVaultSpine()
    isTreasureVaultSpineReady.value = true
    return
  }

  const mountId = ++treasureVaultSpineMountId

  try {
    await loadSpineRuntime()
    await nextTick()

    const stage = treasureVaultSpineStageRef.value
    if (mountId !== treasureVaultSpineMountId || !props.open || !stage) return

    if (treasureVaultSpineElement) clearTreasureVaultSpine()
    if (mountId !== treasureVaultSpineMountId || !props.open) return

    ensureBodySpineOverlay(TREASURE_VAULT_SPINE_OVERLAY_ID, {
      className: 'vault-scene__spine-overlay',
      maxDevicePixelRatio: 2,
      parent: stage,
    })

    const element = document.createElement('spine-skeleton') as TreasureVaultSpineElement
    element.setAttribute('overlay-id', TREASURE_VAULT_SPINE_OVERLAY_ID)
    element.setAttribute('atlas', TREASURE_VAULT_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', TREASURE_VAULT_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation-bounds', TREASURE_VAULT_SPINE_ASSET.animationBounds)
    element.setAttribute('fit', 'contain')
    element.setAttribute('clip', 'false')
    element.setAttribute('padding', '0')
    element.setAttribute('spinner', '')
    element.setAttribute('start-when-visible', '')
    element.style.width = '100%'
    element.style.height = '100%'

    treasureVaultSpineElement = element
    stage.appendChild(element)

    await waitForSpineElementReady(element)
    if (mountId !== treasureVaultSpineMountId || !props.open) return
    setTreasureVaultStaticPose()
    isTreasureVaultSpineReady.value = true
    if (pendingMachineClick) playMachineClickAnimation()
    else syncTreasureVaultPlayback()
  } catch {
    if (mountId === treasureVaultSpineMountId) {
      clearTreasureVaultSpine()
      isTreasureVaultSpineReady.value = true
    }
  }
}

function handleMachineClick() {
  if (!isMachineClickable.value) return

  isPoolRolling.value = true
  waitingForOpenResult = true
  requestBecameBusy = false
  machineAnimationFinished = false
  clearOpenResultFallbackTimer()
  openResultFallbackTimer = setTimeout(() => {
    if (!props.modal.boxOpened && !props.busy) resetPendingOpenResult()
  }, 12000)
  pendingMachineClick = true
  playMachineClickAnimation()
  emit('openBox', props.modal)
}

function close() {
  if (props.busy) return
  emit('close')
}

function handleAfterLeave() {
  destroyTreasureVaultSpine()
  resetPendingOpenResult()
  setPageScrollLocked(false)
  emit('afterLeave')
}

function handlePrimaryAction() {
  if (isCtaDisabled.value) return

  if (props.modal.ctaAction === 'open-box') {
    handleMachineClick()
    return
  }

  if (props.modal.ctaAction === 'recharge') {
    emit('recharge', props.modal)
    return
  }

  if (props.modal.ctaAction === 'claim' && props.modal.canClaim) {
    runDebounced('treasure-vault-claim', () => emit('claim', props.modal))
  }
}

async function handleRechargeShortcut() {
  if (props.busy) return
  emit('close')
  await navigateTo('/recharge')
}

function syncViewportZoomProtection() {
  if (!import.meta.client) return

  const shouldProtect = shouldReduceSpineForViewportZoom()
  isViewportZoomProtected.value = shouldProtect

  if (shouldProtect) {
    destroyTreasureVaultSpine()
    isTreasureVaultSpineReady.value = true
    return
  }

  if (props.open) {
    isTreasureVaultSpineReady.value = false
    destroyTreasureVaultSpine()
    void nextTick(() => {
      if (props.open && !shouldReduceSpineForViewportZoom()) void mountTreasureVaultSpine()
    })
  }
}

watch(() => props.open, open => {
  if (!import.meta.client) return
  if (open) {
    setPageScrollLocked(true)
    isViewportZoomProtected.value = shouldReduceSpineForViewportZoom()
    if (isViewportZoomProtected.value) {
      destroyTreasureVaultSpine()
      isTreasureVaultSpineReady.value = true
      return
    }
    // Start after the modal transition so the canvas measures its final position.
  } else {
    isPoolRolling.value = false
  }
}, { immediate: true })

watch(() => props.modal.boxOpened, (boxOpened, previousBoxOpened) => {
  if (boxOpened && previousBoxOpened === false) {
    revealOpenResultWhenReady()
  }
  if (import.meta.client && props.open) syncTreasureVaultPlayback()
})

watch(() => props.modal.activated, () => {
  if (!import.meta.client || !props.open) return
  syncTreasureVaultPlayback()
})

watch(() => props.busy, (busy, previousBusy) => {
  if (!waitingForOpenResult) return
  if (busy) requestBecameBusy = true
  if (previousBusy && !busy && requestBecameBusy && !props.modal.boxOpened) {
    resetPendingOpenResult()
  }
})

onMounted(() => {
  if (!import.meta.client) return
  cleanupViewportZoomProtection = onViewportZoomProtectionChange(syncViewportZoomProtection)
})

onUnmounted(() => {
  if (!import.meta.client) return
  cleanupViewportZoomProtection?.()
  cleanupViewportZoomProtection = null
  clearOpenResultFallbackTimer()
  destroyTreasureVaultSpine()
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-enter="mountTreasureVaultSpine" @after-leave="handleAfterLeave">
      <div v-if="open" class="vault-backdrop" @click.self="close">
        <section ref="panelRef" class="vault-scene app-modal-motion" role="dialog" aria-modal="true" aria-label="SC Treasure Vault" :aria-busy="busy">
          <button class="vault-scene__close activity-modal-close" type="button" :aria-label="modal.closeLabel || 'Close treasure vault'" :disabled="busy" @click="close">
            <img src="/images/daily-checkin/close.webp" alt="">
          </button>
          <div class="vault-scene__hero">
            <div ref="treasureVaultSpineStageRef" class="vault-scene__animation" :class="{ 'vault-scene__animation--loading': !isTreasureVaultSpineReady }" aria-hidden="true"></div>
            <button v-if="isMachineClickable" class="vault-scene__chest-hit" type="button" aria-label="Open SC Treasure Vault" @click="handleMachineClick"></button>
            <span v-if="!isTreasureVaultSpineReady" class="vault-scene__loading" role="status">Loading vault…</span>
            <span v-else-if="isViewportZoomProtected" class="vault-scene__loading">SC TREASURE VAULT</span>
          </div>
          <div class="vault-scene__content" aria-live="polite">
            <p class="vault-scene__description">{{ isPoolRolling ? 'Opening your vault…' : offerDescription }}</p>
            <div class="vault-scene__actions">
              <button type="button" class="vault-scene__action" :disabled="isCtaDisabled || !shouldShowActions" :aria-busy="busy" @click="handlePrimaryAction">
                <img v-if="shouldShowCtaIcon" src="/icons/icon-sc.webp" alt="">
                <span v-if="busy || isPoolRolling">Please wait…</span>
                <span v-else-if="modal.ctaAction === 'claim'">GET {{ claimButtonAmountLabel }} SC</span>
                <span v-else>{{ primaryActionLabel }}</span>
              </button>
              <button v-if="shouldShowRechargeShortcut" type="button" class="vault-scene__shortcut" :disabled="busy" @click="handleRechargeShortcut">Visit Shop</button>
            </div>
          </div>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.vault-backdrop { position:fixed; inset:0; z-index:160; display:flex; align-items:center; justify-content:center; padding:16px 12px; background:rgba(0,0,0,.7); overflow:auto; }
.vault-scene { position:relative; width:min(760px,calc(100vw - 24px),calc((100dvh - 48px) * 1.05)); flex:none; container-type:inline-size; color:#fff; text-align:center; }
.vault-scene:focus { outline:none !important; }
.vault-scene__close { position:absolute; top:10%; right:1%; z-index:4; }
.vault-scene__hero { position:relative; width:100%; aspect-ratio:2022 / 1423; }
.vault-scene__animation { position:absolute; left:-15%; top:-12%; width:120%; height:120%; pointer-events:none; transition:opacity .2s ease; }
.vault-scene__animation--loading { opacity:0; }
.vault-scene__animation :deep(spine-skeleton) { display:block; width:100%; height:100%; }
.vault-scene__animation :deep(spine-overlay) { pointer-events:none; }
.vault-scene__chest-hit { position:absolute; left:23%; top:48%; width:54%; height:35%; background:transparent; border:0; cursor:pointer; border-radius:12px; }
.vault-scene__chest-hit:focus-visible { outline:2px solid #e7cb89; outline-offset:4px; }
.vault-scene__loading { position:absolute; inset:0; display:grid; place-items:center; color:#e8d4a5; font-size:3cqw; }
.vault-scene__content { position:relative; z-index:2; padding:2cqw 7cqw 0; }
.vault-scene__description { margin:0 auto 4cqw; color:#e4dfeb; font-size:2.8cqw; line-height:1.45; font-weight:400; max-width:100%; text-wrap:pretty; }
.vault-scene__actions { display:flex; align-items:center; flex-direction:column; gap:1.5cqw; }
.vault-scene__action { display:flex; align-items:center; justify-content:center; gap:1cqw; width:36cqw; min-height:9cqw; padding:1cqw 2cqw; background:transparent url('/images/savings-safari/button-blue.webp') center / 100% 100% no-repeat; border:0; color:#fff; font-family:var(--font-body),sans-serif; font-size:3.4cqw; font-weight:500; line-height:1.2; cursor:pointer; transition:transform .18s ease,filter .18s ease; }
.vault-scene__action img { width:4.6cqw; height:4.6cqw; object-fit:contain; flex:none; }
.vault-scene__action:not(:disabled):hover { transform:translateY(-2px); }
.vault-scene__action:not(:disabled):active { transform:scale(.97); }
.vault-scene__action:disabled { filter:grayscale(.65) brightness(.75); color:#ffffffa6; cursor:not-allowed; }
.vault-scene__shortcut { border:0; background:none; color:#c8b2ee; font-size:2.2cqw; text-decoration:underline; text-underline-offset:3px; padding:8px 12px; }
.vault-scene__action:focus-visible, .vault-scene__shortcut:focus-visible { outline:2px solid #fff; outline-offset:3px; }
@media (max-width:767px) { .vault-scene__description { font-size:3.4cqw; } .vault-scene__action { width:43cqw; min-height:11cqw; font-size:4cqw; } .vault-scene__action img { width:5.5cqw; height:5.5cqw; } .vault-scene__shortcut { font-size:3.2cqw; } .vault-scene__close { right:0; top:7%; } }
@media (prefers-reduced-motion:reduce) { .vault-scene__animation, .vault-scene__action { transition:none; } }
</style>
