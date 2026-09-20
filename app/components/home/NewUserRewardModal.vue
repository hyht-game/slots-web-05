<script setup lang="ts">
import type { NewUserRewardWallet } from '~/composables/useNewUserReward'

const props = defineProps<{
  open: boolean
  pending?: boolean
  wallet: NewUserRewardWallet
}>()

const emit = defineEmits<{
  claim: [origin: HTMLElement | null]
}>()

const { setPageScrollLocked } = usePageScrollLock()

function formatAmount(value: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value)
}

function formatGcAmount(value: number) {
  if (Math.abs(value) < 1000) return formatAmount(value)

  const truncatedThousands = Math.trunc(value / 100) / 10
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  }).format(truncatedThousands)}K`
}

function claim(event: MouseEvent) {
  if (props.pending) return
  emit('claim', event.currentTarget instanceof HTMLElement ? event.currentTarget : null)
}

watch(() => props.open, open => {
  if (!import.meta.client) return
  setPageScrollLocked(open)
}, { immediate: true })

onBeforeUnmount(() => {
  if (import.meta.client) setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear>
      <div v-if="open" class="new-user-reward-backdrop">
        <section
          class="new-user-reward app-modal-motion"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-user-reward-title"
        >
          <h2 id="new-user-reward-title" class="sr-only">New Player Welcome Rewards</h2>

          <div class="new-user-reward__background-frame">
            <img class="new-user-reward__background" src="/images/new_player/bg.webp" alt="" draggable="false">

            <div class="new-user-reward__rewards" aria-label="Welcome rewards">
              <div class="new-user-reward__reward">
                <img src="/icons/icon-gc.webp" alt="GC">
                <strong><span aria-hidden="true">x</span>{{ formatGcAmount(wallet.GC) }}</strong>
              </div>
              <div class="new-user-reward__reward">
                <img src="/icons/icon-sc.webp" alt="SC">
                <strong><span aria-hidden="true">x</span>{{ formatAmount(wallet.SC) }}</strong>
              </div>
            </div>

            <button type="button" class="new-user-reward__claim" :disabled="pending" @click="claim">
              <span v-if="pending" class="new-user-reward__spinner" aria-hidden="true"></span>
              <span>{{ pending ? 'CLAIMING...' : 'CLAIM NOW' }}</span>
            </button>
          </div>
          <img class="new-user-reward__title" src="/images/new_player/title.webp" alt="New Player Welcome Rewards" draggable="false">
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.new-user-reward-backdrop {
  position: fixed;
  inset: 0;
  z-index: 158;
  display: grid;
  place-items: center;
  overflow: hidden;
  padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.new-user-reward {
  position: relative;
  width: min(89vw, 638px, calc((92dvh - 24px) * 1368 / 2120));
  aspect-ratio: 1368 / 2120;
  border: 0;
  background: transparent;
  color: #fff;
  container-type: inline-size;
  text-align: center;
  transform: translateY(clamp(-64px, -4.2dvh, -22px));
}

.new-user-reward__background-frame,
.new-user-reward__title,
.new-user-reward__rewards,
.new-user-reward__claim {
  position: absolute;
}

.new-user-reward__background-frame {
  bottom: 0;
  left: 0;
  z-index: 0;
  width: 100%;
  aspect-ratio: 1368 / 1752;
  border-radius: 14px;
  user-select: none;
}

.new-user-reward__background-frame::after {
  position: absolute;
  inset: 0;
  z-index: 2;
  border-radius: inherit;
  padding: 0.52cqw;
  background: #a779d2;
  content: '';
  pointer-events: none;
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  filter: drop-shadow(0 0 0.8cqw rgba(158, 92, 221, 0.32));
}

.new-user-reward__background {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 14px;
  object-fit: fill;
}

.new-user-reward__title {
  top: 0;
  left: 50%;
  z-index: 2;
  display: block;
  width: 85.1%;
  max-width: none;
  height: auto;
  pointer-events: none;
  transform: translateX(-50%);
  user-select: none;
}

.new-user-reward__rewards {
  top: 59.3%;
  left: 50%;
  z-index: 3;
  display: grid;
  width: 51.7%;
  height: 19.95%;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4.5cqw;
  align-items: center;
  border: 1px solid rgba(238, 239, 255, 0.82);
  border-radius: 4.7cqw;
  padding: 3.1cqw 4.8cqw 2.4cqw;
  background: linear-gradient(112deg, rgba(205, 205, 255, 0.42), rgba(132, 112, 215, 0.48));
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.3),
    0 6px 14px rgba(29, 12, 77, 0.22);
  transform: translateX(-50%);
}

.new-user-reward__reward {
  display: flex;
  min-width: 0;
  height: 100%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2.1cqw;
}

.new-user-reward__reward img {
  display: block;
  width: 11.9cqw;
  height: 11.9cqw;
  object-fit: contain;
  filter: drop-shadow(0 3px 5px rgba(22, 4, 36, 0.3));
}

.new-user-reward__reward strong {
  max-width: 100%;
  color: #fff;
  font-family: "InterLocal", "Inter", Arial, sans-serif;
  font-size: 5.15cqw;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0;
  white-space: nowrap;
  -webkit-text-stroke: 0.35cqw rgba(42, 16, 44, 0.88);
  paint-order: stroke fill;
  text-shadow: 0 2px 3px rgba(27, 7, 40, 0.72);
}

.new-user-reward__claim {
  top: 85.6%;
  left: 50%;
  z-index: 3;
  display: inline-flex;
  width: 47.8%;
  height: 9.1%;
  align-items: center;
  justify-content: center;
  gap: 2.2cqw;
  border: 0.42cqw solid #c18ce8;
  border-radius: 999px;
  background: #812cc7;
  color: #fff;
  cursor: pointer;
  font-family: "InterLocal", "Inter", Arial, sans-serif;
  font-size: 5.15cqw;
  font-weight: 900;
  line-height: 1;
  letter-spacing: 0;
  box-shadow:
    inset 0 2px 3px rgba(255, 255, 255, 0.32),
    0 0 12px rgba(158, 92, 221, 0.32),
    0 8px 16px rgba(19, 5, 46, 0.35);
  text-shadow:
    0 2px 2px rgba(26, 3, 56, 0.72),
    0 0 5px rgba(255, 255, 255, 0.24);
  transform: translateX(-50%);
  transition: filter 160ms ease, scale 160ms ease;
  -webkit-tap-highlight-color: transparent;
}

.new-user-reward__claim:not(:disabled):hover {
  filter: brightness(1.1) saturate(1.06);
}

.new-user-reward__claim:not(:disabled):active {
  scale: 0.98;
}

.new-user-reward__claim:disabled {
  cursor: wait;
  filter: saturate(0.72) brightness(0.9);
}

.new-user-reward__spinner {
  width: 5cqw;
  height: 5cqw;
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-top-color: #fff;
  border-radius: 50%;
  animation: new-user-reward-spin 0.72s linear infinite;
}

@keyframes new-user-reward-spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 390px) {
  .new-user-reward {
    width: min(91vw, calc((94dvh - 24px) * 1368 / 2120));
  }
}

@media (prefers-reduced-motion: reduce) {
  .new-user-reward__claim {
    transition: none;
  }
}
</style>
