import type { BonusLadderNode, CarnivalActivity } from '~/api/useActivityInfo'

export interface PromotionBuyOffer {
  id: string
  badge: string
  gcAmount?: string
  scAmount?: string
  priceLabel: string
  discountLabel: string
  sourceOrderId?: number
}

export interface NewPlayerGiftBuyModal {
  closeLabel?: string
  endAt: number
  id?: number
  kind: 'new-player-gift'
  remainingSeconds: number
  subtitle: string
  title: string
  offers: PromotionBuyOffer[]
}

export interface CoinbackRedeemReward {
  id: string
  label: string
  side: 'left' | 'right'
  top: string
  boxLeft?: string
  labelAnchor?: string
  labelOffset?: string
  labelShiftX?: string
  state?: 'closed' | 'open'
}

export interface Coinback24hBuyModal {
  closeLabel?: string
  id?: number
  kind: 'coinback-24h'
  rechargeCountText: string
  backgroundImage: string
  closedBoxImage: string
  openBoxImage: string
  topUpLabel: string
  redeemLabel: string
  description: string
  rewards: CoinbackRedeemReward[]
}

export interface PowerUpRewardStep {
  id: string
  actionLabel: string
  amountGc: string
  amountSc: string
  type: 'free' | 'paid'
}

export interface PowerUpRewardsModal {
  closeLabel?: string
  id?: number
  kind: 'power-up-rewards'
  titleImage: string
  batteryLeftImage: string
  batteryRightImage: string
  arrowIcon: string
  lockIcon: string
  paymentPath: string
  initialClaimedIds: string[]
  steps: PowerUpRewardStep[]
}

export interface SavingsSafariModal {
  canBuy?: boolean
  closeLabel?: string
  countdownLabel?: string
  id?: number
  kind: 'savings-safari'
  nextSeconds?: number
  titleImage: string
  piggyImage: string
  powerImage: string
  progressText: string
  progressPercent: number
  depositLabel: string
  rewardLabel: string
  description: string
  paymentPath: string
  sourceOrderId?: number
}

export type TreasureVaultAction = 'claim' | 'open-box' | 'recharge'

export interface TreasureVaultModal {
  activated: boolean
  activityId?: number
  boxOpened: boolean
  canClaim: boolean
  claimableRebate: number
  claimableRebateLabel: string
  closeLabel?: string
  completed?: boolean
  ctaAction: TreasureVaultAction
  ctaDisabled: boolean
  ctaLabel: string
  description: string
  id?: number
  initialRewardLabel: string
  kind: 'treasure-vault'
  poolLabel: string
  priceLabel: string
  priceRaw?: number
  rateLabel: string
  reserveLabel: string
  remainingRebateLabel: string
  sourceOrderId?: number
  titleImage: string
  backgroundImage: string
  lockedImage: string
  unlockedImage: string
}

export type FortuneDayByDayTier = 'basic' | 'premium' | 'ultimate'

export interface FortuneDayByDayRewardLine {
  icon: string
  label: string
  type?: number | string
}

export interface FortuneDayByDayRewardDay {
  basicRewards: FortuneDayByDayRewardLine[]
  day: number
  premiumRewards: FortuneDayByDayRewardLine[]
  ultimateRewards: FortuneDayByDayRewardLine[]
}

export interface FortuneDayByDayModal {
  activityId?: number
  backgroundImage: string
  canClaim: boolean
  claimableLabel: string
  claimedBasicDay: number
  claimedPremiumDay: number
  claimedUltimateDay: number
  closeLabel?: string
  countdownLabel?: string
  days: number
  endAt?: number
  id?: number
  kind: 'fortune-day-by-day'
  loginDays: number
  nextLoginSeconds?: number
  premiumOpened: boolean
  premiumPriceLabel: string
  premiumRawPrice?: number
  rewardDays: FortuneDayByDayRewardDay[]
  sourceOrderId?: number
  totalLabel: string
  ultimateOpened: boolean
  ultimatePriceLabel: string
  ultimateRawPrice?: number
}

export interface BonusLadderModal {
  activityId?: number
  closeLabel?: string
  endAt: number
  id?: number
  kind: 'bonus-ladder'
  nodes: BonusLadderNode[]
  periodId: string
  remainingSeconds: number
  startAt: number
}

export interface CarnivalRewardsModal {
  activity: CarnivalActivity
  activityId?: number
  closeLabel?: string
  id?: number
  kind: 'carnival-of-rewards'
}

export type PromotionBuyModal = NewPlayerGiftBuyModal | Coinback24hBuyModal | PowerUpRewardsModal | SavingsSafariModal | TreasureVaultModal | FortuneDayByDayModal | BonusLadderModal | CarnivalRewardsModal

export interface PromotionHomePopupConfig {
  enabled: boolean
  oncePerSession?: boolean
  sessionKey?: string
  slugs: string[]
}

const LIVE_PROMOTION_MODAL_SLUGS = ['new-player-gift', 'savings-safari', 'treasure-vault', 'fortune-day-by-day', 'bonus-ladder', 'carnival-of-rewards'] as const

function isLivePromotionModalSlug(slug: string) {
  return (LIVE_PROMOTION_MODAL_SLUGS as readonly string[]).includes(slug)
}

const ALL_PROMOTION_BUY_MODALS_BY_SLUG: Partial<Record<string, PromotionBuyModal>> = {
  'new-player-gift': {
    endAt: 0,
    id: 1001,
    kind: 'new-player-gift',
    remainingSeconds: 0,
    title: 'NEW PLAYER GIFT',
    subtitle: 'CHOOSE 1 OF 3-UP TO 50% OFF',
    offers: [
      {
        id: 'vip-420',
        badge: 'VIP+30',
        gcAmount: 'GC 420,000',
        scAmount: 'FREE SC 60',
        priceLabel: 'Only $30',
        discountLabel: '50 %\nOFF',
      },
      {
        id: 'vip-240',
        badge: 'VIP+15',
        gcAmount: 'GC 290,000',
        scAmount: 'FREE SC 27',
        priceLabel: 'Only $15',
        discountLabel: '45 %\nOFF',
      },
      {
        id: 'vip-50',
        badge: 'VIP+5',
        gcAmount: 'GC 64,500',
        scAmount: 'FREE SC 8',
        priceLabel: 'Only $5',
        discountLabel: '38 %\nOFF',
      },
    ],
  },
  'coinback-24h': {
    kind: 'coinback-24h',
    rechargeCountText: 'current recharge count:0',
    backgroundImage: '/images/promos/24h_coinback/background.webp',
    closedBoxImage: '/images/promos/24h_coinback/box.webp',
    openBoxImage: '/images/promos/24h_coinback/box_open.webp',
    topUpLabel: 'TOP UP',
    redeemLabel: 'REDEEM',
    description: 'During The Promotion,Complete Your 2nd, 5th And 10th Deposits Of Any Amount To Guarantee A Free Redeem Each Time!',
    rewards: [
      { id: 'reward-10', label: 'Reward 10', side: 'left', top: '34.4%', boxLeft: '49.8%', labelOffset: '12.8%', state: 'closed' },
      { id: 'reward-5', label: 'Reward 5', side: 'right', top: '44.5%', boxLeft: '58.4%', labelAnchor: '59.4%', labelOffset: '10.4%', labelShiftX: '-10px', state: 'closed' },
      { id: 'reward-4', label: 'Reward 4', side: 'left', top: '55.1%', boxLeft: '42.8%', labelOffset: '5.8%', state: 'closed' },
      { id: 'reward-3', label: 'Reward 3', side: 'right', top: '65.6%', boxLeft: '58.9%', labelAnchor: '59.9%', labelOffset: '9.9%', labelShiftX: '-10px', state: 'closed' },
      { id: 'reward-2', label: 'Reward 2', side: 'left', top: '76.9%', boxLeft: '43.6%', labelOffset: '6.6%', state: 'closed' },
      { id: 'reward-1', label: 'Reward 1', side: 'right', top: '87.2%', boxLeft: '58.8%', labelAnchor: '59.8%', labelOffset: '10%', labelShiftX: '-10px', state: 'open' },
    ],
  },
  'power-up-rewards': {
    kind: 'power-up-rewards',
    closeLabel: 'Close power up rewards',
    titleImage: '/images/promos/power_up_rewwards/title.webp',
    batteryLeftImage: '/images/promos/power_up_rewwards/battery-left.webp',
    batteryRightImage: '/images/promos/power_up_rewwards/battery-right.webp',
    arrowIcon: '/images/promos/power_up_rewwards/icon-arrow.svg',
    lockIcon: '/images/promos/power_up_rewwards/icon-lock.webp',
    paymentPath: '/recharge',
    initialClaimedIds: [],
    steps: [
      { id: 'power-step-1', type: 'free', actionLabel: 'FREE', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-2', type: 'paid', actionLabel: '$7.99', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-3', type: 'free', actionLabel: 'FREE', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-4', type: 'free', actionLabel: 'FREE', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-5', type: 'paid', actionLabel: '$9.99', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-6', type: 'free', actionLabel: 'FREE', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-7', type: 'paid', actionLabel: '$7.99', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-8', type: 'free', actionLabel: 'FREE', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-9', type: 'paid', actionLabel: '$14.99', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-10', type: 'paid', actionLabel: '$19.99', amountGc: '15,000', amountSc: '0.1' },
      { id: 'power-step-11', type: 'free', actionLabel: 'FREE', amountGc: '15,000', amountSc: '0.1' },
    ],
  },
  'savings-safari': {
    id: 1003,
    kind: 'savings-safari',
    closeLabel: 'Close savings safari',
    titleImage: '',
    piggyImage: '',
    powerImage: '',
    progressText: '0/0',
    progressPercent: 0,
    depositLabel: 'Deposit $0,',
    rewardLabel: 'Earn 0SC',
    description: 'Your Piggy Bank Is Overflowing! Collect Your Rewards Now!',
    paymentPath: '/recharge',
  },
  'treasure-vault': {
    id: 1004,
    kind: 'treasure-vault',
    activated: false,
    boxOpened: false,
    canClaim: false,
    claimableRebate: 0,
    claimableRebateLabel: '0 SC',
    closeLabel: 'Close treasure vault',
    ctaAction: 'open-box',
    ctaDisabled: false,
    ctaLabel: 'OPEN BOX',
    description: 'Open The Vault To Reveal Your SC Grand Bonus Event.',
    initialRewardLabel: '10',
    poolLabel: '???',
    priceLabel: 'Only $10',
    rateLabel: '10%',
    reserveLabel: '100',
    remainingRebateLabel: '0',
    titleImage: '/images/promos/treasure_vault/title.webp',
    backgroundImage: '/images/promos/treasure_vault/bg.webp',
    lockedImage: '/images/promos/treasure_vault/lock.webp',
    unlockedImage: '/images/promos/treasure_vault/unlock.webp',
  },
  'fortune-day-by-day': {
    id: 1005,
    kind: 'fortune-day-by-day',
    activityId: 1005,
    backgroundImage: '/images/promos/fortune_day_by_day/bg.webp',
    canClaim: false,
    claimableLabel: 'No rewards ready',
    claimedBasicDay: 0,
    claimedPremiumDay: 0,
    claimedUltimateDay: 0,
    closeLabel: 'Close Fortune Day By Day',
    countdownLabel: '',
    days: 15,
    loginDays: 0,
    premiumOpened: false,
    premiumPriceLabel: '$14.99',
    rewardDays: [],
    totalLabel: '20',
    ultimateOpened: false,
    ultimatePriceLabel: '$29.99',
  },
  'bonus-ladder': {
    id: 1006,
    activityId: 1006,
    closeLabel: 'Close Bonus Ladder',
    endAt: 0,
    kind: 'bonus-ladder',
    nodes: [],
    periodId: '',
    remainingSeconds: 0,
    startAt: 0,
  },
  'carnival-of-rewards': {
    id: 1007,
    activityId: 1007,
    closeLabel: 'Close Carnival of Rewards',
    kind: 'carnival-of-rewards',
    activity: {
      activityId: 1007,
      completed: false,
      endAt: 0,
      nodes: [],
      normalSpinEarned: 0,
      normalSpinRemaining: 0,
      normalSpinUsed: 0,
      open: true,
      periodId: '',
      premiumSpins: [],
      progress: 0,
      progressTarget: 0,
      rawProgress: 0,
      rawProgressTarget: 0,
      remainingSeconds: 0,
      startAt: 0,
    },
  },
}

export const PROMOTION_BUY_MODALS_BY_SLUG: Partial<Record<string, PromotionBuyModal>> = Object.fromEntries(
  Object.entries(ALL_PROMOTION_BUY_MODALS_BY_SLUG).filter(([slug]) => isLivePromotionModalSlug(slug)),
)

export const PROMOTION_HOME_POPUP_CONFIG: PromotionHomePopupConfig = {
  enabled: true,
  oncePerSession: true,
  sessionKey: 'promotion-home-popups-v5',
  slugs: ['new-player-gift', 'savings-safari', 'treasure-vault', 'fortune-day-by-day', 'bonus-ladder', 'carnival-of-rewards'],
}

export function getPromotionBuyModalBySlug(slug: string) {
  return PROMOTION_BUY_MODALS_BY_SLUG[slug] ?? null
}

export function getPromotionBuyModalByActivityId(activityId: number) {
  return Object.values(PROMOTION_BUY_MODALS_BY_SLUG).find(modal => modal?.id === activityId) ?? null
}
