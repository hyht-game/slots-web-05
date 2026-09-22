<script setup lang="ts">
import TreasureVaultModal from '~/components/promotion/TreasureVaultModal.vue'
import { getPromotionBuyModalBySlug, type TreasureVaultModal as VaultData } from '~/mock/promotion-modals'

if (!import.meta.dev) throw createError({ statusCode:404, statusMessage:'Not found' })
definePageMeta({ layout:false })
const open = ref(false)
const notice = ref('')
const modal = ref({ ...getPromotionBuyModalBySlug('treasure-vault') } as VaultData)
function preview(state: 'closed' | 'opened' | 'active') {
  modal.value = {
    ...getPromotionBuyModalBySlug('treasure-vault') as VaultData,
    boxOpened:state !== 'closed', activated:state === 'active',
    poolLabel:state === 'closed' ? '???' : '110',
    canClaim:state === 'active', claimableRebateLabel:'5 SC', claimableRebate:5,
    ctaAction:state === 'closed' ? 'open-box' : state === 'opened' ? 'recharge' : 'claim',
    ctaLabel:state === 'opened' ? 'DEPOSIT $10' : 'OPEN',
    description:state === 'active' ? 'Your 5 SC reward is ready to collect.' : 'Open the vault to reveal your SC Grand Bonus Event.',
  }
  open.value = true
}
onMounted(() => preview('closed'))
</script>
<template>
  <main class="vault-preview">
    <p>Vault 开发预览 · 示例数据，不会充值或领取真实奖励</p>
    <button @click="preview('closed')">未开箱</button>
    <button @click="preview('opened')">已开箱</button>
    <button @click="preview('active')">可领取</button>
    <p role="status">{{ notice }}</p>
    <TreasureVaultModal :open="open" :modal="modal" @close="open = false" @open-box="preview('opened')" @claim="notice = '预览：未领取真实奖励'; open = false" @recharge="notice = '预览：未发起支付'; open = false" />
  </main>
</template>
<style scoped>
.vault-preview { min-height:100dvh; padding:24px; background:#09091d; color:#fff; }
.vault-preview button { margin:12px 12px 0 0; padding:8px 16px; border:1px solid #a78bd1; border-radius:8px; }
</style>
