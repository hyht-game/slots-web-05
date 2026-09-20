<script setup lang="ts">
const route = useRoute()
const { authReady, authUserKey } = useAuth()
const { enterHallSyncedUserKey } = usePlayerHall()
const { isAuthModalOpen } = useAuthModal()
const { refreshWalletInitConfig, walletInitConfig } = useWalletInitConfig()
const {
  claimStagedReward,
  finishCurrencyTutorial,
  isClaimingReward,
  isCurrencyTutorialOpen,
  isRewardModalOpen,
  openRewardModalWhenReady,
  requiresRewardClaim,
  stageRewardWallet,
  stagedUserKey,
  stagedWallet,
} = useNewUserReward()

let walletInitFallbackPromise: Promise<unknown> | null = null
const isTutorialPreviewOpen = ref(false)
const showTutorialPreviewEntry = computed(() => (
  import.meta.dev
  && route.path === '/'
  && !isAuthModalOpen.value
  && !isRewardModalOpen.value
  && !isCurrencyTutorialOpen.value
  && !isTutorialPreviewOpen.value
))

function syncRewardModal() {
  if (!authReady.value || !requiresRewardClaim.value || isAuthModalOpen.value) return
  const userKey = authUserKey.value
  if (!userKey || enterHallSyncedUserKey.value !== userKey) return

  if (stagedUserKey.value !== userKey) {
    const fallbackWallet = {
      GC: walletInitConfig.value.gcAmount,
      SC: walletInitConfig.value.scAmount,
    }
    if (fallbackWallet.GC > 0 || fallbackWallet.SC > 0) {
      stageRewardWallet(userKey, fallbackWallet)
    } else if (!walletInitConfig.value.loadedAt && !walletInitFallbackPromise) {
      walletInitFallbackPromise = refreshWalletInitConfig()
        .finally(() => {
          walletInitFallbackPromise = null
          syncRewardModal()
        })
      return
    }
  }

  openRewardModalWhenReady(userKey)
}

async function handleClaim(origin: HTMLElement | null) {
  if (isClaimingReward.value) return
  await claimStagedReward(origin)
}

function handleCurrencyTutorialFinish() {
  if (isTutorialPreviewOpen.value) {
    isTutorialPreviewOpen.value = false
    return
  }
  finishCurrencyTutorial()
}

watch(() => route.path, (path) => {
  if (path !== '/') isTutorialPreviewOpen.value = false
})

watch(
  [
    authReady,
    authUserKey,
    enterHallSyncedUserKey,
    requiresRewardClaim,
    isAuthModalOpen,
    walletInitConfig,
  ],
  syncRewardModal,
  { immediate: true },
)

</script>

<template>
  <NewUserRewardModal
    :open="isRewardModalOpen"
    :pending="isClaimingReward"
    :wallet="stagedWallet"
    @claim="handleClaim"
  />
  <CurrencyTutorialModal
    :open="isCurrencyTutorialOpen || isTutorialPreviewOpen"
    @finish="handleCurrencyTutorialFinish"
  />
  <button
    v-if="showTutorialPreviewEntry"
    type="button"
    class="currency-tutorial-preview-entry"
    aria-label="Preview new user currency tutorial"
    title="Preview onboarding animation"
    @click="isTutorialPreviewOpen = true"
  >
    GUIDE
  </button>
</template>

<style scoped>
.currency-tutorial-preview-entry {
  position: fixed;
  right: 10px;
  bottom: max(92px, calc(env(safe-area-inset-bottom) + 76px));
  z-index: 94;
  height: 30px;
  border: 1px solid rgba(80, 226, 255, 0.46);
  border-radius: 8px;
  background: rgba(7, 22, 48, 0.9);
  padding: 0 9px;
  color: rgba(218, 248, 255, 0.92);
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0;
  box-shadow: 0 0 12px rgba(61, 189, 255, 0.2);
  cursor: pointer;
}

.currency-tutorial-preview-entry:hover,
.currency-tutorial-preview-entry:focus-visible {
  border-color: rgba(115, 238, 255, 0.82);
  background: rgba(15, 46, 88, 0.96);
  color: #fff;
}
</style>
