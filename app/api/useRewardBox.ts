import type { HeaderWalletType } from '~/composables/useHeaderWallet'
import { normalizeApiCurrencyAmount } from '~/lib/utils'
import type { User } from '~/mock/user'

type ApiRecord = Record<string, unknown>

interface RewardBoxReward {
  num?: number | string
  type?: number | string
}

interface RewardBoxClaimedReward {
  payin_amount?: number | string
  payin_currency?: string
  payin_order_created_at?: number | string
  payin_order_id?: number | string
  payinAmount?: number | string
  payinCurrency?: string
  payinOrderCreatedAt?: number | string
  payinOrderId?: number | string
  reward_id?: number | string
  rewards?: RewardBoxReward[]
  source?: number | string
  source_id?: number | string
}

interface RewardBoxWallet {
  cash_out?: number | string
  deposit?: number | string
  first_purchase_at?: number | string
  firstPurchaseAt?: number | string
  gold?: number | string
  redeemable?: number | string
  purchase_count?: number | string
  purchaseCount?: number | string
}

interface RewardBoxPayload {
  purchase_count?: number | string
  purchaseCount?: number | string
  rewards?: RewardBoxClaimedReward[]
  wallet?: RewardBoxWallet
}

export interface RewardBoxSnapshot {
  cashOutBalance?: number
  redeemableBalance?: number
  rewards: RewardBoxClaimedReward[]
  user?: Partial<User>
  wallet?: Partial<Record<HeaderWalletType, number>>
}

interface ClaimRewardBoxOptions {
  animate?: boolean
  force?: boolean
  onAnimatedRewardsClaimed?: () => void
  onlyWhenDirty?: boolean
  showOriginBase?: boolean
  silent?: boolean
  userKey?: string
}

function getRecord(value: unknown): ApiRecord | null {
  return typeof value === 'object' && value && !Array.isArray(value) ? value as ApiRecord : null
}

function pickRecord(record: ApiRecord | null, keys: string[]) {
  if (!record) return null

  for (const key of keys) {
    const nextRecord = getRecord(record[key])
    if (nextRecord) return nextRecord
  }

  return null
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function getScalarString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function getFirstNumber(record: ApiRecord | null, keys: string[]) {
  if (!record) return null

  for (const key of keys) {
    const value = getNumber(record[key])
    if (value !== null) return value
  }

  return null
}

function findFirstNumberInPayload(record: ApiRecord | null, keys: string[]): number | null {
  if (!record) return null

  const ownValue = getFirstNumber(record, keys)
  if (ownValue !== null) return ownValue

  for (const wrapperKey of ['data', 'info', 'result', 'rewardbox', 'rewardBox', 'wallet']) {
    const childValue = findFirstNumberInPayload(getRecord(record[wrapperKey]), keys)
    if (childValue !== null) return childValue
  }

  return null
}

function parseRewardBoxPayload(data: unknown): RewardBoxPayload {
  const record = getRecord(data)
  if (!record) return {}

  return (pickRecord(record, ['info', 'result', 'rewardbox', 'rewardBox']) || record) as RewardBoxPayload
}

function normalizeRewardBoxReward(reward: RewardBoxReward): RewardBoxReward {
  const rewardAmount = normalizeApiCurrencyAmount(getNumber(reward.num))

  return {
    ...reward,
    num: rewardAmount ?? reward.num,
  }
}

function normalizeClaimedReward(reward: RewardBoxClaimedReward): RewardBoxClaimedReward {
  return {
    ...reward,
    rewards: Array.isArray(reward.rewards) ? reward.rewards.map(normalizeRewardBoxReward) : reward.rewards,
  }
}

function parseRewardBoxSnapshot(data: unknown): RewardBoxSnapshot {
  const record = getRecord(data)
  const payload = parseRewardBoxPayload(data)
  const walletRecord = getRecord(payload.wallet)
  const gcBalance = normalizeApiCurrencyAmount(getNumber(walletRecord?.gold))
  const scBalance = normalizeApiCurrencyAmount(getNumber(walletRecord?.deposit))
  const cashOutBalance = normalizeApiCurrencyAmount(getNumber(walletRecord?.cash_out))
  const redeemableBalance = normalizeApiCurrencyAmount(getNumber(walletRecord?.redeemable))
  const firstPurchaseAt = getScalarString(walletRecord?.first_purchase_at)
    || getScalarString(walletRecord?.firstPurchaseAt)
    || getScalarString(walletRecord?.first_purchase_time)
    || getScalarString(walletRecord?.firstPurchaseTime)
  const purchaseCount = getFirstNumber(walletRecord, ['purchase_count', 'purchaseCount'])
    ?? getFirstNumber(payload as ApiRecord, ['purchase_count', 'purchaseCount'])
    ?? findFirstNumberInPayload(record, ['purchase_count', 'purchaseCount'])
  const wallet: Partial<Record<HeaderWalletType, number>> = {}
  const userPatch: Partial<User> = {}

  if (gcBalance !== null) {
    wallet.GC = gcBalance
    userPatch.balance = gcBalance
  }

  if (scBalance !== null) {
    wallet.SC = scBalance
    userPatch.scBalance = scBalance
  }


  if (purchaseCount !== null) {
    userPatch.purchaseCount = Math.max(0, Math.trunc(purchaseCount))
  }

  if (firstPurchaseAt) {
    userPatch.firstPurchaseAt = firstPurchaseAt
  }

  return {
    cashOutBalance: cashOutBalance ?? undefined,
    redeemableBalance: redeemableBalance ?? undefined,
    rewards: Array.isArray(payload.rewards) ? payload.rewards.map(normalizeClaimedReward) : [],
    user: Object.keys(userPatch).length ? userPatch : undefined,
    wallet: Object.keys(wallet).length ? wallet : undefined,
  }
}

const rewardBoxClaimRequests = new Map<string, Promise<RewardBoxSnapshot>>()

export function useRewardBox() {
  const { game } = useApiRequest()
  const { authUserKey, mergeAuthUserPatch } = useAuth()
  const { consumePlayerDataRefresh, shouldRefreshPlayerData } = usePlayerDataRefreshGate()
  const { setWalletBalances } = useHeaderWallet()
  const rewardBoxPending = useState('player-reward-box-pending', () => false)
  const rewardBoxError = useState<string | null>('player-reward-box-error', () => null)
  const lastRewardBoxSnapshot = useState<RewardBoxSnapshot | null>('player-reward-box-snapshot', () => null)

  function getCurrentUserKey() {
    return authUserKey.value
  }

  async function applyRewardBoxSnapshot(snapshot: RewardBoxSnapshot, options: { animate?: boolean; showOriginBase?: boolean; updatedAt?: number; userKey?: string } = {}) {
    if (options.userKey && options.userKey !== getCurrentUserKey()) {
      return snapshot
    }

    if (snapshot.wallet) {
      // 奖励箱沿用统一飞币动画，保留显式基座开关给特殊预览场景。
      await setWalletBalances(snapshot.wallet, {
        animate: options.animate,
        showOriginBase: options.showOriginBase,
        updatedAt: options.updatedAt,
      })
    }

    if (snapshot.user && Object.keys(snapshot.user).length) {
      mergeAuthUserPatch(snapshot.user)
    }

    lastRewardBoxSnapshot.value = snapshot
    return snapshot
  }

  async function claimRewardBox(options: ClaimRewardBoxOptions = {}) {
    if (options.onlyWhenDirty && !shouldRefreshPlayerData({ consume: false, force: options.force, scope: 'rewardbox' })) {
      return lastRewardBoxSnapshot.value || {
        rewards: [],
      }
    }

    const requestUserKey = options.userKey || getCurrentUserKey()
    const requestKey = requestUserKey || '__anonymous__'
    const pendingRequest = rewardBoxClaimRequests.get(requestKey)
    if (pendingRequest) return await pendingRequest

    rewardBoxPending.value = true
    rewardBoxError.value = null

    const requestStartedAt = Date.now()
    const request = (async () => {
      const response = await game.post<ApiEnvelope<RewardBoxPayload>>('/player/rewardbox/claim', undefined, { silent: options.silent })
      const payload = parseRewardBoxPayload(response.data)
      // 领取和普通刷新都默认使用新手奖励的无基座飞币效果。
      const hasClaimedRewards = Array.isArray(payload.rewards) && payload.rewards.length > 0
      const snapshot = await applyRewardBoxSnapshot(parseRewardBoxSnapshot(response.data), {
        animate: options.animate === true && hasClaimedRewards,
        showOriginBase: options.showOriginBase ?? false,
        updatedAt: requestStartedAt,
        userKey: requestUserKey,
      })
      if (options.animate === true && hasClaimedRewards) options.onAnimatedRewardsClaimed?.()
      if (options.onlyWhenDirty) consumePlayerDataRefresh('rewardbox')
      return snapshot
    })()
    rewardBoxClaimRequests.set(requestKey, request)

    try {
      return await request
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to claim rewards.')
      rewardBoxError.value = message
      throw new Error(message)
    } finally {
      rewardBoxClaimRequests.delete(requestKey)
      rewardBoxPending.value = rewardBoxClaimRequests.size > 0
    }
  }

  function clearRewardBoxSnapshot() {
    lastRewardBoxSnapshot.value = null
    rewardBoxError.value = null
    rewardBoxPending.value = false
    rewardBoxClaimRequests.clear()
  }

  return {
    claimRewardBox,
    clearRewardBoxSnapshot,
    lastRewardBoxSnapshot,
    rewardBoxError,
    rewardBoxPending,
  }
}
