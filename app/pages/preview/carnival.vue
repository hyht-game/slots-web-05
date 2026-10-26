<script setup lang="ts">
import CarnivalRewardsModal from '~/components/promotion/CarnivalRewardsModal.vue'
import type { CarnivalSpinResult } from '~/api/useActivityInfo'
import type { CarnivalRewardsModal as CarnivalModal } from '~/mock/promotion-modals'
import { REWARD_TYPE } from '~/constants/reward-types'

if (!import.meta.dev) throw createError({ statusCode: 404 })
definePageMeta({ layout: false })

const open = ref(false)
const notice = ref('')
const carnivalRef = ref<{
  finishRewardReveal: () => void
  playSpinResult: (result: CarnivalSpinResult) => Promise<void>
  getRewardOrigin: () => HTMLElement | null
} | null>(null)
const { playWalletRewardFlights } = useWalletRewardFly()
const modal = ref<CarnivalModal>({
  kind: 'carnival-of-rewards',
  activity: {
    activityId: 1007,
    completed: false,
    endAt: 0,
    nodes: Array.from({ length: 8 }, (_, index) => ({
      processId: index + 1,
      process: 100,
      rawProcess: 100,
      cost: 19.99,
      rawCost: index % 2 ? 19.99 : 0,
      fixedRewards: [{ type: REWARD_TYPE.GC, num: 100000 }, { type: REWARD_TYPE.SC, num: 10 }],
      locked: false,
      paid: index === 1,
      claimed: index === 1,
      claimable: false,
    })),
    normalSpinEarned: 1,
    normalSpinRemaining: 1,
    normalSpinUsed: 0,
    open: true,
    periodId: 'preview',
    premiumSpins: [{ processId: 2, spinId: 'preview-vip' }],
    progress: 516,
    progressTarget: 800,
    rawProgress: 516,
    rawProgressTarget: 800,
    remainingSeconds: 86400,
    startAt: 0,
  },
})

async function simulateSpin(mode: 'normal' | 'premium') {
  notice.value = `${mode} spin preview — no server request`
  if (mode === 'normal') modal.value.activity.normalSpinRemaining = 0
  await carnivalRef.value?.playSpinResult({ deposit: 10, gold: 100000, mystery: true, segmentIndex: 1 })
  if (!open.value) return
  try {
    await playWalletRewardFlights(['GC', 'SC'], {
      origin: carnivalRef.value?.getRewardOrigin(),
      showOriginBase: false,
    })
  } finally {
    carnivalRef.value?.finishRewardReveal()
  }
}
onMounted(() => { open.value = true })
</script>

<template>
  <main class="carnival-preview">
    <button @click="open = true">Open Carnival preview</button>
    <p role="status">{{ notice }}</p>
    <Teleport to="body">
      <div class="carnival-preview__wallet" aria-hidden="true">
        <span data-wallet-fly-target="GC" data-wallet-fly-value="true">GC</span>
        <span data-wallet-fly-target="SC" data-wallet-fly-value="true">SC</span>
      </div>
    </Teleport>
    <CarnivalRewardsModal
      ref="carnivalRef"
      :open="open"
      :modal="modal"
      @close="open = false"
      @spin="simulateSpin"
      @buy="notice = 'Preview only — no payment'"
      @claim="notice = 'Preview only — no claim'"
    />
  </main>
</template>

<style scoped>
.carnival-preview { min-height: 100dvh; padding: 24px; background: #0a0b1d; color: white; }
.carnival-preview button { padding: 8px 14px; border: 1px solid #a47ae8; border-radius: 8px; }
.carnival-preview__wallet { position: fixed; top: 8px; right: 12px; z-index: 170; display: flex; gap: 6px; pointer-events: none; }
.carnival-preview__wallet span { padding: 4px 8px; border: 1px solid #8a74c7; border-radius: 999px; background: #211d41; font-size: 11px; }
</style>
