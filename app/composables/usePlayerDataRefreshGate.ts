const PLAYER_DATA_REFRESH_VERSION_KEY = 'hyht:player-data-refresh-version'
const PLAYER_DATA_REFRESH_CONSUMED_KEY = 'hyht:player-data-refresh-consumed-version'
const PLAYER_DATA_REFRESH_PAYMENT_ANIMATION_KEY = 'hyht:player-data-refresh-payment-animation'
const PLAYER_DATA_REFRESH_REPEAT_UNTIL_KEY = 'hyht:player-data-refresh-repeat-until'

function getConsumedKey(scope = 'default') {
  return `${PLAYER_DATA_REFRESH_CONSUMED_KEY}:${scope}`
}

function readSessionNumber(key: string) {
  if (!import.meta.client) return 0

  const value = window.sessionStorage.getItem(key)
  const parsed = value ? Number(value) : 0
  return Number.isFinite(parsed) ? parsed : 0
}

function writeSessionNumber(key: string, value: number) {
  if (!import.meta.client) return
  window.sessionStorage.setItem(key, String(value))
}

export function usePlayerDataRefreshGate() {
  function markPlayerDataMayChange(options: { repeatForMs?: number } = {}) {
    // 用 session 级版本号标记“玩家数据可能变化”，没变化时页面可以跳过昂贵刷新。
    const nextVersion = readSessionNumber(PLAYER_DATA_REFRESH_VERSION_KEY) + 1
    writeSessionNumber(PLAYER_DATA_REFRESH_VERSION_KEY, nextVersion)
    if (options.repeatForMs && options.repeatForMs > 0) {
      writeSessionNumber(PLAYER_DATA_REFRESH_REPEAT_UNTIL_KEY, Date.now() + options.repeatForMs)
    }
    return nextVersion
  }

  function consumePaymentRewardAnimation() {
    if (!import.meta.client) return false

    const expiresAt = readSessionNumber(PLAYER_DATA_REFRESH_PAYMENT_ANIMATION_KEY)
    if (!expiresAt) return false

    window.sessionStorage.removeItem(PLAYER_DATA_REFRESH_PAYMENT_ANIMATION_KEY)
    return Date.now() <= expiresAt
  }

  function hasPaymentRewardAnimationPending() {
    if (!import.meta.client) return false

    const expiresAt = readSessionNumber(PLAYER_DATA_REFRESH_PAYMENT_ANIMATION_KEY)
    if (!expiresAt) return false

    if (Date.now() <= expiresAt) return true
    window.sessionStorage.removeItem(PLAYER_DATA_REFRESH_PAYMENT_ANIMATION_KEY)
    return false
  }

  function markPaymentRewardAnimationPending(durationMs: number) {
    if (!import.meta.client || durationMs <= 0) return
    writeSessionNumber(PLAYER_DATA_REFRESH_PAYMENT_ANIMATION_KEY, Date.now() + durationMs)
  }

  function markPlayerDataMayChangeIfRepeatPending() {
    if (!import.meta.client) return false

    // 支付跳转后使用：在回调可能到达的一小段时间内持续推动数据刷新。
    const repeatUntil = readSessionNumber(PLAYER_DATA_REFRESH_REPEAT_UNTIL_KEY)
    if (!repeatUntil || Date.now() > repeatUntil) {
      window.sessionStorage.removeItem(PLAYER_DATA_REFRESH_REPEAT_UNTIL_KEY)
      return false
    }

    markPlayerDataMayChange()
    return true
  }

  function shouldRefreshPlayerData(options: { consume?: boolean; force?: boolean; scope?: string } = {}) {
    if (options.force || !import.meta.client) return true

    // 每个 scope 独立消费版本号，bonus/vip/wallet 互不阻塞。
    const consumedKey = getConsumedKey(options.scope)
    const version = readSessionNumber(PLAYER_DATA_REFRESH_VERSION_KEY)
    const consumedVersion = readSessionNumber(consumedKey)
    const shouldRefresh = version > consumedVersion

    if (shouldRefresh && options.consume !== false) {
      writeSessionNumber(consumedKey, version)
    }

    return shouldRefresh
  }

  function consumePlayerDataRefresh(scope?: string) {
    if (!import.meta.client) return
    writeSessionNumber(getConsumedKey(scope), readSessionNumber(PLAYER_DATA_REFRESH_VERSION_KEY))
  }

  function resetPlayerDataRefreshGate() {
    if (!import.meta.client) return
    window.sessionStorage.removeItem(PLAYER_DATA_REFRESH_VERSION_KEY)
    window.sessionStorage.removeItem(PLAYER_DATA_REFRESH_PAYMENT_ANIMATION_KEY)
    window.sessionStorage.removeItem(PLAYER_DATA_REFRESH_REPEAT_UNTIL_KEY)
    Object.keys(window.sessionStorage)
      .filter(key => key === PLAYER_DATA_REFRESH_CONSUMED_KEY || key.startsWith(`${PLAYER_DATA_REFRESH_CONSUMED_KEY}:`))
      .forEach(key => window.sessionStorage.removeItem(key))
  }

  return {
    consumePlayerDataRefresh,
    consumePaymentRewardAnimation,
    hasPaymentRewardAnimationPending,
    markPlayerDataMayChange,
    markPlayerDataMayChangeIfRepeatPending,
    markPaymentRewardAnimationPending,
    resetPlayerDataRefreshGate,
    shouldRefreshPlayerData,
  }
}
