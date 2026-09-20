interface DailyFortuneSimulateLoginBody {
  at: number
  clientIp?: string
  remark: string
}

export interface DailyFortuneTestToolOptions {
  authorization?: string
}

export interface DailyFortuneSetPeriodBody {
  activityId: number
  endAt?: number
  remark: string
  startedAt?: number
}

export interface DailyFortuneSetProgressBody {
  activityId: number
  claimedBasicDay: number
  claimedPremiumDay: number
  claimedUltimateDay: number
  clearEndAtOverride: boolean
  currentDay: number
  loginDays: number
  premiumOpened: boolean
  remark: string
  ultimateOpened: boolean
}

interface DailyFortuneSimulateLoginActivity {
  activity_id?: number | string
  activityId?: number | string
  claimed_basic_day?: number | string
  claimedBasicDay?: number | string
  claimed_premium_day?: number | string
  claimedPremiumDay?: number | string
  claimed_ultimate_day?: number | string
  claimedUltimateDay?: number | string
  login_days?: number | string
  loginDays?: number | string
  next_login_seconds?: number | string
  nextLoginSeconds?: number | string
  premium_opened?: boolean
  premiumOpened?: boolean
  ultimate_opened?: boolean
  ultimateOpened?: boolean
}

export interface DailyFortuneSimulateLoginResult {
  activityInfo?: {
    daily_fortune?: DailyFortuneSimulateLoginActivity[]
    dailyFortune?: DailyFortuneSimulateLoginActivity[]
  }
  at?: number | string
  playerId?: number | string
  profile?: {
    email?: string
    last_login_at?: number | string
    last_login_ip?: string
    name?: string
    player_id?: number | string
  }
}

export interface DailyFortuneSetPeriodResult {
  activityId?: number | string
  activityInfo?: {
    daily_fortune?: DailyFortuneSimulateLoginActivity[]
    dailyFortune?: DailyFortuneSimulateLoginActivity[]
  } & Record<string, unknown>
  endAt?: number | string
  playerId?: number | string
  startedAt?: number | string
}

export interface DailyFortuneSetProgressResult extends DailyFortuneSetPeriodResult {
  claimedBasicDay?: number | string
  claimedPremiumDay?: number | string
  claimedUltimateDay?: number | string
  currentDay?: number | string
  loginDays?: number | string
}

export type DailyFortuneTestToolResult = DailyFortuneSetPeriodResult | DailyFortuneSetProgressResult | DailyFortuneSimulateLoginResult

function normalizePlayerId(playerId: number | string) {
  const normalized = Number(String(playerId).trim())
  if (!Number.isFinite(normalized) || normalized <= 0) {
    throw new Error('Please enter a valid numeric player ID.')
  }

  return Math.trunc(normalized)
}

function normalizeAuthorizationHeader(value?: string) {
  const normalized = value?.trim()
  if (!normalized) return undefined
  if (/^(bearer|basic)\s+/i.test(normalized)) return normalized
  return `Bearer ${normalized}`
}

function normalizeInteger(value: number, label: string, minimum: number) {
  const normalized = Math.trunc(Number(value))
  if (!Number.isFinite(normalized) || normalized < minimum) {
    throw new Error(`${label} must be an integer greater than or equal to ${minimum}.`)
  }
  return normalized
}

export function useDailyFortuneTestTools() {
  const { admin } = useApiRequest()

  async function simulateDailyFortuneLogin(playerId: number | string, body: DailyFortuneSimulateLoginBody, options: DailyFortuneTestToolOptions = {}) {
    const normalizedPlayerId = normalizePlayerId(playerId)
    const authorization = normalizeAuthorizationHeader(options.authorization)
    const response = await admin.post<ApiEnvelope<DailyFortuneSimulateLoginResult>, DailyFortuneSimulateLoginBody>(
      `/players/${normalizedPlayerId}/activity/daily-fortune/simulate-login`,
      {
        ...body,
        at: Math.trunc(body.at),
        clientIp: body.clientIp?.trim() || undefined,
        remark: body.remark.trim(),
      },
      {
        headers: authorization ? { Authorization: authorization } : undefined,
        silent: true,
        skipAuth: !authorization,
      },
    )

    return response.data ?? {}
  }

  async function setDailyFortunePeriod(playerId: number | string, body: DailyFortuneSetPeriodBody, options: DailyFortuneTestToolOptions = {}) {
    const normalizedPlayerId = normalizePlayerId(playerId)
    const authorization = normalizeAuthorizationHeader(options.authorization)
    const normalizedActivityId = Math.trunc(Number(body.activityId))
    const normalizedStartedAt = body.startedAt === undefined ? undefined : Math.trunc(Number(body.startedAt))
    const normalizedEndAt = body.endAt === undefined ? undefined : Math.trunc(Number(body.endAt))

    if (!Number.isFinite(normalizedActivityId) || normalizedActivityId <= 0) {
      throw new Error('Please enter a valid activity ID.')
    }
    if (normalizedStartedAt !== undefined && (!Number.isFinite(normalizedStartedAt) || normalizedStartedAt <= 0)) {
      throw new Error('Please enter a valid start time.')
    }
    if (normalizedEndAt !== undefined && (!Number.isFinite(normalizedEndAt) || normalizedEndAt <= 0)) {
      throw new Error('Please enter a valid end time.')
    }
    if (normalizedStartedAt === undefined && normalizedEndAt === undefined) {
      throw new Error('Please enter a start time or end time.')
    }
    if (normalizedStartedAt !== undefined && normalizedEndAt !== undefined && normalizedEndAt <= normalizedStartedAt) {
      throw new Error('End At must be later than Started At.')
    }

    const response = await admin.post<ApiEnvelope<DailyFortuneSetPeriodResult>, DailyFortuneSetPeriodBody>(
      `/players/${normalizedPlayerId}/activity/daily-fortune/set-period`,
      {
        activityId: normalizedActivityId,
        ...(normalizedStartedAt !== undefined ? { startedAt: normalizedStartedAt } : {}),
        ...(normalizedEndAt !== undefined ? { endAt: normalizedEndAt } : {}),
        remark: body.remark.trim(),
      },
      {
        headers: authorization ? { Authorization: authorization } : undefined,
        silent: true,
        skipAuth: !authorization,
      },
    )

    return response.data ?? {}
  }

  async function setDailyFortuneProgress(playerId: number | string, body: DailyFortuneSetProgressBody, options: DailyFortuneTestToolOptions = {}) {
    const normalizedPlayerId = normalizePlayerId(playerId)
    const authorization = normalizeAuthorizationHeader(options.authorization)
    const activityId = normalizeInteger(body.activityId, 'Activity ID', 1)
    const currentDay = normalizeInteger(body.currentDay, 'Current Day', 1)
    const loginDays = normalizeInteger(body.loginDays, 'Login Days', 0)
    const claimedBasicDay = normalizeInteger(body.claimedBasicDay, 'Claimed Basic Day', 0)
    const claimedPremiumDay = normalizeInteger(body.claimedPremiumDay, 'Claimed Premium Day', 0)
    const claimedUltimateDay = normalizeInteger(body.claimedUltimateDay, 'Claimed Ultimate Day', 0)
    const remark = body.remark.trim()

    if (loginDays > currentDay) {
      throw new Error('Login Days cannot exceed Current Day.')
    }
    if ([claimedBasicDay, claimedPremiumDay, claimedUltimateDay].some(day => day > loginDays)) {
      throw new Error('Claimed reward days cannot exceed Login Days.')
    }
    if (!remark) {
      throw new Error('Remark is required by admin API.')
    }

    const requestBody: DailyFortuneSetProgressBody = {
      activityId,
      currentDay,
      loginDays,
      claimedBasicDay,
      claimedPremiumDay,
      claimedUltimateDay,
      premiumOpened: Boolean(body.premiumOpened),
      ultimateOpened: Boolean(body.ultimateOpened),
      clearEndAtOverride: Boolean(body.clearEndAtOverride),
      remark,
    }
    const response = await admin.post<ApiEnvelope<DailyFortuneSetProgressResult>, DailyFortuneSetProgressBody>(
      `/players/${normalizedPlayerId}/activity/daily-fortune/set-progress`,
      requestBody,
      {
        headers: authorization ? { Authorization: authorization } : undefined,
        silent: true,
        skipAuth: !authorization,
      },
    )

    return response.data ?? {}
  }

  return {
    setDailyFortunePeriod,
    setDailyFortuneProgress,
    simulateDailyFortuneLogin,
  }
}
