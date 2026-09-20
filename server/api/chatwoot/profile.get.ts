import { createHmac } from 'node:crypto'

const API_CURRENCY_DISPLAY_DIVISOR = 100

type ApiRecord = Record<string, unknown>

interface EnterHallResponse {
  code?: number | string | null
  data?: unknown
  message?: string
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

function getFirstScalarString(record: ApiRecord | null, keys: string[]) {
  if (!record) return ''

  for (const key of keys) {
    const value = getScalarString(record[key])
    if (value) return value
  }

  return ''
}

function formatMoneyAttribute(value: number | null) {
  return Number(((value ?? 0) / API_CURRENCY_DISPLAY_DIVISOR).toFixed(2))
}

function createApiUrl(apiBaseUrl: string, path: string) {
  return `${apiBaseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`
}

function getApiCode(response: EnterHallResponse) {
  const code = getNumber(response.code)
  return code === null ? 0 : code
}

function getStatusCode(error: unknown) {
  const errorRecord = getRecord(error)
  return getNumber(errorRecord?.statusCode)
    ?? getNumber(errorRecord?.status)
    ?? getNumber(getRecord(getRecord(errorRecord?.response)?._data)?.code)
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')

  const authorization = getHeader(event, 'authorization') || ''
  if (!authorization) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
    })
  }

  const config = useRuntimeConfig(event)
  const environment = String(config.chatwootEnvironment || '').trim().toLowerCase()
  const brand = String(config.chatwootBrand || '').trim().toLowerCase()
  const secret = String(config.chatwootHmacToken || '').trim()

  if (!environment) {
    throw createError({
      statusCode: 500,
      statusMessage: 'CHATWOOT_ENVIRONMENT is missing',
    })
  }
  if (!brand) {
    throw createError({
      statusCode: 500,
      statusMessage: 'CHATWOOT_BRAND is missing',
    })
  }
  if (!secret) {
    throw createError({
      statusCode: 500,
      statusMessage: 'CHATWOOT_HMAC_TOKEN is missing',
    })
  }

  const apiBaseUrl = String(config.public.apiBaseUrl || '').trim()
  if (!apiBaseUrl) {
    throw createError({
      statusCode: 500,
      statusMessage: 'NUXT_PUBLIC_API_BASE_URL is missing',
    })
  }

  let response: EnterHallResponse
  try {
    response = await $fetch<EnterHallResponse>(createApiUrl(apiBaseUrl, '/game/v1/player/enter-hall'), {
      // Keep this lowercase and explicit. Inherited request headers plus an
      // uppercase override can be combined into a duplicated authorization value.
      headers: { authorization },
      method: 'POST',
      retry: 0,
    })
  } catch (error) {
    const statusCode = getStatusCode(error)
    throw createError({
      statusCode: statusCode === 401 || statusCode === 403 ? 401 : 502,
      statusMessage: 'Unable to load support profile.',
    })
  }

  const code = getApiCode(response)
  if (code !== 0) {
    throw createError({
      statusCode: code === 401 || code === 403 || code === 2001 ? 401 : 502,
      statusMessage: response.message || 'Unable to load support profile.',
    })
  }

  const rootRecord = getRecord(response.data)
  const payloadRecord = pickRecord(rootRecord, ['info', 'result', 'hall', 'player_hall', 'playerHall']) || rootRecord
  const userRecord = pickRecord(payloadRecord, ['user', 'player', 'profile', 'account', 'user_info', 'userInfo']) || payloadRecord
  const walletRecord = pickRecord(payloadRecord, ['wallet', 'balance', 'balances', 'coin', 'coins'])
    || pickRecord(userRecord, ['wallet', 'balance', 'balances', 'coin', 'coins'])
    || pickRecord(rootRecord, ['wallet', 'balance', 'balances', 'coin', 'coins'])
  const playerId = getFirstScalarString(userRecord, ['player_id', 'playerId', 'user_id', 'userId', 'id'])
    || getFirstScalarString(payloadRecord, ['player_id', 'playerId', 'user_id', 'userId', 'id'])
    || getFirstScalarString(rootRecord, ['player_id', 'playerId', 'user_id', 'userId', 'id'])

  if (!playerId) {
    throw createError({
      statusCode: 502,
      statusMessage: 'Support profile is missing player id.',
    })
  }

  const depositCount = getFirstNumber(walletRecord, ['purchase_count', 'purchaseCount'])
    ?? getFirstNumber(userRecord, ['purchase_count', 'purchaseCount'])
    ?? getFirstNumber(payloadRecord, ['purchase_count', 'purchaseCount'])
  const depositTotal = getFirstNumber(walletRecord, ['total_purchase_amount', 'totalPurchaseAmount'])
    ?? getFirstNumber(userRecord, ['total_purchase_amount', 'totalPurchaseAmount'])
    ?? getFirstNumber(payloadRecord, ['total_purchase_amount', 'totalPurchaseAmount'])
  const withdrawTotal = getFirstNumber(walletRecord, ['total_redeem_amount', 'totalRedeemAmount', 'total_withdraw_amount', 'totalWithdrawAmount'])
    ?? getFirstNumber(userRecord, ['total_redeem_amount', 'totalRedeemAmount', 'total_withdraw_amount', 'totalWithdrawAmount'])
    ?? getFirstNumber(payloadRecord, ['total_redeem_amount', 'totalRedeemAmount', 'total_withdraw_amount', 'totalWithdrawAmount'])
  const pendingWithdrawTotal = getFirstNumber(walletRecord, ['pending_redeem_amount', 'pendingRedeemAmount', 'pending_withdraw_amount', 'pendingWithdrawAmount', 'pending_withdraw_total', 'pendingWithdrawTotal'])
    ?? getFirstNumber(userRecord, ['pending_redeem_amount', 'pendingRedeemAmount', 'pending_withdraw_amount', 'pendingWithdrawAmount', 'pending_withdraw_total', 'pendingWithdrawTotal'])
    ?? getFirstNumber(payloadRecord, ['pending_redeem_amount', 'pendingRedeemAmount', 'pending_withdraw_amount', 'pendingWithdrawAmount', 'pending_withdraw_total', 'pendingWithdrawTotal'])
  const email = getFirstScalarString(userRecord, ['email'])
  const avatarUrl = getFirstScalarString(userRecord, ['avatar', 'avatar_url', 'avatarUrl', 'photo_url', 'photoUrl'])
  const chatwootBrand = environment === 'prod' ? brand : `${environment}-${brand}`
  const identifier = `${chatwootBrand}:${playerId}`

  return {
    avatarUrl: avatarUrl || undefined,
    customAttributes: {
      brand: chatwootBrand,
      deposit_count: Math.max(0, Math.trunc(depositCount ?? 0)),
      deposit_total: formatMoneyAttribute(depositTotal),
      pending_withdraw_total: formatMoneyAttribute(pendingWithdrawTotal),
      player_id: playerId,
      site_domain: getRequestURL(event).host,
      withdraw_total: formatMoneyAttribute(withdrawTotal),
    },
    email: email || undefined,
    identifier,
    identifierHash: createHmac('sha256', secret).update(identifier).digest('hex'),
    name: `${chatwootBrand} ${playerId}`,
  }
})
