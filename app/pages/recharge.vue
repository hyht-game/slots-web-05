<script setup lang="ts">
import type { PaymentMethodItem } from '~/api/usePaymentMethods'
import PaymentMethodModal from '~/components/payment/PaymentMethodModal.vue'
import PaymentRedirectLock from '~/components/payment/PaymentRedirectLock.vue'
import { openPendingExternalTab, redirectPendingExternalTab } from '~/lib/utils'

definePageMeta({ layout: 'default' })

const { refreshShopInfo, shopInfo, shopInfoError, shopInfoPending } = useShopInfo()
const { createPaymentOrder, isCreatingPaymentOrder } = usePaymentOrders()
const { paymentMethods, paymentMethodsError, paymentMethodsPending, refreshPaymentMethods } = usePaymentMethods()
const { user } = useAuth()
const { openAuthModal } = useAuthModal()
const { toast } = useToast()

const hasMounted = ref(false)
const pendingPaymentOrder = ref<{ orderSource: PaymentOrderSource; sourceOrderId: number } | null>(null)
const isPaymentRedirecting = ref(false)

const purchaseOffers = computed(() => hasMounted.value ? shopInfo.value?.offers ?? [] : [])
const emptyOfferMessage = computed(() => shopInfoError.value || 'No coin packages are available right now.')
const isLoggedIn = computed(() => hasMounted.value && Boolean(user.value))
const isPaymentMethodModalOpen = computed(() => Boolean(pendingPaymentOrder.value))
const buyingIds = computed(() => purchaseOffers.value.filter(offer => isOfferBuying(offer.sourceOrderId)).map(offer => offer.sourceOrderId).filter((id): id is number => id !== undefined))
// Use the image's intrinsic ratio so a replacement banner can have a different shape.
const bannerImage = '/images/banner/phiboss-recharge.webp'

usePaymentRedirectReturnUnlock(isPaymentRedirecting)


function isOfferBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.SHOP, sourceOrderId)
}

function getOfferPaymentAmount(sourceOrderId?: number) {
  return purchaseOffers.value.find(offer => offer.sourceOrderId === sourceOrderId)?.rawPrice
}

async function buyOffer(sourceOrderId?: number) {
  if (isOfferBuying(sourceOrderId)) return

  if (!isLoggedIn.value) {
    openAuthModal('register')
    return
  }

  if (!sourceOrderId) {
    toast('This coin package is unavailable right now.', 'error')
    return
  }

  pendingPaymentOrder.value = {
    orderSource: PAYMENT_ORDER_SOURCE.SHOP,
    sourceOrderId,
  }

  void refreshPaymentMethods({ amount: getOfferPaymentAmount(sourceOrderId), currency: 'USD' }).catch(error => {
    toast(error instanceof Error ? error.message : 'Unable to load payment methods.', 'error')
  })
}

function closePaymentMethodModal() {
  if (isPaymentRedirecting.value || paymentMethodsPending.value) return
  if (pendingPaymentOrder.value && isOfferBuying(pendingPaymentOrder.value.sourceOrderId)) return
  pendingPaymentOrder.value = null
}

async function selectPaymentMethod(method: PaymentMethodItem) {
  if (isPaymentRedirecting.value || paymentMethodsPending.value || !pendingPaymentOrder.value) return

  const order = pendingPaymentOrder.value
  const paymentTab = openPendingExternalTab({ mobileOnly: true })

  try {
    const paymentLink = await createPaymentOrder({
      order_source: order.orderSource,
      payment_method: method.method,
      source_order_id: order.sourceOrderId,
    })

    pendingPaymentOrder.value = null
    isPaymentRedirecting.value = true
    await nextTick()
    if (!redirectPendingExternalTab(paymentTab, paymentLink)) {
      isPaymentRedirecting.value = false
      toast('Payment page was closed before it opened. Please try again.', 'info')
    }
  } catch (error) {
    paymentTab && paymentTab.close()
    isPaymentRedirecting.value = false
    toast(error instanceof Error ? error.message : 'Unable to open payment page.', 'error')
  }
}

onMounted(() => {
  hasMounted.value = true

  void refreshShopInfo().catch(() => {
    // The shared request state renders the page-level error message.
  })
})

</script>

<template>
  <div class="coin-store">
    <h1 class="sr-only">Buy coins</h1>
    <div class="coin-store__banner"><picture><source media="(max-width: 1000px)" srcset="/images/banner/mobile/phiboss-recharge.webp" width="407" height="140"><img :src="bannerImage" width="1585" height="305" alt="Coin Store — More coins, more spins, more fun"></picture></div>
    <section class="coin-store__content" aria-label="Coin packages">
      <div v-if="isLoggedIn" class="coin-store__toolbar"><NuxtLink to="/purchase-history">Purchase history <span aria-hidden="true">›</span></NuxtLink></div>
      <CoinPackageGrid v-if="purchaseOffers.length" :offers="purchaseOffers" :buying-ids="buyingIds" @buy="buyOffer" />
      <div v-else-if="!hasMounted || shopInfoPending" class="coin-store__loading" role="status" aria-label="Loading coin packages"><span v-for="index in 9" :key="index"></span><span class="sr-only">Loading coin packages…</span></div>
      <div v-else class="coin-store__empty" role="status"><p>{{ emptyOfferMessage }}</p><button type="button" @click="refreshShopInfo()">Try again</button></div>
    </section>
    <PaymentMethodModal
      :error="paymentMethodsError"
      :loading="paymentMethodsPending"
      :methods="paymentMethods"
      :open="isPaymentMethodModalOpen"
      :pending="Boolean(isPaymentRedirecting || (pendingPaymentOrder && isOfferBuying(pendingPaymentOrder.sourceOrderId)))"
      @close="closePaymentMethodModal"
      @select="selectPaymentMethod"
    />
    <PaymentRedirectLock :open="isPaymentRedirecting" />

  </div>
</template>

<style scoped>
.coin-store { max-width: var(--app-content-max, 1440px); min-height: calc(100dvh - 60px); margin: 0 auto; padding: 0 24px 64px; color: #fff; font-family: var(--font-body); overflow-x: clip; }
.coin-store__banner { position: relative; width: 100%; aspect-ratio: 1546 / 250; margin-top: 1.6818%; overflow: visible; }
/* Align the solid frame with the content; the original artwork's glow overflows it. */
.coin-store__banner img { position: absolute; display: block; width: 102.5226%; max-width: none; height: auto; left: -1.2937%; top: -10.4%; }
.coin-store__content { padding: 22px 0 0; }
.coin-store__toolbar { display: flex; justify-content: flex-end; margin-bottom: 14px; }
.coin-store__toolbar a { color: #b8a1db; font-size: 12px; text-decoration: none; }
.coin-store__toolbar a:hover { color: #ead8ff; }
.coin-store__toolbar span { margin-left: 6px; }
.coin-store__loading { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 24px 28px; }
.coin-store__loading > span:not(.sr-only) { aspect-ratio: 490 / 218; border-radius: 14px; background: #17133a; }
.coin-store__empty { padding: 60px 16px; text-align: center; color: #b5a5cd; }
.coin-store__empty button { margin-top: 16px; border: 1px solid #705099; border-radius: 8px; padding: 9px 18px; color: #fff; background: #281947; }
@media (max-width: 1000px) {
  .coin-store { max-width: 568px; padding: 0 6px 40px; min-height: calc(100dvh - 60px); }
  .coin-store__banner { aspect-ratio: 386 / 117; margin-top: 2.8497%; }
  .coin-store__banner img { width: 105.4404%; left: -2.3316%; top: -9.4017%; }
  .coin-store__content { padding: 10px 0 0; }
  .coin-store { padding-bottom: 0; }
  .coin-store__toolbar { margin: 0 6px 10px; }
  .coin-store__loading { grid-template-columns: 1fr; gap: 14px; max-width: 560px; margin: 0 auto; }
  .coin-store__loading > span:not(.sr-only) { aspect-ratio: 540 / 196; }
}
@media (max-width: 600px) { .coin-store__loading { grid-template-columns: 1fr; gap: 22px; } }
</style>
