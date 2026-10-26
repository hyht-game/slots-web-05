<script setup lang="ts">
import NewPlayerGiftModal from '~/components/promotion/NewPlayerGiftModal.vue'
import type { NewPlayerGiftBuyModal } from '~/mock/promotion-modals'

if (!import.meta.dev) throw createError({ statusCode: 404 })

definePageMeta({ layout: false })

const open = ref(true)
const modal: NewPlayerGiftBuyModal = {
  endAt: Math.floor(Date.now() / 1000) + 6 * 24 * 60 * 60 + 23 * 60 * 60 + 59 * 60 + 18,
  id: 1001,
  kind: 'new-player-gift',
  remainingSeconds: 0,
  title: 'NEW PLAYER GIFT',
  subtitle: 'CHOOSE 1 OF 3-UP TO 50% OFF',
  offers: [
    { id: 'vip-420', badge: 'VIP+30', gcAmount: 'GC 420,000', scAmount: 'FREE SC 60', priceLabel: 'Only $30', discountLabel: '50 % OFF' },
    { id: 'vip-240', badge: 'VIP+15', gcAmount: 'GC 290,000', scAmount: 'FREE SC 27', priceLabel: 'Only $15', discountLabel: '45 % OFF' },
    { id: 'vip-50', badge: 'VIP+5', gcAmount: 'GC 64,500', scAmount: 'FREE SC 8', priceLabel: 'Only $5', discountLabel: '38 % OFF' },
  ],
}
</script>

<template>
  <main class="new-player-gift-preview">
    <button type="button" @click="open = true">Open New Player Gift preview</button>
    <NewPlayerGiftModal
      :modal="modal"
      :open="open"
      @buy="open = false"
      @close="open = false"
      @countdown-complete="open = false"
    />
  </main>
</template>

<style scoped>
.new-player-gift-preview {
  min-height: 100dvh;
  background: #080a1c;
}

.new-player-gift-preview > button {
  position: fixed;
  top: 18px;
  left: 18px;
  z-index: 1;
  border: 1px solid rgba(143, 218, 255, 0.5);
  border-radius: 8px;
  background: rgba(11, 25, 64, 0.86);
  padding: 10px 14px;
  color: #fff;
  cursor: pointer;
}
</style>
