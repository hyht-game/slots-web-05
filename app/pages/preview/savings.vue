<script setup lang="ts">
import SavingsSafariModal from '~/components/promotion/SavingsSafariModal.vue'
import type { SavingsSafariModal as SavingsModal } from '~/mock/promotion-modals'

if (!import.meta.dev) throw createError({ statusCode: 404, statusMessage: 'Not found' })
definePageMeta({ layout: false })
const open = ref(true)
const notice = ref('')
const modal: SavingsModal = {
  kind: 'savings-safari',
  canBuy: true,
  titleImage: '', piggyImage: '', powerImage: '',
  progressPercent: 100,
  progressText: '100 / 100 SC',
  depositLabel: 'Deposit $24.99',
  rewardLabel: 'Earn 40SC',
  description: 'Spend SC to fill the bar and unlock a top-up deal!',
  paymentPath: '',
}
</script>

<template>
  <main class="savings-preview">
    <button @click="open = true">重新预览满进度</button>
    <p>开发预览 · 示例金额 · 不会发起支付</p>
    <p role="status">{{ notice }}</p>
    <SavingsSafariModal :open="open" :modal="modal" @close="open = false" @buy="notice = '仅预览，未发起购买'" />
  </main>
</template>

<style scoped>
.savings-preview { min-height:100dvh; background:#09091d; color:white; padding:24px; }
.savings-preview button { padding:10px 18px; border:1px solid #9b72e8; border-radius:8px; }
</style>
