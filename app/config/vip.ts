export interface VipBenefitItem {
  icon: string
  label: string
  value: string
}

export interface VipRewardConfig {
  num: number
  type: number
}

export interface VipTierRemoteConfig {
  convert_rate?: number
  lv: number
  mini_withdraw?: number
  next_exp?: number
  reward?: VipRewardConfig[]
  withdrawFeeRate?: number
  withdrawFixFee?: number
}

export interface VipTierDisplayConfig {
  cashback: string
  glow: string
  level: number
  maxBet: string
  minPoints: number
  name: string
  redemptionSpeed: string
  support: string
  titleColor: string
  vipHost: string
}

export interface VipTierCard extends VipTierDisplayConfig {
  convertRate: number
  minWithdraw: number
  nextExp: number
  reward: VipRewardConfig[]
  withdrawFeeRate: number
  withdrawFixFee: number
}

export const VIP_TIER_DISPLAY_CONFIG: VipTierDisplayConfig[] = [
  {
    level: 0,
    name: 'BRONZE',
    minPoints: 0,
    titleColor: '#E8BC98',
    glow: '0 0 24px rgba(232,188,152,0.38)',
    support: 'YES',
    maxBet: '1',
    redemptionSpeed: 'In 3-15d',
    vipHost: 'NO',
    cashback: '0%',
  },
  {
    level: 1,
    name: 'SILVER',
    minPoints: 50,
    titleColor: '#E5F1FF',
    glow: '0 0 26px rgba(229,241,255,0.42)',
    support: 'YES',
    maxBet: '5',
    redemptionSpeed: 'In 24h',
    vipHost: 'NO',
    cashback: '1%',
  },
  {
    level: 2,
    name: 'GOLD',
    minPoints: 450,
    titleColor: '#F7C352',
    glow: '0 0 28px rgba(247,195,82,0.4)',
    support: 'YES',
    maxBet: '5',
    redemptionSpeed: 'In 8h',
    vipHost: 'YES',
    cashback: '2%',
  },
  {
    level: 3,
    name: 'SAPPHIRE',
    minPoints: 1650,
    titleColor: '#6CD4F7',
    glow: '0 0 30px rgba(108,212,247,0.42)',
    support: 'YES',
    maxBet: '5',
    redemptionSpeed: 'In 3h',
    vipHost: 'YES',
    cashback: '3%',
  },
  {
    level: 4,
    name: 'AMETHYST',
    minPoints: 3750,
    titleColor: '#BD6CF7',
    glow: '0 0 30px rgba(189,108,247,0.42)',
    support: 'YES',
    maxBet: '10',
    redemptionSpeed: 'In 2h',
    vipHost: 'YES',
    cashback: '4%',
  },
  {
    level: 5,
    name: 'DIAMOND',
    minPoints: 7500,
    titleColor: '#C3EBFF',
    glow: '0 0 32px rgba(195,235,255,0.46)',
    support: 'YES',
    maxBet: '20',
    redemptionSpeed: 'In 90m',
    vipHost: 'YES',
    cashback: '5%',
  },
  {
    level: 6,
    name: 'PINK DIAMOND',
    minPoints: 15000,
    titleColor: '#FFA2CD',
    glow: '0 0 32px rgba(255,162,205,0.46)',
    support: 'YES',
    maxBet: '35',
    redemptionSpeed: 'In 45m',
    vipHost: 'YES',
    cashback: '6%',
  },
  {
    level: 7,
    name: 'EMERALD',
    minPoints: 30000,
    titleColor: '#92FF79',
    glow: '0 0 32px rgba(146,255,121,0.42)',
    support: 'YES',
    maxBet: '50',
    redemptionSpeed: 'In 20m',
    vipHost: 'YES',
    cashback: '7%',
  },
  {
    level: 8,
    name: 'RUBY',
    minPoints: 60000,
    titleColor: '#FF5255',
    glow: '0 0 34px rgba(255,82,85,0.44)',
    support: 'YES',
    maxBet: '100',
    redemptionSpeed: 'In 10m',
    vipHost: 'YES',
    cashback: '10%',
  },
  {
    level: 9,
    name: 'TANZANITE',
    minPoints: 120000,
    titleColor: '#5269FF',
    glow: '0 0 36px rgba(82,105,255,0.48)',
    support: 'YES',
    maxBet: '150',
    redemptionSpeed: 'In 5m',
    vipHost: 'YES',
    cashback: '12%',
  },
]

function getNumber(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function getOptionalNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

function getRecord(value: unknown) {
  return typeof value === 'object' && value && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function getFirstNumber(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = getOptionalNumber(record[key])
    if (value !== null) return value
  }

  return null
}

export function normalizeVipTierRemoteConfig(value: unknown): VipTierRemoteConfig | null {
  const record = getRecord(value)
  if (!record) return null

  const lv = getFirstNumber(record, ['lv', 'level', 'vip_level', 'vipLevel'])
  if (lv === null || lv < 0) return null

  const tier: VipTierRemoteConfig = { lv: Math.trunc(lv) }
  const convertRate = getFirstNumber(record, ['convert_rate', 'convertRate'])
  const minWithdraw = getFirstNumber(record, ['mini_withdraw', 'miniWithdraw', 'min_withdraw', 'minWithdraw'])
  const nextExp = getFirstNumber(record, ['next_exp', 'nextExp'])
  const withdrawFeeRate = getFirstNumber(record, ['withdrawFeeRate', 'withdraw_fee_rate'])
  const withdrawFixFee = getFirstNumber(record, ['withdrawFixFee', 'withdraw_fix_fee'])

  if (convertRate !== null) tier.convert_rate = convertRate
  if (minWithdraw !== null) tier.mini_withdraw = minWithdraw
  if (nextExp !== null) tier.next_exp = nextExp
  if (withdrawFeeRate !== null) tier.withdrawFeeRate = withdrawFeeRate
  if (withdrawFixFee !== null) tier.withdrawFixFee = withdrawFixFee

  if (Array.isArray(record.reward)) {
    tier.reward = record.reward
      .map(item => {
        const rewardRecord = getRecord(item)
        if (!rewardRecord) return null

        const num = getFirstNumber(rewardRecord, ['num', 'amount'])
        const type = getFirstNumber(rewardRecord, ['type', 'reward_type', 'rewardType'])
        return num !== null && type !== null ? { num, type } : null
      })
      .filter((item): item is VipRewardConfig => Boolean(item))
  }

  return tier
}

export function normalizeVipTierRemoteConfigList(value: unknown) {
  if (!Array.isArray(value)) return []

  return value
    .map(normalizeVipTierRemoteConfig)
    .filter((item): item is VipTierRemoteConfig => Boolean(item))
}

export function mergeVipTierConfig(remoteVipList: VipTierRemoteConfig[] = []) {
  const remoteByLevel = new Map(remoteVipList.map(item => [item.lv, item]))
  const nextExps = VIP_TIER_DISPLAY_CONFIG.map((displayTier, index) => {
    const remoteTier = remoteByLevel.get(displayTier.level)
    const nextDisplayTier = VIP_TIER_DISPLAY_CONFIG[index + 1]
    const fallbackNextExp = nextDisplayTier?.minPoints ?? 0

    return getNumber(remoteTier?.next_exp, fallbackNextExp)
  })

  return VIP_TIER_DISPLAY_CONFIG.map((displayTier, index) => {
    const remoteTier = remoteByLevel.get(displayTier.level)
    const nextExp = nextExps[index] ?? 0
    const minPoints = index === 0 ? 0 : nextExps[index - 1] ?? displayTier.minPoints

    return {
      ...displayTier,
      convertRate: getNumber(remoteTier?.convert_rate, 0),
      minPoints,
      minWithdraw: getNumber(remoteTier?.mini_withdraw, 0),
      nextExp,
      reward: remoteTier?.reward?.length ? remoteTier.reward : [],
      withdrawFeeRate: getNumber(remoteTier?.withdrawFeeRate, 0),
      withdrawFixFee: getNumber(remoteTier?.withdrawFixFee, 0),
    }
  })
}

export const DEFAULT_VIP_TIER_LIST: VipTierCard[] = mergeVipTierConfig()
