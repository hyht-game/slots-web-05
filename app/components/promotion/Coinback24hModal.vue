<script setup lang="ts">
import type { Coinback24hBuyModal } from '~/mock/promotion-modals'

const props = defineProps<{
  modal: Coinback24hBuyModal
  open: boolean
}>()

const emit = defineEmits<{
  afterLeave: []
  close: []
}>()

const { setPageScrollLocked } = usePageScrollLock()

function close() {
  emit('close')
}

function handleAfterLeave() {
  setPageScrollLocked(false)
  emit('afterLeave')
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === event.currentTarget) close()
}

function handleTopUp() {
  close()
  navigateTo('/recharge')
}

watch(() => props.open, open => {
  if (!import.meta.client) return

  if (open) setPageScrollLocked(true)
}, { immediate: true })

onMounted(() => {
  if (!import.meta.client) return

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && props.open) close()
  }

  window.addEventListener('keydown', handleKeydown)
  onUnmounted(() => {
    window.removeEventListener('keydown', handleKeydown)
    setPageScrollLocked(false)
  })
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear @after-leave="handleAfterLeave">
      <div
        v-if="open"
        class="promo-copy-locked fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-black/64 px-4 backdrop-blur-[8px] sm:px-6"
        style="padding-top: max(1.5rem, env(safe-area-inset-top)); padding-bottom: max(1.5rem, env(safe-area-inset-bottom));"
        @click="handleBackdropClick"
        @copy.prevent
        @cut.prevent
        @contextmenu.prevent
        @dragstart.prevent
      >
        <div class="app-modal-motion coinback-modal-motion" @click.stop>
          <div class="coinback-modal relative w-full overflow-visible">
          <p class="coinback-modal__count">
            {{ modal.rechargeCountText }}
          </p>

          <div class="coinback-modal__frame">
            <button
              type="button"
              class="coinback-modal__close activity-modal-close"
              :aria-label="modal.closeLabel || 'Close coinback reward modal'"
              @click="close"
            >
              <img src="/images/promos/checkIn/icon-close.svg" alt="关闭" class="coinback-modal__close-icon" />
            </button>

            <img :src="modal.backgroundImage" alt="" class="coinback-modal__image" draggable="false" />

            <div
              v-for="reward in modal.rewards"
              :key="reward.id"
              class="coinback-modal__reward"
              :class="reward.side === 'left' ? 'coinback-modal__reward--left' : 'coinback-modal__reward--right'"
              :style="{
                top: reward.top,
                '--reward-offset': reward.labelOffset || '14%',
                '--reward-box-left': reward.boxLeft || '50%',
                '--reward-label-anchor': reward.labelAnchor || reward.boxLeft || '50%',
                '--reward-label-shift': reward.labelShiftX || '0px',
              }"
            >
              <img
                :src="reward.state === 'open' ? modal.openBoxImage : modal.closedBoxImage"
                :alt="reward.label"
                class="coinback-modal__box"
                draggable="false"
              >
              <span class="coinback-modal__label">
                {{ reward.label }}
              </span>
            </div>
          </div>

          <div class="coinback-modal__actions">
            <button type="button" class="coinback-modal__btn coinback-modal__btn--topup" @click="handleTopUp">
              {{ modal.topUpLabel }}
            </button>
            <button type="button" class="coinback-modal__btn coinback-modal__btn--redeem" @click="close">
              {{ modal.redeemLabel }}
            </button>
          </div>

          <p class="coinback-modal__desc">
            {{ modal.description }}
          </p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.coinback-modal {
  --coinback-modal-lift: 64px;
  transform: translateY(calc(var(--coinback-modal-lift) * -1));
}

.coinback-modal-motion {
  width: min(100%, 456px);
}

.coinback-modal__count {
  text-align: center;
  font-family: var(--font-display-condensed);
  font-size: 30px;
  line-height: 0.96;
  letter-spacing: -0.03em;
  color: #fff;
  text-shadow:
    0 0 0 #99591B,
    -2px 0 #99591B,
    2px 0 #99591B,
    0 -2px #99591B,
    0 2px #99591B,
    -2px -2px #99591B,
    2px -2px #99591B,
    -2px 2px #99591B,
    2px 2px #99591B;
}

.coinback-modal__frame {
  position: relative;
  margin-top: 14px;
  width: 100%;
  margin-left: 0;
}

.coinback-modal__close {
  --activity-modal-close-position: translateY(var(--coinback-modal-lift));
  position: absolute;
  right: 20px;
  top: 28px;
  z-index: 20;
  display: inline-flex;
  height: 40px;
  width: 40px;
  align-items: center;
  justify-content: center;
  background: transparent;
  transform: translateY(var(--coinback-modal-lift));
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.coinback-modal__close:hover {
  opacity: 0.95;
  transform: translateY(var(--coinback-modal-lift)) scale(1.05);
}

.coinback-modal__close-icon {
  height: 24px;
  width: 24px;
  opacity: 0.95;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.55));
}

.coinback-modal__image {
  display: block;
  width: 100%;
  height: auto;
}

.coinback-modal__reward {
  position: absolute;
  inset-inline: 0;
  height: clamp(34px, 11.6%, 52px);
  pointer-events: none;
}

.coinback-modal__box {
  position: absolute;
  left: var(--reward-box-left);
  top: 0;
  width: clamp(34px, 11.6%, 52px);
  transform: translateX(-50%);
}

.coinback-modal__label {
  position: absolute;
  top: 50%;
  display: inline-flex;
  height: 44px;
  min-width: 138px;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: linear-gradient(90deg, rgba(246, 229, 194, 0.88) 0%, rgba(240, 214, 164, 0.72) 52%, rgba(240, 214, 164, 0.16) 100%);
  padding: 0 16px;
  transform: translate(var(--reward-label-shift), -50%);
  font-family: var(--font-display-condensed);
  font-size: 24px;
  line-height: 1;
  color: #9A5E2A;
}

.coinback-modal__reward--left .coinback-modal__label {
  right: calc(100% - var(--reward-label-anchor) + var(--reward-offset));
}

.coinback-modal__reward--right .coinback-modal__label {
  left: calc(var(--reward-label-anchor) + var(--reward-offset));
}

.coinback-modal__actions {
  margin-top: 22px;
  width: 100%;
  margin-left: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.coinback-modal__btn {
  display: inline-flex;
  width: 100%;
  height: 46px;
  align-items: center;
  justify-content: center;
  border-radius: 18px;
  font-family: var(--font-heading);
  font-size: 17px;
  line-height: 1;
  color: white;
}

.coinback-modal__btn--topup {
  background: linear-gradient(90deg, #FF2C8C 0%, #FF074B 100%);
}

.coinback-modal__btn--redeem {
  background: linear-gradient(90deg, #8A2CFF 0%, #5800F0 100%);
}

.coinback-modal__desc {
  margin: 22px auto 0;
  width: 100%;
  margin-left: 0;
  max-width: none;
  text-align: center;
  font-size: 15px;
  line-height: 1.36;
  color: white;
}

@media (max-width: 1000px) {
  .coinback-modal {
    --coinback-modal-lift: 20px;
    max-width: 100%;
    margin: auto 0;
    padding-left: 0;
    padding-right: 0;
  }

  .coinback-modal-motion {
    width: min(100%, calc(100vw - 12px), 390px);
  }

  .coinback-modal__count {
    font-size: 16px;
  }

  .coinback-modal__frame {
    margin-top: 8px;
    width: 100%;
    margin-left: 0;
  }

  .coinback-modal__close {
    right: 12px;
    top: 28px;
    height: 30px;
    width: 30px;
    background: transparent;
  }

  .coinback-modal__close-icon {
    height: 20px;
    width: 20px;
  }

  .coinback-modal__box {
    top: 4px;
    width: clamp(28px, 10.2%, 40px);
  }

  .coinback-modal__label {
    height: 24px;
    min-width: 72px;
    border-radius: 7px;
    padding: 0 8px;
    font-size: 11.5px;
  }

  .coinback-modal__actions {
    margin-top: 14px;
    gap: 10px;
  }

  .coinback-modal__btn {
    height: 32px;
    border-radius: 12px;
    font-size: 12px;
  }

  .coinback-modal__desc {
    margin-top: 10px;
    width: 100%;
    max-width: none;
    font-size: 10px;
    line-height: 1.34;
  }
}
</style>
