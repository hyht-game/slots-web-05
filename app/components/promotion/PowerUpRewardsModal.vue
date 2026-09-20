<script setup lang="ts">
import type { PowerUpRewardStep, PowerUpRewardsModal } from '~/mock/promotion-modals'

const props = defineProps<{
  busy?: boolean
  modal: PowerUpRewardsModal
  open: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  close: []
}>()

type RewardSide = 'left' | 'right'
type RewardDirection = 'left' | 'right'

interface RewardRow {
  id: string
  direction?: RewardDirection
  left?: PowerUpRewardStep
  right?: PowerUpRewardStep
  vertical?: RewardSide
  verticalTarget?: PowerUpRewardStep
}

const { setPageScrollLocked } = usePageScrollLock()

const panelRef = ref<HTMLElement | null>(null)
// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => props.open,
  panel: panelRef,
  onClose: () => { if (!claimingStepId.value) close() },
})

const { claimRewardBox } = useRewardBox()
const { authUserKey } = useAuth()
const { runDebounced } = useClickDebounce()
const claimedIds = ref<string[]>([...props.modal.initialClaimedIds])
const claimingStepId = ref<string | null>(null)

const claimedIdSet = computed(() => new Set(claimedIds.value))
const currentStepIndex = computed(() => props.modal.steps.findIndex(step => !claimedIdSet.value.has(step.id)))

const rewardRows = computed<RewardRow[]>(() => {
  const steps = props.modal.steps

  return [
    { id: 'power-row-1', left: steps[0], right: steps[1], direction: 'right', vertical: 'right', verticalTarget: steps[2] },
    { id: 'power-row-2', left: steps[3], right: steps[2], direction: 'left', vertical: 'left', verticalTarget: steps[4] },
    { id: 'power-row-3', left: steps[4], right: steps[5], direction: 'right', vertical: 'right', verticalTarget: steps[6] },
    { id: 'power-row-4', left: steps[7], right: steps[6], direction: 'left', vertical: 'left', verticalTarget: steps[8] },
    { id: 'power-row-5', left: steps[8], right: steps[9], direction: 'right', vertical: 'right', verticalTarget: steps[10] },
    { id: 'power-row-6', right: steps[10] },
  ]
})

function close() {
  if (claimingStepId.value) return
  emit('close')
}

function handleAfterLeave() {
  setPageScrollLocked(false)
  emit('afterLeave')
}

function getStepIndex(step?: PowerUpRewardStep) {
  return step ? props.modal.steps.findIndex(item => item.id === step.id) : -1
}

function isStepClaimed(step?: PowerUpRewardStep) {
  return Boolean(step && claimedIdSet.value.has(step.id))
}

function isStepCurrent(step?: PowerUpRewardStep) {
  return getStepIndex(step) === currentStepIndex.value
}

function isStepLocked(step?: PowerUpRewardStep) {
  if (!step || isStepClaimed(step)) return false
  return !isStepCurrent(step)
}

function isConnectorClaimed(row: RewardRow) {
  const sourceStep = row.direction === 'left' ? row.right : row.left
  return Boolean(row.direction && sourceStep && isStepClaimed(sourceStep))
}

function isVerticalConnectorClaimed(row: RewardRow) {
  if (!row.vertical || !row.verticalTarget) return false
  const sourceStep = row.vertical === 'left' ? row.left : row.right
  return Boolean(sourceStep && isStepClaimed(sourceStep))
}

function getActionLabel(step?: PowerUpRewardStep) {
  if (!step) return ''
  if (claimingStepId.value === step.id) return 'CLAIMING...'
  return isStepCurrent(step) && step.type === 'free' ? 'CLAIM' : step.actionLabel
}

function getBatteryImage(side: RewardSide) {
  return side === 'left' ? props.modal.batteryLeftImage : props.modal.batteryRightImage
}

async function claimFreeReward(step: PowerUpRewardStep) {
  claimingStepId.value = step.id

  try {
    await claimRewardBox({ animate: true, force: true, silent: true, userKey: authUserKey.value })
    claimedIds.value = [...claimedIds.value, step.id]
  } catch {
    // Reward box errors are already handled by the shared API state.
  } finally {
    claimingStepId.value = null
  }
}

async function handleRewardAction(step?: PowerUpRewardStep) {
  if (!step || props.busy || claimingStepId.value || isStepLocked(step) || isStepClaimed(step)) return

  if (step.type === 'paid') {
    close()
    await navigateTo(props.modal.paymentPath)
    return
  }

  runDebounced('power-up-claim', () => {
    void claimFreeReward(step)
  })
}

function handleBackdropClick(event: MouseEvent) {
  if (!claimingStepId.value && event.target === event.currentTarget) close()
}

watch(() => props.open, open => {
  if (!import.meta.client) return
  if (open) setPageScrollLocked(true)
}, { immediate: true })

onMounted(() => {
  if (!import.meta.client) return
})

onUnmounted(() => {
  if (!import.meta.client) return
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-leave="handleAfterLeave">
      <div
        v-if="open"
        class="power-up-backdrop promo-copy-locked"
        @click="handleBackdropClick"
        @copy.prevent
        @cut.prevent
        @contextmenu.prevent
        @dragstart.prevent
      >
        <div class="app-modal-motion power-up-modal-motion" @click.stop>
          <section ref="panelRef" class="power-up-modal" aria-modal="true" role="dialog" :aria-label="modal.closeLabel || 'Power up rewards'">
          <button
            type="button"
            class="power-up-modal__close activity-modal-close"
            :aria-label="modal.closeLabel || 'Close power up rewards'"
            :disabled="Boolean(claimingStepId)"
            @click="close"
          >
            <img src="/images/promos/checkIn/icon-close.svg" alt="关闭" class="power-up-modal__close-icon" />
          </button>

          <img :src="modal.titleImage" alt="Power Up Rewards" class="power-up-modal__title" draggable="false">

          <div class="power-up-map">
            <div
              v-for="row in rewardRows"
              :key="row.id"
              class="power-up-row"
              :class="[
                row.direction ? `power-up-row--${row.direction}` : '',
                row.vertical ? `power-up-row--vertical-${row.vertical}` : '',
                isVerticalConnectorClaimed(row) ? 'power-up-row--vertical-claimed' : '',
              ]"
            >
              <span
                v-if="row.vertical"
                class="power-up-vertical-arrow"
                :class="[
                  `power-up-vertical-arrow--${row.vertical}`,
                  isVerticalConnectorClaimed(row) ? 'power-up-vertical-arrow--claimed' : '',
                ]"
              >
                <img :src="modal.arrowIcon" alt="" draggable="false">
              </span>

              <div class="power-up-cell">
                <template v-if="row.left">
                  <div
                    class="power-up-battery"
                    :class="{
                      'power-up-battery--claimed': isStepClaimed(row.left),
                      'power-up-battery--locked': isStepLocked(row.left),
                      'power-up-battery--current': isStepCurrent(row.left),
                    }"
                  >
                    <img :src="getBatteryImage('left')" alt="" class="power-up-battery__image" draggable="false">
                    <div v-if="!isStepClaimed(row.left)" class="power-up-battery__amount">
                      <span>
                        <img src="/icons/icon-gc.webp" alt="GC" draggable="false">
                        {{ row.left.amountGc }}
                      </span>
                      <span>
                        <img src="/icons/icon-sc.webp" alt="SC" draggable="false">
                        {{ row.left.amountSc }}
                      </span>
                    </div>
                  </div>

                  <button
                    v-if="!isStepClaimed(row.left)"
                    type="button"
                    class="power-up-action"
                    :class="{
                      'power-up-action--locked': isStepLocked(row.left),
                      'power-up-action--current': isStepCurrent(row.left),
                    }"
                    :disabled="busy || isStepLocked(row.left) || Boolean(claimingStepId)"
                    @click="handleRewardAction(row.left)"
                  >
                    <span v-if="claimingStepId === row.left.id" class="power-up-action__spinner" aria-hidden="true"></span>
                    <span v-else>{{ getActionLabel(row.left) }}</span>
                    <img v-if="isStepLocked(row.left)" :src="modal.lockIcon" alt="" draggable="false">
                  </button>
                  <div v-else class="power-up-action-placeholder"></div>
                </template>
              </div>

              <div
                class="power-up-connector"
                :class="[
                  row.direction ? `power-up-connector--${row.direction}` : 'power-up-connector--empty',
                  isConnectorClaimed(row) ? 'power-up-connector--claimed' : '',
                ]"
              >
                <template v-if="row.direction">
                  <span class="power-up-connector__line"></span>
                  <span class="power-up-connector__arrow">
                    <img :src="modal.arrowIcon" alt="" draggable="false">
                  </span>
                </template>
              </div>

              <div class="power-up-cell">
                <template v-if="row.right">
                  <div
                    class="power-up-battery"
                    :class="{
                      'power-up-battery--claimed': isStepClaimed(row.right),
                      'power-up-battery--locked': isStepLocked(row.right),
                      'power-up-battery--current': isStepCurrent(row.right),
                    }"
                  >
                    <img :src="getBatteryImage('right')" alt="" class="power-up-battery__image" draggable="false">
                    <div v-if="!isStepClaimed(row.right)" class="power-up-battery__amount">
                      <span>
                        <img src="/icons/icon-gc.webp" alt="GC" draggable="false">
                        {{ row.right.amountGc }}
                      </span>
                      <span>
                        <img src="/icons/icon-sc.webp" alt="SC" draggable="false">
                        {{ row.right.amountSc }}
                      </span>
                    </div>
                  </div>

                  <button
                    v-if="!isStepClaimed(row.right)"
                    type="button"
                    class="power-up-action"
                    :class="{
                      'power-up-action--locked': isStepLocked(row.right),
                      'power-up-action--current': isStepCurrent(row.right),
                    }"
                    :disabled="busy || isStepLocked(row.right) || Boolean(claimingStepId)"
                    @click="handleRewardAction(row.right)"
                  >
                    <span v-if="claimingStepId === row.right.id" class="power-up-action__spinner" aria-hidden="true"></span>
                    <span v-else>{{ getActionLabel(row.right) }}</span>
                    <img v-if="isStepLocked(row.right)" :src="modal.lockIcon" alt="" draggable="false">
                  </button>
                  <div v-else class="power-up-action-placeholder"></div>
                </template>
              </div>
            </div>
          </div>
          </section>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.power-up-backdrop {
  position: fixed;
  inset: 0;
  z-index: 160;
  display: flex;
  min-height: 100vh;
  min-height: 100dvh;
  width: 100vw;
  align-items: center;
  justify-content: center;
  overflow-y: auto;
  background: rgba(0, 0, 0, 0.64);
  padding: 24px;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.power-up-modal-motion {
  display: flex;
  width: 100%;
  justify-content: center;
}

.power-up-modal {
  --power-modal-scale: 0.9;
  --power-modal-width: clamp(500px, 70vh, 610px);
  --power-pad-x: clamp(62px, 10vh, 86px);
  --power-pad-top: clamp(12px, 2.2vh, 18px);
  --power-pad-bottom: clamp(22px, 4.2vh, 34px);
  --power-title-width: clamp(300px, 39vh, 360px);
  --power-title-gap: clamp(8px, 1.6vh, 14px);
  --power-close-size: 40px;
  --power-close-icon-size: 24px;
  --power-close-right: clamp(52px, 7.8vh, 70px);
  --power-close-top: clamp(50px, 7.5vh, 68px);
  --power-row-center-width: clamp(64px, 9vh, 82px);
  --power-row-height: clamp(104px, 14.6vh, 132px);
  --power-cell-height: clamp(92px, 12.8vh, 116px);
  --power-battery-width: clamp(134px, 18.8vh, 170px);
  --power-battery-height: calc(var(--power-battery-width) / 2);
  --power-amount-font-size: clamp(14px, 2.05vh, 18px);
  --power-amount-icon-size: clamp(15px, 2.15vh, 19px);
  --power-action-height: clamp(24px, 3.35vh, 30px);
  --power-action-min-width: clamp(102px, 14.2vh, 128px);
  --power-action-font-size: clamp(16px, 2.2vh, 20px);
  --power-action-icon-size: clamp(14px, 2vh, 18px);
  --power-line-width: clamp(15px, 2.15vh, 19px);
  --power-line-height: clamp(15px, 2.15vh, 19px);
  --power-line-top: calc((var(--power-battery-height) - var(--power-line-height)) / 2);
  --power-line-bottom: clamp(-34px, -3.8vh, -26px);
  --power-arrow-size: clamp(26px, 3.6vh, 33px);
  --power-arrow-top: calc((var(--power-battery-height) - var(--power-arrow-size)) / 2);

  position: relative;
  width: min(var(--power-modal-width), 100%);
  max-height: calc(100vh - 48px);
  max-height: calc(100dvh - 48px);
  margin: auto 0;
  overflow-x: hidden;
  overflow-y: auto;
  background: transparent;
  padding: var(--power-pad-top) var(--power-pad-x) var(--power-pad-bottom);
  box-shadow: none;
  scrollbar-width: none;
  transform: scale(var(--power-modal-scale));
  transform-origin: center;
}

.power-up-modal::-webkit-scrollbar {
  display: none;
}

.power-up-modal__close {
  position: absolute;
  right: var(--power-close-right);
  top: var(--power-close-top);
  z-index: 8;
  display: inline-flex;
  height: var(--power-close-size);
  width: var(--power-close-size);
  align-items: center;
  justify-content: center;
  background: transparent;
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.power-up-modal__close:hover {
  opacity: 0.95;
  transform: scale(1.05);
}

.power-up-modal__close-icon {
  height: var(--power-close-icon-size);
  width: var(--power-close-icon-size);
  opacity: 0.95;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.55));
}

.power-up-modal__title {
  position: relative;
  z-index: 2;
  display: block;
  width: var(--power-title-width);
  height: auto;
  margin: 0 auto var(--power-title-gap);
  filter:
    drop-shadow(0 12px 30px rgba(49, 126, 255, 0.54))
    drop-shadow(0 0 24px rgba(42, 132, 255, 0.28));
}

.power-up-map {
  position: relative;
  z-index: 1;
  width: 100%;
}

.power-up-row {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--power-row-center-width) minmax(0, 1fr);
  min-height: var(--power-row-height);
  align-items: start;
}

.power-up-row--vertical-left::after,
.power-up-row--vertical-right::after {
  content: '';
  position: absolute;
  top: var(--power-line-top);
  bottom: var(--power-line-bottom);
  width: var(--power-line-width);
  border-radius: 999px;
  background: linear-gradient(90deg, #064892 0%, #1688ff 48%, #004d9e 100%);
  box-shadow:
    inset 0 0 10px rgba(216, 239, 255, 0.66),
    0 0 13px rgba(24, 126, 255, 0.42);
  z-index: 0;
}

.power-up-row--vertical-claimed::after {
  background: linear-gradient(90deg, #252b33 0%, #5a626c 48%, #242a31 100%);
  box-shadow:
    inset 0 0 8px rgba(255, 255, 255, 0.16),
    0 0 8px rgba(0, 0, 0, 0.24);
}

.power-up-row--vertical-left::after {
  left: calc((100% - var(--power-row-center-width)) / 4 - var(--power-line-width) / 2);
}

.power-up-row--vertical-right::after {
  right: calc((100% - var(--power-row-center-width)) / 4 - var(--power-line-width) / 2);
}

.power-up-vertical-arrow {
  position: absolute;
  top: calc(var(--power-battery-height) + var(--power-action-height) - 4px);
  z-index: 4;
  display: inline-flex;
  height: var(--power-arrow-size);
  width: var(--power-arrow-size);
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.power-up-vertical-arrow--left {
  left: calc((100% - var(--power-row-center-width)) / 4 - var(--power-arrow-size) / 2);
}

.power-up-vertical-arrow--right {
  right: calc((100% - var(--power-row-center-width)) / 4 - var(--power-arrow-size) / 2);
}

.power-up-vertical-arrow img {
  display: block;
  transform: rotate(90deg);
  filter: drop-shadow(0 0 6px rgba(216, 239, 255, 0.54));
}

.power-up-vertical-arrow--claimed {
  filter: grayscale(1) brightness(0.58);
  opacity: 0.62;
}

.power-up-cell {
  position: relative;
  z-index: 2;
  display: flex;
  min-height: var(--power-cell-height);
  flex-direction: column;
  align-items: center;
}

.power-up-battery {
  position: relative;
  width: var(--power-battery-width);
  height: var(--power-battery-height);
  transition: filter 0.22s ease, opacity 0.22s ease, transform 0.22s ease;
}

.power-up-battery--current {
  filter:
    drop-shadow(0 0 14px rgba(64, 252, 72, 0.42))
    drop-shadow(0 10px 18px rgba(0, 0, 0, 0.24));
}

.power-up-battery--locked {
  opacity: 0.96;
}

.power-up-battery--claimed {
  opacity: 0.62;
  filter: saturate(0.28) brightness(0.56);
}

.power-up-battery__image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.power-up-battery__amount {
  position: absolute;
  left: calc(var(--power-battery-width) * 0.18);
  top: calc(var(--power-battery-height) * 0.25);
  display: grid;
  gap: 5px;
  color: white;
  font-size: var(--power-amount-font-size);
  line-height: 1;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);
}

.power-up-battery__amount span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.power-up-battery__amount img {
  height: var(--power-amount-icon-size);
  width: var(--power-amount-icon-size);
}

.power-up-action,
.power-up-action-placeholder {
  margin-top: -2px;
  height: var(--power-action-height);
  min-width: var(--power-action-min-width);
}

.power-up-action {
  position: relative;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 6px;
  background: linear-gradient(180deg, #18d927 0%, #09bc16 100%);
  padding: 0 11px;
  color: white;
  font-size: var(--power-action-font-size);
  font-weight: 500;
  line-height: 1;
  box-shadow:
    0 9px 18px rgba(0, 0, 0, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  transition: filter 0.2s ease, transform 0.2s ease;
}

.power-up-action--current:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.power-up-action--locked {
  cursor: default;
}

.power-up-action img {
  height: var(--power-action-icon-size);
  width: var(--power-action-icon-size);
}

.power-up-action__spinner {
  width: 1.1em;
  height: 1.1em;
  border: 0.14em solid rgba(255, 255, 255, 0.42);
  border-top-color: #fff;
  border-radius: 50%;
  animation: power-up-action-spin 0.72s linear infinite;
}

@keyframes power-up-action-spin {
  to { transform: rotate(360deg); }
}

.power-up-connector {
  position: relative;
  z-index: 1;
  height: var(--power-battery-height);
}

.power-up-connector--empty {
  visibility: hidden;
}

.power-up-connector__line {
  position: absolute;
  left: calc(var(--power-line-width) / -1.5);
  right: calc(var(--power-line-width) / -1.5);
  top: var(--power-line-top);
  height: var(--power-line-height);
  border-radius: 999px;
  background: linear-gradient(90deg, #064892 0%, #1688ff 48%, #004d9e 100%);
  box-shadow:
    inset 0 0 10px rgba(216, 239, 255, 0.66),
    0 0 13px rgba(24, 126, 255, 0.42);
}

.power-up-connector--claimed .power-up-connector__line {
  background: linear-gradient(90deg, #252b33 0%, #5a626c 48%, #242a31 100%);
  box-shadow:
    inset 0 0 8px rgba(255, 255, 255, 0.16),
    0 0 8px rgba(0, 0, 0, 0.24);
}

.power-up-connector--claimed .power-up-connector__arrow {
  filter: grayscale(1) brightness(0.58);
  opacity: 0.62;
}

.power-up-connector__arrow {
  position: absolute;
  left: 50%;
  top: var(--power-arrow-top);
  display: inline-flex;
  height: var(--power-arrow-size);
  width: var(--power-arrow-size);
  align-items: center;
  justify-content: center;
  transform: translateX(-50%);
}

.power-up-connector--left .power-up-connector__arrow img {
  transform: rotate(180deg);
}

@media (min-width: 1001px) and (max-height: 920px) {
  .power-up-backdrop {
    overflow: hidden;
    padding: 12px;
  }

  .power-up-modal {
    --power-modal-scale: 0.86;
    --power-modal-width: clamp(460px, 66vh, 560px);
    --power-pad-x: clamp(54px, 8vh, 72px);
    --power-pad-top: 6px;
    --power-pad-bottom: 12px;
    --power-title-width: clamp(240px, 32vh, 300px);
    --power-title-gap: 6px;
    --power-close-size: 40px;
    --power-close-icon-size: 24px;
    --power-close-right: clamp(44px, 6.6vh, 58px);
    --power-close-top: clamp(38px, 5.8vh, 52px);
    --power-row-center-width: clamp(54px, 7.4vh, 68px);
    --power-row-height: clamp(82px, 11.6vh, 104px);
    --power-cell-height: clamp(72px, 10.2vh, 92px);
    --power-battery-width: clamp(108px, 15.2vh, 136px);
    --power-amount-font-size: clamp(12px, 1.7vh, 15px);
    --power-amount-icon-size: clamp(12px, 1.8vh, 16px);
    --power-action-height: clamp(20px, 2.8vh, 24px);
    --power-action-min-width: clamp(82px, 11.6vh, 104px);
    --power-action-font-size: clamp(13px, 1.85vh, 16px);
    --power-action-icon-size: clamp(11px, 1.6vh, 14px);
    --power-line-width: clamp(12px, 1.75vh, 15px);
    --power-line-height: clamp(12px, 1.75vh, 15px);
    --power-line-bottom: clamp(-25px, -3.2vh, -20px);
    --power-arrow-size: clamp(20px, 2.8vh, 25px);

    max-height: none;
    overflow: visible;
  }

  .power-up-battery__amount {
    gap: 3px;
  }

  .power-up-battery__amount span {
    gap: 4px;
  }

  .power-up-action {
    gap: 4px;
    border-radius: 5px;
    padding-inline: 9px;
  }

  .power-up-vertical-arrow {
    top: calc(var(--power-battery-height) + var(--power-action-height) - 2px);
  }
}

@media (min-width: 1001px) and (max-height: 760px) {
  .power-up-backdrop {
    padding: 8px;
  }

  .power-up-modal {
    --power-modal-scale: 0.82;
    --power-modal-width: clamp(420px, 62vh, 500px);
    --power-pad-x: clamp(46px, 7vh, 60px);
    --power-pad-top: 2px;
    --power-pad-bottom: 8px;
    --power-title-width: clamp(200px, 29vh, 250px);
    --power-title-gap: 2px;
    --power-close-size: 40px;
    --power-close-icon-size: 24px;
    --power-close-right: clamp(36px, 5.8vh, 46px);
    --power-close-top: clamp(30px, 5vh, 38px);
    --power-row-center-width: clamp(46px, 6.6vh, 56px);
    --power-row-height: clamp(72px, 10.4vh, 82px);
    --power-cell-height: clamp(64px, 9.2vh, 74px);
    --power-battery-width: clamp(94px, 13.8vh, 108px);
    --power-amount-font-size: clamp(10px, 1.55vh, 12px);
    --power-amount-icon-size: clamp(10px, 1.55vh, 12px);
    --power-action-height: clamp(18px, 2.55vh, 20px);
    --power-action-min-width: clamp(70px, 10.4vh, 82px);
    --power-action-font-size: clamp(11px, 1.65vh, 13px);
    --power-action-icon-size: 11px;
    --power-line-width: 12px;
    --power-line-height: 12px;
    --power-line-bottom: -18px;
    --power-arrow-size: 19px;
  }

  .power-up-action {
    padding-inline: 7px;
  }
}

@media (max-width: 1000px) {
  .power-up-backdrop {
    align-items: center;
    overflow-x: hidden;
    overflow-y: hidden;
    padding: max(6px, env(safe-area-inset-top)) 4px max(8px, env(safe-area-inset-bottom));
  }

  .power-up-modal {
    --power-modal-scale: 0.82;
    --power-amount-font-size: 10px;
    --power-action-font-size: 11px;
    width: min(100%, calc(100vw - 10px), 400px);
    max-height: calc(100dvh - max(12px, env(safe-area-inset-top)) - max(14px, env(safe-area-inset-bottom)));
    margin: auto 0;
    overflow: visible;
    padding: 6px 28px 10px;
    box-shadow: none;
  }

  .power-up-modal__title {
    width: min(196px, 58vw);
    margin-bottom: 4px;
  }

  .power-up-modal__close {
    right: 6px;
    top: 8px;
    height: 30px;
    width: 30px;
    background: transparent;
  }

  .power-up-modal__close-icon {
    height: 20px;
    width: 20px;
  }

  .power-up-row {
    grid-template-columns: minmax(0, 1fr) 50px minmax(0, 1fr);
    min-height: 72px;
  }

  .power-up-row--vertical-left::after,
  .power-up-row--vertical-right::after {
    top: calc((50px - 13px) / 2);
    bottom: -18px;
    width: 13px;
    border-radius: 0;
  }

  .power-up-row--vertical-left::after {
    left: calc((100% - 50px) / 4 - 6.5px);
  }

  .power-up-row--vertical-right::after {
    right: calc((100% - 50px) / 4 - 6.5px);
  }

  .power-up-vertical-arrow {
    top: 68px;
    height: 18px;
    width: 18px;
  }

  .power-up-vertical-arrow--left {
    left: calc((100% - 50px) / 4 - 9px);
  }

  .power-up-vertical-arrow--right {
    right: calc((100% - 50px) / 4 - 9px);
  }

  .power-up-battery {
    width: 98px;
    height: 49px;
  }

  .power-up-battery__amount {
    left: 16px;
    top: 11px;
    gap: 2px;
    font-size: 10px;
  }

  .power-up-battery__amount img {
    height: 10px;
    width: 10px;
  }

  .power-up-action,
  .power-up-action-placeholder {
    height: 18px;
    min-width: 66px;
  }

  .power-up-action {
    gap: 3px;
    border-radius: 5px;
    padding-inline: 7px;
    font-size: 11px;
  }

  .power-up-action img {
    height: 12px;
    width: 12px;
  }

  .power-up-connector {
    height: 49px;
  }

  .power-up-connector__line {
    left: -30px;
    right: -30px;
    top: calc((49px - 13px) / 2);
    height: 13px;
    border-radius: 0;
  }

  .power-up-connector__arrow {
    top: calc((49px - 18px) / 2);
    height: 18px;
    width: 18px;
  }
}

@media (max-width: 420px) {
  .power-up-modal {
    --power-modal-scale: 0.8;
    width: min(100%, calc(100vw - 10px));
    padding: 5px 20px 8px;
  }

  .power-up-modal__close {
    right: 4px;
    top: 6px;
    height: 30px;
    width: 30px;
  }

  .power-up-modal__close-icon {
    height: 20px;
    width: 20px;
  }

  .power-up-modal__title {
    width: 166px;
    margin-bottom: 5px;
  }

  .power-up-row {
    grid-template-columns: minmax(0, 1fr) 44px minmax(0, 1fr);
    min-height: 68px;
  }

  .power-up-battery {
    width: 90px;
    height: 45px;
  }

  .power-up-battery__amount {
    left: 15px;
    top: 11px;
    gap: 2px;
    font-size: 10px;
  }

  .power-up-battery__amount img {
    height: 10px;
    width: 10px;
  }

  .power-up-action,
  .power-up-action-placeholder {
    height: 18px;
    min-width: 64px;
  }

  .power-up-action {
    gap: 2px;
    border-radius: 4px;
    font-size: 10px;
  }

  .power-up-action img {
    height: 10px;
    width: 10px;
  }

  .power-up-row--vertical-left::after,
  .power-up-row--vertical-right::after {
    top: calc((45px - 13px) / 2);
    bottom: -17px;
    width: 13px;
    border-radius: 0;
  }

  .power-up-row--vertical-left::after {
    left: calc((100% - 44px) / 4 - 6.5px);
  }

  .power-up-row--vertical-right::after {
    right: calc((100% - 44px) / 4 - 6.5px);
  }

  .power-up-vertical-arrow {
    top: 63px;
    height: 18px;
    width: 18px;
  }

  .power-up-vertical-arrow--left {
    left: calc((100% - 44px) / 4 - 9px);
  }

  .power-up-vertical-arrow--right {
    right: calc((100% - 44px) / 4 - 9px);
  }

  .power-up-connector {
    height: 45px;
  }

  .power-up-connector__line {
    left: -28px;
    right: -28px;
    top: calc((45px - 13px) / 2);
    height: 13px;
    border-radius: 0;
  }

  .power-up-connector__arrow {
    top: calc((45px - 18px) / 2);
    height: 18px;
    width: 18px;
  }
}

@media (max-width: 420px) and (max-height: 620px) {
  .power-up-modal {
    --power-modal-scale: 0.76;
    width: min(100%, calc(100vw - 10px));
    padding: 4px 20px 6px;
  }

  .power-up-modal__close {
    top: 4px;
    right: 2px;
    height: 30px;
    width: 30px;
  }

  .power-up-modal__title {
    width: 160px;
    margin-bottom: 4px;
  }

  .power-up-row {
    grid-template-columns: minmax(0, 1fr) 40px minmax(0, 1fr);
    min-height: 62px;
  }

  .power-up-battery {
    width: 82px;
    height: 41px;
  }

  .power-up-battery__amount {
    left: 13px;
    top: 9px;
    font-size: 9px;
  }

  .power-up-battery__amount img {
    height: 9px;
    width: 9px;
  }

  .power-up-action,
  .power-up-action-placeholder {
    height: 17px;
    min-width: 58px;
  }

  .power-up-action {
    font-size: 9px;
  }

  .power-up-row--vertical-left::after,
  .power-up-row--vertical-right::after {
    top: calc((41px - 12px) / 2);
    bottom: -15px;
    width: 12px;
    border-radius: 0;
  }

  .power-up-row--vertical-left::after {
    left: calc((100% - 40px) / 4 - 6px);
  }

  .power-up-row--vertical-right::after {
    right: calc((100% - 40px) / 4 - 6px);
  }

  .power-up-vertical-arrow {
    top: 58px;
    height: 16px;
    width: 16px;
  }

  .power-up-vertical-arrow--left {
    left: calc((100% - 40px) / 4 - 8px);
  }

  .power-up-vertical-arrow--right {
    right: calc((100% - 40px) / 4 - 8px);
  }

  .power-up-connector {
    height: 41px;
  }

  .power-up-connector__line {
    left: -25px;
    right: -25px;
    top: calc((41px - 12px) / 2);
    height: 12px;
    border-radius: 0;
  }

  .power-up-connector__arrow {
    top: calc((41px - 16px) / 2);
    height: 16px;
    width: 16px;
  }
}
</style>
