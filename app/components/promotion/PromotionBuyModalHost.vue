<script setup lang="ts">
import type { ActivityInfo, BonusLadderActivity, BonusLadderNode, CarnivalActivity, CarnivalProgressNode, CarnivalSpinResult } from '~/api/useActivityInfo'
import { createCarnivalRequestId } from '~/api/useActivityInfo'
import type { PaymentMethodItem } from '~/api/usePaymentMethods'
import type { BonusLadderModal as BonusLadderBuyModal, CarnivalRewardsModal as CarnivalRewardsBuyModal, FortuneDayByDayModal as FortuneDayByDayBuyModal, FortuneDayByDayTier, NewPlayerGiftBuyModal, PromotionBuyModal, SavingsSafariModal as SavingsSafariBuyModal, TreasureVaultModal as TreasureVaultBuyModal } from '~/mock/promotion-modals'
import PaymentMethodModal from '~/components/payment/PaymentMethodModal.vue'
import PaymentRedirectLock from '~/components/payment/PaymentRedirectLock.vue'
import Coinback24hModal from './Coinback24hModal.vue'
import BonusLadderModal from './BonusLadderModal.vue'
import CarnivalRewardsModal from './CarnivalRewardsModal.vue'
import FortuneDayByDayModal from './FortuneDayByDayModal.vue'
import NewPlayerGiftModal from './NewPlayerGiftModal.vue'
import PowerUpRewardsModal from './PowerUpRewardsModal.vue'
import SavingsSafariModal from './SavingsSafariModal.vue'
import TreasureVaultModal from './TreasureVaultModal.vue'
import { openPendingExternalTab, redirectPendingExternalTab } from '~/lib/utils'
import { REWARD_TYPE } from '~/constants/reward-types'

const props = defineProps<{
  modal?: PromotionBuyModal | null
  open: boolean
}>()

const route = useRoute()

const emit = defineEmits<{
  activityUpdated: [payload: { activityId: number; kind: PromotionBuyModal['kind'] }]
  afterLeave: []
  close: []
  paymentStarted: [payload: { activityId?: number; kind: PromotionBuyModal['kind']; orderSource: PaymentOrderSource; sourceOrderId: number }]
}>()

const { user } = useAuth()
const { openAuthModal } = useAuthModal()
const { toast } = useToast()
const { activityInfo, activityInfoPending, claimBonusLadderNode, claimCarnivalPaidReward, claimDailyFortune, claimRechargeRebate, openRechargeRebateBox, refreshActivityInfo, spinCarnivalNormal, spinCarnivalPremium } = useActivityInfo()
const { createPaymentOrder, isCreatingPaymentOrder } = usePaymentOrders()
const { buildPromotionBuyModal, isPromotionRuntimeOpen } = usePromotionRuntime()
const { paymentMethods, paymentMethodsError, paymentMethodsPending, refreshPaymentMethods } = usePaymentMethods()
const { playWalletRewardFlights } = useWalletRewardFly()
const pendingPaymentOrder = ref<{ amount?: number; orderSource: PaymentOrderSource; sourceOrderId: number } | null>(null)
const activityClosedForPayment = ref(false)
const isPaymentRedirecting = ref(false)
const isPaymentMethodModalOpen = computed(() => Boolean(pendingPaymentOrder.value))
const isActivityModalOpen = computed(() => props.open && !activityClosedForPayment.value)
const newPlayerGiftOverride = ref<NewPlayerGiftBuyModal | null>(null)
let newPlayerGiftRefreshRequestId = 0
const displayNewPlayerGiftModal = computed(() => props.modal?.kind === 'new-player-gift'
  ? newPlayerGiftOverride.value ?? props.modal
  : null)
const treasureVaultOverride = ref<TreasureVaultBuyModal | null>(null)
const treasureVaultOpening = ref(false)
const treasureVaultClaiming = ref(false)
const displayTreasureVaultModal = computed(() => props.modal?.kind === 'treasure-vault'
  ? treasureVaultOverride.value ?? props.modal
  : null)
const isTreasureVaultBusy = computed(() => activityInfoPending.value || treasureVaultOpening.value || treasureVaultClaiming.value || isTreasureVaultRecharging(displayTreasureVaultModal.value?.sourceOrderId))
const dailyFortuneOverride = ref<FortuneDayByDayBuyModal | null>(null)
const dailyFortuneClaiming = ref(false)
const dailyFortuneModalRef = ref<InstanceType<typeof FortuneDayByDayModal> | null>(null)
const displayDailyFortuneModal = computed(() => props.modal?.kind === 'fortune-day-by-day'
  ? dailyFortuneOverride.value ?? props.modal
  : null)
const buyingDailyFortuneTier = computed<FortuneDayByDayTier | null>(() => {
  const modal = displayDailyFortuneModal.value
  if (!modal?.sourceOrderId) return null
  if (isDailyFortunePremiumBuying(modal.sourceOrderId)) return 'premium'
  if (isDailyFortuneUltimateBuying(modal.sourceOrderId)) return 'ultimate'
  return null
})
const isDailyFortuneBusy = computed(() => activityInfoPending.value || dailyFortuneClaiming.value || Boolean(buyingDailyFortuneTier.value))
const bonusLadderOverride = ref<BonusLadderBuyModal | null>(null)
const bonusLadderClaimingNodeId = ref<number | null>(null)
const bonusLadderNeedsCloseRefresh = ref(false)
const bonusLadderCloseRefreshRequested = ref(false)
let bonusLadderRefreshRequestId = 0
const displayBonusLadderModal = computed(() => props.modal?.kind === 'bonus-ladder'
  ? bonusLadderOverride.value ?? props.modal
  : null)
const bonusLadderBuyingNodeId = computed(() => {
  const modal = displayBonusLadderModal.value
  return modal?.nodes.find(node => isBonusLadderBuying(node.id))?.id ?? null
})
const isBonusLadderBusy = computed(() => activityInfoPending.value || Boolean(bonusLadderClaimingNodeId.value || bonusLadderBuyingNodeId.value))
const carnivalOverride = ref<CarnivalRewardsBuyModal | null>(null)
const carnivalModalRef = ref<InstanceType<typeof CarnivalRewardsModal> | null>(null)
const carnivalClaimingNodeId = ref<number | null>(null)
const carnivalSpinning = ref(false)
const carnivalRequestIds = new Map<string, string>()
let carnivalRefreshRequestId = 0
const carnivalPreviewEnabled = computed(() => import.meta.dev && route.query.carnivalPreview === '1')
const displayCarnivalModal = computed(() => {
  if (props.modal?.kind !== 'carnival-of-rewards') return null
  const modal = carnivalOverride.value ?? props.modal
  return carnivalPreviewEnabled.value ? createCarnivalPreviewModal(modal) : modal
})
const isCarnivalPreview = computed(() => carnivalPreviewEnabled.value && displayCarnivalModal.value?.kind === 'carnival-of-rewards')
const carnivalBuyingNodeId = computed(() => displayCarnivalModal.value?.activity.nodes
  .find(node => isCarnivalBuying(node.processId))?.processId ?? null)
const isCarnivalBusy = computed(() => (!isCarnivalPreview.value && activityInfoPending.value)
  || Boolean(carnivalClaimingNodeId.value || carnivalBuyingNodeId.value || carnivalSpinning.value))

function isSameBonusLadderActivity(
  modal: PromotionBuyModal | null | undefined,
  previousModal: PromotionBuyModal | null | undefined,
) {
  if (modal?.kind !== 'bonus-ladder' || previousModal?.kind !== 'bonus-ladder') return false

  const activityId = modal.activityId || modal.id
  const previousActivityId = previousModal.activityId || previousModal.id
  return Boolean(activityId && activityId === previousActivityId)
}

function isSamePromotionActivity(
  modal: PromotionBuyModal | null | undefined,
  previousModal: PromotionBuyModal | null | undefined,
  kind: PromotionBuyModal['kind'],
) {
  if (modal?.kind !== kind || previousModal?.kind !== kind) return false

  const activityId = 'activityId' in modal ? modal.activityId || modal.id : modal.id
  const previousActivityId = 'activityId' in previousModal ? previousModal.activityId || previousModal.id : previousModal.id
  return Boolean(activityId && activityId === previousActivityId)
}

async function refreshNewPlayerGiftModal(modal: NewPlayerGiftBuyModal) {
  const requestId = ++newPlayerGiftRefreshRequestId
  const nextActivityInfo = await refreshActivityInfo({ dedupeWindowMs: 1500, replace: true }).catch(() => activityInfo.value)
  if (requestId !== newPlayerGiftRefreshRequestId) return

  const activityId = modal.id
  const activity = activityId
    ? nextActivityInfo?.chooseOneFromThree.find(item => item.activityId === activityId)
    : nextActivityInfo?.chooseOneFromThree.find(item => item.open)
  if (!activity?.open) return

  const rebuiltModal = buildPromotionBuyModal(modal, { activityInfoState: nextActivityInfo })
  if (rebuiltModal?.kind === 'new-player-gift') newPlayerGiftOverride.value = rebuiltModal
}

usePaymentRedirectReturnUnlock(isPaymentRedirecting)

const SAVINGS_SAFARI_PAYMENT_LOCK_KEY = 'hyht-savings-safari-payment-locked-until'
const SAVINGS_SAFARI_PAYMENT_LOCK_MS = 60 * 1000
const savingsSafariPaymentLockedUntil = ref(0)
const savingsSafariPaymentNow = ref(Date.now())
let savingsSafariPaymentLockTimer: number | null = null
const isSavingsSafariPaymentLocked = computed(() => savingsSafariPaymentLockedUntil.value > savingsSafariPaymentNow.value)
const savingsSafariPaymentLockLabel = computed(() => (
  isSavingsSafariPaymentLocked.value
    ? getSavingsSafariPaymentLockMessage(savingsSafariPaymentLockedUntil.value, savingsSafariPaymentNow.value)
    : ''
))

function isNewPlayerGiftBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.ACTIVITY_CHOOSE_ONE_FROM_THREE, sourceOrderId)
}

function isPiggyBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.ACTIVITY_PIGGY, sourceOrderId)
}

function isTreasureVaultRecharging(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.ACTIVITY_RECHARGE_REBATE, sourceOrderId)
}

function isDailyFortunePremiumBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_PREMIUM, sourceOrderId)
}

function isDailyFortuneUltimateBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_ULTIMATE, sourceOrderId)
}

function isBonusLadderBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.ACTIVITY_BONUS_LADDER, sourceOrderId)
}

function isCarnivalBuying(sourceOrderId?: number) {
  return isCreatingPaymentOrder(PAYMENT_ORDER_SOURCE.ACTIVITY_CARNIVAL, sourceOrderId)
}

function isDailyFortuneOrderSource(orderSource: PaymentOrderSource) {
  return orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_PREMIUM
    || orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_ULTIMATE
}

function getPaymentActivityId(orderSource: PaymentOrderSource) {
  if (orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_RECHARGE_REBATE) {
    return displayTreasureVaultModal.value?.activityId || displayTreasureVaultModal.value?.id || props.modal?.id
  }

  if (isDailyFortuneOrderSource(orderSource)) {
    return displayDailyFortuneModal.value?.activityId || displayDailyFortuneModal.value?.id || props.modal?.id
  }


  if (orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_BONUS_LADDER) {
    return displayBonusLadderModal.value?.activityId || displayBonusLadderModal.value?.id || props.modal?.id
  }

  if (orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_CARNIVAL) {
    return displayCarnivalModal.value?.activityId || displayCarnivalModal.value?.id || props.modal?.id
  }

  return props.modal?.id
}

function getPaymentModalKind() {
  return displayTreasureVaultModal.value?.kind ?? props.modal?.kind
}

function getPaymentAmountFromLabel(label?: string) {
  if (!label) return undefined
  const matched = label.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/)
  if (!matched) return undefined

  const amount = Number(matched[1])
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : undefined
}

function openPaymentMethodSelector(orderSource: PaymentOrderSource, sourceOrderId: number, amount?: number) {
  activityClosedForPayment.value = true
  pendingPaymentOrder.value = {
    amount,
    orderSource,
    sourceOrderId,
  }

  void refreshPaymentMethods({ amount, currency: 'USD' }).catch(error => {
    toast(error instanceof Error ? error.message : 'Unable to load payment methods.', 'error')
  })
}

function handleActivityModalAfterLeave() {
  if (activityClosedForPayment.value) return
  emit('afterLeave')
}

function getSavingsSafariPaymentLockedUntil() {
  if (!import.meta.client) return 0

  const now = Date.now()
  const lockedUntil = Number(window.localStorage.getItem(SAVINGS_SAFARI_PAYMENT_LOCK_KEY))
  if (!Number.isFinite(lockedUntil) || lockedUntil <= 0) {
    window.localStorage.removeItem(SAVINGS_SAFARI_PAYMENT_LOCK_KEY)
    return 0
  }

  if (now >= lockedUntil || lockedUntil - now > SAVINGS_SAFARI_PAYMENT_LOCK_MS) {
    window.localStorage.removeItem(SAVINGS_SAFARI_PAYMENT_LOCK_KEY)
    return 0
  }

  return lockedUntil
}

function syncSavingsSafariPaymentLock() {
  savingsSafariPaymentNow.value = Date.now()
  savingsSafariPaymentLockedUntil.value = getSavingsSafariPaymentLockedUntil()
}

function setSavingsSafariPaymentLock() {
  if (!import.meta.client) return
  window.localStorage.setItem(SAVINGS_SAFARI_PAYMENT_LOCK_KEY, String(Date.now() + SAVINGS_SAFARI_PAYMENT_LOCK_MS))
  syncSavingsSafariPaymentLock()
}

function getSavingsSafariPaymentLockMessage(lockedUntil: number, now = Date.now()) {
  const remainingSeconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000))
  const minutes = Math.floor(remainingSeconds / 60)
  const seconds = remainingSeconds % 60

  if (minutes <= 0) return `Next available in ${seconds}s`
  return `Next available in ${minutes}m ${seconds.toString().padStart(2, '0')}s`
}

function toastSavingsSafariPaymentLock() {
  syncSavingsSafariPaymentLock()
  const lockedUntil = savingsSafariPaymentLockedUntil.value
  if (lockedUntil <= Date.now()) return false

  toast(getSavingsSafariPaymentLockMessage(lockedUntil), 'info')
  return true
}

async function buyNewPlayerGiftOffer(offer: NewPlayerGiftBuyModal['offers'][number]) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  if (!offer.sourceOrderId) {
    toast('This activity package is unavailable right now.', 'error')
    return
  }

  if (isNewPlayerGiftBuying(offer.sourceOrderId)) return

  openPaymentMethodSelector(
    PAYMENT_ORDER_SOURCE.ACTIVITY_CHOOSE_ONE_FROM_THREE,
    offer.sourceOrderId,
    getPaymentAmountFromLabel(offer.priceLabel),
  )
}

async function buySavingsSafari(modal: SavingsSafariBuyModal) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  if (!modal.canBuy) {
    toast('This activity is not available right now.', 'info')
    return
  }

  if (!modal.sourceOrderId) {
    toast('This activity package is unavailable right now.', 'error')
    return
  }

  if (toastSavingsSafariPaymentLock()) return

  if (isPiggyBuying(modal.sourceOrderId)) return

  openPaymentMethodSelector(
    PAYMENT_ORDER_SOURCE.ACTIVITY_PIGGY,
    modal.sourceOrderId,
    getPaymentAmountFromLabel(modal.depositLabel),
  )
}

function rebuildTreasureVaultModalFallback(modal: TreasureVaultBuyModal) {
  const rebuiltModal = buildPromotionBuyModal(modal)
  if (rebuiltModal?.kind === 'treasure-vault') {
    treasureVaultOverride.value = rebuiltModal
  }
}

function applyTreasureVaultActivity(modal: TreasureVaultBuyModal, activity: ActivityInfo['rechargeRebate'][number]) {
  const currentActivityInfo = activityInfo.value
  if (!currentActivityInfo) {
    rebuildTreasureVaultModalFallback(modal)
    return
  }

  const rechargeRebate = currentActivityInfo.rechargeRebate.some(item => item.activityId === activity.activityId)
    ? currentActivityInfo.rechargeRebate.map(item => item.activityId === activity.activityId ? activity : item)
    : [...currentActivityInfo.rechargeRebate, activity]
  const rebuiltModal = buildPromotionBuyModal(modal, {
    activityInfoState: {
      ...currentActivityInfo,
      rechargeRebate,
    },
  })
  if (rebuiltModal?.kind === 'treasure-vault') {
    treasureVaultOverride.value = rebuiltModal
  }
}

function isTreasureVaultUnavailable(activityInfoState: ActivityInfo | null | undefined, activityId: number) {
  return Boolean(activityInfoState && !activityInfoState.rechargeRebate.some(item => item.activityId === activityId))
}

function buildTreasureVaultCompletedModal(modal: TreasureVaultBuyModal): TreasureVaultBuyModal {
  const activityId = modal.activityId || modal.id

  return {
    ...modal,
    activated: true,
    activityId,
    boxOpened: true,
    canClaim: false,
    claimableRebate: 0,
    claimableRebateLabel: '0 SC',
    completed: true,
    ctaAction: 'claim',
    ctaDisabled: true,
    ctaLabel: 'GET 0 SC',
    description: 'All available Treasure Vault SC has been claimed.',
    id: activityId,
    poolLabel: '0',
    remainingRebateLabel: '0',
  }
}

function refreshTreasureVaultModalAfterClaim(modal: TreasureVaultBuyModal) {
  const activityId = modal.activityId || modal.id
  const nextActivityInfo = activityInfo.value

  if (nextActivityInfo && activityId && isTreasureVaultUnavailable(nextActivityInfo, activityId)) {
    treasureVaultOverride.value = buildTreasureVaultCompletedModal(modal)
    return
  }

  const rebuiltModal = buildPromotionBuyModal(modal, { activityInfoState: nextActivityInfo })
  if (rebuiltModal?.kind === 'treasure-vault') {
    treasureVaultOverride.value = rebuiltModal
    return
  }

  rebuildTreasureVaultModalFallback(modal)
}

function rebuildDailyFortuneModalFallback(modal: FortuneDayByDayBuyModal) {
  const rebuiltModal = buildPromotionBuyModal(modal)
  if (rebuiltModal?.kind === 'fortune-day-by-day') {
    dailyFortuneOverride.value = rebuiltModal
  }
}

function rebuildBonusLadderModalFallback(modal: BonusLadderBuyModal) {
  const rebuiltModal = buildPromotionBuyModal(modal)
  if (rebuiltModal?.kind === 'bonus-ladder') {
    bonusLadderOverride.value = rebuiltModal
  }
}

function applyBonusLadderActivity(modal: BonusLadderBuyModal, activity: BonusLadderActivity) {
  const activityId = activity.activityId || modal.activityId || modal.id
  bonusLadderOverride.value = {
    ...modal,
    activityId,
    endAt: activity.endAt,
    id: activityId,
    nodes: activity.nodes.slice().sort((left, right) => left.id - right.id),
    periodId: activity.periodId,
    remainingSeconds: activity.remainingSeconds,
    startAt: activity.startAt,
  }
}

function areBonusLadderRewardsFullyClaimed(modal: BonusLadderBuyModal) {
  return modal.nodes.length > 0 && modal.nodes.every(node => node.claimed)
}

function closeBonusLadderModal(modal: BonusLadderBuyModal | null) {
  bonusLadderRefreshRequestId += 1
  const shouldRefreshActivityInfo = Boolean(
    user.value
    && modal
    && (bonusLadderNeedsCloseRefresh.value || areBonusLadderRewardsFullyClaimed(modal)),
  )

  if (shouldRefreshActivityInfo && !bonusLadderCloseRefreshRequested.value) {
    bonusLadderCloseRefreshRequested.value = true
    void refreshActivityInfo({ force: true, replace: true }).catch(() => undefined)
  }

  emit('close')
}

async function refreshBonusLadderModal(modal: BonusLadderBuyModal) {
  const requestId = ++bonusLadderRefreshRequestId
  const nextActivityInfo = await refreshActivityInfo({ dedupeWindowMs: 1500, replace: true }).catch(() => activityInfo.value)
  if (requestId !== bonusLadderRefreshRequestId) return
  const activityId = modal.activityId || modal.id
  const activity = activityId
    ? nextActivityInfo?.bonusLadder.find(item => item.activityId === activityId)
    : nextActivityInfo?.bonusLadder.find(item => item.open)

  // Countdown refreshes update an open modal in place. Availability changes are
  // applied to the homepage only after the player closes the current modal.
  if (!activity?.open) return

  const rebuiltModal = buildPromotionBuyModal(modal, { activityInfoState: nextActivityInfo })
  if (rebuiltModal?.kind === 'bonus-ladder') {
    bonusLadderOverride.value = rebuiltModal
  }
}

function isDailyFortuneUnavailable(activityInfoState: ActivityInfo | null | undefined, activityId: number) {
  return Boolean(activityInfoState && !activityInfoState.dailyFortune.some(item => item.activityId === activityId))
}

function buildDailyFortuneCompletedModal(modal: FortuneDayByDayBuyModal): FortuneDayByDayBuyModal {
  const days = Math.max(1, Math.trunc(modal.days || modal.rewardDays.length || 15))
  const activityId = modal.activityId || modal.id

  return {
    ...modal,
    activityId,
    canClaim: false,
    claimableLabel: 'No rewards ready',
    claimedBasicDay: days,
    claimedPremiumDay: days,
    claimedUltimateDay: days,
    countdownLabel: '',
    days,
    id: activityId,
    loginDays: days,
    nextLoginSeconds: 0,
    premiumOpened: true,
    ultimateOpened: true,
  }
}

async function refreshDailyFortuneModal(modal: FortuneDayByDayBuyModal, options: { activityInfoState?: ActivityInfo | null; completeWhenUnavailable?: boolean; countdownRefresh?: boolean; preserveWhenUnavailable?: boolean } = {}) {
  const nextActivityInfo = options.activityInfoState !== undefined
    ? options.activityInfoState
    : await refreshActivityInfo({
        dedupeWindowMs: options.countdownRefresh ? 1500 : 0,
        replace: true,
      }).catch(() => null)
  const activityId = modal.activityId || modal.id
  if (nextActivityInfo && activityId && isDailyFortuneUnavailable(nextActivityInfo, activityId)) {
    if (options.completeWhenUnavailable) {
      dailyFortuneOverride.value = buildDailyFortuneCompletedModal(modal)
      return
    }
    if (options.preserveWhenUnavailable || !isPromotionRuntimeOpen(modal, { activityId, activityInfoState: nextActivityInfo })) {
      return
    }
  }

  if (options.preserveWhenUnavailable && nextActivityInfo && activityId && !isPromotionRuntimeOpen(modal, { activityId, activityInfoState: nextActivityInfo })) {
    return
  }

  const rebuiltModal = buildPromotionBuyModal(modal, { activityInfoState: nextActivityInfo })
  if (rebuiltModal?.kind === 'fortune-day-by-day') {
    dailyFortuneOverride.value = rebuiltModal
  }
}

function getRewardFlightTypes(rewards: Array<{ type?: number | string }>) {
  const rewardTypes = rewards
    .map(reward => Number(reward.type))
    .filter((type): type is number => Number.isFinite(type))
  const walletTypes: Array<'GC' | 'SC'> = []

  if (rewardTypes.includes(REWARD_TYPE.GC)) walletTypes.push('GC')
  if (rewardTypes.includes(REWARD_TYPE.SC)) walletTypes.push('SC')
  return walletTypes
}

function areDailyFortuneRewardsFullyClaimed(modal: FortuneDayByDayBuyModal) {
  const days = Math.max(1, Math.trunc(modal.days || modal.rewardDays.length || 1))
  if (modal.claimedBasicDay < days) return false
  if (modal.premiumOpened && modal.claimedPremiumDay < days) return false
  if (modal.ultimateOpened && modal.claimedUltimateDay < days) return false
  return true
}

function closeDailyFortuneModal(modal: FortuneDayByDayBuyModal | null, state: { activityEnded: boolean }) {
  if (user.value && (state.activityEnded || (modal && areDailyFortuneRewardsFullyClaimed(modal)))) {
    void refreshActivityInfo({ replace: true }).catch(() => undefined)
  }
  emit('close')
}

async function openTreasureVaultBox(modal: TreasureVaultBuyModal) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  const activityId = modal.activityId || modal.id
  if (!activityId) {
    toast('This activity is unavailable right now.', 'error')
    return
  }

  if (treasureVaultOpening.value) return
  treasureVaultOpening.value = true

  try {
    const nextActivity = await openRechargeRebateBox(activityId, { silent: true })
    applyTreasureVaultActivity(modal, nextActivity)
    emit('activityUpdated', { activityId, kind: 'treasure-vault' })
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to open treasure vault.', 'error')
  } finally {
    treasureVaultOpening.value = false
  }
}

async function rechargeTreasureVault(modal: TreasureVaultBuyModal) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  if (!modal.sourceOrderId) {
    toast('This activity package is unavailable right now.', 'error')
    return
  }

  if (isTreasureVaultRecharging(modal.sourceOrderId)) return

  openPaymentMethodSelector(
    PAYMENT_ORDER_SOURCE.ACTIVITY_RECHARGE_REBATE,
    modal.sourceOrderId,
    modal.priceRaw || getPaymentAmountFromLabel(modal.priceLabel),
  )
}

async function claimTreasureVault(modal: TreasureVaultBuyModal) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  const activityId = modal.activityId || modal.id
  if (!activityId) {
    toast('This activity is unavailable right now.', 'error')
    return
  }

  if (!modal.canClaim) {
    toast('There is no claimable rebate right now.', 'info')
    return
  }

  if (treasureVaultClaiming.value) return
  treasureVaultClaiming.value = true

  try {
    const result = await claimRechargeRebate(activityId, { silent: true })
    if (result.rechargeRebate) {
      applyTreasureVaultActivity(modal, result.rechargeRebate)
    } else {
      refreshTreasureVaultModalAfterClaim(modal)
    }
    emit('activityUpdated', { activityId, kind: 'treasure-vault' })
    void playWalletRewardFlights(['SC'], { showOriginBase: false }).catch(() => undefined)
    toast(`Claimed ${modal.claimableRebateLabel}.`, 'success')
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to claim treasure vault rebate.', 'error')
  } finally {
    treasureVaultClaiming.value = false
  }
}

function buyDailyFortuneTier(modal: FortuneDayByDayBuyModal, tier: 'premium' | 'ultimate') {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  if (!modal.sourceOrderId) {
    toast('This activity package is unavailable right now.', 'error')
    return
  }

  if (tier === 'premium') {
    if (modal.premiumOpened) {
      toast('Premium rewards are already unlocked.', 'info')
      return
    }
    if (isDailyFortunePremiumBuying(modal.sourceOrderId)) return

    openPaymentMethodSelector(
      PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_PREMIUM,
      modal.sourceOrderId,
      modal.premiumRawPrice || getPaymentAmountFromLabel(modal.premiumPriceLabel),
    )
    return
  }

  if (modal.ultimateOpened) {
    toast('Deluxe rewards are already unlocked.', 'info')
    return
  }
  if (isDailyFortuneUltimateBuying(modal.sourceOrderId)) return

  openPaymentMethodSelector(
    PAYMENT_ORDER_SOURCE.ACTIVITY_DAILY_FORTUNE_ULTIMATE,
    modal.sourceOrderId,
    modal.ultimateRawPrice || getPaymentAmountFromLabel(modal.ultimatePriceLabel),
  )
}

async function claimDailyFortuneRewards(modal: FortuneDayByDayBuyModal) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  const activityId = modal.activityId || modal.id
  if (!activityId) {
    toast('This activity is unavailable right now.', 'error')
    return
  }

  if (!modal.canClaim) {
    toast('There are no Fortune Day By Day rewards ready right now.', 'info')
    return
  }

  if (dailyFortuneClaiming.value) return
  dailyFortuneClaiming.value = true

  try {
    const result = await claimDailyFortune(activityId, { silent: true })
    rebuildDailyFortuneModalFallback(modal)
    const flightTypes = getRewardFlightTypes(result.rewards)
    if (flightTypes.length) {
      await playWalletRewardFlights(flightTypes, { showOriginBase: false }).catch(() => undefined)
    }
    await refreshDailyFortuneModal(dailyFortuneOverride.value ?? modal, {
      activityInfoState: activityInfo.value,
      completeWhenUnavailable: true,
      preserveWhenUnavailable: true,
    })
    await dailyFortuneModalRef.value?.scrollCurrentDayIntoSecondRow()
    toast('Fortune Day By Day rewards claimed.', 'success')
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to claim Fortune Day By Day rewards.', 'error')
  } finally {
    dailyFortuneClaiming.value = false
  }
}

function buyBonusLadderNode(modal: BonusLadderBuyModal, node: BonusLadderNode) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  if (node.locked || node.claimed || node.paid || node.cost <= 0) return
  if (isBonusLadderBuying(node.id)) return

  openPaymentMethodSelector(
    PAYMENT_ORDER_SOURCE.ACTIVITY_BONUS_LADDER,
    node.id,
    node.cost,
  )
}

async function claimBonusLadderReward(modal: BonusLadderBuyModal, node: BonusLadderNode) {
  if (!user.value) {
    openAuthModal('register')
    return
  }

  const activityId = modal.activityId || modal.id
  if (!activityId || !node.id || !node.claimable || node.claimed || node.locked) return
  if (bonusLadderClaimingNodeId.value) return
  bonusLadderClaimingNodeId.value = node.id

  try {
    const result = await claimBonusLadderNode(activityId, node.id, { silent: true })
    bonusLadderRefreshRequestId += 1
    if (result.bonusLadder) {
      applyBonusLadderActivity(modal, result.bonusLadder)
      bonusLadderNeedsCloseRefresh.value = !result.bonusLadder.open
        || (result.bonusLadder.nodes.length > 0 && result.bonusLadder.nodes.every(item => item.claimed))
    }
    else {
      rebuildBonusLadderModalFallback(modal)
    }
    const flightTypes = getRewardFlightTypes(result.rewards)
    if (flightTypes.length) {
      await playWalletRewardFlights(flightTypes, { showOriginBase: false }).catch(() => undefined)
    }
    toast('Bonus Ladder rewards claimed.', 'success')
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to claim Bonus Ladder rewards.', 'error')
  } finally {
    bonusLadderClaimingNodeId.value = null
  }
}

function buyDisplayedBonusLadderNode(node: BonusLadderNode) {
  const modal = displayBonusLadderModal.value
  if (modal) buyBonusLadderNode(modal, node)
}

function claimDisplayedBonusLadderNode(node: BonusLadderNode) {
  const modal = displayBonusLadderModal.value
  if (modal) void claimBonusLadderReward(modal, node)
}

function applyCarnivalActivity(modal: CarnivalRewardsBuyModal, nextActivity: CarnivalActivity) {
  carnivalOverride.value = {
    ...modal,
    activity: nextActivity,
    activityId: nextActivity.activityId || modal.activityId || modal.id,
    id: nextActivity.activityId || modal.id,
  }
}

function createCarnivalPreviewModal(modal: CarnivalRewardsBuyModal): CarnivalRewardsBuyModal {
  const previewNodes: CarnivalProgressNode[] = [
    { claimable: false, claimed: false, cost: 0, fixedRewards: [], locked: false, paid: false, process: 10, processId: 1, rawCost: 0, rawProcess: 1000 },
    { claimable: false, claimed: false, cost: 0, fixedRewards: [], locked: false, paid: false, process: 40, processId: 2, rawCost: 0, rawProcess: 3000 },
    { claimable: false, claimed: false, cost: 0, fixedRewards: [], locked: false, paid: false, process: 90, processId: 3, rawCost: 0, rawProcess: 5000 },
    {
      claimable: true,
      claimed: false,
      cost: 19.99,
      fixedRewards: [{ num: 8000, type: REWARD_TYPE.GC }, { num: 19.99, type: REWARD_TYPE.SC }],
      locked: false,
      paid: true,
      process: 160,
      processId: 4,
      rawCost: 1999,
      rawProcess: 7000,
    },
    {
      claimable: false,
      claimed: false,
      cost: 9.99,
      fixedRewards: [{ num: 8000, type: REWARD_TYPE.GC }, { num: 9.99, type: REWARD_TYPE.SC }],
      locked: false,
      paid: false,
      process: 240,
      processId: 5,
      rawCost: 999,
      rawProcess: 8000,
    },
    {
      claimable: true,
      claimed: false,
      cost: 9.99,
      fixedRewards: [{ num: 8000, type: REWARD_TYPE.GC }, { num: 9.99, type: REWARD_TYPE.SC }],
      locked: false,
      paid: true,
      process: 330,
      processId: 6,
      rawCost: 999,
      rawProcess: 9000,
    },
    {
      claimable: false,
      claimed: false,
      cost: 9.99,
      fixedRewards: [{ num: 8000, type: REWARD_TYPE.GC }, { num: 9.99, type: REWARD_TYPE.SC }],
      locked: false,
      paid: false,
      process: 430,
      processId: 7,
      rawCost: 999,
      rawProcess: 10000,
    },
  ]
  const now = Math.floor(Date.now() / 1000)

  return {
    ...modal,
    activity: {
      ...modal.activity,
      completed: false,
      endAt: now + 86400,
      nodes: previewNodes,
      normalSpinEarned: 20,
      normalSpinRemaining: 20,
      normalSpinUsed: 0,
      open: true,
      periodId: 'carnival-preview',
      premiumSpins: Array.from({ length: 12 }, (_, index) => ({ processId: -1, spinId: `preview-${index + 1}` })),
      progress: 210,
      progressTarget: 430,
      rawProgress: 21000,
      rawProgressTarget: 43000,
      remainingSeconds: 86400,
      startAt: now,
    },
  }
}

function createCarnivalPreviewSpinResult(mode: 'normal' | 'premium'): CarnivalSpinResult {
  if (mode === 'premium') {
    const segmentIndex = Math.floor(Math.random() * 8)
    const depositRewards = [2.99, 3.99, 4.99, 5.99, 6.99, 7.99, 8.99, 9.99]
    return {
      deposit: depositRewards[segmentIndex] ?? 2.99,
      gold: 0,
      mystery: segmentIndex === 1 || segmentIndex === 3,
      segmentIndex,
    }
  }

  const segmentIndex = Math.floor(Math.random() * 7) + 1
  const displayIndex = [3, 0, 1, 2, 6, 5, 4][segmentIndex - 1] ?? 0
  const rewards = [
    { deposit: 1, gold: 6000, mystery: false },
    { deposit: 0.8, gold: 5000, mystery: false },
    { deposit: 0.6, gold: 4000, mystery: false },
    { deposit: 5, gold: 10000, mystery: true },
    { deposit: 0.2, gold: 1000, mystery: false },
    { deposit: 0.3, gold: 2000, mystery: false },
    { deposit: 0.5, gold: 3000, mystery: false },
  ]
  const reward = rewards[displayIndex] ?? rewards[0]!

  return { ...reward, segmentIndex }
}

function getCarnivalSpinRewardTypes(result: CarnivalSpinResult) {
  return getRewardFlightTypes([
    ...(result.deposit > 0 ? [{ type: REWARD_TYPE.SC }] : []),
    ...(result.gold > 0 ? [{ type: REWARD_TYPE.GC }] : []),
  ])
}

async function playCarnivalSpinRewardAnimation(result: CarnivalSpinResult) {
  const rewardTypes = getCarnivalSpinRewardTypes(result)
  try {
    if (!rewardTypes.length) return
    await playWalletRewardFlights(rewardTypes, {
      origin: carnivalModalRef.value?.getRewardOrigin(),
      showOriginBase: false,
    }).catch(() => undefined)
  } finally {
    carnivalModalRef.value?.finishRewardReveal()
  }
}

function getCarnivalRequestId(key: string, action: 'claim' | 'normal' | 'premium') {
  const current = carnivalRequestIds.get(key)
  if (current) return current
  const requestId = createCarnivalRequestId(action)
  carnivalRequestIds.set(key, requestId)
  return requestId
}

function buyCarnivalNode(node: CarnivalProgressNode) {
  const modal = displayCarnivalModal.value
  if (!modal || !user.value) {
    if (!user.value) openAuthModal('register')
    return
  }
  if (
    node.locked
    || node.claimed
    || node.paid
    || node.rawCost <= 0
    || (node.rawProcess > 0 && modal.activity.rawProgress < node.rawProcess)
    || isCarnivalBuying(node.processId)
  ) return

  openPaymentMethodSelector(PAYMENT_ORDER_SOURCE.ACTIVITY_CARNIVAL, node.processId, node.rawCost)
}

async function claimCarnivalNode(node: CarnivalProgressNode) {
  const modal = displayCarnivalModal.value
  if (!modal || !user.value) {
    if (!user.value) openAuthModal('register')
    return
  }
  const activityId = modal.activityId || modal.id
  if (!activityId || node.locked || node.claimed || !node.claimable || carnivalClaimingNodeId.value) return

  const requestKey = `claim:${activityId}:${node.processId}`
  const requestId = getCarnivalRequestId(requestKey, 'claim')
  carnivalRefreshRequestId += 1
  carnivalClaimingNodeId.value = node.processId

  try {
    const result = await claimCarnivalPaidReward(activityId, node.processId, { requestId, silent: true })
    carnivalRequestIds.delete(requestKey)
    if (result.carnival) applyCarnivalActivity(modal, result.carnival)
    const flightTypes = getRewardFlightTypes(result.rewards)
    if (flightTypes.length) {
      await playWalletRewardFlights(flightTypes, { showOriginBase: false }).catch(() => undefined)
    }
    toast('Carnival rewards claimed.', 'success')
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to claim Carnival rewards.', 'error')
  } finally {
    carnivalClaimingNodeId.value = null
  }
}

async function spinCarnival(mode: 'normal' | 'premium') {
  const modal = displayCarnivalModal.value
  if (!modal) return

  if (isCarnivalPreview.value) {
    if (carnivalSpinning.value) return
    carnivalSpinning.value = true
    try {
      const previewResult = createCarnivalPreviewSpinResult(mode)
      await carnivalModalRef.value?.playSpinResult(previewResult)
      if (!props.open) return
      await playCarnivalSpinRewardAnimation(previewResult)
    } finally {
      carnivalSpinning.value = false
    }
    return
  }

  if (!user.value) {
    openAuthModal('register')
    return
  }
  const activityId = modal.activityId || modal.id
  if (!activityId || carnivalSpinning.value) return

  const requestKey = `${mode}:${activityId}`
  const requestId = getCarnivalRequestId(requestKey, mode)
  carnivalRefreshRequestId += 1
  carnivalSpinning.value = true

  try {
    const result = mode === 'premium'
      ? await spinCarnivalPremium(activityId, { requestId, silent: true })
      : await spinCarnivalNormal(activityId, { requestId, silent: true })
    if (!result.spinResult) throw new Error('Spin result is missing. Please refresh and try again.')
    carnivalRequestIds.delete(requestKey)
    if (result.carnival) applyCarnivalActivity(modal, result.carnival)
    await carnivalModalRef.value?.playSpinResult(result.spinResult as CarnivalSpinResult)
    if (!props.open) return
    await playCarnivalSpinRewardAnimation(result.spinResult as CarnivalSpinResult)
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to spin Carnival rewards.', 'error')
  } finally {
    carnivalSpinning.value = false
  }
}

function closeCarnivalModal() {
  carnivalRefreshRequestId += 1
  emit('close')
  void refreshActivityInfo({ dedupeWindowMs: 1500, replace: true }).catch(() => activityInfo.value)
}

async function refreshCarnivalModal(modal: CarnivalRewardsBuyModal) {
  if (carnivalClaimingNodeId.value || carnivalSpinning.value) return
  const requestId = ++carnivalRefreshRequestId
  const nextInfo = await refreshActivityInfo({ dedupeWindowMs: 1500, replace: true }).catch(() => activityInfo.value)
  if (requestId !== carnivalRefreshRequestId) return
  const activityId = modal.activityId || modal.id
  const nextActivity = activityId
    ? nextInfo?.carnival.find(item => item.activityId === activityId)
    : nextInfo?.carnival.find(item => item.open)
  if (nextActivity) applyCarnivalActivity(modal, nextActivity)
}

function closePaymentMethodModal() {
  if (isPaymentRedirecting.value) return
  if (paymentMethodsPending.value) return
  if (pendingPaymentOrder.value && isCreatingPaymentOrder(pendingPaymentOrder.value.orderSource, pendingPaymentOrder.value.sourceOrderId)) return
  const shouldNotifyActivityClosed = activityClosedForPayment.value
  pendingPaymentOrder.value = null
  if (shouldNotifyActivityClosed) {
    emit('close')
    emit('afterLeave')
  }
}

async function selectPaymentMethod(method: PaymentMethodItem) {
  if (isPaymentRedirecting.value) return
  if (paymentMethodsPending.value) return
  if (!pendingPaymentOrder.value) return

  const order = pendingPaymentOrder.value
  let paymentTab: Window | false | null = null

  try {
    if (order.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_PIGGY) {
      if (toastSavingsSafariPaymentLock()) {
        pendingPaymentOrder.value = null
        return
      }

      setSavingsSafariPaymentLock()
      emit('close')
    }

    paymentTab = openPendingExternalTab({ mobileOnly: true })
    const paymentLink = await createPaymentOrder({
      order_source: order.orderSource,
      payment_method: method.method,
      source_order_id: order.sourceOrderId,
    })

    const paymentActivityId = getPaymentActivityId(order.orderSource)
    const paymentModalKind = getPaymentModalKind()

    markActivityPaymentReturnSync({
      activityId: paymentActivityId,
      kind: paymentModalKind,
      orderSource: order.orderSource,
      sourceOrderId: order.sourceOrderId,
    })
    pendingPaymentOrder.value = null
    if (order.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_CHOOSE_ONE_FROM_THREE) {
      emit('close')
    }
    if (order.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_RECHARGE_REBATE) {
      emit('close')
    }
    if (isDailyFortuneOrderSource(order.orderSource)) {
      emit('close')
    }
    if (order.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_BONUS_LADDER) {
      emit('close')
    }
    if (order.orderSource === PAYMENT_ORDER_SOURCE.ACTIVITY_CARNIVAL) {
      emit('close')
    }
    emit('paymentStarted', {
      activityId: paymentActivityId,
      kind: paymentModalKind ?? 'new-player-gift',
      orderSource: order.orderSource,
      sourceOrderId: order.sourceOrderId,
    })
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

watch(() => props.open, open => {
  if (!import.meta.client) return
  if (!open || props.modal?.kind !== 'savings-safari') return
  syncSavingsSafariPaymentLock()
})

watch(() => props.modal, (modal, previousModal) => {
  const preserveNewPlayerGiftState = isSamePromotionActivity(modal, previousModal, 'new-player-gift')
  const preserveBonusLadderState = isSameBonusLadderActivity(modal, previousModal)
  const preserveTreasureVaultState = isSamePromotionActivity(modal, previousModal, 'treasure-vault')
  const preserveDailyFortuneState = isSamePromotionActivity(modal, previousModal, 'fortune-day-by-day')
  const preserveCarnivalState = isSamePromotionActivity(modal, previousModal, 'carnival-of-rewards')
  bonusLadderRefreshRequestId += 1
  carnivalRefreshRequestId += 1
  newPlayerGiftRefreshRequestId += 1
  if (!pendingPaymentOrder.value && !isPaymentRedirecting.value) {
    activityClosedForPayment.value = false
  }
  if (!preserveTreasureVaultState) {
    treasureVaultOverride.value = null
  }
  if (!preserveNewPlayerGiftState) {
    newPlayerGiftOverride.value = null
  }
  if (!preserveDailyFortuneState) {
    dailyFortuneOverride.value = null
  }
  if (!preserveCarnivalState) {
    carnivalOverride.value = null
    carnivalClaimingNodeId.value = null
    carnivalSpinning.value = false
    carnivalRequestIds.clear()
  }
  if (!preserveBonusLadderState) {
    bonusLadderOverride.value = null
    bonusLadderClaimingNodeId.value = null
    bonusLadderNeedsCloseRefresh.value = false
    bonusLadderCloseRefreshRequested.value = false
  }
})

watch(() => props.open, open => {
  if (open) return

  activityClosedForPayment.value = false
  newPlayerGiftRefreshRequestId += 1
  bonusLadderRefreshRequestId += 1
  carnivalRefreshRequestId += 1
  treasureVaultOverride.value = null
  newPlayerGiftOverride.value = null
  dailyFortuneOverride.value = null
  bonusLadderOverride.value = null
  bonusLadderClaimingNodeId.value = null
  bonusLadderNeedsCloseRefresh.value = false
  bonusLadderCloseRefreshRequested.value = false
  carnivalOverride.value = null
  carnivalClaimingNodeId.value = null
  carnivalSpinning.value = false
  carnivalRequestIds.clear()
})

onMounted(() => {
  if (!import.meta.client) return
  syncSavingsSafariPaymentLock()
  savingsSafariPaymentLockTimer = window.setInterval(syncSavingsSafariPaymentLock, 1000)
})

onUnmounted(() => {
  if (!import.meta.client || !savingsSafariPaymentLockTimer) return
  window.clearInterval(savingsSafariPaymentLockTimer)
  savingsSafariPaymentLockTimer = null
})
</script>

<template>
  <NewPlayerGiftModal
    v-if="displayNewPlayerGiftModal"
    :busy="activityInfoPending"
    :buying-source-order-id="displayNewPlayerGiftModal.offers.find(offer => isNewPlayerGiftBuying(offer.sourceOrderId))?.sourceOrderId ?? null"
    :modal="displayNewPlayerGiftModal"
    :open="isActivityModalOpen"
    @after-leave="handleActivityModalAfterLeave"
    @buy="buyNewPlayerGiftOffer"
    @close="emit('close')"
    @countdown-complete="modal => void refreshNewPlayerGiftModal(modal)"
  />

  <Coinback24hModal
    v-else-if="modal?.kind === 'coinback-24h'"
    :modal="modal"
    :open="isActivityModalOpen"
    @after-leave="handleActivityModalAfterLeave"
    @close="emit('close')"
  />

  <PowerUpRewardsModal
    v-else-if="modal?.kind === 'power-up-rewards'"
    :busy="activityInfoPending"
    :modal="modal"
    :open="isActivityModalOpen"
    @after-leave="handleActivityModalAfterLeave"
    @close="emit('close')"
  />

  <SavingsSafariModal
    v-else-if="modal?.kind === 'savings-safari'"
    :busy="activityInfoPending"
    :buying-locked="isSavingsSafariPaymentLocked"
    :buying-locked-label="savingsSafariPaymentLockLabel"
    :modal="modal"
    :open="isActivityModalOpen"
    @after-leave="handleActivityModalAfterLeave"
    @buy="buySavingsSafari"
    @close="emit('close')"
  />

  <TreasureVaultModal
    v-else-if="displayTreasureVaultModal"
    :busy="isTreasureVaultBusy"
    :modal="displayTreasureVaultModal"
    :open="isActivityModalOpen"
    @after-leave="handleActivityModalAfterLeave"
    @claim="claimTreasureVault"
    @close="emit('close')"
    @open-box="openTreasureVaultBox"
    @recharge="rechargeTreasureVault"
  />

  <FortuneDayByDayModal
    v-else-if="displayDailyFortuneModal"
    ref="dailyFortuneModalRef"
    :busy="isDailyFortuneBusy"
    :buying-tier="buyingDailyFortuneTier"
    :claiming="dailyFortuneClaiming"
    :modal="displayDailyFortuneModal"
    :open="isActivityModalOpen"
    @after-leave="handleActivityModalAfterLeave"
    @buy-premium="modal => buyDailyFortuneTier(modal, 'premium')"
    @buy-ultimate="modal => buyDailyFortuneTier(modal, 'ultimate')"
    @claim="claimDailyFortuneRewards"
    @close="state => closeDailyFortuneModal(displayDailyFortuneModal, state)"
    @day-countdown-complete="modal => void refreshDailyFortuneModal(modal, { countdownRefresh: true })"
  />

  <BonusLadderModal
    v-else-if="displayBonusLadderModal"
    :busy="isBonusLadderBusy"
    :buying-node-id="bonusLadderBuyingNodeId"
    :claiming-node-id="bonusLadderClaimingNodeId"
    :modal="displayBonusLadderModal"
    :open="isActivityModalOpen"
    @after-leave="handleActivityModalAfterLeave"
    @buy="buyDisplayedBonusLadderNode"
    @claim="claimDisplayedBonusLadderNode"
    @close="closeBonusLadderModal(displayBonusLadderModal)"
    @countdown-complete="modal => void refreshBonusLadderModal(modal)"
  />

  <CarnivalRewardsModal
    v-else-if="displayCarnivalModal"
    ref="carnivalModalRef"
    :busy="isCarnivalBusy"
    :buying-node-id="carnivalBuyingNodeId"
    :claiming-node-id="carnivalClaimingNodeId"
    :modal="displayCarnivalModal"
    :open="isActivityModalOpen"
    :spinning="carnivalSpinning"
    @after-leave="handleActivityModalAfterLeave"
    @buy="buyCarnivalNode"
    @claim="claimCarnivalNode"
    @close="closeCarnivalModal"
    @countdown-complete="modal => void refreshCarnivalModal(modal)"
    @spin="mode => void spinCarnival(mode)"
  />

  <PaymentMethodModal
    :error="paymentMethodsError"
    :loading="paymentMethodsPending"
    :methods="paymentMethods"
    :open="isPaymentMethodModalOpen"
    :pending="Boolean(isPaymentRedirecting || (pendingPaymentOrder && isCreatingPaymentOrder(pendingPaymentOrder.orderSource, pendingPaymentOrder.sourceOrderId)))"
    @close="closePaymentMethodModal"
    @select="selectPaymentMethod"
  />
  <PaymentRedirectLock :open="isPaymentRedirecting" />
</template>
