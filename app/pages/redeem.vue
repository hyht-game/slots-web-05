<script setup lang="ts">
import { DEFAULT_VIP_TIER_LIST } from '~/config/vip'
import type { PayoutMethodItem } from '~/api/usePayoutMethods'
import { isPayoutOrderProcessing } from '~/api/usePayoutOrderList'

definePageMeta({ layout: 'default' })

const route = useRoute()
const { authUserKey, user } = useAuth()
const { mergeAuthUserPatch } = useAuth()
const { markPlayerDataMayChange } = usePlayerDataRefreshGate()
const { activeWallet, rawWalletBalances } = useHeaderWallet()
const { claimRewardBox, lastRewardBoxSnapshot, rewardBoxPending } = useRewardBox()
const { payoutMethods, payoutMethodsError, payoutMethodsPending, refreshPayoutMethods } = usePayoutMethods()
const { createPayoutOrder, createPayoutOrderPending } = usePayoutOrders()
const { updatePayoutProfile, updatePayoutProfilePending } = usePlayerProfile()
const { payoutOrders, payoutOrdersPending, refreshPayoutOrders } = usePayoutOrderList()
const { payoutCurrency } = usePayoutCurrency()
const { playerVip, playerVipUserKey, refreshPlayerVip } = usePlayerHall()
const { remoteConfig, refreshRemoteConfig } = useRemoteConfig()
const { toast } = useToast()

const MAX_PROCESSING_PAYOUT_ORDERS = 3
const hasMounted = ref(false)

const hasFirstPurchase = computed(() => {
  if (!hasMounted.value) return false

  const purchaseCount = user.value?.purchaseCount ?? 0
  if (purchaseCount > 0) return true

  const firstPurchaseAt = user.value?.firstPurchaseAt?.trim()
  return Boolean(firstPurchaseAt && firstPurchaseAt !== '0')
})
const redeemableBalance = computed(() => {
  if (!hasMounted.value) return 0
  return lastRewardBoxSnapshot.value?.redeemableBalance ?? 0
})
const isRedeemReady = computed(() => redeemableBalance.value > 0)
const isRedeemChildRoute = computed(() => route.path !== '/redeem')
const vipTierCards = computed(() => hasMounted.value && remoteConfig.value.vipTierList.length ? remoteConfig.value.vipTierList : DEFAULT_VIP_TIER_LIST)
const currentVipLevel = computed(() => {
  if (!hasMounted.value) return 0
  if (!authUserKey.value || playerVipUserKey.value !== authUserKey.value) return 0
  return typeof playerVip.value?.lv === 'number' ? playerVip.value.lv : 0
})
const currentVipTier = computed(() => vipTierCards.value.find(tier => tier.level === currentVipLevel.value) ?? vipTierCards.value[0])
const minWithdrawAmount = computed(() => Math.max(0, (currentVipTier.value?.minWithdraw ?? 0) / 100))
const minRedeemInputAmount = computed(() => minWithdrawAmount.value > 0 ? minWithdrawAmount.value : 0.01)
const currentVipTierName = computed(() => currentVipTier.value?.name ?? 'VIP')
const currentVipTierColor = computed(() => currentVipTier.value?.titleColor || '#FFD269')
const currentVipConvertRateLabel = computed(() => formatRedeemPercent(currentVipTier.value?.convertRate))
const currentVipMinRedeemLabel = computed(() => formatSc(minRedeemInputAmount.value))
const currentVipMinRedeemMobileLabel = computed(() => `${new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
  minimumFractionDigits: Number.isInteger(minRedeemInputAmount.value) ? 0 : 2,
}).format(minRedeemInputAmount.value)} SC`)
const canMeetMinWithdraw = computed(() => redeemableBalance.value > 0 && redeemableBalance.value >= minWithdrawAmount.value)
const redeemShortfallAmount = computed(() => Math.max(0, minWithdrawAmount.value - redeemableBalance.value))
const redeemAmountInput = ref('')
const payoutMethodSelectOpen = ref(false)
const payoutModalOpen = ref(false)
const payoutOrderLimitModalOpen = ref(false)
const payoutProfileModalOpen = ref(false)
const payoutResult = ref<Awaited<ReturnType<typeof createPayoutOrder>> | null>(null)
const selectedPayoutMethod = ref<PayoutMethodItem | null>(null)
const hasPayoutProfile = computed(() => {
  const updatedAt = Number(user.value?.payoutProfileUpdatedAt)
  return Number.isFinite(updatedAt) && updatedAt > 0
})
const redeemActionPending = ref(false)
const payoutLimitCheckPending = ref(false)
const initialRewardLoading = computed(() => rewardBoxPending.value && !lastRewardBoxSnapshot.value)
const isRedeemButtonLoading = computed(() => initialRewardLoading.value || redeemActionPending.value || payoutLimitCheckPending.value)
const totalSweepstakeCoins = computed(() => hasMounted.value ? rawWalletBalances.value.SC : 0)
const processingPayoutOrderCompactLabel = computed(() => (
  `${Math.min(processingPayoutOrderCount.value, MAX_PROCESSING_PAYOUT_ORDERS)} / ${MAX_PROCESSING_PAYOUT_ORDERS}`
))
const redeemAmountValue = computed(() => {
  const normalized = redeemAmountInput.value.replace(/,/g, '').trim()
  if (!normalized) return 0

  const amount = Number(normalized)
  return Number.isFinite(amount) ? amount : 0
})
const redeemAmountCents = computed(() => Math.round(redeemAmountValue.value * 100))
const minRedeemAmountCents = computed(() => Math.round(minRedeemInputAmount.value * 100))
const maxRedeemAmountCents = computed(() => Math.floor(redeemableBalance.value * 100))
const payoutFixedFeeAmount = computed(() => Math.max(0, (currentVipTier.value?.withdrawFixFee ?? 0) / 100))
const payoutRateFeePercent = computed(() => Math.max(0, (currentVipTier.value?.withdrawFeeRate ?? 0) / 100))
const payoutRateFeeAmount = computed(() => Math.max(0, redeemAmountValue.value * (payoutRateFeePercent.value / 100)))
const payoutTotalFeeAmount = computed(() => Math.min(redeemAmountValue.value, payoutFixedFeeAmount.value + payoutRateFeeAmount.value))
const payoutReceiveAmount = computed(() => Math.max(0, redeemAmountValue.value - payoutTotalFeeAmount.value))
const processingPayoutOrderCount = computed(() => hasMounted.value
  ? payoutOrders.value.filter(order => isPayoutOrderProcessing(order.statusCode)).length
  : 0)
const hasReachedPayoutOrderLimit = computed(() => processingPayoutOrderCount.value >= MAX_PROCESSING_PAYOUT_ORDERS)
const processingPayoutOrderLabel = computed(() => {
  if (payoutOrdersPending.value && payoutOrders.value.length === 0) return 'Checking requests...'
  return `${Math.min(processingPayoutOrderCount.value, MAX_PROCESSING_PAYOUT_ORDERS)} / ${MAX_PROCESSING_PAYOUT_ORDERS} processing`
})
const redeemAmountPlaceholder = computed(() => `Min. ${formatSc(minRedeemInputAmount.value)}`)
const redeemAmountInvalidMessage = computed(() => {
  if (!canMeetMinWithdraw.value) {
    return `Minimum redemption: ${formatSc(minRedeemInputAmount.value)}. You need ${formatSc(Math.max(0, minRedeemInputAmount.value - redeemableBalance.value))} more to redeem.`
  }

  if (!redeemAmountInput.value.trim()) return `Enter at least ${formatSc(minRedeemInputAmount.value)} to continue.`
  if (redeemAmountCents.value < minRedeemAmountCents.value) return `Minimum cash out is ${formatSc(minRedeemInputAmount.value)}.`
  if (redeemAmountCents.value > maxRedeemAmountCents.value) return `You can redeem up to ${formatSc(redeemableBalance.value)}.`
  return ''
})
const canSubmitRedeemAmount = computed(() => (
  canMeetMinWithdraw.value
  && redeemAmountCents.value >= minRedeemAmountCents.value
  && redeemAmountCents.value <= maxRedeemAmountCents.value
))

function formatSc(value: number) {
  return `SC ${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value)}`
}

function formatRedeemPercent(value: number | undefined) {
  const normalized = Number.isFinite(value) ? (value ?? 0) / 100 : 0
  return `${new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(normalized) ? 0 : 2,
  }).format(normalized)}%`
}

async function canCreateAnotherPayoutOrder() {
  if (payoutLimitCheckPending.value) return false
  payoutLimitCheckPending.value = true

  try {
    const orders = await refreshPayoutOrders({ limit: 20 })
    const processingOrderCount = orders.filter(order => isPayoutOrderProcessing(order.statusCode)).length
    if (processingOrderCount < MAX_PROCESSING_PAYOUT_ORDERS) return true

    payoutOrderLimitModalOpen.value = true
    return false
  } catch {
    toast('We could not verify your pending redemption requests. Please try again.', 'error')
    return false
  } finally {
    payoutLimitCheckPending.value = false
  }
}

async function handleRedeem() {
  if (redeemActionPending.value) return
  redeemActionPending.value = true

  try {
    markPlayerDataMayChange()

    if (!isRedeemReady.value) {
      toast('You do not have any redeemable SC available right now.', 'info')
      return
    }

    if (!canSubmitRedeemAmount.value) {
      toast(redeemAmountInvalidMessage.value || 'Please enter an amount within your redeemable balance.', 'info')
      return
    }

    if (!await canCreateAnotherPayoutOrder()) return

    normalizeRedeemAmountInput()

    if (!hasPayoutProfile.value) {
      payoutProfileModalOpen.value = true
      return
    }

    if (authUserKey.value) {
      await refreshPlayerVip({ userKey: authUserKey.value, silent: true }).catch(() => undefined)
    }

    if (minWithdrawAmount.value > 0 && redeemableBalance.value < minWithdrawAmount.value) {
      toast(`Your VIP level requires at least ${formatSc(minWithdrawAmount.value)} to redeem.`, 'info')
      return
    }

    openPayoutMethodSelect()
  } finally {
    redeemActionPending.value = false
  }
}

function openPayoutMethodSelect() {
  payoutResult.value = null
  selectedPayoutMethod.value = null
  payoutMethodSelectOpen.value = true

  void refreshPayoutMethods({
    amount: redeemAmountCents.value,
    currency: payoutCurrency.value,
  }).catch(error => {
    toast(error instanceof Error ? error.message : 'We could not load cash-out methods. Please try again.', 'error')
  })
}

function closePayoutMethodSelect() {
  if (payoutMethodsPending.value) return
  payoutMethodSelectOpen.value = false
}

async function submitPayoutProfile(body: Parameters<typeof updatePayoutProfile>[0]) {
  try {
    const result = await updatePayoutProfile(body)
    const updatedAt = result?.updated_at !== undefined
      ? String(result.updated_at)
      : result?.updatedAt !== undefined
        ? String(result.updatedAt)
        : String(Date.now())

    mergeAuthUserPatch({
      address: body.address,
      city: body.city,
      country: body.country,
      email: body.email,
      firstName: body.first_name,
      lastName: body.last_name,
      phone: body.phone,
      payoutProfileUpdatedAt: updatedAt,
      state: body.state,
      zipCode: body.zip_code,
    })
    payoutProfileModalOpen.value = false
    toast('Your payout profile is saved.', 'success')
    if (!canSubmitRedeemAmount.value) return
    openPayoutMethodSelect()
  } catch (error) {
    toast(error instanceof Error ? error.message : 'We could not save your payout profile. Please try again.', 'error')
  }
}

function normalizeRedeemAmountInput() {
  if (!canMeetMinWithdraw.value) {
    redeemAmountInput.value = ''
    return
  }

  const amount = redeemAmountValue.value
  if (!Number.isFinite(amount) || amount <= 0) {
    redeemAmountInput.value = ''
    return
  }

  const clampedCents = Math.min(
    Math.max(Math.round(amount * 100), minRedeemAmountCents.value),
    maxRedeemAmountCents.value,
  )
  redeemAmountInput.value = formatAmountInputValue(clampedCents / 100)
}

function sanitizeRedeemAmountInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  if (!target) return

  redeemAmountInput.value = sanitizeAmountText(target.value)
}

function sanitizeAmountText(value: string) {
  const normalized = value
    .replace(/,/g, '.')
    .replace(/[^\d.]/g, '')
  const [integerPart = '', ...decimalParts] = normalized.split('.')
  const integer = integerPart.replace(/^0+(?=\d)/, '')
  const decimal = decimalParts.join('').slice(0, 2)

  if (!normalized.includes('.')) return integer
  return `${integer || '0'}.${decimal}`
}

function formatAmountInputValue(value: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
    useGrouping: false,
  }).format(value)
}

watch(canMeetMinWithdraw, canInput => {
  if (!canInput) redeemAmountInput.value = ''
})

watch(redeemableBalance, () => {
  if (!redeemAmountInput.value.trim()) return
  if (redeemAmountCents.value > maxRedeemAmountCents.value) {
    redeemAmountInput.value = formatAmountInputValue(maxRedeemAmountCents.value / 100)
  }
})

function selectPayoutMethod(method: PayoutMethodItem) {
  if (payoutMethodsPending.value) return
  selectedPayoutMethod.value = method
  payoutMethodSelectOpen.value = false
  payoutModalOpen.value = true
}

async function goToRedeemHistory() {
  await navigateTo('/redeem/history')
}

async function submitPayoutOrder(body: Parameters<typeof createPayoutOrder>[0]) {
  if (createPayoutOrderPending.value || payoutLimitCheckPending.value) return

  try {
    if (!await canCreateAnotherPayoutOrder()) return

    payoutResult.value = await createPayoutOrder(body)
    toast('Your redemption request has been submitted.', 'success')
    payoutModalOpen.value = false
    selectedPayoutMethod.value = null

    if (authUserKey.value) {
      await claimRewardBox({ force: true, silent: true, userKey: authUserKey.value }).catch(() => undefined)
    }
    await refreshPayoutOrders().catch(() => undefined)
  } catch (error) {
    toast(error instanceof Error ? error.message : 'We could not submit your redemption. Please try again.', 'error')
  }
}

onMounted(() => {
  hasMounted.value = true
  if (isRedeemChildRoute.value) return
  void refreshRemoteConfig()

  if (!authUserKey.value) return

  void refreshPlayerVip({ userKey: authUserKey.value, silent: true }).catch(() => undefined)
  void claimRewardBox({ force: true, silent: true, userKey: authUserKey.value }).catch(() => {
    // Redeem 页面会保留当前钱包快照；后台奖励箱同步失败不打断页面展示。
  })
})

</script>

<template>
  <NuxtPage v-if="isRedeemChildRoute" />
  <div v-else class="cashout-page">
    <div class="cashout-design">
      <header class="cashout-banner">
        <img src="/images/redeem/gift.webp?v=2" alt="" class="cashout-banner__gift">
        <div><h1>Redeem Cash Prizes</h1><p>{{ remoteConfig.loadedAt ? `Requires ${new Intl.NumberFormat('en-US').format(minRedeemInputAmount)} redeemable SC` : 'Loading redemption requirements…' }}</p></div>
      </header>
      <h2 class="cashout-heading">Redeem</h2>
      <section class="cashout-panel" aria-label="Redeem SC to USD">
        <div class="cashout-intro">
          <img src="/images/redeem/sc-stack.webp" alt="" class="cashout-intro__coin">
          <div><h3>Redeem SC to USD</h3><p>{{ isRedeemReady ? `${formatSc(redeemableBalance)} is available to redeem.` : 'You do not have any redeemable SC available right now' }}</p></div>
        </div>
        <div class="cashout-wallet">
          <p class="cashout-wallet__intro">Redeem sweepstakes coins directly to your bank account or as a gift card</p>
          <div class="cashout-balance"><span>Total Sweepstakes coins</span><strong><img src="/icons/hb-sc.webp" alt="SC">{{ new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(totalSweepstakeCoins) }}</strong></div>
          <div class="cashout-balance"><span>Available to redeem</span><strong><img src="/icons/hb-sc.webp" alt="SC">{{ new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(redeemableBalance) }}</strong></div>
          <label class="cashout-amount" :class="{ 'cashout-amount--disabled': !canMeetMinWithdraw || initialRewardLoading || !remoteConfig.loadedAt }"><span>Amount</span><input :value="redeemAmountInput" type="text" inputmode="decimal" aria-label="Amount to redeem" aria-describedby="cashout-amount-hint" :placeholder="!remoteConfig.loadedAt ? 'Loading…' : redeemAmountPlaceholder" :disabled="!canMeetMinWithdraw || initialRewardLoading || !remoteConfig.loadedAt || redeemActionPending" @input="sanitizeRedeemAmountInput" @blur="normalizeRedeemAmountInput"><span>SC</span></label>
          <p id="cashout-amount-hint" class="cashout-validation">{{ initialRewardLoading || !remoteConfig.loadedAt ? 'Loading your balance and redemption requirements…' : redeemAmountInvalidMessage }}</p>
          <button type="button" class="cashout-submit" :disabled="isRedeemButtonLoading || !canSubmitRedeemAmount" @click="handleRedeem">{{ isRedeemButtonLoading ? 'Checking…' : 'Redeem' }}</button>
        </div>
      </section>
      <h2 class="cashout-heading">Redemption history</h2>
      <section class="cashout-history"><RedeemHistoryContent design-table /></section>
    </div>
    <PayoutMethodSelectModal
      :error="payoutMethodsError"
      :loading="payoutMethodsPending"
      :methods="payoutMethods"
      :open="payoutMethodSelectOpen"
      @close="closePayoutMethodSelect"
      @select="selectPayoutMethod"
    />

    <PayoutProfileModal
      v-model="payoutProfileModalOpen"
      :loading="updatePayoutProfilePending"
      :user="user"
      @submit="submitPayoutProfile"
    />

    <PayoutOrderModal
      v-model="payoutModalOpen"
      :balance="redeemAmountValue"
      :currency="payoutCurrency"
      :fixed-fee="payoutFixedFeeAmount"
      :loading="createPayoutOrderPending || payoutLimitCheckPending"
      :rate-fee="payoutRateFeeAmount"
      :receive-amount="payoutReceiveAmount"
      :result="payoutResult"
      :selected-method="selectedPayoutMethod"
      :total-fee="payoutTotalFeeAmount"
      @submit="submitPayoutOrder"
    />

    <PayoutOrderLimitModal
      :open="payoutOrderLimitModalOpen"
      @close="payoutOrderLimitModalOpen = false"
    />
  </div>
</template>

<style scoped>
.cashout-page { width: 82%; min-width: min(100%, 960px); max-width: 1180px; min-height: calc(100dvh - 60px); margin: 0 auto; padding: 24px 28px 64px; }
.cashout-design { container-type: inline-size; font-family: var(--font-body); color: #fff; }
.cashout-banner, .cashout-panel { border: 2px solid #68449d; border-radius: 15px; background: linear-gradient(112deg, #12112f, #201b5b 68%, #3d1c76); box-shadow: inset 0 1px 3px #8b9ef077; }
.cashout-banner { position: relative; display: flex; min-height: 16cqw; align-items: center; justify-content: flex-end; }
.cashout-banner__gift { position: absolute; width: 26cqw; height: 18cqw; left: .5cqw; bottom: 0; object-fit: contain; mask-image: linear-gradient(90deg, transparent, #000 5%, #000 85%, transparent); }
.cashout-banner > div { width: 75%; text-align: center; padding: 1.5cqw; }
.cashout-banner h1 { margin: 0; font: 400 5cqw/1.2 var(--font-display-condensed); }
.cashout-banner p { color: #8298ce; font-size: 2.45cqw; margin: .4cqw 0 0; line-height: 1.3; }
.cashout-heading { font-size: 2.65cqw; font-weight: 400; line-height: 1.3; margin: 1.4cqw 0 .7cqw .3cqw; }
.cashout-panel { display: grid; grid-template-columns: 47% 53%; min-height: 23cqw; }
.cashout-intro { display: flex; position: relative; align-items: center; min-width: 0; gap: .5cqw; padding: 1cqw .8cqw 1cqw 0; }
.cashout-intro::after { content: ''; position: absolute; top: 5%; bottom: 5%; right: 0; width: 1px; background: linear-gradient(transparent, #655f9b88, transparent); }
.cashout-intro__coin { width: 15.5cqw; height: 22cqw; object-fit: contain; flex-shrink: 0; mask-image: linear-gradient(90deg, transparent, #000 8%, #000 88%, transparent); }
.cashout-intro h3 { font-size: 3.15cqw; line-height: 1.2; font-weight: 400; white-space: nowrap; margin: 0 0 1cqw; }
.cashout-intro p { font-size: 1.9cqw; line-height: 1.25; color: #8298ce; margin: 0; }
.cashout-wallet { padding: 1.6cqw 1.3cqw; display: flex; flex-direction: column; justify-content: center; gap: 1.3cqw; }
.cashout-wallet__intro { font-size: 1.8cqw; line-height: 1.3; color: #8298ce; margin: 0; }
.cashout-balance { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 2.3cqw; line-height: 1.3; }
.cashout-balance strong { display: flex; align-items: center; gap: 1.5cqw; font-weight: 400; white-space: nowrap; }
.cashout-balance img { width: 2.4cqw; height: 2.4cqw; object-fit: contain; }
.cashout-submit { display: block; width: 50%; min-height: 4.4cqw; margin: 1cqw auto 0; border: 1px solid #c17aed; border-radius: 7px; background: linear-gradient(180deg, #f677f5, #a425f3 48%, #640bf3); box-shadow: inset 0 1px 3px #ffcfff88, 0 0 9px #c559fc66; color: #fff; font: 500 3cqw/1.2 var(--font-body); transition: transform 120ms ease, filter 120ms ease, box-shadow 120ms ease; }
.cashout-submit:disabled { opacity: .5; cursor: not-allowed; box-shadow: none; }
.cashout-submit:active:not(:disabled) { transform: translateY(2px) scale(0.982); filter: brightness(0.96); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2), inset 0 3px 8px rgba(0, 0, 0, 0.18); }
.cashout-amount { display: flex; align-items: center; gap: 10px; background: #100e2e; border: 1px solid #695086; border-radius: 8px; padding: 8px 12px; color: #b4a5ca; font-size: 13px; }
.cashout-amount input { width: 100%; min-width: 0; background: transparent; border: 0; outline: none; color: #fff; font-size: 14px; }
.cashout-amount:focus-within { border-color: #b17ae5; }
.cashout-amount--disabled { border-color: #443657; color: #91859f; }
.cashout-amount input:disabled { cursor: not-allowed; color: #91859f; }
.cashout-validation { color: #c9b4e1; font-size: 12px; margin: 0; }
.cashout-history { border: 2px solid #68449d; border-radius: 15px; overflow: hidden; background: #0e0d2d; }
.cashout-history :deep(.redeem-history-title-row) { display: none; }
.cashout-history :deep(.redeem-history-content) { padding: 0; }
.cashout-history :deep(.redemption-table__head), .cashout-history :deep(.redemption-table__row) { display: grid; grid-template-columns: 29% 32% 19% 20%; align-items: center; gap: 0; padding: .6cqw 2.5cqw; }
.cashout-history :deep(.redemption-table__head) { min-height: 5.1cqw; background: linear-gradient(110deg, #11112e, #281967); box-shadow: inset 0 1px 3px #a8b5ff66; font-size: 2.3cqw; }
.cashout-history :deep(.redemption-table__body) { padding: .8cqw 0 1.2cqw; }
.cashout-history :deep(.redemption-table__row) { min-height: 3.7cqw; color: #8298ce; font-size: 1.9cqw; }
.cashout-history :deep(.redemption-table__row > button) { text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding-right: 8px; }
.cashout-history :deep(.redemption-table__amount) { display: flex; align-items: center; gap: 6px; }
.cashout-history :deep(.redemption-table__amount img) { width: 2.4cqw; height: 2.4cqw; }
.cashout-history :deep(.redemption-table__row time) { font-size: 1.7cqw; white-space: nowrap; }
.cashout-history :deep(.redemption-table__empty) { display: grid; place-items: center; min-height: 24cqw; color: #8298ce; font-size: 16px; }
.cashout-history :deep(.redemption-table__cancel) { display: block; color: #d5aff8; text-decoration: underline; font-size: 11px; margin-top: 4px; }
.cashout-history :deep(.redemption-table__more) { display: block; margin: 10px auto 18px; padding: 8px 18px; border: 1px solid #7154ac; border-radius: 8px; background: #281947; color: #d5b7f3; }
@media (max-width: 1000px) {
 .cashout-page { width: 100%; min-width: 0; max-width: 580px; padding: 16px 0 40px; }
 .cashout-banner { display: grid; grid-template-columns: 38% minmax(0, 1fr); align-items: center; gap: 4px; min-height: 136px; padding: 12px 8px; border-radius: 16px; }
 .cashout-banner__gift { position: static; width: 100%; height: auto; aspect-ratio: 264 / 182; object-fit: contain; mask-image: none; }
 .cashout-banner > div { width: auto; min-width: 0; padding: 0; text-align: left; }
 .cashout-banner h1 { font-size: clamp(21px, 5.7vw, 31px); line-height: 1.2; text-wrap: balance; }
 .cashout-banner p { margin-top: 6px; font-size: clamp(12px, 3.3vw, 18px); line-height: 1.35; color: #8298ce; text-wrap: pretty; }
 .cashout-heading { font-size: 21px; font-weight: 400; margin: 10px 5px 8px; }
 .cashout-panel { grid-template-columns: 1fr; }
 .cashout-intro { min-height: 138px; padding: 14px 12px 10px 4px; gap: 8px; }
 .cashout-intro::after { top: auto; bottom: 0; left: 12px; right: 12px; width: auto; height: 1px; }
 .cashout-intro__coin { width: 24%; height: 126px; }
 .cashout-intro h3 { font-size: clamp(21px, 5.5vw, 29px); white-space: normal; margin-bottom: 8px; }
 .cashout-intro p { font-size: clamp(14px, 3.8vw, 19px); line-height: 1.6; }
 .cashout-wallet { padding: 16px 12px 18px; gap: 13px; }
 .cashout-wallet__intro { font-size: 16px; line-height: 1.35; }
 .cashout-balance { font-size: 17px; }
 .cashout-balance img { width: 20px; height: 20px; }
 .cashout-submit { min-height: 44px; font-size: 24px; width: 74%; margin-top: 3px; }
 .cashout-amount input { font-size: 16px; }
 .cashout-history { overflow: hidden; }
 .cashout-history :deep(.redemption-table) { min-width: 0; }
 .cashout-history :deep(.redemption-table__head), .cashout-history :deep(.redemption-table__row) { grid-template-columns: minmax(0, 1.05fr) minmax(0, .82fr) minmax(0, .75fr) minmax(0, 1.32fr); gap: 6px; }
 .cashout-history :deep(.redemption-table__head) { font-size: 13px; min-height: 38px; padding: 8px 6px; }
 .cashout-history :deep(.redemption-table__row) { font-size: 11px; min-height: 34px; padding: 6px; }
 .cashout-history :deep(.redemption-table__row > *) { min-width: 0; overflow-wrap: anywhere; }
 .cashout-history :deep(.redemption-table__row time) { font-size: 10px; white-space: normal; line-height: 1.3; }
 .cashout-history :deep(.redemption-table__amount) { gap: 3px; }
 .cashout-history :deep(.redemption-table__amount img) { width: 15px; height: 15px; flex-shrink: 0; }
 .cashout-history :deep(.redemption-table__empty) { min-height: 140px; font-size: 13px; }
}
</style>
