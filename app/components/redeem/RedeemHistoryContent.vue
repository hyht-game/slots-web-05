<script setup lang="ts">
import type { PayoutHistoryRow } from '~/api/usePayoutOrderList'

defineProps<{
  forceDesktop?: boolean
  showBackButton?: boolean
  standalone?: boolean
  designTable?: boolean
}>()

const { authUserKey } = useAuth()
const { toast } = useToast()
const {
  loadMorePayoutOrders,
  payoutOrders,
  payoutOrdersCursor,
  payoutOrdersError,
  payoutOrdersPending,
  refreshPayoutOrders,
} = usePayoutOrderList()
const { cancelPayoutOrder, cancelPayoutOrderPendingId } = usePayoutOrders()
const { claimRewardBox } = useRewardBox()

const cancelModalOpen = ref(false)
const cancelTargetOrder = ref<PayoutHistoryRow | null>(null)
const orderPopoverTarget = ref<PayoutHistoryRow | null>(null)
const orderPopoverPanelRef = ref<HTMLElement | null>(null)

const displayOrders = computed(() => payoutOrders.value)
const hasOrders = computed(() => displayOrders.value.length > 0)
const hasLoadedHistory = ref(hasOrders.value)
const initialHistoryLoading = computed(() => payoutOrdersPending.value && !hasLoadedHistory.value)
const loadingMore = ref(false)
watch(payoutOrders, () => { hasLoadedHistory.value = true })
watch(authUserKey, () => { hasLoadedHistory.value = false })

function openCancelModal(order: PayoutHistoryRow) {
  cancelTargetOrder.value = order
  cancelModalOpen.value = true
}

function openOrderPopover(order: PayoutHistoryRow) {
  orderPopoverTarget.value = order
}

function closeOrderPopover() {
  orderPopoverTarget.value = null
}

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => Boolean(orderPopoverTarget.value),
  panel: orderPopoverPanelRef,
  onClose: closeOrderPopover,
})

async function copyOrderId(orderId: PayoutHistoryRow['orderId']) {
  const text = String(orderId)

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.left = '-9999px'
      document.body.appendChild(textarea)
      textarea.select()
      const copied = document.execCommand('copy')
      textarea.remove()

      if (!copied) {
        throw new Error('Copy failed')
      }
    }

    toast('Order number copied.', 'success')
  } catch {
    toast('Failed to copy order number.', 'error')
  }
}

async function submitCancelOrder(body: Parameters<typeof cancelPayoutOrder>[0]) {
  try {
    await cancelPayoutOrder(body)
    toast('Your redemption request has been canceled.', 'success')
    cancelModalOpen.value = false
    cancelTargetOrder.value = null
    await refreshPayoutOrders().catch(() => undefined)

    if (authUserKey.value) {
      await claimRewardBox({ force: true, silent: true, userKey: authUserKey.value }).catch(() => undefined)
    }
  } catch (error) {
    toast(error instanceof Error ? error.message : 'We could not cancel this redemption. Please try again.', 'error')
  }
}

async function loadMore() {
  if (payoutOrdersPending.value) return
  loadingMore.value = true
  try {
    await loadMorePayoutOrders()
  } catch (error) {
    toast(error instanceof Error ? error.message : 'We could not load more redemption history. Please try again.', 'error')
  } finally {
    loadingMore.value = false
  }
}

onMounted(() => {
  if (!authUserKey.value) return

  void refreshPayoutOrders().catch(() => {
    // 历史列表失败时在组件内展示错误文案，不阻塞主页面。
  })
})

watch(authUserKey, userKey => {
  if (!userKey) return
  void refreshPayoutOrders().catch(() => undefined)
})
</script>

<template>
  <div class="redeem-history-content" :class="{ 'redeem-history-content--desktop': forceDesktop, 'redeem-history-content--standalone': standalone }">
    <div class="redeem-history-title-row" :class="{ 'redeem-history-title-row--with-back': showBackButton }">
      <NuxtLink v-if="showBackButton" to="/redeem" class="redeem-history-back" aria-label="Back to redeem">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 6 9 12l6 6" />
        </svg>
      </NuxtLink>
      <div class="redeem-history-heading-copy">
        <h2 class="redeem-history-title">{{ standalone ? 'Redemption History' : 'REDEMPTION ORDERS' }}</h2>
        <p v-if="standalone" class="redeem-history-subtitle">{{ displayOrders.length }} redemption {{ displayOrders.length === 1 ? 'order' : 'orders' }}</p>
      </div>
    </div>

    <div v-if="standalone" class="redeem-history-standalone">
      <div v-if="initialHistoryLoading && !hasOrders" class="redeem-history-empty">
        Loading...
      </div>

      <div v-else-if="payoutOrdersError && !hasOrders" class="redeem-history-empty redeem-history-empty--small">
        {{ payoutOrdersError }}
      </div>

      <div v-else-if="!hasOrders" class="redeem-history-empty">
        No redemptions yet
      </div>

      <div v-else class="redeem-history-standalone__list">
        <article v-for="order in displayOrders" :key="order.id" class="redeem-history-order-card">
          <header class="redeem-history-order-card__header">
            <div class="redeem-history-order-card__number">
              <span>Order</span>
              <button type="button" @click="openOrderPopover(order)">#{{ order.orderId }}</button>
            </div>
            <span class="redeem-history-status-pill" :class="`redeem-history-status--${order.statusCode}`">{{ order.status }}</span>
          </header>

          <div class="redeem-history-order-card__receiver">
            <div>
              <span>Receiver</span>
              <strong>{{ order.account || order.name }}</strong>
              <em>{{ order.method }}</em>
            </div>
            <time>{{ order.createdAt }}</time>
          </div>

          <div class="redeem-history-order-card__metrics">
            <div>
              <span>SC Amount</span>
              <strong>{{ new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(order.amountValue) }} SC</strong>
            </div>
            <div>
              <span>USD Value</span>
              <strong>{{ order.receiveAmount }}</strong>
            </div>
            <div>
              <span>Total Fee</span>
              <strong>{{ order.totalFee }}</strong>
            </div>
          </div>

          <p v-if="order.failureReason" class="redeem-history-order-card__failure">{{ order.failureReason }}</p>

          <footer v-if="order.canCancel" class="redeem-history-order-card__actions">
            <button
              type="button"
              class="redeem-history-standalone-cancel"
              :disabled="cancelPayoutOrderPendingId === order.orderId"
              @click="openCancelModal(order)"
            >
              {{ cancelPayoutOrderPendingId === order.orderId ? 'Canceling...' : 'Cancel redemption' }}
            </button>
          </footer>
        </article>

        <div class="redeem-history-standalone__footer">
          <span>Showing {{ displayOrders.length }} orders</span>
          <button
            v-if="payoutOrdersCursor"
            type="button"
            class="redeem-history-load-more"
            :disabled="payoutOrdersPending"
            @click="loadMore"
          >
            {{ loadingMore ? 'Loading...' : 'Load More' }}
          </button>
          <span class="redeem-history-live"><i></i> Live order feed</span>
        </div>
      </div>
    </div>

    <div v-else-if="designTable" class="redemption-table">
      <div class="redemption-table__head"><span>Order</span><span>Amount</span><span>Status</span><span>Date</span></div>
      <div v-if="!hasOrders" class="redemption-table__empty" role="status">{{ initialHistoryLoading ? 'Loading…' : payoutOrdersError || 'No redemptions yet' }}</div>
      <div v-else class="redemption-table__body">
        <div v-for="order in displayOrders" :key="order.id" class="redemption-table__row">
          <button type="button" :title="order.account || order.name" @click="openOrderPopover(order)">#{{ order.orderId }}</button>
          <span class="redemption-table__amount"><img src="/icons/hb-sc.webp" alt="SC">{{ new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(order.amountValue) }}</span>
          <div><span :class="`redeem-history-status--${order.statusCode}`">{{ order.status }}</span><button v-if="order.canCancel" class="redemption-table__cancel" type="button" :disabled="cancelPayoutOrderPendingId === order.orderId" @click="openCancelModal(order)">Cancel</button></div>
          <time>{{ order.createdAt }}</time>
        </div>
      </div>
      <button v-if="payoutOrdersCursor" type="button" class="redemption-table__more" :disabled="payoutOrdersPending" @click="loadMore">{{ loadingMore ? 'Loading…' : 'Load more' }}</button>
    </div>
    <div v-else class="redeem-history-table">
      <div class="redeem-history-head">
        <span>Order</span>
        <span>Receiver</span>
        <span>SC Amount</span>
        <span>USD Value</span>
        <span>Status</span>
      </div>

      <div v-if="initialHistoryLoading && !hasOrders" class="redeem-history-empty">
        Loading...
      </div>

      <div v-else-if="payoutOrdersError && !hasOrders" class="redeem-history-empty redeem-history-empty--small">
        {{ payoutOrdersError }}
      </div>

      <div v-else-if="!hasOrders" class="redeem-history-empty">
        No redemptions yet
      </div>

      <template v-else>
        <div class="redeem-history-list">
          <article v-for="order in displayOrders" :key="order.id" class="redeem-history-row">
            <div class="redeem-history-row__order">
              <button type="button" class="redeem-history-order-number" :title="`#${order.orderId}`" @click="openOrderPopover(order)">
                #{{ order.orderId }}
              </button>
            </div>

            <div class="redeem-history-row__receiver">
              <strong :title="order.account || order.name">{{ order.account || order.name }}</strong>
              <em :title="order.method">{{ order.method }}</em>
            </div>

            <div class="redeem-history-row__amount">
              <strong>{{ new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(order.amountValue) }} SC</strong>
            </div>

            <div class="redeem-history-row__value">
              <strong>{{ order.receiveAmount }}</strong>
            </div>

            <div class="redeem-history-row__status" :class="{ 'redeem-history-row__status--cancellable': order.canCancel }">
              <span class="redeem-history-status-pill" :class="`redeem-history-status--${order.statusCode}`">{{ order.status }}</span>
              <button
                v-if="order.canCancel"
                type="button"
                class="redeem-history-cancel"
                :disabled="cancelPayoutOrderPendingId === order.orderId"
                @click="openCancelModal(order)"
              >
                {{ cancelPayoutOrderPendingId === order.orderId ? 'Canceling...' : 'Cancel' }}
              </button>
            </div>
          </article>
        </div>

        <div class="redeem-history-footer">
          <span>SHOWING {{ displayOrders.length }} ORDERS</span>
          <button
            v-if="payoutOrdersCursor"
            type="button"
            class="redeem-history-load-more"
            :disabled="payoutOrdersPending"
            @click="loadMore"
          >
            {{ loadingMore ? 'Loading...' : 'Load More' }}
          </button>
          <span class="redeem-history-live"><i></i> LIVE ORDER FEED</span>
        </div>
      </template>
    </div>

    <PayoutCancelModal
      v-model="cancelModalOpen"
      :loading="Boolean(cancelTargetOrder && cancelPayoutOrderPendingId === cancelTargetOrder.orderId)"
      :order-id="cancelTargetOrder?.orderId"
      @submit="submitCancelOrder"
    />

    <Teleport to="body">
      <Transition name="redeem-history-order-popover">
        <div v-if="orderPopoverTarget" class="redeem-history-order-popover-backdrop" @click.self="closeOrderPopover">
          <section
            ref="orderPopoverPanelRef"
            class="redeem-history-order-popover"
            role="dialog"
            aria-modal="true"
            aria-labelledby="redeem-history-order-popover-title"
            @click.stop
          >
            <button type="button" class="redeem-history-order-popover__close" aria-label="Close order number" @click="closeOrderPopover">
              ×
            </button>
            <span class="redeem-history-order-popover__kicker">Redemption Order</span>
            <h2 id="redeem-history-order-popover-title">Copy order number</h2>
            <p>Keep this number for tracking or support requests.</p>
            <div class="redeem-history-order-popover__number">
              <span aria-hidden="true">#</span>
              <strong>{{ orderPopoverTarget.orderId }}</strong>
            </div>
            <button type="button" class="redeem-history-order-popover__copy" @click="copyOrderId(orderPopoverTarget.orderId)">
              Copy order number
            </button>
          </section>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.redeem-history-content {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

.redeem-history-title-row {
  position: relative;
  display: flex;
  min-height: 43px;
  align-items: center;
  justify-content: center;
}

.redeem-history-title-row--with-back {
  padding-inline: 42px;
}

.redeem-history-title {
  text-align: center;
  font-family: var(--font-display-condensed);
  font-size: clamp(2.6rem, 6vw, 5.7rem);
  font-weight: 400;
  line-height: 0.96;
  letter-spacing: 0.02em;
  color: #fff;
}

.redeem-history-back {
  position: absolute;
  left: 0;
  top: 50%;
  display: inline-flex;
  height: 36px;
  width: 36px;
  transform: translateY(-50%);
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: #fff;
  font-size: 42px;
  font-weight: 400;
  line-height: 1;
  transition: background 0.18s ease;
}

.redeem-history-back:hover {
  background: rgba(255, 255, 255, 0.08);
}

.redeem-history-back svg {
  height: 22px;
  width: 22px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.8;
}

.redeem-history-table {
  margin-top: clamp(30px, 5vw, 68px);
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

.redeem-history-head {
  display: grid;
  grid-template-columns: minmax(120px, 1.05fr) minmax(120px, 1fr) minmax(180px, 1.32fr) minmax(86px, 0.55fr);
  align-items: center;
  border-radius: 13px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.075), rgba(255, 255, 255, 0.025)),
    #3d414d;
  padding: 13px 16px;
  color: rgba(255, 255, 255, 0.68);
  font-size: 11px;
  font-weight: 900;
  letter-spacing: 0.1em;
  line-height: 1;
  text-transform: uppercase;
}

.redeem-history-head span + span {
  border-left: 1px solid rgba(255, 255, 255, 0.12);
  padding-left: 16px;
}

.redeem-history-empty {
  display: flex;
  min-height: 210px;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 38px 8px 18px;
  text-align: center;
  color: rgba(255, 255, 255, 0.24);
  font-size: clamp(1.9rem, 6vw, 4.2rem);
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.06em;
}

.redeem-history-empty--small {
  font-size: clamp(1.05rem, 3vw, 1.45rem);
  line-height: 1.25;
}

.redeem-history-list {
  margin-top: 10px;
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  gap: 11px;
  overflow-y: auto;
  padding-right: 2px;
}

.redeem-history-row {
  display: grid;
  grid-template-columns: minmax(120px, 1.05fr) minmax(120px, 1fr) minmax(180px, 1.32fr) minmax(86px, 0.55fr);
  gap: 12px;
  align-items: center;
  border: 1px solid rgba(255, 255, 255, 0.055);
  border-radius: 18px;
  background:
    radial-gradient(circle at 0% 0%, rgba(164, 31, 253, 0.12), transparent 34%),
    linear-gradient(180deg, rgba(22, 25, 34, 0.92), rgba(16, 18, 25, 0.86));
  padding: 14px 16px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.045);
}

.redeem-history-row__order,
.redeem-history-row__receiver,
.redeem-history-row__summary {
  min-width: 0;
}

.redeem-history-kicker {
  display: block;
  color: rgba(217, 184, 255, 0.5);
  font-size: 9px;
  font-weight: 950;
  letter-spacing: 0.12em;
  line-height: 1;
  text-transform: uppercase;
}

.redeem-history-order-heading {
  display: inline-flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 6px;
}

.redeem-history-row__order strong {
  display: block;
  overflow: hidden;
  margin-top: 7px;
  color: #54FF91;
  font-size: 18px;
  font-weight: 950;
  line-height: 1.1;
  letter-spacing: -0.04em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-row__receiver strong {
  display: block;
  overflow: hidden;
  margin-top: 7px;
  color: #fff;
  font-size: 14px;
  font-weight: 950;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-row__receiver em {
  margin-top: 5px;
  display: block;
  overflow: hidden;
  color: rgba(255, 255, 255, 0.38);
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-order-meta {
  margin-top: 5px;
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 4px;
  color: rgba(255, 255, 255, 0.38);
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
}

.redeem-history-order-meta span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.redeem-history-order-id {
  flex-shrink: 0;
  min-height: 20px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  padding: 0 8px;
  color: rgba(255, 255, 255, 0.72);
  font-size: 9px;
  font-weight: 950;
  line-height: 1;
  text-transform: uppercase;
  transition: background 0.16s ease, color 0.16s ease;
}

.redeem-history-order-id:hover {
  background: rgba(84, 255, 145, 0.12);
  color: #fff;
}

.redeem-history-order-id--mobile {
  display: none;
}

.redeem-history-order-id-text--mobile,
.redeem-history-order-copy--mobile {
  display: none;
}

.redeem-history-order-date--mobile {
  display: none;
}

.redeem-history-order-meta__separator {
  display: none;
}

.redeem-history-order-popover-backdrop {
  position: fixed;
  inset: 0;
  z-index: 220;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(1, 3, 14, 0.76);
  padding: 20px;
  -webkit-backdrop-filter: blur(12px);
  backdrop-filter: blur(12px);
}

.redeem-history-order-popover {
  position: relative;
  width: min(430px, 100%);
  border: 1px solid transparent;
  border-radius: 16px;
  background:
    linear-gradient(112deg, rgba(9, 20, 44, 0.98), rgba(19, 11, 42, 0.98) 58%, rgba(37, 8, 39, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.78) 0%, rgba(125, 61, 255, 0.66) 52.38%, rgba(255, 43, 214, 0.74) 95.24%) border-box;
  padding: 28px 26px 24px;
  color: #fff;
  text-align: center;
  box-shadow:
    0 28px 80px rgba(0, 0, 0, 0.54),
    0 0 28px rgba(125, 61, 255, 0.16),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
}

.redeem-history-order-popover__close {
  position: absolute;
  right: 14px;
  top: 14px;
  display: inline-flex;
  width: 30px;
  height: 30px;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border: 1px solid rgba(126, 250, 255, 0.16);
  border-radius: 8px;
  background: rgba(17, 28, 61, 0.72);
  color: rgba(213, 220, 242, 0.78);
  font-size: 20px;
  line-height: 1;
  transition: border-color 160ms ease, background-color 160ms ease, color 160ms ease;
}

.redeem-history-order-popover__close:hover {
  border-color: rgba(126, 250, 255, 0.48);
  background: rgba(32, 184, 255, 0.12);
  color: #fff;
}

.redeem-history-order-popover__kicker {
  display: block;
  color: #7efaff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  line-height: 1;
  text-transform: uppercase;
}

.redeem-history-order-popover h2 {
  margin: 10px 34px 0;
  color: #fff;
  font-family: var(--font-heading);
  font-size: 24px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: 0;
}

.redeem-history-order-popover p {
  margin: 10px auto 0;
  color: rgba(148, 163, 204, 0.9);
  font-size: 13px;
  line-height: 1.45;
}

.redeem-history-order-popover__number {
  display: flex;
  min-width: 0;
  min-height: 54px;
  align-items: center;
  margin-top: 20px;
  border: 1px solid rgba(46, 184, 240, 0.34);
  border-radius: 11px;
  background: rgba(7, 17, 45, 0.72);
  padding: 0 16px;
  text-align: left;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.035);
}

.redeem-history-order-popover__number span {
  flex: 0 0 auto;
  color: rgba(126, 250, 255, 0.62);
  font-size: 15px;
  font-weight: 700;
}

.redeem-history-order-popover__number strong {
  min-width: 0;
  overflow: hidden;
  margin-left: 3px;
  color: rgba(224, 232, 255, 0.98);
  font-size: 15px;
  font-weight: 700;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-order-popover__copy {
  display: flex;
  width: 100%;
  min-height: 46px;
  align-items: center;
  justify-content: center;
  margin-top: 16px;
  cursor: pointer;
  border-radius: 12px;
  background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  box-shadow: 0 8px 22px rgba(125, 61, 255, 0.3);
  transition: filter 160ms ease, transform 160ms ease;
}

.redeem-history-order-popover__copy:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.redeem-history-order-popover__copy:active {
  transform: translateY(0) scale(0.99);
}

.redeem-history-order-popover-enter-active,
.redeem-history-order-popover-leave-active {
  transition: opacity 0.18s ease;
}

.redeem-history-order-popover-enter-active .redeem-history-order-popover,
.redeem-history-order-popover-leave-active .redeem-history-order-popover {
  transition: transform 0.18s ease, opacity 0.18s ease;
}

.redeem-history-order-popover-enter-from,
.redeem-history-order-popover-leave-to {
  opacity: 0;
}

.redeem-history-order-popover-enter-from .redeem-history-order-popover,
.redeem-history-order-popover-leave-to .redeem-history-order-popover {
  opacity: 0;
  transform: translateY(8px) scale(0.98);
}

@media (max-width: 1000px) {
  .redeem-history-order-popover-backdrop {
    padding: 16px;
  }

  .redeem-history-order-popover {
    border-radius: 14px;
    padding: 25px 18px 19px;
  }

  .redeem-history-order-popover h2 {
    margin-top: 9px;
    font-size: 21px;
  }

  .redeem-history-order-popover__number {
    min-height: 50px;
    margin-top: 17px;
    padding-inline: 13px;
  }

  .redeem-history-order-popover__number strong {
    font-size: 13px;
  }

  .redeem-history-order-popover__copy {
    min-height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .redeem-history-order-popover-enter-active,
  .redeem-history-order-popover-leave-active,
  .redeem-history-order-popover-enter-active .redeem-history-order-popover,
  .redeem-history-order-popover-leave-active .redeem-history-order-popover {
    transition-duration: 1ms;
  }
}

.redeem-history-status-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.redeem-history-status-pill {
  display: inline-flex;
  min-height: 24px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  padding: 0 10px;
  color: rgba(255, 255, 255, 0.82);
  font-size: 10px;
  font-weight: 950;
  line-height: 1;
}

.redeem-history-receive {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 4px;
  color: rgba(255, 255, 255, 0.9);
  font-size: 12px;
  font-weight: 950;
  white-space: nowrap;
}

.redeem-history-receive span {
  min-width: 0;
  overflow: hidden;
  color: rgba(255, 255, 255, 0.56);
  text-overflow: ellipsis;
}

.redeem-history-receive strong {
  flex-shrink: 0;
  color: #54FF91;
  font-weight: 950;
}

.redeem-history-fees {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.redeem-history-fees span {
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.055);
  padding: 5px 8px;
  color: rgba(255, 255, 255, 0.42);
  font-size: 9px;
  font-weight: 850;
  line-height: 1;
}

.redeem-history-row__action {
  display: flex;
  justify-content: center;
}

.redeem-history-cancel,
.redeem-history-load-more {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 950;
}

.redeem-history-cancel {
  min-height: 36px;
  min-width: 74px;
  border: 1px solid rgba(255, 124, 131, 0.16);
  background: rgba(255, 62, 65, 0.12);
  color: #ff8b92;
}

.redeem-history-cancel:disabled,
.redeem-history-load-more:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.redeem-history-load-more {
  margin: 6px auto 0;
  min-height: 38px;
  min-width: 128px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.78);
}

.redeem-history-status--3 {
  background: rgba(84, 255, 145, 0.12) !important;
  color: #54FF91 !important;
}

.redeem-history-status--0,
.redeem-history-status--1,
.redeem-history-status--2,
.redeem-history-status--7,
.redeem-history-status--9,
.redeem-history-status--10,
.redeem-history-status--11,
.redeem-history-status--12 {
  background: rgba(92, 190, 255, 0.13) !important;
  color: #8fd5ff !important;
}

.redeem-history-status--8 {
  background: rgba(164, 31, 253, 0.14) !important;
  color: #d9b8ff !important;
}

.redeem-history-status--4,
.redeem-history-status--5,
.redeem-history-status--6 {
  background: rgba(255, 62, 65, 0.12) !important;
  color: #ff7c83 !important;
}

@media (max-width: 1000px) {
  .redeem-history-content,
  .redeem-history-table {
    min-height: 0;
    flex: none;
  }

  .redeem-history-title-row {
    min-height: 38px;
  }

  .redeem-history-title-row--with-back {
    padding-inline: 38px;
  }

  .redeem-history-back {
    height: 34px;
    width: 34px;
    font-size: 38px;
  }

  .redeem-history-title {
    font-size: clamp(1.9rem, 9vw, 3.1rem);
    letter-spacing: 0.01em;
  }

  .redeem-history-title-row--with-back .redeem-history-title {
    font-size: clamp(1.35rem, 7.2vw, 2.1rem);
  }

  .redeem-history-head {
    display: none;
  }

  .redeem-history-table {
    margin-top: 12px;
  }

  .redeem-history-list {
    margin-top: 0;
    gap: 10px;
    overflow: visible;
    padding-right: 0;
  }

  .redeem-history-row {
    grid-template-columns: 1fr;
    gap: 10px;
    border-color: rgba(255, 255, 255, 0.07);
    border-radius: 18px;
    background:
      radial-gradient(circle at 0% 0%, rgba(164, 31, 253, 0.16), transparent 36%),
      linear-gradient(145deg, rgba(44, 47, 59, 0.96), rgba(27, 30, 39, 0.96));
    padding: 14px;
    box-shadow: 0 14px 28px rgba(0, 0, 0, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.045);
  }

  .redeem-history-row__order {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px 12px;
  }

  .redeem-history-row__order .redeem-history-kicker {
    width: 100%;
  }

  .redeem-history-order-heading {
    width: 100%;
  }

  .redeem-history-row__order strong {
    margin-top: 0;
    font-size: 22px;
  }

  .redeem-history-row__order em {
    margin-top: 0;
    font-size: 10px;
  }

  .redeem-history-order-meta {
    display: flex;
    align-items: center;
    gap: 5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .redeem-history-order-meta span {
    display: inline;
  }

  .redeem-history-order-meta__separator {
    display: none;
  }

  .redeem-history-order-date--desktop {
    display: none !important;
  }

  .redeem-history-order-id--desktop {
    display: none;
  }

  .redeem-history-order-id-text--mobile {
    display: inline;
    min-width: 0;
    overflow: hidden;
    color: rgba(255, 255, 255, 0.5);
    text-overflow: ellipsis;
  }

  .redeem-history-order-copy--mobile {
    display: inline-flex;
    min-height: 20px;
    align-items: center;
    flex-shrink: 0;
    border-radius: 999px;
    background: rgba(164, 31, 253, 0.14);
    padding: 0 7px;
    color: rgba(255, 255, 255, 0.82);
    font-size: 8px;
    font-style: normal;
    font-weight: 950;
    line-height: 1;
    text-transform: uppercase;
  }

  .redeem-history-order-date--mobile {
    display: block;
    min-width: 0;
    margin-left: auto;
    overflow: hidden;
    color: rgba(255, 255, 255, 0.34);
    font-size: 10px;
    font-style: normal;
    font-weight: 800;
    line-height: 1.1;
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .redeem-history-fees {
    flex-wrap: nowrap;
    align-items: center;
  }

  .redeem-history-row__receiver {
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.04);
    padding: 10px 11px;
  }

  .redeem-history-row__summary {
    border-top: 1px solid rgba(255, 255, 255, 0.065);
    padding-top: 10px;
  }

  .redeem-history-status-line {
    justify-content: space-between;
  }

  .redeem-history-receive {
    font-size: 13px;
  }

  .redeem-history-row__action {
    justify-content: stretch;
  }

  .redeem-history-row__action--empty {
    display: none;
  }

  .redeem-history-cancel {
    width: 100%;
  }

  .redeem-history-empty {
    min-height: 42dvh;
    padding: 24px 6px;
    border-radius: 18px;
    background: rgba(255, 255, 255, 0.035);
    font-size: 31px;
  }

  .redeem-history-empty--small {
    font-size: 15px;
  }
}

@media (min-width: 1001px) {
  .redeem-history-title-row--with-back .redeem-history-title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: clamp(2rem, 5vw, 3.6rem);
  }

  .redeem-history-title-row--with-back + .redeem-history-table {
    margin-top: clamp(18px, 3vw, 34px);
    min-height: 0;
    overflow-y: auto;
    padding-right: 2px;
  }
}

@media (min-width: 1001px) and (max-width: 1399px) {
  .redeem-history-title {
    font-size: clamp(3rem, 9vw, 5.6rem);
  }

  .redeem-history-empty {
    min-height: 300px;
  }
}

@media (min-width: 1400px) {
  .redeem-history-title {
    white-space: nowrap;
    font-size: clamp(31px, 2vw, 40px);
    line-height: 1;
    letter-spacing: 0.01em;
  }

  .redeem-history-table {
    margin-top: clamp(18px, 1.55vw, 28px);
  }

  .redeem-history-head {
    border-radius: 16px;
    padding: clamp(13px, 0.9vw, 18px) clamp(12px, 1vw, 18px);
    font-size: clamp(10px, 0.62vw, 13px);
    font-weight: 800;
  }

  .redeem-history-empty {
    min-height: 0;
    padding: clamp(78px, 6.2vw, 118px) 8px 18px;
    align-items: flex-start;
    font-size: clamp(29px, 1.95vw, 40px);
    line-height: 1.05;
  }
}

.redeem-history-content--desktop .redeem-history-title {
  white-space: nowrap;
  font-size: clamp(31px, 2vw, 40px);
  line-height: 1;
  letter-spacing: 0.01em;
}

.redeem-history-content--desktop .redeem-history-table {
  margin-top: clamp(18px, 1.55vw, 28px);
  overflow: hidden;
}

.redeem-history-content--desktop .redeem-history-head {
  position: sticky;
  z-index: 2;
  top: 0;
  flex: 0 0 auto;
  border-radius: 16px;
  padding: clamp(13px, 0.9vw, 18px) clamp(12px, 1vw, 18px);
  font-size: clamp(10px, 0.62vw, 13px);
  font-weight: 800;
}

.redeem-history-content--desktop .redeem-history-empty {
  min-height: 0;
  padding: clamp(78px, 6.2vw, 118px) 8px 18px;
  align-items: flex-start;
  font-size: clamp(29px, 1.95vw, 40px);
  line-height: 1.05;
}

.redeem-history-content--desktop {
  overflow: hidden;
}

.redeem-history-content--desktop .redeem-history-list {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable;
}

.redeem-history-content--desktop .redeem-history-row,
.redeem-history-content--desktop .redeem-history-footer {
  flex: 0 0 auto;
}

/* Five-column order table used by the redesigned Redeem surface. */
.redeem-history-title-row {
  min-height: 34px;
  justify-content: flex-start;
}

.redeem-history-title-row:not(.redeem-history-title-row--with-back)::before {
  width: 4px;
  height: 24px;
  flex: 0 0 4px;
  margin-right: 14px;
  border-radius: 3px;
  background: linear-gradient(180deg, #20b8ff 0%, #ff48b8 100%);
  box-shadow: 0 0 8px rgba(32, 184, 255, 0.5);
  content: '';
}

.redeem-history-title,
.redeem-history-content--desktop .redeem-history-title {
  text-align: left;
  font-family: var(--font-body);
  font-size: 22px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0;
}

.redeem-history-table,
.redeem-history-content--desktop .redeem-history-table {
  margin-top: 14px;
}

.redeem-history-head,
.redeem-history-content--desktop .redeem-history-head,
.redeem-history-row {
  grid-template-columns: minmax(190px, 1.55fr) minmax(130px, 1.35fr) minmax(110px, 0.8fr) minmax(110px, 0.92fr) minmax(132px, 1fr);
  column-gap: 16px;
}

.redeem-history-head,
.redeem-history-content--desktop .redeem-history-head {
  min-height: 42px;
  border-radius: 0;
  background: transparent;
  padding: 0 14px;
  color: rgba(122, 143, 189, 1);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
  text-transform: uppercase;
}

.redeem-history-head span + span {
  border-left: 0;
  padding-left: 0;
}

.redeem-history-list {
  margin-top: 0;
  gap: 7px;
  padding-right: 0;
  scrollbar-width: thin;
  scrollbar-color: rgba(0, 229, 255, 0.3) transparent;
}

.redeem-history-row {
  min-height: 49px;
  border: 1px solid rgba(51, 115, 229, 0.12);
  border-radius: 12px;
  background: linear-gradient(90deg, rgba(9, 14, 36, 0.78) 0%, rgba(10, 9, 28, 0.68) 58%, rgba(26, 5, 33, 0.42) 100%);
  padding: 7px 14px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.025);
}

.redeem-history-row__order,
.redeem-history-row__receiver,
.redeem-history-row__amount,
.redeem-history-row__value,
.redeem-history-row__status {
  min-width: 0;
}

.redeem-history-order-number {
  overflow: hidden;
  max-width: 100%;
  color: rgba(207, 216, 242, 0.92);
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-order-number:hover {
  color: #7efaff;
}

.redeem-history-row__receiver strong,
.redeem-history-row__receiver em,
.redeem-history-row__amount strong,
.redeem-history-row__value strong {
  display: block;
  overflow: hidden;
  margin: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-row__receiver strong,
.redeem-history-row__value strong {
  color: rgba(186, 198, 230, 0.9);
  font-size: 13px;
  font-weight: 500;
}

.redeem-history-row__receiver em {
  margin-top: 3px;
  color: rgba(143, 155, 191, 0.52);
  font-size: 9px;
  font-style: normal;
  font-weight: 500;
}

.redeem-history-row__amount strong {
  color: rgba(220, 228, 248, 0.96);
  font-size: 14px;
  font-weight: 700;
}

@media (min-width: 1001px) {
  .redeem-history-head span:nth-child(3),
  .redeem-history-head span:nth-child(4) {
    text-align: center;
  }

  .redeem-history-row__amount,
  .redeem-history-row__value {
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
  }

  .redeem-history-row__amount strong,
  .redeem-history-row__value strong {
    width: 100%;
    text-align: center;
  }
}

.redeem-history-row__status {
  display: flex;
  align-items: center;
}

.redeem-history-row__status--cancellable {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 6px;
  padding-block: 2px;
}

.redeem-history-row__status--cancellable .redeem-history-status-pill {
  min-height: 26px;
}

.redeem-history-row__status--cancellable .redeem-history-cancel {
  width: auto;
  min-width: 66px;
  min-height: 26px;
  cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-left: 2px solid rgba(255, 72, 184, 0.9);
  border-radius: 4px;
  background: rgba(25, 13, 35, 0.94);
  padding: 0 9px 0 7px;
  color: rgba(255, 158, 203, 0.98);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: uppercase;
  text-decoration: none;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 3px 8px rgba(0, 0, 0, 0.18);
  transition: border-color 140ms ease, background 140ms ease, color 140ms ease, box-shadow 140ms ease, transform 140ms ease;
}

.redeem-history-row__status--cancellable .redeem-history-cancel::before,
.redeem-history-standalone-cancel::before {
  margin-right: 5px;
  color: #ff72bf;
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  content: "×";
}

.redeem-history-row__status--cancellable .redeem-history-cancel:hover:not(:disabled) {
  border-color: rgba(255, 126, 190, 0.44);
  border-left-color: #ff72bf;
  background: rgba(55, 21, 58, 0.98);
  color: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 0 10px rgba(255, 43, 214, 0.16);
  transform: translateY(-1px);
}

.redeem-history-row__status--cancellable .redeem-history-cancel:active:not(:disabled) {
  color: #fff;
  transform: translateY(0) scale(0.97);
}

.redeem-history-row__status--cancellable .redeem-history-cancel:disabled {
  border-color: rgba(148, 106, 136, 0.34);
  border-left-color: rgba(148, 106, 136, 0.48);
  background: rgba(38, 29, 42, 0.94);
  color: rgba(214, 176, 198, 0.62);
  opacity: 1;
  box-shadow: none;
}

.redeem-history-status-pill {
  min-width: 118px;
  min-height: 31px;
  border: 1px solid currentColor;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.04);
  padding: 0 12px;
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
}

.redeem-history-status--3 {
  border-color: rgba(33, 204, 102, 0.88);
  background: rgba(33, 204, 102, 0.12) !important;
  color: #14db78 !important;
  box-shadow: 0 0 10px rgba(33, 204, 102, 0.12);
}

.redeem-history-status--0,
.redeem-history-status--1,
.redeem-history-status--2,
.redeem-history-status--7,
.redeem-history-status--8,
.redeem-history-status--9,
.redeem-history-status--10,
.redeem-history-status--11,
.redeem-history-status--12 {
  border-color: rgba(255, 153, 33, 0.88);
  background: rgba(255, 153, 33, 0.12) !important;
  color: #ffa826 !important;
  box-shadow: 0 0 10px rgba(255, 153, 33, 0.12);
}

.redeem-history-footer {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
  min-height: 38px;
  margin-top: 7px;
  border-top: 1px solid rgba(51, 115, 229, 0.12);
  padding: 7px 6px 0;
  color: rgba(143, 155, 191, 0.68);
  font-size: 9px;
  font-weight: 600;
}

.redeem-history-load-more {
  min-width: 92px;
  min-height: 28px;
  margin: 0;
  border: 1px solid rgba(0, 229, 255, 0.32);
  border-radius: 8px;
  background: rgba(7, 22, 55, 0.76);
  color: #7efaff;
  font-size: 10px;
}

.redeem-history-live {
  justify-self: end;
  color: #16d9ff;
}

.redeem-history-live i {
  display: inline-block;
  width: 8px;
  height: 8px;
  margin-right: 6px;
  border-radius: 50%;
  background: #16d9ff;
  box-shadow: 0 0 8px rgba(22, 217, 255, 0.6);
}

.redeem-history-empty {
  color: rgba(143, 155, 191, 0.56);
  font-family: var(--font-body);
  font-size: 20px;
  font-weight: 600;
  letter-spacing: 0;
}

@media (max-width: 1000px) {
  .redeem-history-title-row:not(.redeem-history-title-row--with-back)::before {
    height: 20px;
    margin-right: 9px;
  }

  .redeem-history-title,
  .redeem-history-content--desktop .redeem-history-title {
    font-size: 18px;
  }

  .redeem-history-row {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px 12px;
    padding: 12px;
  }

  .redeem-history-row__receiver {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .redeem-history-row__amount {
    grid-column: 1;
    grid-row: 3;
  }

  .redeem-history-row__value {
    grid-column: 2;
    grid-row: 3;
  }

  .redeem-history-row__status {
    grid-column: 2;
    grid-row: 1;
  }

  .redeem-history-status-pill {
    min-width: 94px;
    min-height: 26px;
    font-size: 10px;
  }

  .redeem-history-footer {
    grid-template-columns: 1fr auto;
  }

  .redeem-history-live {
    display: none;
  }
}

/* Standalone redemption history route. */
.redeem-history-content--standalone {
  display: block;
  width: 100%;
}

.redeem-history-content--standalone .redeem-history-title-row {
  min-height: 44px;
  justify-content: flex-start;
  gap: 12px;
  padding: 0;
}

.redeem-history-content--standalone .redeem-history-back {
  position: static;
  width: 38px;
  height: 38px;
  flex: 0 0 38px;
  border: 1px solid rgba(46, 184, 240, 0.34);
  border-radius: 10px;
  background: rgba(17, 28, 61, 0.82);
  color: #7efaff;
  transform: none;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

.redeem-history-content--standalone .redeem-history-back:hover {
  border-color: rgba(126, 250, 255, 0.62);
  background: rgba(20, 42, 78, 0.92);
}

.redeem-history-heading-copy {
  min-width: 0;
}

.redeem-history-content--standalone .redeem-history-title {
  overflow: hidden;
  color: #fff;
  font-family: var(--font-body);
  font-size: 22px;
  font-weight: 800;
  line-height: 1.1;
  letter-spacing: 0;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-subtitle {
  margin: 5px 0 0;
  color: rgba(122, 143, 189, 0.86);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
}

.redeem-history-standalone {
  margin-top: 18px;
}

.redeem-history-standalone__list {
  display: grid;
  gap: 14px;
}

.redeem-history-order-card {
  min-width: 0;
  border: 1px solid transparent;
  border-radius: 12px;
  background:
    linear-gradient(90deg, rgba(9, 14, 36, 0.9) 0%, rgba(10, 9, 28, 0.84) 58%, rgba(26, 5, 33, 0.68) 100%) padding-box,
    linear-gradient(90deg, rgba(32, 184, 255, 0.82) 0%, rgba(161, 64, 255, 0.64) 52%, rgba(255, 72, 184, 0.8) 100%) border-box;
  padding: 13px;
  box-shadow:
    0 7px 18px rgba(1, 4, 18, 0.32),
    0 0 12px rgba(32, 184, 255, 0.05),
    inset 0 1px 0 rgba(255, 255, 255, 0.04);
}

.redeem-history-order-card__header,
.redeem-history-order-card__receiver,
.redeem-history-order-card__actions,
.redeem-history-standalone__footer {
  display: flex;
  align-items: center;
}

.redeem-history-order-card__header {
  justify-content: space-between;
  gap: 12px;
}

.redeem-history-order-card__number {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 5px;
}

.redeem-history-order-card__number span,
.redeem-history-order-card__receiver span,
.redeem-history-order-card__metrics span {
  color: rgba(122, 143, 189, 0.82);
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  text-transform: uppercase;
}

.redeem-history-order-card__number button {
  overflow: hidden;
  max-width: 100%;
  cursor: pointer;
  color: #7efaff;
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-content--standalone .redeem-history-status-pill {
  min-width: 96px;
  min-height: 27px;
  flex: 0 0 auto;
  border-radius: 8px;
  padding: 0 9px;
  font-size: 10px;
  font-weight: 700;
}

.redeem-history-order-card__receiver {
  min-width: 0;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  border-top: 1px solid rgba(51, 115, 229, 0.1);
  padding-top: 11px;
}

.redeem-history-order-card__receiver > div {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.redeem-history-order-card__receiver strong,
.redeem-history-order-card__receiver em,
.redeem-history-order-card__receiver time {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-order-card__receiver strong {
  margin-top: 6px;
  color: rgba(224, 232, 255, 0.96);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.1;
}

.redeem-history-order-card__receiver em {
  margin-top: 4px;
  color: rgba(122, 143, 189, 0.72);
  font-size: 10px;
  font-style: normal;
  font-weight: 500;
  line-height: 1;
}

.redeem-history-order-card__receiver time {
  max-width: 42%;
  flex: 0 0 auto;
  color: rgba(122, 143, 189, 0.62);
  font-size: 9px;
  font-weight: 500;
  text-align: right;
}

.redeem-history-order-card__metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 12px;
  border-top: 1px solid rgba(51, 115, 229, 0.1);
  padding-top: 11px;
}

.redeem-history-order-card__metrics > div {
  min-width: 0;
  padding: 0 9px;
}

.redeem-history-order-card__metrics > div:first-child {
  padding-left: 0;
}

.redeem-history-order-card__metrics > div:last-child {
  padding-right: 0;
}

.redeem-history-order-card__metrics > div + div {
  border-left: 1px solid rgba(51, 115, 229, 0.12);
}

.redeem-history-order-card__metrics strong {
  display: block;
  overflow: hidden;
  margin-top: 6px;
  color: rgba(224, 232, 255, 0.96);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.redeem-history-order-card__metrics > div:first-child strong {
  color: #7efaff;
}

.redeem-history-order-card__failure {
  margin: 11px 0 0;
  border-left: 2px solid rgba(255, 94, 138, 0.72);
  background: rgba(255, 62, 101, 0.07);
  padding: 7px 9px;
  color: rgba(255, 148, 174, 0.9);
  font-size: 10px;
  line-height: 1.3;
}

.redeem-history-order-card__actions {
  justify-content: flex-end;
  margin-top: 10px;
  border-top: 1px solid rgba(51, 115, 229, 0.1);
  padding-top: 8px;
}

.redeem-history-standalone-cancel {
  display: inline-flex;
  min-height: 30px;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-left: 2px solid rgba(255, 72, 184, 0.9);
  border-radius: 5px;
  background: rgba(25, 13, 35, 0.94);
  padding: 0 11px 0 9px;
  color: rgba(255, 158, 203, 0.98);
  font-size: 10px;
  font-weight: 700;
  text-decoration: none;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 3px 8px rgba(0, 0, 0, 0.18);
  transition: border-color 140ms ease, background 140ms ease, color 140ms ease, box-shadow 140ms ease, transform 140ms ease;
}

.redeem-history-standalone-cancel:hover:not(:disabled) {
  border-color: rgba(255, 126, 190, 0.44);
  border-left-color: #ff72bf;
  background: rgba(55, 21, 58, 0.98);
  color: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 0 10px rgba(255, 43, 214, 0.16);
  transform: translateY(-1px);
}

.redeem-history-standalone-cancel:active:not(:disabled) {
  transform: translateY(0) scale(0.98);
}

.redeem-history-standalone-cancel:disabled {
  cursor: wait;
  border-color: rgba(148, 106, 136, 0.34);
  border-left-color: rgba(148, 106, 136, 0.48);
  background: rgba(38, 29, 42, 0.94);
  color: rgba(214, 176, 198, 0.62);
  opacity: 1;
  box-shadow: none;
}

.redeem-history-standalone__footer {
  min-height: 38px;
  justify-content: space-between;
  gap: 12px;
  padding: 5px 4px 0;
  color: rgba(122, 143, 189, 0.68);
  font-size: 9px;
  font-weight: 500;
  text-transform: uppercase;
}

.redeem-history-content--standalone .redeem-history-empty {
  min-height: 42dvh;
  border: 1px solid rgba(51, 115, 229, 0.12);
  border-radius: 12px;
  background: rgba(9, 8, 27, 0.48);
  padding: 24px;
  color: rgba(122, 143, 189, 0.72);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: 0;
}

@media (min-width: 1001px) {
  .redeem-history-content--standalone .redeem-history-title-row {
    min-height: 48px;
  }

  .redeem-history-content--standalone .redeem-history-title {
    font-size: 26px;
  }

  .redeem-history-standalone {
    margin-top: 22px;
  }

  .redeem-history-order-card {
    display: grid;
    grid-template-columns: minmax(150px, 0.8fr) minmax(220px, 1.3fr) minmax(330px, 1.7fr);
    align-items: center;
    gap: 20px;
    padding: 13px 16px;
  }

  .redeem-history-order-card__header,
  .redeem-history-order-card__receiver,
  .redeem-history-order-card__metrics {
    margin: 0;
    border: 0;
    padding: 0;
  }

  .redeem-history-order-card__header {
    flex-direction: column;
    align-items: flex-start;
    gap: 9px;
  }

  .redeem-history-order-card__receiver time {
    max-width: 45%;
  }

  .redeem-history-order-card__failure,
  .redeem-history-order-card__actions {
    grid-column: 1 / -1;
  }
}
</style>
