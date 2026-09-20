import { isVisibleRewardType } from '~/constants/reward-types'
import type { ActivityDetailConfigMap, ActivityDisplayConfigItem, ActivityInfo, ActivityReward, BonusLadderActivity, CarnivalActivity, ChooseOneFromThreeActivity, ChooseOneFromThreeProduct, CycleSignInActivity, CycleSignInDay, DailyFortuneActivity, RechargeRebateActivity } from '~/api/useActivityInfo'
import { createDailyCheckinSnapshotFromCycleSignIn, getActivityOrderedChooseOneFromThree, getActivityOrderedCycleSignIn, isActivityDisplayConfigInWindow, isBonusLadderActivityOpen, isCarnivalActivityOpen, isChooseOneFromThreeActivityOpen, isCycleSignInActivityOpen, isDailyFortuneActivityOpen, isPiggyActivityOpen, isRechargeRebateActivityOpen } from '~/api/useActivityInfo'
import type { PromotionBuyModal } from '~/mock/promotion-modals'
import { REWARD_TYPE } from '~/constants/reward-types'
import { normalizeApiCurrencyAmount } from '~/lib/utils'

export const CYCLE_SIGN_IN_ACTIVITY_ID = 1002

type ActivityConfigProduct = ChooseOneFromThreeProduct
type DailyCheckinSyncResult = {
  activityId: number | null
  checkinSnapshot: ReturnType<typeof createDailyCheckinSnapshotFromCycleSignIn>
  detailConfigs: ActivityDetailConfigMap
  displayConfigs: ActivityDisplayConfigItem[]
  info: ActivityInfo
}

let pendingDailyCheckinSyncRequest: Promise<DailyCheckinSyncResult> | null = null

export function usePromotionRuntime() {
  const { activityDetailConfig, activityDisplayConfig, activityInfo, dailyFortuneRewardConfig, refreshActivityDisplayConfig, refreshActivityInfo } = useActivityInfo()

  function getActivityNumber(value: unknown) {
    const parsed = typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value.replace(/,/g, '').replace(/[^\d.-]/g, ''))
        : Number.NaN

    return Number.isFinite(parsed) ? parsed : null
  }

  function getActivityRecord(value: unknown) {
    return typeof value === 'object' && value && !Array.isArray(value)
      ? value as Record<string, unknown>
      : null
  }

  function getActivityField(record: Record<string, unknown>, keys: string[]) {
    for (const key of keys) {
      if (record[key] !== undefined) return record[key]
    }

    return undefined
  }

  function getActivityFieldNumber(record: Record<string, unknown>, keys: string[]) {
    return getActivityNumber(getActivityField(record, keys))
  }

  function getActivityConfigRows(activityId: number, detailConfigs: ActivityDetailConfigMap = activityDetailConfig.value) {
    return (detailConfigs[activityId] ?? [])
      .map(getActivityRecord)
      .filter((item): item is Record<string, unknown> => Boolean(item))
  }

  function getActivityConfigRowId(record: Record<string, unknown>) {
    return getActivityFieldNumber(record, ['id', 'product_id', 'productId'])
  }

  function findActivityConfigRow(rows: Record<string, unknown>[], preferredId?: number | null) {
    if (typeof preferredId === 'number' && preferredId > 0) {
      const matchedRow = rows.find(row => getActivityConfigRowId(row) === preferredId)
      if (matchedRow) return matchedRow
    }

    return rows[0]
  }

  function getActivityConfigRewards(record: Record<string, unknown>): ActivityReward[] {
    const rewards = getActivityField(record, ['reward', 'rewards'])
    return normalizeActivityConfigRewards(rewards)
  }

  function normalizeActivityConfigRewards(rewards: unknown): ActivityReward[] {
    return Array.isArray(rewards)
      ? rewards
          .map(getActivityRecord)
          .filter((item): item is { num?: number | string; type?: number | string } => Boolean(item))
          .map(reward => ({
            ...reward,
            num: normalizeApiCurrencyAmount(getActivityNumber(reward.num) ?? 0),
          }))
      : []
  }

  function getActivityConfigRewardsByKeys(record: Record<string, unknown>, keys: string[]) {
    for (const key of keys) {
      const rewards = normalizeActivityConfigRewards(record[key])
      if (rewards.length) return rewards
    }

    return []
  }

  function getActivityConfigPrice(record: Record<string, unknown>) {
    const price = getActivityField(record, ['price', 'prices'])
    if (Array.isArray(price)) return price[0]
    return price
  }

  function normalizeActivityConfigProduct(record: Record<string, unknown>, fallbackActivityId: number) {
    const rawPrice = getActivityNumber(getActivityConfigPrice(record)) ?? 0

    return {
      activityId: getActivityFieldNumber(record, ['activity_id', 'activity_Id', 'activityId']) ?? fallbackActivityId,
      id: getActivityFieldNumber(record, ['id', 'product_id', 'productId']) ?? 0,
      price: normalizeApiCurrencyAmount(rawPrice),
      rawPrice,
      rewards: getActivityConfigRewards(record),
    } satisfies ActivityConfigProduct
  }

  function sortActivityProductsByRechargeAmount<T extends { rawPrice?: number }>(products: T[]) {
    return [...products].sort((left, right) => (right.rawPrice ?? 0) - (left.rawPrice ?? 0))
  }

  function formatActivityAmount(value: unknown) {
    const parsed = getActivityNumber(value)
    if (parsed === null) return '0'
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(parsed)
  }

  function formatActivityPercent(value: number) {
    if (!Number.isFinite(value)) return '0'
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.floor(value))
  }

  function formatActivityProductPrice(price: unknown) {
    const parsed = getActivityNumber(price)
    if (parsed === null) return 'Only $0'
    return `Only $${formatActivityAmount(parsed)}`
  }

  function formatActivityMoneyLabel(value: unknown) {
    const parsed = getActivityNumber(value)
    if (parsed === null) return '$0'
    return `$${formatActivityAmount(parsed)}`
  }

  function formatOptionalActivityReward(prefix: string, amount: unknown) {
    const parsed = getActivityNumber(amount)
    if (parsed === null || parsed <= 0) return undefined
    return `${prefix}${formatActivityAmount(parsed)}`
  }

  function formatActivityDiscountLabel(scAmount: unknown, price: unknown) {
    const scValue = getActivityNumber(scAmount)
    const priceValue = getActivityNumber(price)

    if (scValue === null || priceValue === null || scValue <= 0 || priceValue <= 0) return '0 %\nOFF'
    return `${formatActivityPercent(((scValue - priceValue) / priceValue) * 100)} %\nOFF`
  }

  function formatActivityCountdown(totalSeconds: unknown) {
    const safeSeconds = Math.max(0, Math.trunc(getActivityNumber(totalSeconds) ?? 0))
    const hours = Math.floor(safeSeconds / 3600)
    const minutes = Math.floor((safeSeconds % 3600) / 60)
    const seconds = safeSeconds % 60

    if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`
    if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`
    return `${seconds}s`
  }

  function formatDailyFortuneCountdown(totalSeconds: unknown) {
    const safeSeconds = Math.max(0, Math.trunc(getActivityNumber(totalSeconds) ?? 0))
    const days = Math.floor(safeSeconds / 86400)
    const hours = Math.floor((safeSeconds % 86400) / 3600)
    const minutes = Math.floor((safeSeconds % 3600) / 60)
    const seconds = safeSeconds % 60
    const pad = (value: number) => String(value).padStart(2, '0')

    if (days > 0) return `${days}D:${pad(hours)}H:${pad(minutes)}M:${pad(seconds)}S`
    if (hours > 0) return `${hours}H:${pad(minutes)}M:${pad(seconds)}S`
    if (minutes > 0) return `${minutes}M:${pad(seconds)}S`
    return `${seconds}S`
  }

  function getActivityRewardAmount(rewards: { num?: unknown; type?: unknown }[], type: number) {
    return rewards.find(reward => getActivityNumber(reward.type) === type)?.num
  }

  function getRewardTypeIcon(type: unknown) {
    const rewardType = getActivityNumber(type)
    if (rewardType === REWARD_TYPE.GC) return '/icons/icon-gc.webp'
    if (rewardType === REWARD_TYPE.SC) return '/icons/icon-sc.webp'
    return ''
  }

  function formatCompactRewardAmount(value: unknown) {
    const parsed = getActivityNumber(value)
    if (parsed === null) return '0'
    if (Math.abs(parsed) >= 1000) return `${formatActivityAmount(parsed / 1000)}K`
    return formatActivityAmount(parsed)
  }

  function formatDailyFortuneRewardLine(reward: ActivityReward) {
    return {
      icon: getRewardTypeIcon(reward.type),
      label: `+${formatCompactRewardAmount(reward.num)}`,
      type: reward.type,
    }
  }

  function getDailyFortuneFallbackRewards(tier: 'basic' | 'premium' | 'ultimate', day: number, totalDays: number): ActivityReward[] {
    const isMilestone = day === 1 || day === totalDays || day % 5 === 0
    if (tier === 'premium') {
      return isMilestone
        ? [
            { type: REWARD_TYPE.SC, num: 1 },
          ]
        : [
            { type: REWARD_TYPE.SC, num: 0.2 },
          ]
    }

    return isMilestone
      ? [
          { type: REWARD_TYPE.GC, num: 16000 },
          { type: REWARD_TYPE.SC, num: 0.8 },
        ]
      : [
          { type: REWARD_TYPE.GC, num: 4000 },
          { type: REWARD_TYPE.SC, num: 0.2 },
        ]
  }

  function getDailyFortuneConfigRewardRows(activityId: number, days: number, rewardConfigs: ActivityDetailConfigMap = dailyFortuneRewardConfig.value) {
    const rows = getActivityConfigRows(activityId, rewardConfigs)
    const rowsByDay = new Map<number, Record<string, unknown>>()
    let sharedRow: Record<string, unknown> | null = null

    rows.forEach((row) => {
      const rowActivityId = getActivityFieldNumber(row, ['activity_id', 'activity_Id', 'activityId'])
      if (rowActivityId && rowActivityId !== activityId) return

      const day = getActivityFieldNumber(row, ['day', 'login_day', 'loginDay', 'id'])
      if (day && day > 0) {
        rowsByDay.set(day, row)
        return
      }
      if (!sharedRow) sharedRow = row
    })

    return Array.from({ length: Math.max(days, 1) }, (_, index) => {
      const day = index + 1
      const row = rowsByDay.get(day) ?? sharedRow
      const basicRewards = row ? getActivityConfigRewardsByKeys(row, ['basic_rewards', 'basic_reward', 'free_rewards', 'free_reward', 'basicRewards', 'freeRewards']) : []
      const premiumRewards = row ? getActivityConfigRewardsByKeys(row, ['premium_rewards', 'premium_reward', 'premiumRewards']) : []
      const ultimateRewards = row ? getActivityConfigRewardsByKeys(row, ['ultimate_rewards', 'ultimate_reward', 'deluxe_rewards', 'deluxe_reward', 'ultimateRewards', 'deluxeRewards']) : []

      return {
        day,
        basicRewards: (basicRewards.length ? basicRewards : getDailyFortuneFallbackRewards('basic', day, days)).filter(reward => isVisibleRewardType(reward.type)).map(formatDailyFortuneRewardLine),
        premiumRewards: (premiumRewards.length ? premiumRewards : getDailyFortuneFallbackRewards('premium', day, days)).filter(reward => isVisibleRewardType(reward.type)).map(formatDailyFortuneRewardLine),
        ultimateRewards: (ultimateRewards.length ? ultimateRewards : getDailyFortuneFallbackRewards('ultimate', day, days)).filter(reward => isVisibleRewardType(reward.type)).map(formatDailyFortuneRewardLine),
      }
    })
  }

  function hasDailyFortuneClaimableRewards(activity: Pick<DailyFortuneActivity, 'claimedBasicDay' | 'claimedPremiumDay' | 'claimedUltimateDay' | 'loginDays' | 'premiumOpened' | 'ultimateOpened'>) {
    const loginDays = Math.max(0, Math.trunc(activity.loginDays || 0))
    if (activity.claimedBasicDay < loginDays) return true
    if (activity.premiumOpened && activity.claimedPremiumDay < loginDays) return true
    return activity.ultimateOpened && activity.claimedUltimateDay < loginDays
  }

  function mergeCycleSignInWithDetailConfig(
    cycleSignIn: CycleSignInActivity,
    detailConfigs: ActivityDetailConfigMap = activityDetailConfig.value,
  ): CycleSignInActivity {
    const configDays = getActivityConfigRows(CYCLE_SIGN_IN_ACTIVITY_ID, detailConfigs)
      .map((record): CycleSignInDay | null => {
        const day = getActivityFieldNumber(record, ['day'])
        const activityId = getActivityFieldNumber(record, ['activity_id', 'activity_Id', 'activityId']) ?? CYCLE_SIGN_IN_ACTIVITY_ID
        if (!day || activityId !== CYCLE_SIGN_IN_ACTIVITY_ID) return null

        const extraRewards = getActivityField(record, ['extra_reward', 'extra_rewards', 'extraReward', 'extraRewards'])

        return {
          day,
          extraRewards: Array.isArray(extraRewards)
            ? extraRewards
                .map(getActivityRecord)
                .filter((item): item is Record<string, unknown> => Boolean(item))
                .map(reward => ({
                  type: reward.type as ActivityReward['type'],
                  num: normalizeApiCurrencyAmount(getActivityNumber(reward.num) ?? 0),
                }))
            : [],
          rewards: getActivityConfigRewards(record),
        }
      })
      .filter((item): item is CycleSignInDay => Boolean(item))

    if (!configDays.length) return cycleSignIn

    return {
      ...cycleSignIn,
      days: configDays.sort((a, b) => a.day - b.day),
    }
  }

  function getConfiguredCycleSignIn(info: ActivityInfo | null | undefined = activityInfo.value) {
    return getActivityOrderedCycleSignIn(info)
      .find(item => item.activityId === CYCLE_SIGN_IN_ACTIVITY_ID)
      ?? null
  }

  function getActivityConfigProducts(activityId: number, detailConfigs: ActivityDetailConfigMap = activityDetailConfig.value) {
    return getActivityConfigRows(activityId, detailConfigs)
      .map(record => normalizeActivityConfigProduct(record, activityId))
      .filter(product => product.activityId === activityId)
  }

  function getRuntimeChooseOneActivity(activityId: number, info: ActivityInfo | null | undefined = activityInfo.value) {
    return getActivityOrderedChooseOneFromThree(info)
      .find(item => item.activityId === activityId)
      ?? null
  }

  function isPromotionRuntimeOpen(
    modal: PromotionBuyModal | null,
    options: {
      activityId?: number
      activityInfoState?: ActivityInfo | null
      displayConfigs?: ActivityDisplayConfigItem[]
    } = {},
  ) {
    if (!modal) return false

    const info = options.activityInfoState ?? activityInfo.value
    const activityId = options.activityId || modal.id
    if (!activityId) return true
    const displayConfigs = options.displayConfigs ?? activityDisplayConfig.value
    const displayConfig = displayConfigs.find(config => config.id === activityId)
    if (!isActivityDisplayConfigInWindow(displayConfig)) return false

    if (modal.kind === 'new-player-gift') {
      return isChooseOneFromThreeActivityOpen(info, activityId)
    }

    if (modal.kind === 'savings-safari') {
      return isPiggyActivityOpen(info, activityId)
    }

    if (modal.kind === 'treasure-vault') {
      return isRechargeRebateActivityOpen(info, activityId)
    }

    if (modal.kind === 'fortune-day-by-day') {
      return isDailyFortuneActivityOpen(info, activityId)
    }

    if (modal.kind === 'bonus-ladder') {
      return isBonusLadderActivityOpen(info, activityId)
    }

    if (modal.kind === 'carnival-of-rewards') {
      return isCarnivalActivityOpen(info, activityId)
    }

    return false
  }

  function isCycleSignInRuntimeOpen(
    options: {
      activityId?: number | null
      activityInfoState?: ActivityInfo | null
      displayConfigs?: ActivityDisplayConfigItem[]
    } = {},
  ) {
    const info = options.activityInfoState ?? activityInfo.value
    const activityId = options.activityId || CYCLE_SIGN_IN_ACTIVITY_ID
    const displayConfigs = options.displayConfigs ?? activityDisplayConfig.value
    const displayConfig = displayConfigs.find(config => config.id === activityId)
    if (!isActivityDisplayConfigInWindow(displayConfig)) return false
    return isCycleSignInActivityOpen(info, activityId)
  }

  function buildSavingsSafariModal(
    modal: PromotionBuyModal,
    options: {
      activityConfig?: ActivityDisplayConfigItem
      activityInfoState?: ActivityInfo | null
      dailyFortuneRewardConfigs?: ActivityDetailConfigMap
      detailConfigs?: ActivityDetailConfigMap
    } = {},
  ) {
    if (modal.kind !== 'savings-safari' || !modal.id) {
      return {
        ...modal,
        ...(options.activityConfig?.id ? { id: options.activityConfig.id } : {}),
      } as PromotionBuyModal
    }

    const activityId = options.activityConfig?.id || modal.id
    const info = options.activityInfoState ?? activityInfo.value
    const piggyRuntime = info?.piggy.find(item => item.activityId === activityId)
    const piggyConfig = findActivityConfigRow(getActivityConfigRows(activityId, options.detailConfigs), piggyRuntime?.id)
    const priceRaw = piggyConfig ? getActivityFieldNumber(piggyConfig, ['price']) ?? 0 : 0
    const rewardRaw = piggyConfig ? getActivityFieldNumber(piggyConfig, ['reward']) ?? 0 : 0
    const currentExpRaw = piggyRuntime?.currentExp ?? 0
    const price = normalizeApiCurrencyAmount(priceRaw)
    const reward = normalizeApiCurrencyAmount(rewardRaw)
    const currentExp = normalizeApiCurrencyAmount(currentExpRaw)
    const nextSeconds = piggyRuntime?.nextSeconds ?? 0
    const canBuy = piggyRuntime?.open === true && piggyRuntime.canBuy

    return {
      ...modal,
      id: activityId,
      canBuy,
      countdownLabel: nextSeconds > 0 ? `Next available in ${formatActivityCountdown(nextSeconds)}` : '',
      depositLabel: `Deposit $${formatActivityAmount(price)},`,
      description: canBuy
        ? 'Your Piggy Bank Is Overflowing! Unlock Your Special Top-Up Deal Now!'
        : 'Spend SC To Fill The Bar And Unlock A Top-Up Deal!',
      nextSeconds,
      progressPercent: rewardRaw > 0 ? Math.min(100, Math.max(0, (currentExpRaw / rewardRaw) * 100)) : 0,
      progressText: `${formatActivityAmount(currentExp)}/${formatActivityAmount(reward)}`,
      rewardLabel: `Earn ${formatActivityAmount(reward)}SC`,
      sourceOrderId: piggyRuntime?.id || undefined,
    } satisfies PromotionBuyModal
  }

  function buildTreasureVaultModal(
    modal: PromotionBuyModal,
    options: {
      activityConfig?: ActivityDisplayConfigItem
      activityInfoState?: ActivityInfo | null
    } = {},
  ) {
    if (modal.kind !== 'treasure-vault' || !modal.id) {
      return {
        ...modal,
        ...(options.activityConfig?.id ? { id: options.activityConfig.id } : {}),
      } as PromotionBuyModal
    }

    const activityId = options.activityConfig?.id || modal.id
    const info = options.activityInfoState ?? activityInfo.value
    const runtime = info?.rechargeRebate.find(item => item.activityId === activityId)
    const current = runtime ?? ({
      activated: modal.activated,
      activityId,
      boxOpened: modal.boxOpened,
      claimableRebate: modal.claimableRebate,
      id: modal.sourceOrderId ?? 0,
      initialReward: getActivityNumber(modal.initialRewardLabel) ?? 10,
      open: true,
      pool: getActivityNumber(modal.poolLabel) ?? 0,
      price: getActivityNumber(modal.priceLabel) ?? 0,
      rawPrice: modal.priceRaw ?? 0,
      ratePercent: getActivityNumber(modal.rateLabel) ?? 0,
      rebatePool: getActivityNumber(modal.reserveLabel) ?? 0,
      remainingRebate: getActivityNumber(modal.remainingRebateLabel) ?? 0,
    } as Partial<RechargeRebateActivity> as RechargeRebateActivity)
    const displayPool = current.activated ? current.remainingRebate : current.pool
    const hasOpenedBox = current.boxOpened === true
    const isActivated = current.activated === true
    const canClaim = isActivated && current.claimableRebate > 0
    const ctaAction = !hasOpenedBox
      ? 'open-box'
      : !isActivated
        ? 'recharge'
        : 'claim'
    const priceLabel = formatActivityMoneyLabel(current.price)
    const rateLabel = `${formatActivityAmount(current.ratePercent)}%`
    const initialRewardLabel = formatActivityAmount(current.initialReward)
    const reserve = current.rebatePool > 0
      ? current.rebatePool
      : Math.max(0, current.pool - current.initialReward)
    const reserveLabel = formatActivityAmount(reserve)
    const claimableRebateLabel = `${formatActivityAmount(current.claimableRebate)} SC`
    const description = !hasOpenedBox
      ? 'Open The Vault To Reveal Your SC Grand Bonus Event.'
      : !isActivated
        ? `Get ${initialRewardLabel} SC now, plus ${rateLabel} back from your ${reserveLabel} SC reserve on every purchase.`
        : canClaim
          ? `You have ${claimableRebateLabel} ready to collect from your ${rateLabel} recharge rebate.`
          : `Your ${formatActivityAmount(current.remainingRebate)} SC rebate pool is active. Future deposits return ${rateLabel} as claimable SC.`

    return {
      ...modal,
      activated: isActivated,
      activityId,
      boxOpened: hasOpenedBox,
      canClaim,
      claimableRebate: current.claimableRebate,
      claimableRebateLabel,
      ctaAction,
      ctaDisabled: isActivated && !canClaim,
      ctaLabel: ctaAction === 'open-box'
        ? 'OPEN BOX'
        : ctaAction === 'recharge'
          ? `RECHARGE ${priceLabel}`
          : `GET ${claimableRebateLabel}`,
      description: hasOpenedBox && !isActivated
        ? `Recharge ${priceLabel} to activate. ${description}`
        : description,
      id: activityId,
      initialRewardLabel,
      poolLabel: hasOpenedBox ? formatActivityAmount(displayPool) : '???',
      priceLabel: `Only ${priceLabel}`,
      priceRaw: current.rawPrice,
      rateLabel,
      reserveLabel,
      remainingRebateLabel: formatActivityAmount(current.remainingRebate),
      sourceOrderId: current.id || modal.sourceOrderId,
    } satisfies PromotionBuyModal
  }

  function buildDailyFortuneModal(
    modal: PromotionBuyModal,
    options: {
      activityConfig?: ActivityDisplayConfigItem
      activityInfoState?: ActivityInfo | null
      dailyFortuneRewardConfigs?: ActivityDetailConfigMap
      detailConfigs?: ActivityDetailConfigMap
    } = {},
  ) {
    if (modal.kind !== 'fortune-day-by-day' || !modal.id) {
      return {
        ...modal,
        ...(options.activityConfig?.id ? { id: options.activityConfig.id } : {}),
      } as PromotionBuyModal
    }

    const activityId = options.activityConfig?.id || modal.id
    const info = options.activityInfoState ?? activityInfo.value
    const runtime = info?.dailyFortune.find(item => item.activityId === activityId)
    const config = findActivityConfigRow(getActivityConfigRows(activityId, options.detailConfigs), runtime?.id ?? modal.sourceOrderId)
    const days = Math.max(1, Math.trunc(runtime?.days || getActivityFieldNumber(config ?? {}, ['days']) || modal.days || 15))
    const premiumRawPrice = runtime?.rawPremiumPrice || getActivityFieldNumber(config ?? {}, ['premium_price', 'premiumPrice']) || modal.premiumRawPrice || 0
    const ultimateRawPrice = runtime?.rawUltimatePrice || getActivityFieldNumber(config ?? {}, ['ultimate_price', 'ultimatePrice']) || modal.ultimateRawPrice || 0
    const premiumPrice = runtime?.premiumPrice || normalizeApiCurrencyAmount(premiumRawPrice)
    const ultimatePrice = runtime?.ultimatePrice || normalizeApiCurrencyAmount(ultimateRawPrice)
    const loginDays = Math.min(days, Math.max(0, Math.trunc(runtime?.loginDays ?? modal.loginDays ?? 0)))
    const total = runtime?.total || getActivityFieldNumber(config ?? {}, ['total']) || getActivityNumber(modal.totalLabel) || 20
    const current = {
      claimedBasicDay: Math.min(days, Math.max(0, Math.trunc(runtime?.claimedBasicDay ?? modal.claimedBasicDay ?? 0))),
      claimedPremiumDay: Math.min(days, Math.max(0, Math.trunc(runtime?.claimedPremiumDay ?? modal.claimedPremiumDay ?? 0))),
      claimedUltimateDay: Math.min(days, Math.max(0, Math.trunc(runtime?.claimedUltimateDay ?? modal.claimedUltimateDay ?? 0))),
      loginDays,
      premiumOpened: runtime?.premiumOpened ?? modal.premiumOpened,
      ultimateOpened: runtime?.ultimateOpened ?? modal.ultimateOpened,
    }
    const canClaim = hasDailyFortuneClaimableRewards(current)
    const nextSeconds = runtime?.nextLoginSeconds ?? modal.nextLoginSeconds ?? 0
    const runtimeEndAt = getActivityNumber(runtime?.endAt)
    const modalEndAt = getActivityNumber(modal.endAt)
    const endAt = runtimeEndAt && runtimeEndAt > 0
      ? runtimeEndAt
      : modalEndAt ?? 0

    return {
      ...modal,
      activityId,
      canClaim,
      claimableLabel: canClaim ? 'Rewards ready to claim' : 'No rewards ready',
      claimedBasicDay: current.claimedBasicDay,
      claimedPremiumDay: current.claimedPremiumDay,
      claimedUltimateDay: current.claimedUltimateDay,
      countdownLabel: nextSeconds > 0 ? formatDailyFortuneCountdown(nextSeconds) : '',
      days,
      endAt,
      id: activityId,
      loginDays,
      nextLoginSeconds: nextSeconds,
      premiumOpened: current.premiumOpened,
      premiumPriceLabel: formatActivityMoneyLabel(premiumPrice),
      premiumRawPrice,
      rewardDays: getDailyFortuneConfigRewardRows(activityId, days, options.dailyFortuneRewardConfigs),
      sourceOrderId: runtime?.id || modal.sourceOrderId,
      totalLabel: formatActivityAmount(total),
      ultimateOpened: current.ultimateOpened,
      ultimatePriceLabel: formatActivityMoneyLabel(ultimatePrice),
      ultimateRawPrice,
    } satisfies PromotionBuyModal
  }

  function buildBonusLadderModal(
    modal: PromotionBuyModal,
    options: {
      activityConfig?: ActivityDisplayConfigItem
      activityInfoState?: ActivityInfo | null
    } = {},
  ) {
    if (modal.kind !== 'bonus-ladder' || !modal.id) {
      return {
        ...modal,
        ...(options.activityConfig?.id ? { id: options.activityConfig.id } : {}),
      } as PromotionBuyModal
    }

    const activityId = options.activityConfig?.id || modal.id
    const info = options.activityInfoState ?? activityInfo.value
    const runtime = info?.bonusLadder.find(item => item.activityId === activityId)
    const current = runtime ?? ({
      activityId,
      endAt: modal.endAt,
      nodes: modal.nodes,
      open: true,
      periodId: modal.periodId,
      remainingSeconds: modal.remainingSeconds,
      startAt: modal.startAt,
    } satisfies BonusLadderActivity)

    return {
      ...modal,
      activityId,
      endAt: current.endAt,
      id: activityId,
      nodes: current.nodes.slice().sort((left, right) => left.id - right.id),
      periodId: current.periodId,
      remainingSeconds: current.remainingSeconds,
      startAt: current.startAt,
    } satisfies PromotionBuyModal
  }

  function buildCarnivalRewardsModal(
    modal: PromotionBuyModal,
    options: {
      activityConfig?: ActivityDisplayConfigItem
      activityInfoState?: ActivityInfo | null
    } = {},
  ) {
    if (modal.kind !== 'carnival-of-rewards' || !modal.id) {
      return {
        ...modal,
        ...(options.activityConfig?.id ? { id: options.activityConfig.id } : {}),
      } as PromotionBuyModal
    }

    const activityId = options.activityConfig?.id || modal.id
    const runtime = (options.activityInfoState ?? activityInfo.value)?.carnival
      .find(item => item.activityId === activityId)
    const current = runtime ?? ({
      ...modal.activity,
      activityId,
    } satisfies CarnivalActivity)

    return {
      ...modal,
      activity: {
        ...current,
        nodes: current.nodes.slice().sort((left, right) => left.processId - right.processId),
      },
      activityId,
      id: activityId,
    } satisfies PromotionBuyModal
  }

  function buildNewPlayerGiftModalFromProducts(
    modal: PromotionBuyModal,
    activityId: number,
    products: Array<ActivityConfigProduct | ChooseOneFromThreeProduct>,
    runtime: ChooseOneFromThreeActivity | null,
  ) {
    if (modal.kind !== 'new-player-gift') {
      return {
        ...modal,
        id: activityId,
      } as PromotionBuyModal
    }

    return {
      ...modal,
      endAt: runtime?.endAt ?? modal.endAt,
      id: activityId,
      remainingSeconds: runtime?.remainingSeconds ?? modal.remainingSeconds,
      offers: products.length ? sortActivityProductsByRechargeAmount(products).map((product) => {
        const gcAmount = getActivityRewardAmount(product.rewards, REWARD_TYPE.GC)
        const scAmount = getActivityRewardAmount(product.rewards, REWARD_TYPE.SC)

        return {
          id: `activity-product-${product.id}`,
          badge: `VIP+${formatActivityAmount(product.rawPrice)}`,
          discountLabel: formatActivityDiscountLabel(scAmount, product.price),
          gcAmount: formatOptionalActivityReward('GC ', gcAmount),
          priceLabel: formatActivityProductPrice(product.price),
          scAmount: formatOptionalActivityReward('FREE SC ', scAmount),
          sourceOrderId: product.id,
        }
      }) : modal.offers,
    } satisfies PromotionBuyModal
  }

  function buildPromotionBuyModal(
    modal: PromotionBuyModal | null,
    options: {
      activityInfoState?: ActivityInfo | null
      dailyFortuneRewardConfigs?: ActivityDetailConfigMap
      detailConfigs?: ActivityDetailConfigMap
      displayConfigs?: ActivityDisplayConfigItem[]
    } = {},
  ) {
    if (!modal) return null

    const displayConfigs = options.displayConfigs ?? activityDisplayConfig.value
    const detailConfigs = options.detailConfigs ?? activityDetailConfig.value
    const info = options.activityInfoState ?? activityInfo.value
    const activityConfig = modal.id
      ? displayConfigs.find(config => config.id === modal.id)
      : undefined

    if (modal.kind === 'savings-safari') {
      return buildSavingsSafariModal(modal, { activityConfig, activityInfoState: info, detailConfigs })
    }

    if (modal.kind === 'treasure-vault') {
      return buildTreasureVaultModal(modal, { activityConfig, activityInfoState: info })
    }

    if (modal.kind === 'fortune-day-by-day') {
      return buildDailyFortuneModal(modal, {
        activityConfig,
        activityInfoState: info,
        dailyFortuneRewardConfigs: options.dailyFortuneRewardConfigs,
        detailConfigs,
      })
    }

    if (modal.kind === 'bonus-ladder') {
      return buildBonusLadderModal(modal, { activityConfig, activityInfoState: info })
    }

    if (modal.kind === 'carnival-of-rewards') {
      return buildCarnivalRewardsModal(modal, { activityConfig, activityInfoState: info })
    }

    if (modal.kind !== 'new-player-gift' || !modal.id) {
      return {
        ...modal,
        ...(activityConfig?.id ? { id: activityConfig.id } : {}),
      } as PromotionBuyModal
    }

    const activityId = activityConfig?.id || modal.id
    const configProducts = getActivityConfigProducts(activityId, detailConfigs)
    const runtimeActivity = getRuntimeChooseOneActivity(activityId, info)
    const runtimeProducts = runtimeActivity?.products ?? []
    const products = configProducts.length ? configProducts : runtimeProducts
    return buildNewPlayerGiftModalFromProducts(modal, activityId, products, runtimeActivity)
  }

  async function syncDailyCheckinSnapshot() {
    if (pendingDailyCheckinSyncRequest) return await pendingDailyCheckinSyncRequest

    pendingDailyCheckinSyncRequest = (async () => {
      // Claimability comes from activity/info. Refresh display metadata in the
      // background so a slower config request never keeps check-in disabled.
      void refreshActivityDisplayConfig().catch(() => undefined)
      const nextActivityInfo = await refreshActivityInfo()
      const cycleSignIn = getConfiguredCycleSignIn(nextActivityInfo)
      const checkinSnapshot = createDailyCheckinSnapshotFromCycleSignIn(
        cycleSignIn ? mergeCycleSignInWithDetailConfig(cycleSignIn, activityDetailConfig.value) : null,
      )

      return {
        activityId: cycleSignIn?.activityId || null,
        checkinSnapshot,
        detailConfigs: activityDetailConfig.value,
        displayConfigs: activityDisplayConfig.value,
        info: nextActivityInfo,
      }
    })()

    try {
      return await pendingDailyCheckinSyncRequest
    } finally {
      pendingDailyCheckinSyncRequest = null
    }
  }

  return {
    buildPromotionBuyModal,
    formatActivityAmount,
    getConfiguredCycleSignIn,
    isCycleSignInRuntimeOpen,
    isPromotionRuntimeOpen,
    mergeCycleSignInWithDetailConfig,
    syncDailyCheckinSnapshot,
  }
}
