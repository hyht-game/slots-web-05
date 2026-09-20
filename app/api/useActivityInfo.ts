import { isVisibleRewardType } from '~/constants/reward-types'
import type { DailyCheckinRewardView, DailyCheckinSnapshot } from '~/composables/useDailyCheckin'
import { REWARD_TYPE } from '~/constants/reward-types'
import { normalizeApiCurrencyAmount } from '~/lib/utils'

export interface ActivityReward {
  num?: number | string
  type?: number | string
}

export interface BonusLadderNode {
  claimable: boolean
  claimed: boolean
  condition: number
  cost: number
  id: number
  locked: boolean
  paid: boolean
  rewards: ActivityReward[]
}

export interface BonusLadderActivity {
  activityId: number
  endAt: number
  nodes: BonusLadderNode[]
  open: boolean
  periodId: string
  remainingSeconds: number
  startAt: number
}

export interface CarnivalProgressNode {
  claimable: boolean
  claimed: boolean
  cost: number
  fixedRewards: ActivityReward[]
  locked: boolean
  paid: boolean
  process: number
  processId: number
  rawCost: number
  rawProcess: number
}

export interface CarnivalPremiumSpin {
  processId: number
  spinId: string
}

export interface CarnivalActivity {
  activityId: number
  completed: boolean
  endAt: number
  nodes: CarnivalProgressNode[]
  normalSpinEarned: number
  normalSpinRemaining: number
  normalSpinUsed: number
  open: boolean
  periodId: string
  premiumSpins: CarnivalPremiumSpin[]
  progress: number
  progressTarget: number
  rawProgress: number
  rawProgressTarget: number
  remainingSeconds: number
  startAt: number
}

export interface CarnivalSpinResult {
  deposit: number
  gold: number
  mystery: boolean
  segmentIndex: number
}

export interface ChooseOneFromThreeProduct {
  activityId: number
  id: number
  price: number
  rawPrice: number
  rewards: ActivityReward[]
}

export interface ChooseOneFromThreeActivity {
  activityId: number
  endAt: number
  open: boolean
  products: ChooseOneFromThreeProduct[]
  purchasedProductId: number | null
  remainingSeconds: number
}

export interface CycleSignInDay {
  day: number
  extraRewards: ActivityReward[]
  rewards: ActivityReward[]
}

export interface CycleSignInActivity {
  activityId: number
  currentDay: number
  days: CycleSignInDay[]
  nextAt: number
  nextSeconds: number
  open: boolean
}

export interface PiggyActivity {
  activityId: number
  canBuy: boolean
  currentExp: number
  id: number
  nextSeconds: number
  open: boolean
}

export interface RechargeRebateActivity {
  accumulatedPayin: number
  activated: boolean
  activityId: number
  boxOpened: boolean
  claimableRebate: number
  claimedRebate: number
  endAt: number
  id: number
  initialReward: number
  open: boolean
  pool: number
  price: number
  rawPrice: number
  rate: number
  ratePercent: number
  rebatePool: number
  remainingRebate: number
  remainingSeconds: number
}

export interface DailyFortuneActivity {
  activityId: number
  claimedBasicDay: number
  claimedPremiumDay: number
  claimedUltimateDay: number
  days: number
  endAt: number
  id: number
  loginDays: number
  nextLoginSeconds: number
  open: boolean
  premiumOpened: boolean
  premiumPrice: number
  rawPremiumPrice: number
  rawUltimatePrice: number
  remainingSeconds: number
  total: number
  ultimateOpened: boolean
  ultimatePrice: number
}

export interface ActivityInfo {
  bonusLadder: BonusLadderActivity[]
  carnival: CarnivalActivity[]
  chooseOneFromThree: ChooseOneFromThreeActivity[]
  cycleSignIn: CycleSignInActivity[]
  dailyFortune: DailyFortuneActivity[]
  piggy: PiggyActivity[]
  rechargeRebate: RechargeRebateActivity[]
}

export interface ActivityDisplayConfigItem {
  closePolicy: number
  durationDays: number
  endTime: number
  id: number
  name: string
  openType: number
  priority: number
  repeatGroup: string
  resetType: number
  startTime: number
  tableName: string
  type: number
  version: string
}

export interface ActivityDetailConfigMap {
  [activityId: number]: unknown[]
}

export interface ActivityConfigState {
  dailyFortuneRewards: ActivityDetailConfigMap
  details: ActivityDetailConfigMap
  display: ActivityDisplayConfigItem[]
}

interface ActivityInfoRewardResponse {
  num?: number | string
  type?: number | string
}

interface BonusLadderNodeResponse {
  claimable?: boolean
  claimed?: boolean
  condition?: number | string
  cost?: number | string
  id?: number | string
  locked?: boolean
  paid?: boolean
  rewards?: ActivityInfoRewardResponse[]
}

interface BonusLadderResponse {
  activity_id?: number | string
  activityId?: number | string
  end_at?: number | string
  endAt?: number | string
  nodes?: BonusLadderNodeResponse[]
  open?: boolean
  period_id?: string
  periodId?: string
  remaining_seconds?: number | string
  remainingSeconds?: number | string
  start_at?: number | string
  startAt?: number | string
}

interface CarnivalProgressNodeResponse {
  claimable?: boolean
  claimed?: boolean
  cost?: number | string
  fixed_rewards?: ActivityInfoRewardResponse[]
  fixedRewards?: ActivityInfoRewardResponse[]
  locked?: boolean
  paid?: boolean
  process?: number | string
  process_id?: number | string
  processId?: number | string
}

interface CarnivalPremiumSpinResponse {
  process_id?: number | string
  processId?: number | string
  spin_id?: string
  spinId?: string
}

interface CarnivalResponse {
  activity_id?: number | string
  activityId?: number | string
  completed?: boolean
  end_at?: number | string
  endAt?: number | string
  nodes?: CarnivalProgressNodeResponse[]
  normal_spin_earned?: number | string
  normalSpinEarned?: number | string
  normal_spin_remaining?: number | string
  normalSpinRemaining?: number | string
  normal_spin_used?: number | string
  normalSpinUsed?: number | string
  open?: boolean
  period_id?: string
  periodId?: string
  premium_spins?: CarnivalPremiumSpinResponse[]
  premiumSpins?: CarnivalPremiumSpinResponse[]
  progress?: number | string
  progress_target?: number | string
  progressTarget?: number | string
  remaining_seconds?: number | string
  remainingSeconds?: number | string
  start_at?: number | string
  startAt?: number | string
}

interface CarnivalSpinResultResponse {
  deposit?: number | string
  gold?: number | string
  mystery?: boolean
  segment_index?: number | string
  segmentIndex?: number | string
}

interface ActivityWalletResponse {
  deposit?: number | string
  gold?: number | string
}

interface ChooseOneFromThreeProductResponse {
  activity_id?: number | string
  activityId?: number | string
  id?: number | string
  price?: number | string
  rewards?: ActivityInfoRewardResponse[]
}

interface ChooseOneFromThreeResponse {
  activity_id?: number | string
  activityId?: number | string
  end_at?: number | string
  endAt?: number | string
  open?: boolean
  products?: ChooseOneFromThreeProductResponse[]
  purchased_product_id?: number | string
  purchasedProductId?: number | string
  remaining_seconds?: number | string
  remainingSeconds?: number | string
}

interface CycleSignInDayResponse {
  day?: number | string
  extra_rewards?: ActivityInfoRewardResponse[]
  extraRewards?: ActivityInfoRewardResponse[]
  rewards?: ActivityInfoRewardResponse[]
}

interface CycleSignInResponse {
  activity_id?: number | string
  activityId?: number | string
  current_day?: number | string
  currentDay?: number | string
  days?: CycleSignInDayResponse[]
  next_seconds?: number | string
  nextSeconds?: number | string
  open?: boolean
}

interface PiggyResponse {
  activity_id?: number | string
  activityId?: number | string
  can_buy?: boolean
  canBuy?: boolean
  current_exp?: number | string
  currentExp?: number | string
  id?: number | string
  next_seconds?: number | string
  nextSeconds?: number | string
  open?: boolean
}

interface RechargeRebateResponse {
  accumulated_payin?: number | string
  accumulatedPayin?: number | string
  activated?: boolean
  activity_id?: number | string
  activityId?: number | string
  box_opened?: boolean
  boxOpened?: boolean
  claimable_rebate?: number | string
  claimableRebate?: number | string
  claimed_rebate?: number | string
  claimedRebate?: number | string
  end_at?: number | string
  endAt?: number | string
  id?: number | string
  initial_reward?: number | string
  initialReward?: number | string
  open?: boolean
  pool?: number | string
  price?: number | string
  rate?: number | string
  rebate_pool?: number | string
  rebatePool?: number | string
  remaining_rebate?: number | string
  remainingRebate?: number | string
  remaining_seconds?: number | string
  remainingSeconds?: number | string
}

interface DailyFortuneResponse {
  activity_id?: number | string
  activityId?: number | string
  claimed_basic_day?: number | string
  claimedBasicDay?: number | string
  claimed_premium_day?: number | string
  claimedPremiumDay?: number | string
  claimed_ultimate_day?: number | string
  claimedUltimateDay?: number | string
  days?: number | string
  end_at?: number | string
  endAt?: number | string
  id?: number | string
  login_days?: number | string
  loginDays?: number | string
  next_login_seconds?: number | string
  nextLoginSeconds?: number | string
  open?: boolean
  premium_opened?: boolean
  premiumOpened?: boolean
  premium_price?: number | string
  premiumPrice?: number | string
  remaining_seconds?: number | string
  remainingSeconds?: number | string
  total?: number | string
  ultimate_opened?: boolean
  ultimateOpened?: boolean
  ultimate_price?: number | string
  ultimatePrice?: number | string
}

interface ActivityInfoPayload {
  bonus_ladder?: BonusLadderResponse[]
  bonusLadder?: BonusLadderResponse[]
  carnival?: CarnivalResponse[]
  choose_1_from_3?: ChooseOneFromThreeResponse[]
  choose1From3?: ChooseOneFromThreeResponse[]
  chooseOneFromThree?: ChooseOneFromThreeResponse[]
  choose_one_from_three?: ChooseOneFromThreeResponse[]
  cycle_sign_in?: CycleSignInResponse[]
  cycleSignIn?: CycleSignInResponse[]
  daily_fortune?: DailyFortuneResponse[]
  dailyFortune?: DailyFortuneResponse[]
  piggy?: PiggyResponse[]
  recharge_rebate?: RechargeRebateResponse[]
  rechargeRebate?: RechargeRebateResponse[]
}

interface ActivityInfoResponseData {
  info?: ActivityInfoPayload
}

interface CycleSignInClaimResponseData {
  extra_rewards?: ActivityInfoRewardResponse[]
  info?: CycleSignInResponse
  rewards?: ActivityInfoRewardResponse[]
  wallet?: ActivityWalletResponse
}

interface CycleSignInClaimResult {
  rewards: ActivityReward[]
  cycleSignIn?: CycleSignInActivity
}

interface RechargeRebateClaimResponseData {
  info?: RechargeRebateResponse
  rewards?: ActivityInfoRewardResponse[]
  wallet?: ActivityWalletResponse
}

interface RechargeRebateClaimResult {
  rechargeRebate?: RechargeRebateActivity
  rewards: ActivityReward[]
}

interface DailyFortuneClaimResponseData {
  basic_rewards?: ActivityInfoRewardResponse[]
  basicRewards?: ActivityInfoRewardResponse[]
  info?: DailyFortuneResponse
  premium_rewards?: ActivityInfoRewardResponse[]
  premiumRewards?: ActivityInfoRewardResponse[]
  rewards?: ActivityInfoRewardResponse[]
  ultimate_rewards?: ActivityInfoRewardResponse[]
  ultimateRewards?: ActivityInfoRewardResponse[]
  wallet?: ActivityWalletResponse
}

interface DailyFortuneClaimResult {
  dailyFortune?: DailyFortuneActivity
  rewards: ActivityReward[]
}

interface BonusLadderClaimResponseData {
  info?: BonusLadderResponse
  rewards?: ActivityInfoRewardResponse[]
  wallet?: ActivityWalletResponse
}

interface BonusLadderClaimResult {
  bonusLadder?: BonusLadderActivity
  rewards: ActivityReward[]
}

interface CarnivalMutationResponseData {
  info?: CarnivalResponse
  process_id?: number | string
  processId?: number | string
  result?: CarnivalSpinResultResponse
  rewards?: ActivityInfoRewardResponse[]
  spin_id?: string
  spinId?: string
  wallet?: ActivityWalletResponse
}

export interface CarnivalMutationResult {
  carnival?: CarnivalActivity
  processId?: number
  requestId: string
  rewards: ActivityReward[]
  spinId?: string
  spinResult?: CarnivalSpinResult
}

const DAILY_FORTUNE_REWARD_CONFIG_TABLE = 'tbdailyfortunereward'
const DISABLED_ACTIVITY_DETAIL_CONFIG_TABLES = new Set(['tbrechargerebate'])

let pendingActivityDisplayConfigRequest: Promise<ActivityConfigState> | null = null
let pendingActivityInfoRequest: Promise<ActivityInfo> | null = null
let pendingActivityInfoRequestMode = ''
let pendingActivityInfoRequestUserKey = ''
let activityInfoRequestId = 0
const recentActivityInfoResponses = new Map<string, { completedAt: number; info: ActivityInfo }>()

export function createCarnivalRequestId(action: 'claim' | 'normal' | 'premium') {
  const uniquePart = globalThis.crypto?.randomUUID?.()
    ?? `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
  return `carnival-${action}-${uniquePart}`
}

interface ActivityDisplayConfigResponse {
  close_policy?: number | string
  duration_days?: number | string
  end_time?: number | string
  id?: number | string
  name?: string
  open_type?: number | string
  priority?: number | string
  repeat_group?: string
  reset_type?: number | string
  start_time?: number | string
  table_name?: string
  type?: number | string
  version?: string
}

function getNumber(value: unknown, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function getTimestampValue(value: unknown, fallback = 0) {
  const numericValue = getNumber(value, Number.NaN)
  if (Number.isFinite(numericValue)) return numericValue

  if (typeof value === 'string' && value.trim()) {
    const parsedTime = Date.parse(value)
    if (Number.isFinite(parsedTime)) return Math.floor(parsedTime / 1000)
  }

  return fallback
}

function getNullableNumber(value: unknown) {
  if (value === null || value === undefined || value === '') return null
  const parsed = getNumber(value, Number.NaN)
  return Number.isFinite(parsed) ? parsed : null
}

function getString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function formatRewardAmount(value: unknown) {
  const amount = getNumber(value, Number.NaN)
  if (!Number.isFinite(amount)) return '0'

  if (Math.abs(amount) >= 1000) {
    return `${new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(amount / 1000)}K`
  }

  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount)
}

function getRewardTypeLabel(type: unknown) {
  const rewardType = getNumber(type, Number.NaN)
  if (rewardType === REWARD_TYPE.GC) return 'GC'
  if (rewardType === REWARD_TYPE.SC) return 'SC'
  return ''
}

function getRewardTypeIcon(type: unknown) {
  const rewardType = getNumber(type, Number.NaN)
  if (rewardType === REWARD_TYPE.GC) return '/icons/icon-gc.webp'
  if (rewardType === REWARD_TYPE.SC) return '/icons/icon-sc.webp'
  return ''
}

function getRewardTypes(rewards: ActivityReward[]) {
  return Array.from(new Set(
    rewards
      .map(reward => getNumber(reward.type, Number.NaN))
      .filter((type): type is number => Number.isFinite(type) && isVisibleRewardType(type)),
  ))
}

function getDailyCheckinRewardIcon(types: number[]) {
  const hasGc = types.includes(REWARD_TYPE.GC)
  const hasSc = types.includes(REWARD_TYPE.SC)

  if (hasGc && hasSc) return '/icons/icon-gc-sc.webp'
  if (hasGc) return '/icons/icon-gc.webp'
  if (hasSc) return '/icons/icon-sc.webp'
  return types[0] ? getRewardTypeIcon(types[0]) : ''
}

function getDailyCheckinRewardOrder(type: unknown) {
  const rewardType = getNumber(type, Number.NaN)
  if (rewardType === REWARD_TYPE.SC) return 0
  if (rewardType === REWARD_TYPE.GC) return 1
  return 2
}

function formatRewardLabel(rewards: ActivityReward[]) {
  return rewards
    .filter(reward => isVisibleRewardType(reward.type))
    .map((reward, index) => ({ index, reward }))
    .sort((a, b) => (
      getDailyCheckinRewardOrder(a.reward.type) - getDailyCheckinRewardOrder(b.reward.type)
      || a.index - b.index
    ))
    .map(({ reward }) => [formatRewardAmount(reward.num), getRewardTypeLabel(reward.type)].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' + ')
}

function createDailyCheckinRewardView(day: CycleSignInDay): DailyCheckinRewardView {
  const rewards = day.rewards
  const extraRewards = day.extraRewards
  const rewardLabel = formatRewardLabel(rewards)
  const extraRewardLabel = formatRewardLabel(extraRewards)
  const rewardTypes = getRewardTypes(rewards)
  const extraRewardTypes = getRewardTypes(extraRewards)
  const allRewardTypes = getRewardTypes([...rewards, ...extraRewards])

  return {
    baseTypes: rewardTypes,
    extraIcon: getDailyCheckinRewardIcon(extraRewardTypes),
    icon: getDailyCheckinRewardIcon(rewardTypes) || '/icons/icon-gc.webp',
    extraLabel: extraRewardLabel ? `+ ${extraRewardLabel}` : '',
    extraTypes: extraRewardTypes,
    label: rewardLabel || 'Bonus',
    types: allRewardTypes,
  }
}

function normalizeReward(reward: ActivityInfoRewardResponse): ActivityReward {
  const rewardType = getNumber(reward.type, Number.NaN)
  const rewardAmount = getNullableNumber(reward.num)
  const shouldNormalizeAmount = rewardType === REWARD_TYPE.GC
    || rewardType === REWARD_TYPE.SC

  return {
    num: shouldNormalizeAmount ? normalizeApiCurrencyAmount(rewardAmount) ?? undefined : reward.num,
    type: reward.type,
  }
}

function normalizeBonusLadderNode(node: BonusLadderNodeResponse): BonusLadderNode {
  return {
    claimable: node.claimable === true,
    claimed: node.claimed === true,
    condition: getNumber(node.condition),
    cost: getNumber(node.cost),
    id: getNumber(node.id),
    locked: node.locked === true,
    paid: node.paid === true,
    rewards: Array.isArray(node.rewards) ? node.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : [],
  }
}

function normalizeBonusLadder(activity: BonusLadderResponse, options: { openFallback?: boolean } = {}): BonusLadderActivity {
  return {
    activityId: getNumber(activity.activity_id ?? activity.activityId),
    endAt: getTimestampValue(activity.end_at ?? activity.endAt),
    nodes: Array.isArray(activity.nodes)
      ? activity.nodes.map(normalizeBonusLadderNode).filter(node => node.id > 0)
      : [],
    open: activity.open === true || (activity.open === undefined && options.openFallback === true),
    periodId: getString(activity.period_id ?? activity.periodId),
    remainingSeconds: getNumber(activity.remaining_seconds ?? activity.remainingSeconds),
    startAt: getTimestampValue(activity.start_at ?? activity.startAt),
  }
}

function normalizeCarnivalReward(reward: ActivityInfoRewardResponse): ActivityReward {
  const type = getNumber(reward.type, Number.NaN)
  const rawAmount = getNullableNumber(reward.num)
  const amount = type === REWARD_TYPE.GC || type === REWARD_TYPE.SC
    ? normalizeApiCurrencyAmount(rawAmount)
    : rawAmount

  return {
    num: amount ?? undefined,
    type: reward.type,
  }
}

function normalizeCarnivalNode(node: CarnivalProgressNodeResponse): CarnivalProgressNode {
  const rawCost = getNumber(node.cost)
  const rawProcess = getNumber(node.process)

  return {
    claimable: node.claimable === true,
    claimed: node.claimed === true,
    cost: normalizeApiCurrencyAmount(rawCost) ?? 0,
    fixedRewards: Array.isArray(node.fixed_rewards ?? node.fixedRewards)
      ? (node.fixed_rewards ?? node.fixedRewards ?? []).filter(reward => isVisibleRewardType(reward.type)).map(normalizeCarnivalReward)
      : [],
    locked: node.locked === true,
    paid: node.paid === true,
    process: normalizeApiCurrencyAmount(rawProcess) ?? 0,
    processId: getNumber(node.process_id ?? node.processId),
    rawCost,
    rawProcess,
  }
}

function normalizeCarnival(activity: CarnivalResponse, options: { openFallback?: boolean } = {}): CarnivalActivity {
  const rawProgress = getNumber(activity.progress)
  const rawProgressTarget = getNumber(activity.progress_target ?? activity.progressTarget)
  const premiumSpins = activity.premium_spins ?? activity.premiumSpins

  return {
    activityId: getNumber(activity.activity_id ?? activity.activityId),
    completed: activity.completed === true,
    endAt: getTimestampValue(activity.end_at ?? activity.endAt),
    nodes: Array.isArray(activity.nodes)
      ? activity.nodes.map(normalizeCarnivalNode).filter(node => node.processId > 0)
      : [],
    normalSpinEarned: getNumber(activity.normal_spin_earned ?? activity.normalSpinEarned),
    normalSpinRemaining: getNumber(activity.normal_spin_remaining ?? activity.normalSpinRemaining),
    normalSpinUsed: getNumber(activity.normal_spin_used ?? activity.normalSpinUsed),
    open: activity.open === true || (activity.open === undefined && options.openFallback === true),
    periodId: getString(activity.period_id ?? activity.periodId),
    premiumSpins: Array.isArray(premiumSpins)
      ? premiumSpins.map(spin => ({
          processId: getNumber(spin.process_id ?? spin.processId),
          spinId: getString(spin.spin_id ?? spin.spinId),
        })).filter(spin => Boolean(spin.spinId) && spin.processId > 0)
      : [],
    progress: normalizeApiCurrencyAmount(rawProgress) ?? 0,
    progressTarget: normalizeApiCurrencyAmount(rawProgressTarget) ?? 0,
    rawProgress,
    rawProgressTarget,
    remainingSeconds: getNumber(activity.remaining_seconds ?? activity.remainingSeconds),
    startAt: getTimestampValue(activity.start_at ?? activity.startAt),
  }
}

function normalizeCarnivalSpinResult(result: CarnivalSpinResultResponse): CarnivalSpinResult {
  return {
    deposit: normalizeApiCurrencyAmount(getNumber(result.deposit)) ?? 0,
    gold: normalizeApiCurrencyAmount(getNumber(result.gold)) ?? 0,
    mystery: result.mystery === true,
    segmentIndex: getNumber(result.segment_index ?? result.segmentIndex),
  }
}

function normalizeActivityDisplayConfig(item: ActivityDisplayConfigResponse): ActivityDisplayConfigItem {
  return {
    closePolicy: getNumber(item.close_policy),
    durationDays: getNumber(item.duration_days),
    endTime: getNumber(item.end_time),
    id: getNumber(item.id),
    name: getString(item.name),
    openType: getNumber(item.open_type),
    priority: getNumber(item.priority),
    repeatGroup: getString(item.repeat_group),
    resetType: getNumber(item.reset_type),
    startTime: getNumber(item.start_time),
    tableName: getString(item.table_name),
    type: getNumber(item.type),
    version: getString(item.version),
  }
}

function normalizeActivityDisplayConfigList(data: unknown) {
  return Array.isArray(data)
    ? data
        .filter((item): item is ActivityDisplayConfigResponse => Boolean(item && typeof item === 'object'))
        .map(normalizeActivityDisplayConfig)
        .filter(item => item.id > 0)
    : []
}

function normalizeActivityConfigToken(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function isDailyFortuneDisplayConfig(activityConfig: ActivityDisplayConfigItem) {
  const tableToken = normalizeActivityConfigToken(activityConfig.tableName)
  const nameToken = normalizeActivityConfigToken(activityConfig.name)
  return tableToken.includes('dailyfortune') || nameToken.includes('dailyfortune') || nameToken.includes('fortunedaybyday')
}

function normalizeChooseOneProduct(product: ChooseOneFromThreeProductResponse): ChooseOneFromThreeProduct {
  const rawPrice = getNumber(product.price)

  return {
    activityId: getNumber(product.activity_id ?? product.activityId),
    id: getNumber(product.id),
    price: normalizeApiCurrencyAmount(rawPrice),
    rawPrice,
    rewards: Array.isArray(product.rewards) ? product.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : [],
  }
}

function normalizeChooseOneActivity(activity: ChooseOneFromThreeResponse): ChooseOneFromThreeActivity {
  return {
    activityId: getNumber(activity.activity_id ?? activity.activityId),
    endAt: getTimestampValue(activity.end_at ?? activity.endAt),
    open: activity.open === true,
    products: Array.isArray(activity.products) ? activity.products.map(normalizeChooseOneProduct) : [],
    purchasedProductId: getNullableNumber(activity.purchased_product_id ?? activity.purchasedProductId),
    remainingSeconds: getNumber(activity.remaining_seconds ?? activity.remainingSeconds),
  }
}

function normalizeCycleSignInDay(day: CycleSignInDayResponse): CycleSignInDay {
  return {
    day: getNumber(day.day),
    extraRewards: Array.isArray(day.extra_rewards ?? day.extraRewards) ? (day.extra_rewards ?? day.extraRewards ?? []).filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : [],
    rewards: Array.isArray(day.rewards) ? day.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : [],
  }
}

function normalizeCycleSignIn(activity: CycleSignInResponse, options: { openFallback?: boolean } = {}): CycleSignInActivity {
  const nextSeconds = getNumber(activity.next_seconds ?? activity.nextSeconds)
  return {
    activityId: getNumber(activity.activity_id ?? activity.activityId),
    currentDay: getNumber(activity.current_day ?? activity.currentDay),
    days: Array.isArray(activity.days) ? activity.days.map(normalizeCycleSignInDay) : [],
    nextAt: nextSeconds > 0 ? Date.now() + nextSeconds * 1000 : Date.now(),
    nextSeconds,
    open: activity.open === true || (activity.open === undefined && options.openFallback === true),
  }
}

function normalizePiggy(activity: PiggyResponse, options: { openFallback?: boolean } = {}): PiggyActivity {
  return {
    activityId: getNumber(activity.activity_id ?? activity.activityId),
    canBuy: (activity.can_buy ?? activity.canBuy) === true,
    currentExp: getNumber(activity.current_exp ?? activity.currentExp),
    id: getNumber(activity.id),
    nextSeconds: getNumber(activity.next_seconds ?? activity.nextSeconds),
    open: activity.open === true || (activity.open === undefined && options.openFallback === true),
  }
}

function normalizeRechargeRebate(activity: RechargeRebateResponse, options: { openFallback?: boolean } = {}): RechargeRebateActivity {
  const rawPrice = getNumber(activity.price)
  const rate = getNumber(activity.rate)

  return {
    accumulatedPayin: normalizeApiCurrencyAmount(getNumber(activity.accumulated_payin ?? activity.accumulatedPayin)),
    activated: activity.activated === true,
    activityId: getNumber(activity.activity_id ?? activity.activityId),
    boxOpened: (activity.box_opened ?? activity.boxOpened) === true,
    claimableRebate: normalizeApiCurrencyAmount(getNumber(activity.claimable_rebate ?? activity.claimableRebate)),
    claimedRebate: normalizeApiCurrencyAmount(getNumber(activity.claimed_rebate ?? activity.claimedRebate)),
    endAt: getTimestampValue(activity.end_at ?? activity.endAt),
    id: getNumber(activity.id),
    initialReward: normalizeApiCurrencyAmount(getNumber(activity.initial_reward ?? activity.initialReward)),
    open: activity.open === true || (activity.open === undefined && options.openFallback === true),
    pool: normalizeApiCurrencyAmount(getNumber(activity.pool)),
    price: normalizeApiCurrencyAmount(rawPrice),
    rawPrice,
    rate,
    ratePercent: rate / 100,
    rebatePool: normalizeApiCurrencyAmount(getNumber(activity.rebate_pool ?? activity.rebatePool)),
    remainingRebate: normalizeApiCurrencyAmount(getNumber(activity.remaining_rebate ?? activity.remainingRebate)),
    remainingSeconds: getNumber(activity.remaining_seconds ?? activity.remainingSeconds),
  }
}

function normalizeDailyFortune(activity: DailyFortuneResponse, options: { openFallback?: boolean } = {}): DailyFortuneActivity {
  const rawPremiumPrice = getNumber(activity.premium_price ?? activity.premiumPrice)
  const rawUltimatePrice = getNumber(activity.ultimate_price ?? activity.ultimatePrice)
  const endAt = getTimestampValue(activity.end_at ?? activity.endAt)

  return {
    activityId: getNumber(activity.activity_id ?? activity.activityId),
    claimedBasicDay: getNumber(activity.claimed_basic_day ?? activity.claimedBasicDay),
    claimedPremiumDay: getNumber(activity.claimed_premium_day ?? activity.claimedPremiumDay),
    claimedUltimateDay: getNumber(activity.claimed_ultimate_day ?? activity.claimedUltimateDay),
    days: getNumber(activity.days),
    endAt,
    id: getNumber(activity.id),
    loginDays: getNumber(activity.login_days ?? activity.loginDays),
    nextLoginSeconds: getNumber(activity.next_login_seconds ?? activity.nextLoginSeconds),
    open: activity.open === true || (activity.open === undefined && options.openFallback === true),
    premiumOpened: (activity.premium_opened ?? activity.premiumOpened) === true,
    premiumPrice: normalizeApiCurrencyAmount(rawPremiumPrice),
    rawPremiumPrice,
    rawUltimatePrice,
    remainingSeconds: getNumber(activity.remaining_seconds ?? activity.remainingSeconds),
    total: getNumber(activity.total),
    ultimateOpened: (activity.ultimate_opened ?? activity.ultimateOpened) === true,
    ultimatePrice: normalizeApiCurrencyAmount(rawUltimatePrice),
  }
}

function getActivityInfoPayload(data?: ActivityInfoResponseData | ActivityInfoPayload | unknown): ActivityInfoPayload {
  const record = typeof data === 'object' && data && !Array.isArray(data)
    ? data as ApiEnvelope<ActivityInfoResponseData> & ActivityInfoResponseData & ActivityInfoPayload
    : {}

  return (record.info || record.data?.info || record.data || record) as ActivityInfoPayload
}

function getChooseOneFromThreePayload(info: ActivityInfoPayload) {
  return info.choose_1_from_3
    ?? info.choose1From3
    ?? info.chooseOneFromThree
    ?? info.choose_one_from_three
}

function getBonusLadderPayload(info: ActivityInfoPayload) {
  return info.bonus_ladder ?? info.bonusLadder
}

function getCarnivalPayload(info: ActivityInfoPayload) {
  return info.carnival
}

function getCycleSignInPayload(info: ActivityInfoPayload) {
  return info.cycle_sign_in ?? info.cycleSignIn
}

function getRechargeRebatePayload(info: ActivityInfoPayload) {
  return info.recharge_rebate ?? info.rechargeRebate
}

function getDailyFortunePayload(info: ActivityInfoPayload) {
  return info.daily_fortune ?? info.dailyFortune
}

function hasActivityInfoPayload(data: unknown) {
  const info = getActivityInfoPayload(data)
  return Array.isArray(getBonusLadderPayload(info))
    || Array.isArray(getCarnivalPayload(info))
    || Array.isArray(getChooseOneFromThreePayload(info))
    || Array.isArray(getCycleSignInPayload(info))
    || Array.isArray(getDailyFortunePayload(info))
    || Array.isArray(info.piggy)
    || Array.isArray(getRechargeRebatePayload(info))
}

function normalizeActivityInfo(data?: ActivityInfoResponseData | ActivityInfoPayload | unknown): ActivityInfo {
  const info = getActivityInfoPayload(data)
  const bonusLadder = getBonusLadderPayload(info)
  const carnival = getCarnivalPayload(info)
  const chooseOneFromThree = getChooseOneFromThreePayload(info)
  const cycleSignIn = getCycleSignInPayload(info)
  const dailyFortune = getDailyFortunePayload(info)
  const rechargeRebate = getRechargeRebatePayload(info)

  return {
    bonusLadder: Array.isArray(bonusLadder) ? bonusLadder.map((item, index) => normalizeBonusLadder(item, { openFallback: index === 0 })) : [],
    carnival: Array.isArray(carnival) ? carnival.map((item, index) => normalizeCarnival(item, { openFallback: index === 0 })) : [],
    chooseOneFromThree: Array.isArray(chooseOneFromThree) ? chooseOneFromThree.map(normalizeChooseOneActivity) : [],
    cycleSignIn: Array.isArray(cycleSignIn) ? cycleSignIn.map((item, index) => normalizeCycleSignIn(item, { openFallback: index === 0 })) : [],
    dailyFortune: Array.isArray(dailyFortune) ? dailyFortune.map((item, index) => normalizeDailyFortune(item, { openFallback: index === 0 })) : [],
    piggy: Array.isArray(info.piggy) ? info.piggy.map((item, index) => normalizePiggy(item, { openFallback: index === 0 })) : [],
    rechargeRebate: Array.isArray(rechargeRebate) ? rechargeRebate.map((item, index) => normalizeRechargeRebate(item, { openFallback: index === 0 })) : [],
  }
}

function mergeActivityInfoPayload(currentInfo: ActivityInfo | null, data?: ActivityInfoResponseData | ActivityInfoPayload | unknown): ActivityInfo {
  const info = getActivityInfoPayload(data)
  const bonusLadder = getBonusLadderPayload(info)
  const carnival = getCarnivalPayload(info)
  const chooseOneFromThree = getChooseOneFromThreePayload(info)
  const cycleSignIn = getCycleSignInPayload(info)
  const dailyFortune = getDailyFortunePayload(info)
  const rechargeRebate = getRechargeRebatePayload(info)

  return {
    bonusLadder: Array.isArray(bonusLadder)
      ? bonusLadder.map((item, index) => normalizeBonusLadder(item, { openFallback: index === 0 }))
      : currentInfo?.bonusLadder ?? [],
    carnival: Array.isArray(carnival)
      ? carnival.map((item, index) => normalizeCarnival(item, { openFallback: index === 0 }))
      : currentInfo?.carnival ?? [],
    chooseOneFromThree: Array.isArray(chooseOneFromThree)
      ? chooseOneFromThree.map(normalizeChooseOneActivity)
      : currentInfo?.chooseOneFromThree ?? [],
    cycleSignIn: Array.isArray(cycleSignIn)
      ? cycleSignIn.map((item, index) => normalizeCycleSignIn(item, { openFallback: index === 0 }))
      : currentInfo?.cycleSignIn ?? [],
    dailyFortune: Array.isArray(dailyFortune)
      ? dailyFortune.map((item, index) => normalizeDailyFortune(item, { openFallback: index === 0 }))
      : currentInfo?.dailyFortune ?? [],
    piggy: Array.isArray(info.piggy)
      ? info.piggy.map((item, index) => normalizePiggy(item, { openFallback: index === 0 }))
      : currentInfo?.piggy ?? [],
    rechargeRebate: Array.isArray(rechargeRebate)
      ? rechargeRebate.map((item, index) => normalizeRechargeRebate(item, { openFallback: index === 0 }))
      : currentInfo?.rechargeRebate ?? [],
  }
}

export function getPrimaryCycleSignIn(activityInfo: ActivityInfo | null | undefined) {
  return activityInfo?.cycleSignIn.find(item => item.open) ?? null
}

export function isChooseOneFromThreeActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  return activityInfo?.chooseOneFromThree.some(item => item.activityId === activityId && item.open) === true
}

export function isBonusLadderActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  return activityInfo?.bonusLadder.some(item => item.activityId === activityId && item.open) === true
}

export function isCarnivalActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  return activityInfo?.carnival.some(item => item.activityId === activityId && item.open && !item.completed) === true
}

export function isCycleSignInActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  return activityInfo?.cycleSignIn.some(item => item.activityId === activityId && item.open) === true
}

export function isPiggyActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  return activityInfo?.piggy.some(item => item.activityId === activityId && item.open) === true
}

export function isRechargeRebateActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  return activityInfo?.rechargeRebate.some(item => item.activityId === activityId && item.open) === true
}

export function isDailyFortuneActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  return activityInfo?.dailyFortune.some(item => item.activityId === activityId && item.open) === true
}

export function isRuntimeActivityOpen(activityInfo: ActivityInfo | null | undefined, activityId: number) {
  if (!activityInfo || !activityId) return false
  return isBonusLadderActivityOpen(activityInfo, activityId)
    || isCarnivalActivityOpen(activityInfo, activityId)
    || isChooseOneFromThreeActivityOpen(activityInfo, activityId)
    || isCycleSignInActivityOpen(activityInfo, activityId)
    || isDailyFortuneActivityOpen(activityInfo, activityId)
    || isPiggyActivityOpen(activityInfo, activityId)
    || isRechargeRebateActivityOpen(activityInfo, activityId)
}

export function getActivityOrderedChooseOneFromThree(activityInfo: ActivityInfo | null | undefined) {
  if (!activityInfo) return []

  return activityInfo.chooseOneFromThree.filter(item => item.open)
}

export function getActivityOrderedBonusLadder(activityInfo: ActivityInfo | null | undefined) {
  if (!activityInfo) return []

  return activityInfo.bonusLadder.filter(item => item.open)
}

export function getActivityOrderedCarnival(activityInfo: ActivityInfo | null | undefined) {
  if (!activityInfo) return []

  return activityInfo.carnival.filter(item => item.open && !item.completed)
}

export function getActivityOrderedCycleSignIn(activityInfo: ActivityInfo | null | undefined) {
  if (!activityInfo) return []

  return activityInfo.cycleSignIn.filter(item => item.open)
}

export function getActivityOrderedRechargeRebate(activityInfo: ActivityInfo | null | undefined) {
  if (!activityInfo) return []

  return activityInfo.rechargeRebate.filter(item => item.open)
}

export function getActivityOrderedDailyFortune(activityInfo: ActivityInfo | null | undefined) {
  if (!activityInfo) return []

  return activityInfo.dailyFortune.filter(item => item.open)
}

export function getActivityDisplayTimeMs(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0
  return value < 1_000_000_000_000 ? value * 1000 : value
}

export function isActivityDisplayConfigInWindow(config: ActivityDisplayConfigItem | null | undefined, now = Date.now()) {
  if (!config) return true

  // Activity config is shared across route transitions and can briefly be
  // rebuilt while the home page is mounting. Keep this guard defensive so a
  // stale/partial entry cannot break navigation back to the home route.
  const startTime = getActivityDisplayTimeMs(config?.startTime)
  const endTime = getActivityDisplayTimeMs(config?.endTime)

  if (startTime && now < startTime) return false
  if (endTime && now >= endTime) return false
  return true
}

export function getOpenChooseOneFromThree(activityInfo: ActivityInfo | null | undefined) {
  return getActivityOrderedChooseOneFromThree(activityInfo)[0] ?? null
}

export function createDailyCheckinSnapshotFromCycleSignIn(cycleSignIn: CycleSignInActivity | null): Partial<DailyCheckinSnapshot> | null {
  if (!cycleSignIn?.open) return null

  const totalDays = Math.max(cycleSignIn.days.length, 1)
  const signedThroughDay = Math.min(Math.max(Math.trunc(cycleSignIn.currentDay || 0), 0), totalDays)
  const claimableDay = cycleSignIn.nextSeconds > 0
    ? null
    : Math.min(signedThroughDay + 1, totalDays)
  // 已领取但下次领取还在倒计时时，展示焦点要前进到下一天。
  // 否则第 7 天领完后会继续停留在 1-7 的周视图，看不到第 8 天后的奖励数据。
  const nextDisplayDay = Math.min(Math.max(signedThroughDay + 1, 1), totalDays)
  const todayDay = claimableDay ?? nextDisplayDay
  const claimedThroughDay = signedThroughDay
  const claimedDays = Array.from({ length: Math.max(claimedThroughDay, 0) }, (_, index) => index + 1)
  const extraRewardDays = cycleSignIn.days
    .filter(day => day.day > 0 && day.extraRewards.length > 0)
    .map(day => day.day)
  const rewards = Object.fromEntries(
    cycleSignIn.days
      .filter(day => day.day > 0)
      .map(day => [day.day, createDailyCheckinRewardView(day)]),
  )

  return {
    claimableDay,
    claimedDays,
    extraRewardDays,
    nextCheckinTargetAt: cycleSignIn.nextSeconds > 0 ? cycleSignIn.nextAt : null,
    nextCheckinSeconds: cycleSignIn.nextSeconds,
    rewards,
    todayDay,
    totalDays,
  }
}

export function useActivityInfo() {
  const { game } = useApiRequest()
  const { markPlayerDataMayChange } = usePlayerDataRefreshGate()
  const { authUserKey, mergeAuthUserPatch } = useAuth()
  const { buildPackageVersionedConfigFile, packageConfig, refreshPackageConfig } = useGameConfig()
  const { setWalletBalances } = useHeaderWallet()
  const activityDisplayConfig = useState<ActivityDisplayConfigItem[]>('activity-display-config', () => [])
  const activityDetailConfig = useState<ActivityDetailConfigMap>('activity-detail-config', () => ({}))
  const dailyFortuneRewardConfig = useState<ActivityDetailConfigMap>('daily-fortune-reward-config', () => ({}))
  const activityDisplayConfigPending = useState('activity-display-config-pending', () => false)
  const activityDisplayConfigError = useState<string | null>('activity-display-config-error', () => null)
  const activityInfo = useState<ActivityInfo | null>('player-activity-info', () => null)
  const activityInfoLoaded = useState('player-activity-info-loaded', () => false)
  const activityInfoPending = useState('player-activity-info-pending', () => false)
  const activityInfoError = useState<string | null>('player-activity-info-error', () => null)

  function getEmptyActivityInfo(): ActivityInfo {
    return {
      bonusLadder: [],
      carnival: [],
      chooseOneFromThree: [],
      cycleSignIn: [],
      dailyFortune: [],
      piggy: [],
      rechargeRebate: [],
    }
  }

  function ensureActivityInfo() {
    if (!activityInfo.value) {
      activityInfo.value = getEmptyActivityInfo()
      activityInfoLoaded.value = true
    }

    return activityInfo.value
  }

  function replaceCycleSignIn(nextCycleSignIn: CycleSignInActivity) {
    const currentActivityInfo = ensureActivityInfo()

    const nextCycleSignInList = currentActivityInfo.cycleSignIn.some(item => item.activityId === nextCycleSignIn.activityId)
      ? currentActivityInfo.cycleSignIn.map(item => item.activityId === nextCycleSignIn.activityId ? nextCycleSignIn : item)
      : [...currentActivityInfo.cycleSignIn, nextCycleSignIn]

    activityInfo.value = {
      ...currentActivityInfo,
      cycleSignIn: nextCycleSignInList,
    }
  }

  function reconcileCycleSignInMutation(
    mutationActivity: CycleSignInActivity,
    refreshedActivity?: CycleSignInActivity,
  ) {
    if (!refreshedActivity || refreshedActivity.activityId !== mutationActivity.activityId) return mutationActivity
    if (refreshedActivity.currentDay >= mutationActivity.currentDay) return refreshedActivity

    return {
      ...refreshedActivity,
      ...mutationActivity,
      open: refreshedActivity.open,
    }
  }

  function reconcileRechargeRebateMutation(
    mutationActivity: RechargeRebateActivity,
    refreshedActivity?: RechargeRebateActivity,
  ) {
    if (!refreshedActivity || refreshedActivity.activityId !== mutationActivity.activityId) return mutationActivity

    const mutationIsNewer = mutationActivity.claimedRebate > refreshedActivity.claimedRebate
      || (mutationActivity.boxOpened && !refreshedActivity.boxOpened)
      || (mutationActivity.activated && !refreshedActivity.activated)
    if (!mutationIsNewer) return refreshedActivity

    return {
      ...refreshedActivity,
      ...mutationActivity,
      endAt: refreshedActivity.endAt,
      open: refreshedActivity.open,
      remainingSeconds: refreshedActivity.remainingSeconds,
    }
  }

  function reconcileBonusLadderMutation(
    mutationActivity: BonusLadderActivity,
    refreshedActivity?: BonusLadderActivity,
  ) {
    if (!refreshedActivity || refreshedActivity.activityId !== mutationActivity.activityId) return mutationActivity
    if (
      mutationActivity.periodId
      && refreshedActivity.periodId
      && mutationActivity.periodId !== refreshedActivity.periodId
    ) return refreshedActivity

    const mutationNodes = new Map(mutationActivity.nodes.map(node => [node.id, node]))
    const refreshedNodeIds = new Set(refreshedActivity.nodes.map(node => node.id))
    const nodes = refreshedActivity.nodes.map((refreshedNode) => {
      const mutationNode = mutationNodes.get(refreshedNode.id)
      if (!mutationNode) return refreshedNode

      const claimed = refreshedNode.claimed || mutationNode.claimed
      return {
        ...mutationNode,
        ...refreshedNode,
        claimable: !claimed && (refreshedNode.claimable || mutationNode.claimable),
        claimed,
        locked: claimed ? false : refreshedNode.locked && mutationNode.locked,
        paid: refreshedNode.paid || mutationNode.paid,
      }
    })

    mutationActivity.nodes.forEach((node) => {
      if (!refreshedNodeIds.has(node.id)) nodes.push(node)
    })

    return {
      ...mutationActivity,
      ...refreshedActivity,
      nodes: nodes.sort((left, right) => left.id - right.id),
    }
  }

  function reconcileDailyFortuneMutation(
    mutationActivity: DailyFortuneActivity,
    refreshedActivity?: DailyFortuneActivity,
  ) {
    if (!refreshedActivity || refreshedActivity.activityId !== mutationActivity.activityId) return mutationActivity

    return {
      ...mutationActivity,
      ...refreshedActivity,
      claimedBasicDay: Math.max(mutationActivity.claimedBasicDay, refreshedActivity.claimedBasicDay),
      claimedPremiumDay: Math.max(mutationActivity.claimedPremiumDay, refreshedActivity.claimedPremiumDay),
      claimedUltimateDay: Math.max(mutationActivity.claimedUltimateDay, refreshedActivity.claimedUltimateDay),
      loginDays: Math.max(mutationActivity.loginDays, refreshedActivity.loginDays),
      premiumOpened: mutationActivity.premiumOpened || refreshedActivity.premiumOpened,
      ultimateOpened: mutationActivity.ultimateOpened || refreshedActivity.ultimateOpened,
    }
  }

  function replaceBonusLadder(nextBonusLadder: BonusLadderActivity) {
    const currentActivityInfo = ensureActivityInfo()
    const nextBonusLadderList = currentActivityInfo.bonusLadder.some(item => item.activityId === nextBonusLadder.activityId)
      ? currentActivityInfo.bonusLadder.map(item => item.activityId === nextBonusLadder.activityId ? nextBonusLadder : item)
      : [...currentActivityInfo.bonusLadder, nextBonusLadder]

    activityInfo.value = {
      ...currentActivityInfo,
      bonusLadder: nextBonusLadderList,
    }
  }

  function replaceCarnival(nextCarnival: CarnivalActivity) {
    const currentActivityInfo = ensureActivityInfo()
    const nextCarnivalList = currentActivityInfo.carnival.some(item => item.activityId === nextCarnival.activityId)
      ? currentActivityInfo.carnival.map(item => item.activityId === nextCarnival.activityId ? nextCarnival : item)
      : [...currentActivityInfo.carnival, nextCarnival]

    activityInfo.value = {
      ...currentActivityInfo,
      carnival: nextCarnivalList,
    }
  }

  async function applyCarnivalWallet(wallet?: ActivityWalletResponse) {
    if (!wallet) return

    const goldBalance = getNullableNumber(wallet.gold)
    const depositBalance = normalizeApiCurrencyAmount(getNullableNumber(wallet.deposit))
    const walletPatch: Partial<Record<'GC' | 'SC', number>> = {}

    if (goldBalance !== null) walletPatch.GC = goldBalance
    if (depositBalance !== null) walletPatch.SC = depositBalance

    if (Object.keys(walletPatch).length) {
      await setWalletBalances(walletPatch, { animate: false })
    }

    if (goldBalance !== null || depositBalance !== null) {
      mergeAuthUserPatch({
        ...(goldBalance !== null ? { balance: goldBalance } : {}),
        ...(depositBalance !== null ? { scBalance: depositBalance } : {}),
      })
    }
  }

  function invalidatePendingActivityInfoRequest() {
    if (!pendingActivityInfoRequest) return

    activityInfoRequestId += 1
    pendingActivityInfoRequest = null
    pendingActivityInfoRequestMode = ''
    pendingActivityInfoRequestUserKey = ''
    activityInfoPending.value = false
  }

  function clearRecentActivityInfoResponses(userKey = authUserKey.value || 'guest') {
    recentActivityInfoResponses.delete(`${userKey}:merge`)
    recentActivityInfoResponses.delete(`${userKey}:replace`)
  }

  function invalidateActivityInfoAfterMutation() {
    invalidatePendingActivityInfoRequest()
    clearRecentActivityInfoResponses()
  }

  function replaceRechargeRebate(nextRechargeRebate: RechargeRebateActivity) {
    const currentActivityInfo = ensureActivityInfo()
    const nextRechargeRebateList = currentActivityInfo.rechargeRebate.some(item => item.activityId === nextRechargeRebate.activityId)
      ? currentActivityInfo.rechargeRebate.map(item => item.activityId === nextRechargeRebate.activityId ? nextRechargeRebate : item)
      : [...currentActivityInfo.rechargeRebate, nextRechargeRebate]

    activityInfo.value = {
      ...currentActivityInfo,
      rechargeRebate: nextRechargeRebateList,
    }
  }

  function replaceDailyFortune(nextDailyFortune: DailyFortuneActivity) {
    const currentActivityInfo = ensureActivityInfo()
    const nextDailyFortuneList = currentActivityInfo.dailyFortune.some(item => item.activityId === nextDailyFortune.activityId)
      ? currentActivityInfo.dailyFortune.map(item => item.activityId === nextDailyFortune.activityId ? nextDailyFortune : item)
      : [...currentActivityInfo.dailyFortune, nextDailyFortune]

    activityInfo.value = {
      ...currentActivityInfo,
      dailyFortune: nextDailyFortuneList,
    }
  }

  async function fetchActivityDisplayConfig() {
    const nextPackageConfig = await refreshPackageConfig()
    // tbactivity 只是活动索引，每一项会通过 tableName/version 指向自己的详情配置。
    const activityConfigFile = buildPackageVersionedConfigFile(nextPackageConfig, 'tbactivity', 'activity')
      || buildPackageVersionedConfigFile(packageConfig.value, 'tbactivity', 'activity')

    if (!activityConfigFile) {
      throw new Error('Activity package configuration is missing.')
    }

    return await $fetch<unknown>('/api/config/asset', {
      query: { path: activityConfigFile },
    })
  }

  async function fetchActivityDetailConfig(activityConfig: ActivityDisplayConfigItem) {
    const area = packageConfig.value.area
    const tableName = activityConfig.tableName
    const version = activityConfig.version
    if (!area || !tableName || !version) return []
    if (DISABLED_ACTIVITY_DETAIL_CONFIG_TABLES.has(normalizeActivityConfigToken(tableName))) return []

    // 例如：tableName=tbpiggy、area=us、version=v1 会拼成 tbpiggy.us.v1.json。
    return await $fetch<unknown>('/api/config/asset', {
      query: { path: `${tableName}.${area}.${version}.json` },
    })
  }

  async function fetchDailyFortuneRewardConfig(activityConfig: ActivityDisplayConfigItem) {
    const area = packageConfig.value.area
    const version = activityConfig.version
    if (!area || !version || !isDailyFortuneDisplayConfig(activityConfig)) return []

    return await $fetch<unknown>('/api/config/asset', {
      query: { path: `${DAILY_FORTUNE_REWARD_CONFIG_TABLE}.${area}.${version}.json` },
    })
  }

  async function refreshDailyFortuneRewardConfig(activityConfigs: ActivityDisplayConfigItem[]) {
    const configEntries = await Promise.all(activityConfigs.map(async activityConfig => {
      if (!isDailyFortuneDisplayConfig(activityConfig)) return [activityConfig.id, []] as const

      try {
        const data = await fetchDailyFortuneRewardConfig(activityConfig)
        return [
          activityConfig.id,
          Array.isArray(data) ? data : [],
        ] as const
      } catch {
        return [activityConfig.id, []] as const
      }
    }))

    dailyFortuneRewardConfig.value = Object.fromEntries(configEntries)
    return dailyFortuneRewardConfig.value
  }

  async function refreshActivityDetailConfig(activityConfigs: ActivityDisplayConfigItem[]) {
    const [configEntries] = await Promise.all([
      Promise.all(activityConfigs.map(async activityConfig => {
        try {
          const data = await fetchActivityDetailConfig(activityConfig)
          return [
            activityConfig.id,
            Array.isArray(data) ? data : [],
          ] as const
        } catch {
          return [activityConfig.id, []] as const
        }
      })),
      refreshDailyFortuneRewardConfig(activityConfigs),
    ])

    activityDetailConfig.value = Object.fromEntries(configEntries)
    return activityDetailConfig.value
  }

  async function refreshActivityDisplayConfig() {
    if (pendingActivityDisplayConfigRequest) return await pendingActivityDisplayConfigRequest

    activityDisplayConfigPending.value = true
    activityDisplayConfigError.value = null

    pendingActivityDisplayConfigRequest = (async () => {
      const nextConfig = normalizeActivityDisplayConfigList(await fetchActivityDisplayConfig())
      activityDisplayConfig.value = nextConfig
      const nextDetailConfig = await refreshActivityDetailConfig(nextConfig)
      return {
        dailyFortuneRewards: dailyFortuneRewardConfig.value,
        details: nextDetailConfig,
        display: nextConfig,
      }
    })()

    try {
      return await pendingActivityDisplayConfigRequest
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load activity display configuration.')
      activityDisplayConfigError.value = message
      throw new Error(message)
    } finally {
      pendingActivityDisplayConfigRequest = null
      activityDisplayConfigPending.value = false
    }
  }

  async function refreshActivityInfo(options: { dedupeWindowMs?: number; force?: boolean; replace?: boolean } = {}) {
    const requestMode = options.replace ? 'replace' : 'merge'
    const requestUserKey = authUserKey.value || 'guest'
    const responseCacheKey = `${requestUserKey}:${requestMode}`
    if (options.force) {
      invalidatePendingActivityInfoRequest()
      clearRecentActivityInfoResponses(requestUserKey)
    }
    // A homepage countdown and an open modal can expire on the same frame. Reuse
    // the in-flight request so one expiry wave produces one activity-info call.
    if (
      pendingActivityInfoRequest
      && pendingActivityInfoRequestMode === requestMode
      && pendingActivityInfoRequestUserKey === requestUserKey
    ) return await pendingActivityInfoRequest
    const dedupeWindowMs = Math.max(0, Number(options.dedupeWindowMs || 0))
    const recentResponse = recentActivityInfoResponses.get(responseCacheKey)
    if (dedupeWindowMs > 0 && recentResponse && Date.now() - recentResponse.completedAt <= dedupeWindowMs) {
      return recentResponse.info
    }

    activityInfoPending.value = true
    activityInfoError.value = null
    pendingActivityInfoRequestMode = requestMode
    pendingActivityInfoRequestUserKey = requestUserKey
    const requestId = ++activityInfoRequestId

    let requestPromise!: Promise<ActivityInfo>
    requestPromise = (async () => {
      const response = await game.post<ApiEnvelope<ActivityInfoResponseData>, Record<string, never>>('/player/activity/info', {})
      const nextActivityInfo = options.replace
        ? normalizeActivityInfo(response)
        : mergeActivityInfoPayload(activityInfo.value, response)
      if (requestId !== activityInfoRequestId) {
        const latestRequest = pendingActivityInfoRequest
        if (
          latestRequest
          && latestRequest !== requestPromise
          && pendingActivityInfoRequestUserKey === requestUserKey
        ) return await latestRequest

        const currentUserKey = authUserKey.value || 'guest'
        return currentUserKey === requestUserKey
          ? activityInfo.value ?? nextActivityInfo
          : getEmptyActivityInfo()
      }
      activityInfo.value = nextActivityInfo
      activityInfoLoaded.value = true
      recentActivityInfoResponses.set(responseCacheKey, {
        completedAt: Date.now(),
        info: nextActivityInfo,
      })
      return nextActivityInfo
    })()
    pendingActivityInfoRequest = requestPromise

    try {
      return await requestPromise
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load activity information.')
      if (requestId === activityInfoRequestId) activityInfoError.value = message
      throw new Error(message)
    } finally {
      if (requestId === activityInfoRequestId) {
        pendingActivityInfoRequest = null
        pendingActivityInfoRequestMode = ''
        pendingActivityInfoRequestUserKey = ''
        activityInfoPending.value = false
      }
    }
  }

  async function refreshActivityInfoAfterMutation() {
    return await refreshActivityInfo({ force: true, replace: true }).catch(() => activityInfo.value)
  }

  function syncActivityInfoFromPayload(data: unknown) {
    if (!hasActivityInfoPayload(data)) return activityInfo.value

    const nextActivityInfo = mergeActivityInfoPayload(activityInfo.value, data)
    activityInfo.value = nextActivityInfo
    activityInfoLoaded.value = true
    return nextActivityInfo
  }

  async function claimCycleSignIn(activityId: number, options: { silent?: boolean } = {}): Promise<CycleSignInClaimResult> {
    if (!activityId) {
      throw new Error('Check-in activity is unavailable.')
    }

    try {
      const response = await game.post<ApiEnvelope<CycleSignInClaimResponseData>, { activity_id: number }>(
        '/player/activity/cycle-sign-in/claim',
        { activity_id: activityId },
        { silent: options.silent },
      )
      markPlayerDataMayChange()
      invalidateActivityInfoAfterMutation()
      const nextCycleSignIn = response.data?.info
        ? normalizeCycleSignIn(response.data.info, { openFallback: true })
        : undefined
      const rewards = Array.isArray(response.data?.extra_rewards) ? response.data.extra_rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : []
      const goldBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data?.wallet?.gold))
      const depositBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data?.wallet?.deposit))
      const walletPatch: Partial<Record<'GC' | 'SC', number>> = {}

      if (goldBalance !== null) walletPatch.GC = goldBalance
      if (depositBalance !== null) walletPatch.SC = depositBalance

      if (Object.keys(walletPatch).length) {
        await setWalletBalances(walletPatch, { animate: false })
      }

      if (goldBalance !== null || depositBalance !== null) {
        mergeAuthUserPatch({
          ...(goldBalance !== null ? { balance: goldBalance } : {}),
          ...(depositBalance !== null ? { scBalance: depositBalance } : {}),
        })
      }

      if (nextCycleSignIn?.activityId) {
        replaceCycleSignIn(nextCycleSignIn)
      }

      const refreshedActivityInfo = await refreshActivityInfoAfterMutation()
      const refreshedCycleSignIn = refreshedActivityInfo?.cycleSignIn.find(item => item.activityId === activityId)
      const resolvedCycleSignIn = nextCycleSignIn?.activityId
        ? reconcileCycleSignInMutation(nextCycleSignIn, refreshedCycleSignIn)
        : refreshedCycleSignIn
      if (resolvedCycleSignIn) replaceCycleSignIn(resolvedCycleSignIn)

      return {
        cycleSignIn: resolvedCycleSignIn,
        rewards: Array.isArray(response.data?.rewards) ? response.data.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : rewards,
      }
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to claim check-in reward.')
      throw new Error(message)
    }
  }

  async function openRechargeRebateBox(activityId: number, options: { silent?: boolean } = {}) {
    if (!activityId) {
      throw new Error('Treasure vault activity is unavailable.')
    }

    try {
      const response = await game.post<ApiEnvelope<{ info?: RechargeRebateResponse }>, { activity_id: number }>(
        '/player/activity/recharge-rebate/open-box',
        { activity_id: activityId },
        { silent: options.silent },
      )
      markPlayerDataMayChange()
      invalidateActivityInfoAfterMutation()
      if (!response.data?.info) {
        throw new Error('Treasure vault response is missing activity information.')
      }

      const nextRechargeRebate = normalizeRechargeRebate(response.data.info, { openFallback: true })

      replaceRechargeRebate(nextRechargeRebate)
      const refreshedActivityInfo = await refreshActivityInfoAfterMutation()
      const refreshedRechargeRebate = refreshedActivityInfo?.rechargeRebate.find(item => item.activityId === activityId)
      const resolvedRechargeRebate = reconcileRechargeRebateMutation(nextRechargeRebate, refreshedRechargeRebate)
      replaceRechargeRebate(resolvedRechargeRebate)
      return resolvedRechargeRebate
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to open treasure vault.')
      throw new Error(message)
    }
  }

  async function claimRechargeRebate(activityId: number, options: { silent?: boolean } = {}): Promise<RechargeRebateClaimResult> {
    if (!activityId) {
      throw new Error('Treasure vault activity is unavailable.')
    }

    try {
      const response = await game.post<ApiEnvelope<RechargeRebateClaimResponseData>, { activity_id: number }>(
        '/player/activity/recharge-rebate/claim',
        { activity_id: activityId },
        { silent: options.silent },
      )
      markPlayerDataMayChange()
      invalidateActivityInfoAfterMutation()
      if (!response.data?.info) {
        throw new Error('Treasure vault response is missing activity information.')
      }

      const nextRechargeRebate = normalizeRechargeRebate(response.data.info, { openFallback: true })
      const goldBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data?.wallet?.gold))
      const depositBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data?.wallet?.deposit))
      const walletPatch: Partial<Record<'GC' | 'SC', number>> = {}

      if (goldBalance !== null) walletPatch.GC = goldBalance
      if (depositBalance !== null) walletPatch.SC = depositBalance

      if (Object.keys(walletPatch).length) {
        await setWalletBalances(walletPatch, { animate: false })
      }

      if (goldBalance !== null || depositBalance !== null) {
        mergeAuthUserPatch({
          ...(goldBalance !== null ? { balance: goldBalance } : {}),
          ...(depositBalance !== null ? { scBalance: depositBalance } : {}),
        })
      }

      if (nextRechargeRebate.activityId) {
        replaceRechargeRebate(nextRechargeRebate)
      }

      const refreshedActivityInfo = await refreshActivityInfoAfterMutation()
      const refreshedRechargeRebate = refreshedActivityInfo?.rechargeRebate.find(item => item.activityId === activityId)
      const resolvedRechargeRebate = reconcileRechargeRebateMutation(nextRechargeRebate, refreshedRechargeRebate)
      replaceRechargeRebate(resolvedRechargeRebate)

      return {
        rechargeRebate: resolvedRechargeRebate,
        rewards: Array.isArray(response.data?.rewards) ? response.data.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : [],
      }
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to claim treasure vault rebate.')
      throw new Error(message)
    }
  }

  async function claimBonusLadderNode(activityId: number, nodeId: number, options: { silent?: boolean } = {}): Promise<BonusLadderClaimResult> {
    if (!activityId || !nodeId) {
      throw new Error('Bonus Ladder reward is unavailable.')
    }

    try {
      const response = await game.post<ApiEnvelope<BonusLadderClaimResponseData>, { activity_id: number; node_id: number }>(
        '/player/activity/bonus-ladder/claim',
        { activity_id: activityId, node_id: nodeId },
        { silent: options.silent },
      )
      markPlayerDataMayChange()
      invalidateActivityInfoAfterMutation()
      if (!response.data?.info) {
        throw new Error('Bonus Ladder response is missing activity information.')
      }

      const nextBonusLadder = normalizeBonusLadder(response.data.info, { openFallback: true })
      const goldBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data.wallet?.gold))
      const depositBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data.wallet?.deposit))
      const walletPatch: Partial<Record<'GC' | 'SC', number>> = {}

      if (goldBalance !== null) walletPatch.GC = goldBalance
      if (depositBalance !== null) walletPatch.SC = depositBalance

      if (Object.keys(walletPatch).length) {
        await setWalletBalances(walletPatch, { animate: false })
      }

      if (goldBalance !== null || depositBalance !== null) {
        mergeAuthUserPatch({
          ...(goldBalance !== null ? { balance: goldBalance } : {}),
          ...(depositBalance !== null ? { scBalance: depositBalance } : {}),
        })
      }

      if (nextBonusLadder.activityId) {
        replaceBonusLadder(nextBonusLadder)
      }

      const refreshedActivityInfo = await refreshActivityInfoAfterMutation()
      const refreshedBonusLadder = refreshedActivityInfo?.bonusLadder.find(item => item.activityId === activityId)
      const resolvedBonusLadder = reconcileBonusLadderMutation(nextBonusLadder, refreshedBonusLadder)
      replaceBonusLadder(resolvedBonusLadder)

      return {
        bonusLadder: resolvedBonusLadder,
        rewards: Array.isArray(response.data.rewards) ? response.data.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : [],
      }
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to claim Bonus Ladder rewards.')
      throw new Error(message)
    }
  }

  async function runCarnivalMutation(
    path: '/player/activity/carnival/normal-spin' | '/player/activity/carnival/premium-spin' | '/player/activity/carnival/paid-reward/claim',
    body: { activity_id: number; process_id?: number; request_id: string },
    options: { silent?: boolean } = {},
  ): Promise<CarnivalMutationResult> {
    try {
      const response = await game.post<ApiEnvelope<CarnivalMutationResponseData>, typeof body>(
        path,
        body,
        { silent: options.silent },
      )
      markPlayerDataMayChange()
      invalidateActivityInfoAfterMutation()

      if (!response.data?.info) {
        throw new Error('Carnival of Rewards response is missing activity information.')
      }

      const nextCarnival = normalizeCarnival(response.data.info, { openFallback: true })
      replaceCarnival(nextCarnival)
      await applyCarnivalWallet(response.data.wallet)

      return {
        carnival: nextCarnival.activityId ? nextCarnival : undefined,
        processId: getNumber(response.data.process_id ?? response.data.processId) || undefined,
        requestId: body.request_id,
        rewards: Array.isArray(response.data.rewards) ? response.data.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeCarnivalReward) : [],
        spinId: getString(response.data.spin_id ?? response.data.spinId) || undefined,
        spinResult: response.data.result ? normalizeCarnivalSpinResult(response.data.result) : undefined,
      }
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to update Carnival of Rewards.')
      throw new Error(message)
    }
  }

  async function spinCarnivalNormal(
    activityId: number,
    options: { requestId?: string; silent?: boolean } = {},
  ) {
    if (!activityId) throw new Error('Carnival of Rewards is unavailable.')

    return await runCarnivalMutation('/player/activity/carnival/normal-spin', {
      activity_id: activityId,
      request_id: options.requestId || createCarnivalRequestId('normal'),
    }, options)
  }

  async function spinCarnivalPremium(
    activityId: number,
    options: { requestId?: string; silent?: boolean } = {},
  ) {
    if (!activityId) throw new Error('Carnival of Rewards is unavailable.')

    return await runCarnivalMutation('/player/activity/carnival/premium-spin', {
      activity_id: activityId,
      request_id: options.requestId || createCarnivalRequestId('premium'),
    }, options)
  }

  async function claimCarnivalPaidReward(
    activityId: number,
    processId: number,
    options: { requestId?: string; silent?: boolean } = {},
  ) {
    if (!activityId || !processId) throw new Error('Carnival of Rewards node is unavailable.')

    const result = await runCarnivalMutation('/player/activity/carnival/paid-reward/claim', {
      activity_id: activityId,
      process_id: processId,
      request_id: options.requestId || createCarnivalRequestId('claim'),
    }, options)
    const refreshedActivityInfo = await refreshActivityInfoAfterMutation()
    const refreshedCarnival = refreshedActivityInfo?.carnival.find(item => item.activityId === activityId)
    return {
      ...result,
      carnival: refreshedCarnival ?? result.carnival,
    }
  }

  async function claimDailyFortune(activityId: number, options: { silent?: boolean } = {}): Promise<DailyFortuneClaimResult> {
    if (!activityId) {
      throw new Error('Fortune Day By Day activity is unavailable.')
    }

    try {
      const response = await game.post<ApiEnvelope<DailyFortuneClaimResponseData>, { activity_id: number }>(
        '/player/activity/daily-fortune/claim',
        { activity_id: activityId },
        { silent: options.silent },
      )
      markPlayerDataMayChange()
      invalidateActivityInfoAfterMutation()
      if (!response.data?.info) {
        throw new Error('Fortune Day By Day response is missing activity information.')
      }

      const nextDailyFortune = normalizeDailyFortune(response.data.info, { openFallback: true })
      const goldBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data?.wallet?.gold))
      const depositBalance = normalizeApiCurrencyAmount(getNullableNumber(response.data?.wallet?.deposit))
      const walletPatch: Partial<Record<'GC' | 'SC', number>> = {}

      if (goldBalance !== null) walletPatch.GC = goldBalance
      if (depositBalance !== null) walletPatch.SC = depositBalance

      if (Object.keys(walletPatch).length) {
        await setWalletBalances(walletPatch, { animate: false })
      }

      if (goldBalance !== null || depositBalance !== null) {
        mergeAuthUserPatch({
          ...(goldBalance !== null ? { balance: goldBalance } : {}),
          ...(depositBalance !== null ? { scBalance: depositBalance } : {}),
        })
      }

      if (nextDailyFortune.activityId) {
        replaceDailyFortune(nextDailyFortune)
      }

      const refreshedActivityInfo = await refreshActivityInfoAfterMutation()
      const refreshedDailyFortune = refreshedActivityInfo?.dailyFortune.find(item => item.activityId === activityId)
      const resolvedDailyFortune = reconcileDailyFortuneMutation(nextDailyFortune, refreshedDailyFortune)
      replaceDailyFortune(resolvedDailyFortune)

      const basicRewards = Array.isArray(response.data?.basic_rewards ?? response.data?.basicRewards)
        ? (response.data?.basic_rewards ?? response.data?.basicRewards ?? []).filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward)
        : []
      const premiumRewards = Array.isArray(response.data?.premium_rewards ?? response.data?.premiumRewards)
        ? (response.data?.premium_rewards ?? response.data?.premiumRewards ?? []).filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward)
        : []
      const ultimateRewards = Array.isArray(response.data?.ultimate_rewards ?? response.data?.ultimateRewards)
        ? (response.data?.ultimate_rewards ?? response.data?.ultimateRewards ?? []).filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward)
        : []
      const directRewards = Array.isArray(response.data?.rewards) ? response.data.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeReward) : []

      return {
        dailyFortune: resolvedDailyFortune,
        rewards: directRewards.length ? directRewards : [...basicRewards, ...premiumRewards, ...ultimateRewards],
      }
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to claim Fortune Day By Day rewards.')
      throw new Error(message)
    }
  }

  return {
    activityDisplayConfig,
    activityDetailConfig,
    activityDisplayConfigError,
    activityDisplayConfigPending,
    activityInfo,
    activityInfoError,
    activityInfoLoaded,
    activityInfoPending,
    claimCarnivalPaidReward,
    claimBonusLadderNode,
    claimDailyFortune,
    claimCycleSignIn,
    claimRechargeRebate,
    dailyFortuneRewardConfig,
    openRechargeRebateBox,
    refreshActivityDisplayConfig,
    refreshActivityInfo,
    spinCarnivalNormal,
    spinCarnivalPremium,
    syncActivityInfoFromPayload,
  }
}
