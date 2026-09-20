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
  skeleton?: {
    setToSetupPose?: () => void
  }
  state?: {
    clearTrack?: (trackIndex: number) => void
    setAnimation?: (trackIndex: number, animationName: string, loop: boolean) => TreasureVaultTrackEntry | undefined
    setEmptyAnimation?: (trackIndex: number, mixDuration?: number) => unknown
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

const isCtaDisabled = computed(() => props.busy || props.modal.ctaDisabled)
const shouldShowCtaIcon = computed(() => props.modal.ctaAction === 'claim' && props.modal.canClaim && !isCtaDisabled.value)
const shouldShowRechargeShortcut = computed(() => props.modal.activated && !props.modal.canClaim && !props.modal.completed)
const shouldShowPurchaseBenefit = computed(() => !props.modal.activated && ['open-box', 'recharge'].includes(props.modal.ctaAction))
const shouldShowActions = computed(() => !isPoolRolling.value)
const primaryActionLabel = computed(() => props.modal.ctaAction === 'open-box' ? 'OPEN' : props.modal.ctaLabel)
const claimButtonAmountLabel = computed(() => props.modal.claimableRebateLabel.replace(/\s*SC\s*$/i, ''))
const activationPriceLabel = computed(() => props.modal.priceLabel.replace(/^Only\s*/i, '').trim())
const revealedPoolChars = computed(() => String(props.modal.poolLabel || '').split(''))
const machineAmountLabel = computed(() => {
  if (!props.modal.boxOpened || isPoolRolling.value) return ''
  return props.modal.activated
    ? claimButtonAmountLabel.value
    : props.modal.initialRewardLabel
})
const isMachineClickable = computed(() => !props.modal.boxOpened && !props.busy && !isMachineAnimationPlaying.value)

const treasureVaultSpineStageRef = ref<HTMLElement | null>(null)
const isTreasureVaultSpineReady = ref(false)
const isViewportZoomProtected = ref(false)
const isMachineAnimationPlaying = ref(false)
const isPoolRolling = ref(false)
const poolRevealNonce = ref(0)
const rollingDigits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0']
const rollingColumns = [0, 1, 2]

const TREASURE_VAULT_SPINE_OVERLAY_ID = 'treasure-vault-modal-spine'
const TREASURE_VAULT_CLICK_ANIMATION = 'animation'
const TREASURE_VAULT_PURCHASED_ANIMATION = 'animation2'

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
  poolRevealNonce.value += 1
  return true
}

function setTreasureVaultStaticPose() {
  const element = treasureVaultSpineElement
  if (!element) return

  if (element.state?.clearTrack) element.state.clearTrack(0)
  else element.state?.setEmptyAnimation?.(0, 0)
  element.skeleton?.setToSetupPose?.()
  activeSpineAnimation = 'setup'
}

function playPurchasedLoop() {
  const state = treasureVaultSpineElement?.state
  if (!state?.setAnimation) return false
  if (activeSpineAnimation === TREASURE_VAULT_PURCHASED_ANIMATION) return true

  state.setAnimation(0, TREASURE_VAULT_PURCHASED_ANIMATION, true)
  activeSpineAnimation = TREASURE_VAULT_PURCHASED_ANIMATION
  return true
}

function syncTreasureVaultPlayback() {
  if (!treasureVaultSpineElement || isMachineAnimationPlaying.value) return
  if (props.modal.boxOpened) {
    playPurchasedLoop()
    return
  }
  if (activeSpineAnimation !== 'setup') setTreasureVaultStaticPose()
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
      className: 'vault-modal__spine-overlay',
      maxDevicePixelRatio: 2,
      parent: stage,
    })

    const element = document.createElement('spine-skeleton') as TreasureVaultSpineElement
    element.setAttribute('overlay-id', TREASURE_VAULT_SPINE_OVERLAY_ID)
    element.setAttribute('atlas', TREASURE_VAULT_SPINE_ASSET.atlasUrl)
    element.setAttribute('skeleton', TREASURE_VAULT_SPINE_ASSET.skeletonUrl)
    element.setAttribute('animation-bounds', TREASURE_VAULT_SPINE_ASSET.animationBounds || 'animation,animation2')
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

  if (props.modal.ctaAction === 'claim') {
    runDebounced('treasure-vault-claim', () => emit('claim', props.modal))
  }
}

async function handleRechargeShortcut() {
  if (props.busy) return
  emit('close')
  await navigateTo('/recharge')
}

function handleBackdropClick(event: MouseEvent) {
  if (!props.busy && event.target === event.currentTarget) close()
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && props.open && !props.busy) close()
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
    void mountTreasureVaultSpine()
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
  window.addEventListener('keydown', handleKeydown)
  cleanupViewportZoomProtection = onViewportZoomProtectionChange(syncViewportZoomProtection)
})

onUnmounted(() => {
  if (!import.meta.client) return
  window.removeEventListener('keydown', handleKeydown)
  cleanupViewportZoomProtection?.()
  cleanupViewportZoomProtection = null
  clearOpenResultFallbackTimer()
  destroyTreasureVaultSpine()
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-leave="handleAfterLeave">
      <div
        v-if="open"
        class="vault-backdrop promo-copy-locked"
        @click="handleBackdropClick"
        @copy.prevent
        @cut.prevent
        @contextmenu.prevent
        @dragstart.prevent
      >
        <div class="app-modal-motion vault-modal-motion vault-modal-static" @click.stop>
          <section ref="panelRef" class="vault-modal" aria-modal="true" role="dialog" :aria-label="modal.closeLabel || 'SC Treasure Vault'">
            <button
              type="button"
              class="vault-modal__close activity-modal-close"
              :aria-label="modal.closeLabel || 'Close treasure vault'"
              :disabled="busy"
              @click="close"
            >
              <img src="/images/promos/checkIn/icon-close.svg" alt="" class="vault-modal__close-icon" />
            </button>

            <button
              type="button"
              class="vault-modal__machine"
              :class="{
                'vault-modal__machine--clickable': isMachineClickable,
                'vault-modal__machine--playing': isMachineAnimationPlaying,
              }"
              :aria-label="modal.boxOpened ? 'Treasure vault opened' : 'Open SC Treasure Vault'"
              :aria-busy="busy || isMachineAnimationPlaying"
              :disabled="!isMachineClickable"
              @click="handleMachineClick"
            >
              <span
                ref="treasureVaultSpineStageRef"
                class="vault-modal__stage"
                :class="{ 'vault-modal__stage--loading': !isTreasureVaultSpineReady }"
                aria-hidden="true"
              ></span>

              <span class="vault-modal__pool" aria-live="polite">
                <span v-if="!modal.boxOpened && !isPoolRolling" class="vault-modal__pool-question">?</span>
                <span v-else-if="isPoolRolling" class="vault-modal__pool-reels" aria-label="Revealing reward">
                  <span
                    v-for="column in rollingColumns"
                    :key="column"
                    class="vault-modal__pool-reel-window"
                    :style="{ '--reel-delay': `${column * -115}ms` }"
                    aria-hidden="true"
                  >
                    <span class="vault-modal__pool-reel">
                      <span v-for="(digit, digitIndex) in rollingDigits" :key="`${column}-${digitIndex}`">{{ digit }}</span>
                    </span>
                  </span>
                </span>
                <span v-else :key="poolRevealNonce" class="vault-modal__pool-result" :aria-label="modal.poolLabel">
                  <span
                    v-for="(char, index) in revealedPoolChars"
                    :key="`${poolRevealNonce}-${index}-${char}`"
                    :style="{ '--char-delay': `${index * 45}ms` }"
                  >{{ char }}</span>
                </span>
              </span>

              <span v-if="machineAmountLabel" class="vault-modal__machine-amount" aria-label="`${machineAmountLabel} SC`">
                {{ machineAmountLabel }}
              </span>
            </button>

            <div class="vault-modal__copy">
              <div
                v-if="shouldShowActions"
                class="vault-modal__actions"
                :class="{ 'vault-modal__actions--with-shortcut': shouldShowRechargeShortcut }"
              >
                <button
                  type="button"
                  class="vault-modal__cta"
                  :class="{
                    'vault-modal__cta--claim': modal.ctaAction === 'claim',
                    'vault-modal__cta--disabled': isCtaDisabled,
                  }"
                  :aria-busy="busy"
                  :disabled="isCtaDisabled"
                  @click="handlePrimaryAction"
                >
                  <span v-if="busy" class="vault-modal__spinner" aria-hidden="true"></span>
                  <img v-else-if="shouldShowCtaIcon" src="/icons/icon-sc.webp" alt="" class="vault-modal__cta-icon" aria-hidden="true" />
                  <span v-if="busy" class="sr-only">Loading</span>
                  <span v-else-if="modal.ctaAction === 'claim'" class="vault-modal__cta-text vault-modal__cta-text--claim">
                    <span>GET</span><span>{{ claimButtonAmountLabel }}</span><span>SC</span>
                  </span>
                  <span v-else class="vault-modal__cta-text">{{ primaryActionLabel }}</span>
                </button>

                <button
                  v-if="shouldShowRechargeShortcut"
                  type="button"
                  class="vault-modal__cta vault-modal__cta--shortcut"
                  :disabled="busy"
                  @click="handleRechargeShortcut"
                >
                  <span class="vault-modal__cta-text">BUY</span>
                </button>
              </div>
              <div v-else class="vault-modal__actions vault-modal__actions--placeholder" aria-hidden="true"></div>

              <p v-if="shouldShowPurchaseBenefit" class="vault-modal__description vault-modal__description--benefit">
                <template v-if="modal.boxOpened && !modal.activated">
                  Recharge <strong class="vault-modal__activation-price">{{ activationPriceLabel }}</strong> to activate.<br />
                </template>
                Get <strong>{{ modal.initialRewardLabel }} SC</strong> now, plus
                <strong class="vault-modal__rate">{{ modal.rateLabel }}</strong> back from your
                <span class="vault-modal__reserve">
                  <img src="/icons/icon-sc.webp" alt="" aria-hidden="true" />
                  <strong>{{ modal.reserveLabel }} SC reserve</strong>
                </span>
                on every purchase.
              </p>
              <p v-else class="vault-modal__description">{{ modal.description }}</p>
            </div>
          </section>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.vault-backdrop {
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
  padding: 10px;
  background: rgba(1, 2, 8, 0.7);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.vault-modal-motion {
  display: flex;
  width: min(620px, calc(100vw - 32px), calc(68vh - 102px));
  width: min(620px, calc(100vw - 32px), calc(68dvh - 102px));
  align-items: center;
  justify-content: center;
}

.vault-modal {
  position: relative;
  width: 100%;
  overflow: visible;
  color: #fff;
  text-align: center;
}

.vault-modal__close {
  position: absolute;
  top: 2.5%;
  right: 3.5%;
  z-index: 20;
  display: inline-flex;
  width: clamp(30px, 5.5vw, 40px);
  aspect-ratio: 1;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  transition: transform 180ms ease, filter 180ms ease;
}

.vault-modal__close:not(:disabled):hover {
  filter: brightness(1.18);
  transform: scale(1.08);
}

.vault-modal__close-icon {
  display: block;
  width: 62%;
  height: 62%;
  filter: drop-shadow(0 3px 8px rgba(0, 0, 0, 0.55));
}

.vault-modal__machine {
  position: relative;
  top: -42px;
  left: 10px;
  display: block;
  width: 100%;
  aspect-ratio: 750 / 1100;
  overflow: visible;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: default;
  transform: none;
  -webkit-tap-highlight-color: transparent;
}

.vault-modal__machine--clickable {
  cursor: pointer;
}

.vault-modal__machine--clickable::after {
  content: '';
  position: absolute;
  left: 15%;
  top: 40%;
  z-index: 5;
  width: 70%;
  height: 54%;
  border-radius: 46% 46% 18% 18%;
}

.vault-modal__stage,
.vault-modal__stage :deep(.vault-modal__spine-overlay),
.vault-modal__stage :deep(spine-overlay),
.vault-modal__stage :deep(spine-skeleton) {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}

.vault-modal__stage {
  z-index: 1;
  pointer-events: none;
  transition: opacity 180ms ease;
}

.vault-modal__stage :deep(.vault-modal__spine-overlay),
.vault-modal__stage :deep(spine-overlay) {
  z-index: 1;
}

.vault-modal__stage :deep(spine-skeleton) {
  z-index: 2;
}

.vault-modal__stage :deep(canvas) {
  display: block;
  width: 100% !important;
  height: 100% !important;
}

.vault-modal__stage--loading {
  opacity: 0;
}

.vault-modal__pool,
.vault-modal__machine-amount {
  position: absolute;
  left: 50%;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff4a4;
  font-family: 'AntonLocal', Impact, sans-serif;
  font-weight: 400;
  line-height: 1;
  pointer-events: none;
  text-shadow:
    0 2px 0 #7b278f,
    0 0 8px rgba(255, 223, 87, 0.82),
    0 0 16px rgba(255, 55, 220, 0.58);
  transform: translateX(-50%);
}

.vault-modal__pool {
  top: 26.25%;
  left: 46.8%;
  width: 42%;
  height: 9.2%;
  font-size: clamp(32px, 7.3vw, 52px);
}

.vault-modal__pool-question {
  transform: translateY(-2%);
}

.vault-modal__pool-reels,
.vault-modal__pool-result {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.01em;
}

.vault-modal__pool-reel-window {
  display: block;
  width: 0.55em;
  height: 0.92em;
  overflow: hidden;
}

.vault-modal__pool-reel {
  display: flex;
  flex-direction: column;
  animation: vault-number-roll 560ms linear infinite;
  animation-delay: var(--reel-delay);
  will-change: transform;
}

.vault-modal__pool-reel > span {
  display: block;
  height: 0.92em;
  line-height: 0.92em;
}

.vault-modal__pool-result > span {
  display: inline-block;
  animation: vault-result-land 420ms cubic-bezier(0.2, 0.84, 0.26, 1.2) both;
  animation-delay: var(--char-delay);
}

.vault-modal__machine-amount {
  top: 84.15%;
  left: 36.8%;
  width: 22%;
  height: 7%;
  font-size: clamp(21px, 5.1vw, 36px);
}

@keyframes vault-number-roll {
  from { transform: translate3d(0, 0, 0); }
  to { transform: translate3d(0, -9.2em, 0); }
}

@keyframes vault-result-land {
  0% { opacity: 0; transform: translateY(0.4em) scale(0.72); }
  64% { opacity: 1; transform: translateY(-0.04em) scale(1.08); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}

.vault-modal__copy {
  position: relative;
  z-index: 10;
  margin-top: -10px;
}

.vault-modal__description {
  max-width: 620px;
  min-height: 2.5em;
  margin: 0 auto;
  color: #fff;
  font-family: Inter, sans-serif;
  font-size: clamp(14px, 2.5vw, 18px);
  font-weight: 650;
  line-height: 1.35;
  text-shadow: 0 3px 12px rgba(0, 0, 0, 0.9);
}

.vault-modal__description strong,
.vault-modal__rate,
.vault-modal__reserve {
  color: #7efa65;
  font-weight: 800;
}

.vault-modal__rate {
  color: #ffe66a;
}

.vault-modal__activation-price {
  color: #ffe66a !important;
}

.vault-modal__reserve {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
}

.vault-modal__reserve img {
  width: 1.12em;
  height: 1.12em;
  object-fit: contain;
}

.vault-modal__actions {
  display: inline-flex;
  width: min(360px, 80vw);
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 0;
}

.vault-modal__actions--placeholder {
  min-height: 60px;
  pointer-events: none;
  visibility: hidden;
}

.vault-modal__actions + .vault-modal__description {
  margin-top: 22px;
}

.vault-modal__cta {
  position: relative;
  display: inline-flex;
  min-width: min(300px, 74vw);
  min-height: 60px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  overflow: hidden;
  padding: 0 24px;
  border: 1px solid rgba(196, 248, 255, 0.85);
  border-radius: 18px;
  background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
  box-shadow:
    -2px 1px 12px rgba(25, 223, 255, 0.42),
    2px 1px 13px rgba(243, 36, 210, 0.46),
    inset 0 2px 4px rgba(255, 255, 255, 0.35);
  color: #fff;
  font-family: Inter, sans-serif;
  font-size: clamp(19px, 3.2vw, 25px);
  font-weight: 800;
  line-height: 1;
  cursor: pointer;
  text-transform: uppercase;
  transition: filter 180ms ease, transform 180ms ease;
}

.vault-modal__cta:not(:disabled):hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.vault-modal__cta-text,
.vault-modal__cta-icon,
.vault-modal__spinner {
  position: relative;
  z-index: 2;
}

.vault-modal__cta-text--claim {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  white-space: nowrap;
}

.vault-modal__cta-icon {
  display: block;
  width: 30px;
  height: 30px;
  object-fit: contain;
}

.vault-modal__actions--with-shortcut .vault-modal__cta {
  width: calc((100% - 12px) / 2);
  min-width: 0;
  flex: 0 0 calc((100% - 12px) / 2);
  padding-inline: 16px;
  font-size: clamp(18px, 3vw, 23px);
}

.vault-modal__cta--shortcut {
  background: linear-gradient(94deg, rgba(6, 48, 87, 0.98), rgba(23, 19, 71, 0.98) 50%, rgba(64, 9, 56, 0.96));
}

.vault-modal__cta--disabled,
.vault-modal__cta:disabled {
  border-color: rgba(169, 195, 222, 0.5);
  background: linear-gradient(96.2deg, #414a6a 0%, #654c79 50.98%, #474062 98.04%);
  box-shadow:
    inset 0 1px 3px rgba(255, 255, 255, 0.16),
    0 3px 9px rgba(111, 88, 167, 0.22),
    0 5px 10px rgba(5, 5, 12, 0.38);
  color: rgba(255, 255, 255, 0.82);
  cursor: not-allowed;
}

.vault-modal__spinner {
  width: 1.05em;
  height: 1.05em;
  border: 0.13em solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  border-radius: 50%;
  animation: vault-action-spin 720ms linear infinite;
}

@keyframes vault-action-spin {
  to { transform: rotate(360deg); }
}

@media (min-width: 1001px) and (max-height: 980px) {
  .vault-modal-motion {
    width: min(620px, calc(100vw - 32px), calc((100vh - 170px) * 0.6818));
    width: min(620px, calc(100vw - 32px), calc((100dvh - 170px) * 0.6818));
  }

  .vault-modal__machine {
    top: 0;
  }

  .vault-modal__copy {
    margin-top: -22px;
  }

  .vault-modal__actions--placeholder,
  .vault-modal__cta {
    min-height: 52px;
  }

  .vault-modal__actions + .vault-modal__description {
    margin-top: 14px;
  }
}

@media (max-width: 1000px) {
  .vault-backdrop {
    padding: 6px;
  }

  .vault-modal-motion {
    width: min(calc(100vw - 64px), calc((100vh - 72px) * 0.56));
    width: min(calc(100vw - 64px), calc((100dvh - 72px) * 0.56));
    width: min(calc(100vw - 64px), calc((100svh - 80px) * 0.56));
    max-height: calc(100vh - 72px);
    max-height: calc(100dvh - 72px);
    max-height: calc(100svh - 80px);
  }

  .vault-modal__close {
    top: 2.8%;
    right: 2.2%;
    width: clamp(29px, 8.4vw, 34px);
  }

  .vault-modal__machine {
    top: -30px;
    left: 6px;
    transform: none;
  }

  .vault-modal__pool {
    top: 26.25%;
    font-size: clamp(27px, 8.2vw, 34px);
  }

  .vault-modal__machine-amount {
    top: 84.15%;
    font-size: clamp(18px, 6.1vw, 24px);
  }

  .vault-modal__copy {
    margin-top: -10px;
  }

  .vault-modal__description {
    max-width: 342px;
    min-height: 3.8em;
    font-size: clamp(13px, 4vw, 15px);
    line-height: 1.32;
  }

  .vault-modal__actions {
    width: min(210px, 60vw);
    gap: 8px;
    margin-top: 0;
  }

  .vault-modal__actions--placeholder {
    min-height: 52px;
  }

  .vault-modal__actions + .vault-modal__description {
    margin-top: 16px;
  }

  .vault-modal__cta {
    min-width: min(196px, 56vw);
    min-height: 52px;
    padding-inline: 16px;
    border-radius: 15px;
    font-size: clamp(16px, 4.7vw, 20px);
  }

  .vault-modal__actions--with-shortcut .vault-modal__cta {
    width: calc((100% - 8px) / 2);
    flex-basis: calc((100% - 8px) / 2);
    min-width: 0;
    padding-inline: 10px;
    font-size: clamp(16px, 4.7vw, 19px);
  }

  .vault-modal__cta-icon {
    width: 26px;
    height: 26px;
  }

}

@media (prefers-reduced-motion: reduce) {
  .vault-modal__pool-reel,
  .vault-modal__pool-result > span,
  .vault-modal__spinner {
    animation-duration: 1ms !important;
    animation-iteration-count: 1 !important;
  }
}
</style>
