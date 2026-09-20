<script setup lang="ts">
definePageMeta({ layout: 'default' })
const brand = useBrand()
useHead({ title: `Purchase history | ${brand.name}` })
const { paymentOrders, paymentOrdersCursor, paymentOrdersError, paymentOrdersPending, refreshPaymentOrders, loadMorePaymentOrders } = usePaymentOrderList()
const activeStatus = ref('All')
const filters = ['All', 'Completed', 'Pending', 'Failed']
const initialLoading = ref(true)
const loadingMore = ref(false)
const refreshing = ref(false)
const visibleOrders = computed(() => activeStatus.value === 'All' ? paymentOrders.value : paymentOrders.value.filter(order => order.status === activeStatus.value))
function statusClass(status: string) { return ['Completed', 'Pending', 'Failed'].includes(status) ? `order-status--${status.toLowerCase()}` : '' }
async function refresh() {
  if (paymentOrdersPending.value) return
  refreshing.value = true
  try { await refreshPaymentOrders() } catch { /* Error state is displayed inline. */ }
  finally { initialLoading.value = false; refreshing.value = false }
}
async function loadMore() {
  if (paymentOrdersPending.value) return
  loadingMore.value = true
  try { await loadMorePaymentOrders() } catch { /* Keep already loaded orders visible. */ }
  finally { loadingMore.value = false }
}
onMounted(async () => {
  initialLoading.value = paymentOrders.value.length === 0
  await refresh()
})
watch(paymentOrdersPending, pending => { if (!pending) initialLoading.value = false })
</script>

<template>
  <section class="orders-page">
    <header class="orders-heading">
      <div><h1>Purchase history</h1><p>Your coin package payments, all in one place.</p></div>
      <NuxtLink to="/recharge" class="orders-back"><img src="/icons/icon-chevron-left.svg" alt="">Coin Store</NuxtLink>
    </header>

    <div class="orders-panel">
      <div class="orders-toolbar">
        <div class="orders-tabs" role="group" aria-label="Filter loaded orders by status">
          <button v-for="status in filters" :key="status" type="button" :aria-pressed="activeStatus === status" @click="activeStatus = status">{{ status }}</button>
        </div>
        <button type="button" class="orders-refresh" :disabled="paymentOrdersPending" @click="refresh">{{ refreshing && !initialLoading ? 'Refreshing…' : 'Refresh' }}</button>
      </div>
      <div class="orders-meta"><span>{{ paymentOrders.length }} orders loaded</span><span v-if="activeStatus !== 'All'">{{ visibleOrders.length }} {{ activeStatus.toLowerCase() }}</span></div>
      <p v-if="paymentOrdersError && paymentOrders.length" class="orders-error" role="status">{{ paymentOrdersError }}</p>
      <div class="orders-table-head" aria-hidden="true"><span>Order</span><span>Amount</span><span>Status</span><span>Date</span></div>
      <div v-if="initialLoading && !paymentOrders.length" class="orders-empty" role="status"><span class="orders-spinner" aria-hidden="true"></span><p>Loading purchase history…</p></div>
      <div v-else-if="visibleOrders.length" class="orders-list">
        <article v-for="entry in visibleOrders" :key="entry.id" class="order-row">
          <div class="order-id"><span class="order-label">Order</span><strong :title="entry.id.replace('payment-order-', '#')">{{ entry.id.replace('payment-order-', '#') }}</strong></div>
          <div class="order-amount"><span class="order-label">Amount</span><strong>{{ entry.total }}</strong></div>
          <div class="order-state"><span class="order-status" :class="statusClass(entry.status)"><i aria-hidden="true"></i>{{ entry.status }}</span></div>
          <div class="order-date"><span class="order-label">Date</span><time>{{ entry.purchasedAt }}</time></div>
        </article>
      </div>
      <div v-else class="orders-empty" role="status">
        <img src="/icons/redeem/history.svg" alt="">
        <h2>{{ paymentOrdersError && !paymentOrders.length ? 'Unable to load history' : activeStatus === 'All' ? 'No purchases yet' : 'No matching orders' }}</h2>
        <p>{{ paymentOrdersError && !paymentOrders.length ? paymentOrdersError : activeStatus === 'All' ? 'Your coin package purchases will appear here.' : 'There are no orders with this status in the loaded records.' }}</p>
        <button v-if="paymentOrdersError && !paymentOrders.length" type="button" :disabled="paymentOrdersPending" @click="refresh">Try again</button>
        <button v-else-if="activeStatus !== 'All'" type="button" @click="activeStatus = 'All'">Show all orders</button>
        <NuxtLink v-else to="/recharge">Browse coin packages</NuxtLink>
      </div>
      <footer v-if="paymentOrdersCursor" class="orders-footer"><button type="button" :disabled="paymentOrdersPending" @click="loadMore">{{ loadingMore ? 'Loading…' : 'Load more orders' }}</button></footer>
    </div>
  </section>
</template>

<style scoped>
.orders-page { width: 82%; min-width: min(100%, 960px); max-width: 1180px; min-height: calc(100dvh - 60px); margin: 0 auto; padding: 24px 28px 64px; color: #eee8ff; font-family: var(--font-body); }
.orders-heading { display: flex; align-items: center; justify-content: space-between; gap: 20px; margin-bottom: 24px; }
.orders-heading h1 { margin: 0; font-size: 28px; line-height: 1.25; font-weight: 500; }
.orders-heading p { color: #a79aba; font-size: 13px; margin: 7px 0 0; }
.orders-back { display: flex; align-items: center; gap: 7px; flex-shrink: 0; padding: 10px 14px; border: 1px solid #655080; border-radius: 8px; background: #171332; color: #daccf0; font-size: 13px; }
.orders-back img { width: 16px; height: 16px; }
.orders-panel { border: 1px solid transparent; border-image: url('/images/common/panel-purple.webp') 24 fill / 16px / 0 stretch; border-radius: 14px; min-width: 0; padding: 2px; }
.orders-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 18px 20px 10px; }
.orders-tabs { display: flex; gap: 6px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
.orders-tabs button { flex-shrink: 0; padding: 8px 13px; border: 1px solid transparent; border-radius: 8px; color: #b8a9ce; background: #0e0d2d; font-size: 12px; }
.orders-tabs button[aria-pressed='true'] { border-image: url('/images/common/panel-purple.webp') 24 fill / 8px / 0 stretch; color: #fff; }
.orders-refresh { color: #d3b5ee; font-size: 12px; min-width: 58px; }
.orders-meta { display: flex; justify-content: space-between; color: #a59abc; padding: 0 22px 16px; font-size: 11px; }
.orders-table-head, .order-row { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(100px, .8fr) minmax(110px, .85fr) minmax(180px, 1.2fr); align-items: center; gap: 16px; padding: 16px 22px; }
.orders-table-head { color: #cfc2e3; font-size: 13px; border-block: 1px solid #65508040; background: #0e0d2d44; }
.order-row { min-height: 72px; border-bottom: 1px solid #65508036; font-size: 13px; }
.order-row:last-child { border-bottom: 0; }
.order-row > div { min-width: 0; }
.order-id strong { display: block; font-weight: 400; color: #aeb7d8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.order-amount strong { font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
.order-label { display: none; }
.order-date { color: #a79abb; font-size: 12px; line-height: 1.5; }
.order-status { display: inline-flex; align-items: center; gap: 7px; color: #c9bedb; font-size: 12px; white-space: nowrap; }
.order-status i { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.order-status--completed { color: #9beaaf; }
.order-status--pending { color: #efcf8c; }
.order-status--failed { color: #e7a0b9; }
.orders-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 330px; padding: 32px 20px; text-align: center; }
.orders-empty > img { width: 34px; height: 34px; opacity: .6; margin-bottom: 16px; }
.orders-empty h2 { font-size: 20px; font-weight: 500; margin: 0; }
.orders-empty p { max-width: 420px; color: #b0a2c3; font-size: 13px; line-height: 1.6; margin: 10px 0; }
.orders-empty button, .orders-empty a, .orders-footer button { margin-top: 10px; padding: 10px 20px; border: 1px solid #795299; border-radius: 8px; background: #281747; color: #e6d5f8; font-size: 13px; }
.orders-footer { display: flex; justify-content: center; padding: 8px 20px 20px; border-top: 1px solid #65508036; }
.orders-error { margin: 0; padding: 10px 22px; color: #e7adbf; font-size: 12px; }
.orders-spinner { width: 22px; height: 22px; border: 2px solid #70509966; border-top-color: #c8a1f4; border-radius: 50%; animation: orders-spin .8s linear infinite; }
.orders-page button:disabled { opacity: .5; cursor: wait; }
.orders-page :is(button,a):focus-visible { outline: 2px solid #cca4f1; outline-offset: 3px; }
@keyframes orders-spin { to { transform: rotate(360deg); } }
@media (hover: hover) { .order-row:hover { background: #ffffff03; } .orders-back:hover, .orders-refresh:hover { color: #fff; } }
@media (max-width:1000px) {
 .orders-page { width: 100%; min-width: 0; padding: 18px 10px 40px; }
 .orders-heading { align-items: flex-start; gap: 10px; margin-bottom: 20px; }
 .orders-heading h1 { font-size: 22px; }
 .orders-heading p { font-size: 12px; max-width: 220px; line-height: 1.5; }
 .orders-back { padding: 8px; font-size: 11px; gap: 4px; }
 .orders-toolbar { padding: 14px 12px 10px; gap: 8px; }
 .orders-tabs button { padding: 8px 10px; font-size: 11px; }
 .orders-refresh { min-width: 45px; font-size: 11px; }
 .orders-meta { padding: 0 14px 12px; }
 .orders-table-head { display: none; }
 .order-row { grid-template-columns: 1fr auto; padding: 16px 14px; gap: 10px; }
 .order-id { grid-column: 1; grid-row: 1; }
 .order-state { grid-column: 2; grid-row: 1; }
 .order-amount { grid-column: 1; grid-row: 2; }
 .order-date { grid-column: 2; grid-row: 2; text-align: right; max-width: 155px; }
 .order-label { display: block; font-size: 10px; color: #a297b4; margin-bottom: 5px; }
 .order-status { font-size: 11px; }
}
@media (prefers-reduced-motion:reduce) { .orders-spinner { animation: none; } }
</style>
