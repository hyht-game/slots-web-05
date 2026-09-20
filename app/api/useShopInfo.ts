import { isVisibleRewardType } from '~/constants/reward-types'
import type { PurchaseOffer } from '~/mock/purchase'
import { REWARD_TYPE } from '~/constants/reward-types'
import { normalizeApiCurrencyAmount } from '~/lib/utils'

interface ShopReward {
  num?: number | string
  type?: number | string
}

interface ShopProduct {
  activity_name?: string
  available?: boolean
  display_name?: string
  extra_reward_available?: boolean
  extra_reward_claimed?: boolean
  extra_rewards?: ShopReward[]
  id?: number | string
  name?: string
  package_name?: string
  price?: number | string
  product_name?: string
  promotion_name?: string
  rawPrice?: number | string
  rewards?: ShopReward[]
  title?: string
}

interface StaticShopProduct {
  extra_reward?: ShopReward[]
  id?: number | string
  price?: number | string
  reward?: ShopReward[]
}

interface ShopInfoResponseData {
  info?: {
    extraRewardClaimed?: boolean
    extra_reward_claimed?: boolean
  }
}

export interface ShopInfo {
  extraRewardClaimed: boolean
  offers: PurchaseOffer[]
  products: ShopProduct[]
  source: 'static'
  userKey: string
}

const STATIC_SHOP_CONFIG_FILE = 'tbshop.json'
const shopInfoRequests = new Map<string, Promise<ShopInfo>>()

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function getInteger(value: unknown) {
  const numberValue = getNumber(value)
  return numberValue === null ? null : Math.trunc(numberValue)
}

function getString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function formatAmount(value: number | null) {
  if (value === null) return '0'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

function formatPrice(value: unknown) {
  const price = getNumber(value)
  if (price === null) return '$0'
  return `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(price)}`
}

function getRewardAmount(rewards: ShopReward[] | undefined, type: number) {
  const reward = rewards?.find(item => getNumber(item.type) === type)
  return getNumber(reward?.num)
}

function normalizeShopReward(reward: ShopReward): ShopReward {
  const rewardType = getNumber(reward.type)
  const rewardAmount = getNumber(reward.num)
  const shouldNormalizeAmount = rewardType === REWARD_TYPE.GC
    || rewardType === REWARD_TYPE.SC

  return {
    ...reward,
    num: shouldNormalizeAmount ? normalizeApiCurrencyAmount(rewardAmount) ?? undefined : reward.num,
  }
}

function normalizeShopProductCurrencyAmounts(product: ShopProduct, options: { normalizePrice?: boolean } = {}): ShopProduct {
  const rawPrice = product.rawPrice ?? product.price
  const price = options.normalizePrice ? normalizeApiCurrencyAmount(getNumber(product.price)) : null

  return {
    ...product,
    extra_rewards: Array.isArray(product.extra_rewards) ? product.extra_rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeShopReward) : product.extra_rewards,
    price: options.normalizePrice && price !== null ? price : product.price,
    rawPrice,
    rewards: Array.isArray(product.rewards) ? product.rewards.filter(reward => isVisibleRewardType(reward.type)).map(normalizeShopReward) : product.rewards,
  }
}

function getRewardTypeLabel(type: unknown) {
  const rewardType = getNumber(type)
  if (rewardType === REWARD_TYPE.GC) return 'GC'
  if (rewardType === REWARD_TYPE.SC) return 'SC'
  return ''
}

function formatRewardLabel(reward: ShopReward) {
  const amount = getNumber(reward.num)
  const rewardType = getNumber(reward.type)
  const typeLabel = getRewardTypeLabel(rewardType)
  if (amount === null) return ''

  return [formatAmount(amount), typeLabel].filter(Boolean).join(' ')
}

function formatExtraRewardLabel(rewards: ShopReward[]) {
  const rewardLabel = rewards
    .map(formatRewardLabel)
    .filter(Boolean)
    .join(' + ')

  return rewardLabel ? `+${rewardLabel}` : ''
}

function getExtraRewards(product: ShopProduct) {
  return product.extra_reward_available === true && Array.isArray(product.extra_rewards)
    ? product.extra_rewards
    : []
}

function getOfferKind(extraRewardLabel: string): PurchaseOffer['kind'] {
  return extraRewardLabel ? 'featured' : 'standard'
}

function getProductName(product: ShopProduct, index: number) {
  return getString(product.activity_name)
    || getString(product.promotion_name)
    || getString(product.product_name)
    || getString(product.package_name)
    || getString(product.display_name)
    || getString(product.title)
    || getString(product.name)
    || (index === 0 ? 'NEW PLAYER GIFT' : 'BEST DEAL')
}

function getFeaturedBadge(product: ShopProduct, index: number) {
  return getProductName(product, index)
}

function normalizeShopProduct(product: ShopProduct, index: number): PurchaseOffer {
  const rewards = Array.isArray(product.rewards) ? product.rewards : []
  const extraRewards = getExtraRewards(product)
  const gcAmount = getRewardAmount(rewards, REWARD_TYPE.GC)
  const scAmount = getRewardAmount(rewards, REWARD_TYPE.SC)
  const bonusGcAmount = getRewardAmount(extraRewards, REWARD_TYPE.GC)
  const bonusScAmount = getRewardAmount(extraRewards, REWARD_TYPE.SC)
  const extraRewardLabel = formatExtraRewardLabel(extraRewards)
  const kind = getOfferKind(extraRewardLabel)
  const sourceOrderId = getInteger(product.id)
  const price = getNumber(product.price)
  const rawPrice = getNumber(product.rawPrice ?? product.price)

  return {
    id: `shop-product-${product.id ?? index}`,
    bonusGcAmount: bonusGcAmount && bonusGcAmount > 0 ? formatAmount(bonusGcAmount) : undefined,
    bonusScAmount: bonusScAmount && bonusScAmount > 0 ? formatAmount(bonusScAmount) : undefined,
    kind,
    featuredBadge: kind === 'featured' ? getFeaturedBadge(product, index) : undefined,
    promoLabel: extraRewardLabel || undefined,
    rawPrice: rawPrice ?? undefined,
    scAmount: formatAmount(scAmount),
    sourceOrderId: sourceOrderId ?? undefined,
    gcAmount: formatAmount(gcAmount),
    title: `VIP+${formatAmount(rawPrice)}`,
    price: formatPrice(product.price),
  }
}

function sortPurchaseOffers(offers: PurchaseOffer[]) {
  return [...offers].sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === 'featured' ? -1 : 1
    if (left.kind !== 'featured') return 0

    const leftPrice = getNumber(left.rawPrice ?? left.price) ?? 0
    const rightPrice = getNumber(right.rawPrice ?? right.price) ?? 0
    return rightPrice - leftPrice
  })
}

function normalizeStaticShopProduct(product: StaticShopProduct): ShopProduct {
  const extraRewards = Array.isArray(product.extra_reward) ? product.extra_reward : []

  return {
    id: product.id,
    price: product.price,
    rewards: Array.isArray(product.reward) ? product.reward : [],
    extra_rewards: extraRewards,
    extra_reward_available: extraRewards.length > 0,
    available: true,
  }
}

function applyExtraRewardClaimed(product: ShopProduct, extraRewardClaimed: boolean): ShopProduct {
  if (!extraRewardClaimed) return product

  return {
    ...product,
    extra_reward_available: false,
    extra_reward_claimed: true,
    extra_rewards: [],
  }
}

function normalizeStaticShopInfo(data: unknown, userKey = '', extraRewardClaimed = false): ShopInfo {
  const products = Array.isArray(data)
    ? data
        .map(item => normalizeStaticShopProduct(item as StaticShopProduct))
        .map(product => normalizeShopProductCurrencyAmounts(product, { normalizePrice: true }))
        .map(product => applyExtraRewardClaimed(product, extraRewardClaimed))
    : []

  return {
    extraRewardClaimed,
    offers: sortPurchaseOffers(products
      .filter(product => product.available !== false)
      .map(normalizeShopProduct)),
    products,
    source: 'static',
    userKey,
  }
}

export function useShopInfo() {
  const { authUserKey } = useAuth()
  const { buildPackageVersionedConfigFile, packageConfig, refreshPackageConfig } = useGameConfig()
  const { game } = useApiRequest()
  const shopInfo = useState<ShopInfo | null>('player-shop-info', () => null)
  const shopInfoPending = useState('player-shop-info-pending', () => false)
  const shopInfoError = useState<string | null>('player-shop-info-error', () => null)

  async function fetchStaticShopInfo() {
    const nextPackageConfig = await refreshPackageConfig()
    // 商品列表现在来自静态配置，下面的接口只判断是否需要隐藏优惠。
    const shopConfigFile = buildPackageVersionedConfigFile(nextPackageConfig, 'tbshop', 'shop')
      || buildPackageVersionedConfigFile(packageConfig.value, 'tbshop', 'shop')
      || STATIC_SHOP_CONFIG_FILE

    return await $fetch<unknown>('/api/config/asset', {
      query: { path: shopConfigFile },
    })
  }

  async function fetchShopRuntimeInfo(userKey: string) {
    if (!userKey) return { extraRewardClaimed: false }

    // 登录后的运行时状态会在首充后关闭所有额外奖励视觉。
    const response = await game.post<ApiEnvelope<ShopInfoResponseData>>('/player/shop/info')

    return {
      extraRewardClaimed: response.data?.info?.extraRewardClaimed === true
        || response.data?.info?.extra_reward_claimed === true,
    }
  }

  async function refreshShopInfo() {
    const requestUserKey = authUserKey.value
    const requestKey = requestUserKey || '__guest__'
    const pendingRequest = shopInfoRequests.get(requestKey)
    if (pendingRequest) return await pendingRequest

    shopInfoPending.value = true
    shopInfoError.value = null

    const request = (async () => {
      const [staticShopInfo, runtimeShopInfo] = await Promise.all([
        fetchStaticShopInfo(),
        fetchShopRuntimeInfo(requestUserKey),
      ])
      const nextShopInfo = normalizeStaticShopInfo(staticShopInfo, requestUserKey, runtimeShopInfo.extraRewardClaimed)

      if (requestUserKey !== authUserKey.value) return nextShopInfo
      shopInfo.value = nextShopInfo
      return nextShopInfo
    })()
    shopInfoRequests.set(requestKey, request)

    try {
      return await request
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load shop information.')
      if (requestUserKey === authUserKey.value) shopInfoError.value = message
      throw new Error(message)
    } finally {
      shopInfoRequests.delete(requestKey)
      shopInfoPending.value = shopInfoRequests.size > 0
    }
  }

  return {
    refreshShopInfo,
    shopInfo,
    shopInfoError,
    shopInfoPending,
  }
}
