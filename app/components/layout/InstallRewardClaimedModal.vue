<script setup lang="ts">
const { isOpen, closeInstallRewardClaimedModal, rewards } = useInstallRewardClaimedModal()
const { setPageScrollLocked } = usePageScrollLock()
const installRewardPanelRef = ref<HTMLElement | null>(null)
const { playWalletRewardFlights } = useWalletRewardFly()
const isPlayingReward = ref(false)

async function handleRewardConfirm(event: MouseEvent) {
  if (isPlayingReward.value) return
  isPlayingReward.value = true

  const button = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  const origin = button?.getBoundingClientRect()
  const rewardTypes = rewards.value
    .map(reward => reward.label.toUpperCase())
    .filter((label): label is 'GC' | 'SC' => label === 'GC' || label === 'SC')

  closeInstallRewardClaimedModal()
  await nextTick()
  try {
    await playWalletRewardFlights(rewardTypes.length ? rewardTypes : ['SC'], {
      direct: true,
      origin,
      showOriginBase: false,
    })
  }
  finally {
    isPlayingReward.value = false
  }
}

watch(isOpen, open => {
  if (!import.meta.client) return
  setPageScrollLocked(open)
}, { immediate: true })

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => isOpen.value,
  panel: installRewardPanelRef,
  onClose: closeInstallRewardClaimedModal,
  // 自动弹出的领奖提示，不劫持返回键。
  closeOnBack: false,
})

onUnmounted(() => {
  if (!import.meta.client) return
  setPageScrollLocked(false)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear>
      <div
        v-if="isOpen"
        class="install-reward-claimed fixed inset-0 z-[145] flex items-center justify-center overflow-y-auto bg-black/72 px-4 py-6 backdrop-blur-[8px]"
      >
        <section ref="installRewardPanelRef" class="install-reward-claimed__panel app-modal-motion" role="dialog" aria-modal="true" aria-labelledby="install-reward-claimed-title" @click.stop>
          <div class="install-reward-claimed__hero" aria-hidden="true">
            <span class="install-reward-claimed__orb install-reward-claimed__orb--gold"></span>
            <span class="install-reward-claimed__orb install-reward-claimed__orb--purple"></span>
            <div class="install-reward-claimed__coin">
              <img src="/icons/icon-sc.webp" alt="" />
            </div>
          </div>

          <p class="install-reward-claimed__eyebrow">Install Reward</p>
          <h2 id="install-reward-claimed-title" class="install-reward-claimed__title">
            Reward Claimed
          </h2>
          <p class="install-reward-claimed__copy">
            Your install reward has been credited to your SC balance.
          </p>
          <div v-if="rewards.length" class="install-reward-claimed__rewards" aria-label="Claimed rewards">
            <div v-for="reward in rewards" :key="`${reward.label}-${reward.amount}`" class="install-reward-claimed__reward">
              <img :src="reward.icon" :alt="reward.label" />
              <span>+{{ reward.amount }}</span>
              <strong>{{ reward.label }}</strong>
            </div>
          </div>
          <p class="install-reward-claimed__hint">
            If your SC balance is not visible yet, complete your first purchase to unlock SC balance visibility.
          </p>

          <button
            type="button"
            class="install-reward-claimed__button"
            :disabled="isPlayingReward"
            @click="handleRewardConfirm"
          >
            {{ isPlayingReward ? 'CLAIMING...' : 'Got It' }}
          </button>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.install-reward-claimed__panel {
  position: relative;
  width: min(100%, 430px);
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 28px;
  background:
    radial-gradient(circle at 18% 0%, rgba(108, 222, 38, 0.18), transparent 32%),
    radial-gradient(circle at 88% 12%, rgba(164, 31, 253, 0.24), transparent 38%),
    linear-gradient(180deg, #20242d 0%, #141821 100%);
  padding: 30px 28px 26px;
  color: #fff;
  text-align: center;
  box-shadow: 0 28px 82px rgba(0, 0, 0, 0.46);
}

.install-reward-claimed__panel::before {
  position: absolute;
  inset: 1px;
  border-radius: inherit;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), transparent 42%);
  content: '';
  pointer-events: none;
}

.install-reward-claimed__hero {
  position: relative;
  z-index: 1;
  display: grid;
  height: 132px;
  place-items: center;
}

.install-reward-claimed__orb {
  position: absolute;
  border-radius: 999px;
  filter: blur(10px);
  opacity: 0.9;
}

.install-reward-claimed__orb--gold {
  width: 170px;
  height: 106px;
  background: radial-gradient(circle, rgba(253, 208, 21, 0.3), transparent 62%);
}

.install-reward-claimed__orb--purple {
  width: 190px;
  height: 120px;
  background: radial-gradient(circle, rgba(164, 31, 253, 0.28), transparent 64%);
  transform: translate(28px, -6px);
}

.install-reward-claimed__coin {
  position: relative;
  z-index: 1;
  display: inline-flex;
  height: 88px;
  width: 88px;
  align-items: center;
  justify-content: center;
  border-radius: 28px;
  background:
    radial-gradient(circle at 28% 18%, rgba(255, 255, 255, 0.28), transparent 28%),
    linear-gradient(145deg, rgba(108, 222, 38, 0.26), rgba(10, 12, 18, 0.86));
  box-shadow:
    0 18px 42px rgba(108, 222, 38, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

.install-reward-claimed__coin img {
  width: 58px;
  height: 58px;
  object-fit: contain;
  filter: drop-shadow(0 8px 18px rgba(108, 222, 38, 0.26));
}

.install-reward-claimed__eyebrow,
.install-reward-claimed__title,
.install-reward-claimed__copy,
.install-reward-claimed__hint,
.install-reward-claimed__rewards,
.install-reward-claimed__button {
  position: relative;
  z-index: 1;
}

.install-reward-claimed__eyebrow {
  margin: 0;
  color: #6CDE26;
  font-size: 12px;
  font-weight: 950;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.install-reward-claimed__title {
  margin: 8px 0 0;
  font-family: var(--font-heading);
  font-size: 30px;
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: 0;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.install-reward-claimed__copy {
  margin: 14px auto 0;
  max-width: 330px;
  color: rgba(255, 255, 255, 0.86);
  font-size: 15px;
  font-weight: 800;
  line-height: 1.5;
}

.install-reward-claimed__hint {
  margin: 10px auto 0;
  max-width: 340px;
  color: rgba(255, 255, 255, 0.52);
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.5;
}

.install-reward-claimed__rewards {
  display: grid;
  gap: 8px;
  margin: 16px auto 0;
  max-width: 300px;
}

.install-reward-claimed__reward {
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px solid rgba(108, 222, 38, 0.24);
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(108, 222, 38, 0.14), rgba(108, 222, 38, 0.035)),
    rgba(255, 255, 255, 0.04);
  box-shadow:
    0 12px 28px rgba(108, 222, 38, 0.12),
    inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.install-reward-claimed__reward img {
  width: 28px;
  height: 28px;
  object-fit: contain;
  filter: drop-shadow(0 6px 12px rgba(108, 222, 38, 0.28));
}

.install-reward-claimed__reward span {
  color: #fff;
  font-size: 24px;
  font-weight: 950;
  line-height: 1;
  letter-spacing: -0.03em;
}

.install-reward-claimed__reward strong {
  color: #6CDE26;
  font-size: 14px;
  font-weight: 950;
  line-height: 1;
}

.install-reward-claimed__button {
  display: inline-flex;
  width: 100%;
  height: 48px;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  margin-top: 24px;
  border-radius: 16px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.28), transparent 34%),
    linear-gradient(180deg, #6CDE26 0%, #379200 100%);
  color: #fff;
  font-size: 13px;
  font-weight: 950;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  box-shadow:
    0 14px 30px rgba(55, 146, 0, 0.28),
    inset 0 -3px 0 rgba(0, 78, 21, 0.2);
  transition: filter 0.18s ease, transform 0.18s ease;
}

.install-reward-claimed__button:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

@media (max-width: 1000px) {
  .install-reward-claimed__panel {
    width: min(100%, 25rem);
    max-height: calc(100dvh - max(20px, env(safe-area-inset-top)) - max(20px, env(safe-area-inset-bottom)));
    overflow-y: auto;
    border-radius: 22px;
    padding: 24px 18px 20px;
    scrollbar-width: none;
  }

  .install-reward-claimed__panel::-webkit-scrollbar {
    display: none;
  }

  .install-reward-claimed__hero {
    height: 108px;
  }

  .install-reward-claimed__coin {
    height: 72px;
    width: 72px;
    border-radius: 22px;
  }

  .install-reward-claimed__coin img {
    width: 48px;
    height: 48px;
  }

  .install-reward-claimed__title {
    font-size: 26px;
  }

  .install-reward-claimed__copy {
    font-size: 13px;
  }

  .install-reward-claimed__hint {
    font-size: 11.5px;
  }

  .install-reward-claimed__rewards {
    max-width: 260px;
  }

  .install-reward-claimed__reward {
    min-height: 44px;
    border-radius: 14px;
  }

  .install-reward-claimed__reward img {
    width: 24px;
    height: 24px;
  }

  .install-reward-claimed__reward span {
    font-size: 21px;
  }

  .install-reward-claimed__button {
    height: 44px;
    border-radius: 14px;
    font-size: 12px;
  }
}

/* Nova visual system */
.install-reward-claimed__panel {
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.72), rgba(125, 61, 255, 0.58), rgba(255, 43, 214, 0.68)) border-box;
  box-shadow: 0 24px 64px rgba(1, 6, 22, 0.52), 0 0 28px rgba(125, 61, 255, 0.14);
}

.install-reward-claimed__panel::before,
.install-reward-claimed__orb {
  display: none;
}

.install-reward-claimed__coin {
  border: 1px solid rgba(126, 250, 255, 0.24);
  border-radius: 14px;
  background: rgba(17, 28, 61, 0.9);
  box-shadow: 0 12px 28px rgba(125, 61, 255, 0.2);
}

.install-reward-claimed__eyebrow,
.install-reward-claimed__reward strong {
  color: var(--nova-accent-secondary);
}

.install-reward-claimed__reward {
  border-color: rgba(126, 250, 255, 0.22);
  border-radius: 10px;
  background: rgba(17, 28, 61, 0.86);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.install-reward-claimed__button {
  border-radius: 12px;
  background: var(--nova-gradient-primary);
  box-shadow: 0 10px 24px rgba(125, 61, 255, 0.28);
}

@media (max-width: 1000px) {
  .install-reward-claimed__panel {
    border-radius: 16px;
  }
}
</style>
