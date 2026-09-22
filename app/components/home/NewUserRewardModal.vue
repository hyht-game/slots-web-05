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

            <button type="button" class="new-user-reward__claim" :disabled="pending" :aria-label="pending ? 'Claiming rewards' : 'Claim welcome rewards'" @click="claim">
              <span v-if="pending" class="new-user-reward__spinner" aria-hidden="true"></span>
              <span v-if="pending">CLAIMING...</span>
            </button>
          </div>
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
.new-user-reward { position: relative; border: 0; background: transparent; color: #fff; container-type: inline-size; }
.new-user-reward__background-frame, .new-user-reward__background, .new-user-reward__claim { position: absolute; }
.new-user-reward__background { inset: 0; display: block; width: 100%; height: 100%; }
.new-user-reward__claim { z-index: 3; cursor: pointer; font-size: 4cqw; font-weight: 700; }
.new-user-reward__claim:disabled { cursor: wait; }
.new-user-reward__claim:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
/* Complete artwork includes the title, rewards and button face. */
.new-user-reward {
  width: min(94vw, 600px, calc((100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom)) * 840 / 1162));
  aspect-ratio: 840 / 1162;
  transform: none;
}
.new-user-reward__background-frame { inset: 0; width: 100%; height: 100%; aspect-ratio: auto; }
.new-user-reward__background-frame::after { display: none; }
.new-user-reward__background { border-radius: 0; object-fit: contain; }
.new-user-reward__rewards { display: none; }
.new-user-reward__claim {
  inset: 72.5% auto auto 26.4%;
  width: 47.2%;
  height: 9.7%;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  box-shadow: none;
  transform: none;
}
.new-user-reward__claim::before, .new-user-reward__claim::after { display: none; }
.new-user-reward__claim:disabled { background: #ffd850; color: #753200; opacity: 1; }
</style>
