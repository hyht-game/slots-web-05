import { isVisibleRewardType } from '~/constants/reward-types'
import type { HeaderWalletType } from '~/composables/useHeaderWallet'
import { REWARD_TYPE } from '~/constants/reward-types'
import { saveTrackingContext } from '~/lib/tracking'
import { normalizeApiCurrencyAmount } from '~/lib/utils'
import type { User } from '~/mock/user'

type ApiRecord = Record<string, unknown>

// enter-hall / reward-claim 等接口统一整理后的大厅快照，供页面同步钱包、用户、活动和配置数据。
interface PlayerHallSnapshot {
  // 后端 claimed_reward_types，包含 1 时表示下载奖励已领取。
  claimedRewardTypes?: number[]
  // 接口原始业务数据，保留给活动模块继续解析 open、倒计时等字段。
  data?: ApiRecord
  // 游戏配置文件名，后端可能通过大厅接口动态下发。
  gamesConfigFile?: string
  // 从大厅数据中解析出的用户补丁，只合并接口里实际返回的字段。
  user?: Partial<User>
  // 钱包余额快照，统一转换成前端展示金额。
  wallet?: Partial<Record<HeaderWalletType, number>>
}

// 进入大厅接口参数：silent 控制是否静默报错，userKey 用来避免旧账号请求覆盖新账号状态。
interface EnterHallOptions {
  silent?: boolean
  userKey?: string
}

// 主动领取奖励接口参数，type 对应后端奖励类型；下载奖励固定传 1。
interface ClaimRewardOptions {
  silent?: boolean
  type: number
  userKey?: string
}

// /player/reward/claim 返回的单个奖励项，num 是数量，type 是 GC/SC 等奖励类型。
export interface ClaimRewardItem {
  num?: number | string
  type?: number | string
}

// 主动领取奖励接口的前端结果：既返回奖励明细，也返回同步后的大厅快照。
export interface ClaimRewardResult {
  rewards: ClaimRewardItem[]
  snapshot: PlayerHallSnapshot
}

// VIP 接口整理后的展示数据，兼容后端不同命名格式后统一给 Header/Profile/VIP 页使用。
export interface PlayerVipInfo {
  // 当前 VIP 积分。
  currentExp?: number
  // 当前 VIP 等级。
  lv?: number
  // 后端可选的进度文案。
  vipProgressLabel?: string
  // 当前等级进度百分比，已统一到 0-100。
  vipProgressPercent?: number
}

// 获取 VIP 信息的控制参数，用于处理静默刷新、脏数据刷新和账号切换保护。
interface RefreshPlayerVipOptions {
  force?: boolean
  onlyWhenDirty?: boolean
  silent?: boolean
  userKey?: string
}

const DEFAULT_PLAYER_VIP_INFO: PlayerVipInfo = {
  currentExp: 0,
  lv: 0,
  vipProgressPercent: 0,
}

const enterHallRequests = new Map<string, Promise<PlayerHallSnapshot>>()
const playerVipRequests = new Map<string, Promise<PlayerVipInfo>>()
const claimRewardRequests = new Map<string, Promise<ClaimRewardResult>>()
const INSTALL_REWARD_CLAIM_TYPE = 1
const VIP_CONTAINER_KEYS = ['vip', 'vip_info', 'vipInfo', 'player_vip', 'playerVip', 'level_info', 'levelInfo']
const VIP_WRAPPER_KEYS = ['data', 'info', 'result']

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

function getString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function getScalarString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function getFirstNumber(record: ApiRecord | null, keys: string[]) {
  if (!record) return null

  for (const key of keys) {
    const value = getNumber(record[key])
    if (value !== null) return value
  }

  return null
}

function getNumberArray(value: unknown) {
  if (!Array.isArray(value)) return null

  const numbers = value
    .map(item => getNumber(item))
    .filter((item): item is number => item !== null)
    .map(item => Math.trunc(item))

  return numbers.length ? numbers : []
}

function getFirstNumberArray(record: ApiRecord | null, keys: string[]) {
  if (!record) return undefined

  for (const key of keys) {
    const value = getNumberArray(record[key])
    if (value) return value
  }

  return undefined
}

function normalizeVipLevel(value: number | null) {
  if (value === null) return null
  return Math.min(9, Math.max(0, Math.trunc(value)))
}

function getFirstString(record: ApiRecord | null, keys: string[]) {
  if (!record) return ''

  for (const key of keys) {
    const value = getString(record[key])
    if (value) return value
  }

  return ''
}

function normalizeProgressPercent(value: number | null) {
  if (value === null) return undefined
  return Math.min(100, Math.max(0, value > 1 ? value : value * 100))
}

function parseWallet(data: ApiRecord): Partial<Record<HeaderWalletType, number>> | undefined {
  const walletRecord = pickRecord(data, ['wallet', 'balance', 'balances', 'coin', 'coins']) || data
  const gcBalance = getFirstNumber(walletRecord, ['gold', 'gc', 'GC', 'gc_balance', 'gcBalance', 'gold_coin', 'goldCoin', 'gold_coins', 'goldCoins', 'coin_balance', 'coinBalance', 'balance'])
  const scBalance = getFirstNumber(walletRecord, ['deposit', 'sc', 'SC', 'sc_balance', 'scBalance', 'sweep_coin', 'sweepCoin', 'sweep_coins', 'sweepCoins'])
  const wallet: Partial<Record<HeaderWalletType, number>> = {}

  if (gcBalance !== null) wallet.GC = normalizeApiCurrencyAmount(gcBalance)
  if (scBalance !== null) wallet.SC = normalizeApiCurrencyAmount(scBalance)
  return Object.keys(wallet).length ? wallet : undefined
}

function parseGamesConfigFile(data: ApiRecord) {
  return getFirstString(data, [
    'games_config_file',
    'gamesConfigFile',
    'game_config_file',
    'gameConfigFile',
    'games_file',
    'gamesFile',
  ])
}

function parseVipRecord(vipRecord: ApiRecord): PlayerVipInfo {
  const lv = normalizeVipLevel(getFirstNumber(vipRecord, ['lv', 'vip_level', 'vipLevel', 'level']))
  const currentExp = getFirstNumber(vipRecord, ['current_exp', 'currentExp', 'exp', 'points', 'vip_exp', 'vipExp'])
  const vipProgressLabel = getFirstString(vipRecord, ['vip_progress_label', 'vipProgressLabel', 'progress_label', 'progressLabel'])
  const vipProgressPercent = normalizeProgressPercent(getFirstNumber(vipRecord, ['vip_progress_percent', 'vipProgressPercent', 'progress_percent', 'progressPercent', 'percent', 'rate']))
  const vipInfo: PlayerVipInfo = {}

  vipInfo.lv = lv ?? 0
  vipInfo.currentExp = currentExp ?? 0
  if (vipProgressLabel) vipInfo.vipProgressLabel = vipProgressLabel
  if (vipProgressPercent !== undefined) vipInfo.vipProgressPercent = vipProgressPercent
  return vipInfo
}

function parseVip(data: ApiRecord): PlayerVipInfo {
  const vipRecord = findVipRecord(data) || pickRecord(data, VIP_WRAPPER_KEYS) || data
  return parseVipRecord(vipRecord)
}

function findVipRecord(value: unknown, depth = 0, insideVipContainer = false): ApiRecord | null {
  if (depth > 4) return null

  if (Array.isArray(value)) {
    for (const item of value) {
      const record = findVipRecord(item, depth + 1, insideVipContainer)
      if (record) return record
    }

    return null
  }

  const record = getRecord(value)
  if (!record) return null
  if (hasVipSpecificFields(record) || (insideVipContainer && hasVipContainerFields(record))) return record

  for (const key of VIP_CONTAINER_KEYS) {
    const nestedRecord = findVipRecord(record[key], depth + 1, true)
    if (nestedRecord) return nestedRecord
  }

  for (const key of VIP_WRAPPER_KEYS) {
    const nestedRecord = findVipRecord(record[key], depth + 1, insideVipContainer)
    if (nestedRecord) return nestedRecord
  }

  return null
}

function hasVipSpecificFields(record: ApiRecord) {
  return [
    'current_exp',
    'currentExp',
    'lv',
    'vip_level',
    'vipLevel',
    'vip_exp',
    'vipExp',
    'vip_progress_label',
    'vipProgressLabel',
    'vip_progress_percent',
    'vipProgressPercent',
  ].some(key => record[key] !== undefined)
}

function hasVipContainerFields(record: ApiRecord) {
  return [
    'current_exp',
    'currentExp',
    'exp',
    'level',
    'lv',
    'points',
    'vip_level',
    'vipLevel',
    'vip_exp',
    'vipExp',
    'vip_progress_label',
    'vipProgressLabel',
    'vip_progress_percent',
    'vipProgressPercent',
  ].some(key => record[key] !== undefined)
}

function parseUser(data: ApiRecord): Partial<User> | undefined {
  const userRecord = pickRecord(data, ['user', 'player', 'profile', 'account', 'user_info', 'userInfo']) || data
  const userPatch: Partial<User> = {}
  const id = getScalarString(userRecord.user_id) || getScalarString(userRecord.player_id) || getScalarString(userRecord.id)
  const accountId = getScalarString(userRecord.account_id) || getScalarString(userRecord.accountId) || getScalarString(userRecord.uid) || id
  const username = getFirstString(userRecord, ['username', 'display_name', 'displayName', 'nickname', 'name'])
  const email = getFirstString(userRecord, ['email'])
  const avatar = getFirstString(userRecord, ['avatar', 'avatar_url', 'avatarUrl', 'photo_url', 'photoUrl'])
  const firstPurchaseAt = getScalarString(userRecord.first_purchase_at)
    || getScalarString(userRecord.firstPurchaseAt)
    || getScalarString(userRecord.first_purchase_time)
    || getScalarString(userRecord.firstPurchaseTime)
  const purchaseCount = getFirstNumber(userRecord, ['purchase_count', 'purchaseCount'])
  const wallet = parseWallet(userRecord)

  if (id) userPatch.id = id
  if (accountId) userPatch.accountId = accountId
  if (username) userPatch.username = username
  if (email) userPatch.email = email
  if (avatar) userPatch.avatar = avatar
  if (firstPurchaseAt) userPatch.firstPurchaseAt = firstPurchaseAt
  if (purchaseCount !== null) userPatch.purchaseCount = Math.max(0, Math.trunc(purchaseCount))
  if (wallet?.GC !== undefined) userPatch.balance = wallet.GC
  if (wallet?.SC !== undefined) userPatch.scBalance = wallet.SC
  return Object.keys(userPatch).length ? userPatch : undefined
}

function parseHallSnapshot(data: unknown): PlayerHallSnapshot {
  const record = getRecord(data)
  if (!record) return {}

  const payloadRecord = pickRecord(record, ['info', 'result', 'hall', 'player_hall', 'playerHall']) || record
  const walletRecord = getRecord(payloadRecord.wallet)
  const wallet = parseWallet(payloadRecord)
  const walletFirstPurchaseAt = getScalarString(walletRecord?.first_purchase_at)
    || getScalarString(walletRecord?.firstPurchaseAt)
    || getScalarString(walletRecord?.first_purchase_time)
    || getScalarString(walletRecord?.firstPurchaseTime)
  const walletPurchaseCount = getFirstNumber(walletRecord, ['purchase_count', 'purchaseCount'])
  const user = {
    ...parseUser(record),
    ...parseUser(payloadRecord),
    ...(wallet?.GC !== undefined ? { balance: wallet.GC } : {}),
    ...(wallet?.SC !== undefined ? { scBalance: wallet.SC } : {}),
    ...(walletFirstPurchaseAt ? { firstPurchaseAt: walletFirstPurchaseAt } : {}),
    ...(walletPurchaseCount !== null ? { purchaseCount: Math.max(0, Math.trunc(walletPurchaseCount)) } : {}),
  }

  return {
    claimedRewardTypes: getFirstNumberArray(record, ['claimed_reward_types', 'claimedRewardTypes'])
      ?? getFirstNumberArray(payloadRecord, ['claimed_reward_types', 'claimedRewardTypes']),
    data: payloadRecord,
    gamesConfigFile: parseGamesConfigFile(payloadRecord) || parseGamesConfigFile(record) || undefined,
    user: Object.keys(user).length ? user : undefined,
    wallet,
  }
}

function normalizeClaimRewardItem(reward: ClaimRewardItem): ClaimRewardItem {
  const rewardType = getNumber(reward.type)
  const rewardAmount = getNumber(reward.num)
  const shouldNormalizeAmount = rewardType === REWARD_TYPE.GC
    || rewardType === REWARD_TYPE.SC

  return {
    ...reward,
    num: shouldNormalizeAmount ? normalizeApiCurrencyAmount(rewardAmount) ?? undefined : reward.num,
  }
}

function parseClaimRewardItems(data: unknown) {
  const record = getRecord(data)
  if (!record) return []

  const payloadRecord = pickRecord(record, ['info', 'result', 'reward', 'rewardInfo']) || record
  const rewardContainers = Array.isArray(payloadRecord.rewards) ? payloadRecord.rewards : []

  return rewardContainers
    .flatMap(item => {
      const rewardRecord = getRecord(item)
      if (!rewardRecord || !Array.isArray(rewardRecord.rewards)) return []
      return rewardRecord.rewards
        .filter((reward): reward is ClaimRewardItem => Boolean(reward && typeof reward === 'object'))
        .filter(reward => isVisibleRewardType(reward.type)).map(normalizeClaimRewardItem)
    })
}

export function usePlayerHall() {
  const { game } = useApiRequest()
  const { authToken, authUserKey, mergeAuthUserPatch } = useAuth()
  const { syncActivityInfoFromPayload } = useActivityInfo()
  const { consumePlayerDataRefresh, shouldRefreshPlayerData } = usePlayerDataRefreshGate()
  const { setWalletBalances } = useHeaderWallet()
  const { stageRewardWallet } = useNewUserReward()
  const enterHallPending = useState('player-enter-hall-pending', () => false)
  const enterHallError = useState<string | null>('player-enter-hall-error', () => null)
  const playerVipPending = useState('player-vip-pending', () => false)
  const playerVipError = useState<string | null>('player-vip-error', () => null)
  const playerVip = useState<PlayerVipInfo | null>('player-vip-info', () => null)
  const playerVipUserKey = useState<string>('player-vip-user-key', () => '')
  const playerVipLoadingUserKey = useState<string>('player-vip-loading-user-key', () => '')
  const gamesConfigFile = useState<string>('player-hall-games-config-file', () => '')
  const claimedRewardTypes = useState<number[]>('player-claimed-reward-types', () => [])
  const enterHallSyncedUserKey = useState<string>('player-enter-hall-synced-user-key', () => '')
  const hasClaimedInstallReward = computed(() => claimedRewardTypes.value.includes(INSTALL_REWARD_CLAIM_TYPE))

  function getCurrentUserKey() {
    return authUserKey.value
  }

  async function applyHallSnapshot(snapshot: PlayerHallSnapshot, options: { animateWallet?: boolean; updatedAt?: number; userKey?: string } = {}) {
    if (options.userKey && options.userKey !== getCurrentUserKey()) {
      return snapshot
    }

    // Apply the real player ID before wallet gating so the welcome reward record never falls back to a token-derived key.
    if (snapshot.user && Object.keys(snapshot.user).length) {
      mergeAuthUserPatch(snapshot.user)
    }

    if (snapshot.wallet) {
      const shouldWithholdNewUserReward = stageRewardWallet(getCurrentUserKey(), snapshot.wallet)
      const visibleWallet = shouldWithholdNewUserReward
        ? { ...snapshot.wallet, GC: 0, SC: 0 }
        : snapshot.wallet
      await setWalletBalances(visibleWallet, {
        animate: options.animateWallet === true,
        updatedAt: options.updatedAt,
      })
    }

    if (snapshot.gamesConfigFile !== undefined) {
      gamesConfigFile.value = snapshot.gamesConfigFile
    }

    if (snapshot.claimedRewardTypes !== undefined) {
      claimedRewardTypes.value = snapshot.claimedRewardTypes
    }

    if (snapshot.data) {
      syncActivityInfoFromPayload(snapshot.data)
    }

    return snapshot
  }

  async function enterHall(options: EnterHallOptions = {}) {
    const requestUserKey = options.userKey || getCurrentUserKey()
    const requestAuthToken = authToken.value
    const requestKey = requestUserKey || '__anonymous__'
    const pendingRequest = enterHallRequests.get(requestKey)
    if (pendingRequest) return await pendingRequest

    enterHallPending.value = true
    enterHallError.value = null

    const requestStartedAt = Date.now()
    const request = (async () => {
      const response = await game.post<ApiEnvelope>('/player/enter-hall', undefined, { silent: options.silent })
      assertApiSuccessResponse(response, 'Unable to enter hall.')
      saveTrackingContext(response.data)
      const snapshot = await applyHallSnapshot(parseHallSnapshot(response.data), {
        updatedAt: requestStartedAt,
        userKey: requestUserKey,
      })
      // 记录当前用户的大厅数据已经同步完成，客服等依赖大厅数据的模块会等这个标记后再初始化。
      const resolvedUserKey = getCurrentUserKey()
      if (requestUserKey && resolvedUserKey && requestAuthToken === authToken.value) {
        enterHallSyncedUserKey.value = resolvedUserKey
      }
      return snapshot
    })()
    enterHallRequests.set(requestKey, request)

    try {
      return await request
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to enter hall.')
      enterHallError.value = message
      throw new Error(message)
    } finally {
      enterHallRequests.delete(requestKey)
      enterHallPending.value = enterHallRequests.size > 0
    }
  }

  async function refreshPlayerVip(userKeyOrOptions: string | RefreshPlayerVipOptions = '') {
    const options = typeof userKeyOrOptions === 'string' ? { userKey: userKeyOrOptions } : userKeyOrOptions
    const userKey = options.userKey || ''
    const requestKey = userKey || '__anonymous__'

    if (options.onlyWhenDirty && !shouldRefreshPlayerData({ consume: false, force: options.force, scope: 'vip' })) {
      return playerVip.value || DEFAULT_PLAYER_VIP_INFO
    }

    if (!options.force && userKey && playerVipUserKey.value === userKey && playerVip.value) {
      return playerVip.value
    }

    const pendingRequest = playerVipRequests.get(requestKey)
    if (pendingRequest) {
      return await pendingRequest
    }

    playerVipPending.value = true
    playerVipError.value = null
    playerVipLoadingUserKey.value = userKey

    const request = (async () => {
      const response = await game.post<ApiEnvelope>('/player/vip', undefined, { silent: options.silent })
      assertApiSuccessResponse(response, 'Unable to load VIP information.')
      const vipInfo = parseVip(getRecord(response.data) || getRecord(response) || {})

      const nextVipInfo = {
        ...DEFAULT_PLAYER_VIP_INFO,
        ...(playerVip.value || {}),
        ...vipInfo,
      }

      if (userKey && playerVipLoadingUserKey.value !== userKey) {
        return nextVipInfo
      }

      playerVip.value = nextVipInfo
      playerVipUserKey.value = userKey
      if (options.onlyWhenDirty) consumePlayerDataRefresh('vip')
      return nextVipInfo
    })()

    playerVipRequests.set(requestKey, request)

    try {
      return await request
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load VIP information.')
      if (!userKey || playerVipLoadingUserKey.value === userKey) {
        playerVipError.value = message
      }
      throw new Error(message)
    } finally {
      if (!userKey || playerVipLoadingUserKey.value === userKey) {
        playerVipPending.value = false
        playerVipLoadingUserKey.value = ''
        playerVipRequests.delete(requestKey)
      }
    }
  }

  function clearPlayerVip() {
    playerVip.value = null
    playerVipError.value = null
    playerVipPending.value = false
    playerVipUserKey.value = ''
    playerVipLoadingUserKey.value = ''
    playerVipRequests.clear()
  }

  function clearPlayerHallState() {
    gamesConfigFile.value = ''
    claimedRewardTypes.value = []
    enterHallSyncedUserKey.value = ''
    enterHallError.value = null
    enterHallPending.value = false
    enterHallRequests.clear()
  }

  async function refreshCurrentPlayerVip(options: Omit<RefreshPlayerVipOptions, 'userKey'> = {}) {
    const userKey = getCurrentUserKey()
    if (!userKey) return null
    return await refreshPlayerVip({ ...options, userKey })
  }

  async function claimReward(options: ClaimRewardOptions): Promise<ClaimRewardResult> {
    const requestUserKey = options.userKey || getCurrentUserKey()
    const requestKey = `${requestUserKey || '__anonymous__'}:${options.type}`
    const pendingRequest = claimRewardRequests.get(requestKey)
    if (pendingRequest) return await pendingRequest

    const requestStartedAt = Date.now()

    const request = (async () => {
      const response = await game.post<ApiEnvelope>('/player/reward/claim', { type: options.type }, { silent: options.silent })
      assertApiSuccessResponse(response, 'Unable to claim reward.')
      const snapshot = await applyHallSnapshot(parseHallSnapshot(response.data), {
        animateWallet: true,
        updatedAt: requestStartedAt,
        userKey: requestUserKey,
      })
      return {
        rewards: parseClaimRewardItems(response.data),
        snapshot,
      }
    })()
    claimRewardRequests.set(requestKey, request)

    try {
      return await request
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to claim reward.')
      // 上层需要根据业务错误码 2003 判断“已领取”，所以这里不能只抛 message，必须保留 code。
      const claimError = new Error(message) as Error & { code?: number | null }
      claimError.code = getApiErrorCode(error)
      throw claimError
    } finally {
      claimRewardRequests.delete(requestKey)
    }
  }

  return {
    claimReward,
    claimedRewardTypes,
    clearPlayerHallState,
    clearPlayerVip,
    enterHall,
    enterHallError,
    enterHallPending,
    enterHallSyncedUserKey,
    gamesConfigFile,
    hasClaimedInstallReward,
    playerVipError,
    playerVip,
    playerVipLoadingUserKey,
    playerVipPending,
    playerVipUserKey,
    refreshCurrentPlayerVip,
    refreshPlayerVip,
  }
}
