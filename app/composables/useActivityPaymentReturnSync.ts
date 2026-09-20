const ACTIVITY_PAYMENT_RETURN_KEY = 'hyht-activity-payment-return-sync'
const ACTIVITY_PAYMENT_RETURN_TTL_MS = 5 * 60 * 1000
export const ACTIVITY_PAYMENT_RETURN_MAX_REFRESH_COUNT = 12

type ActivityPaymentReturnPayload = {
  activityId?: number
  createdAt: number
  expiresAt: number
  kind?: string
  orderSource: PaymentOrderSource
  refreshCount: number
  sourceOrderId: number
}

function readActivityPaymentReturnPayload(): ActivityPaymentReturnPayload | null {
  if (!import.meta.client) return null

  try {
    const raw = window.sessionStorage.getItem(ACTIVITY_PAYMENT_RETURN_KEY)
    if (!raw) return null

    const payload = JSON.parse(raw) as Partial<ActivityPaymentReturnPayload>
    if (!payload.orderSource || !payload.sourceOrderId || !payload.createdAt) return null

    const normalizedPayload = {
      ...payload,
      expiresAt: payload.expiresAt || payload.createdAt + ACTIVITY_PAYMENT_RETURN_TTL_MS,
      refreshCount: payload.refreshCount || 0,
    } as ActivityPaymentReturnPayload

    if (Date.now() > normalizedPayload.expiresAt || normalizedPayload.refreshCount >= ACTIVITY_PAYMENT_RETURN_MAX_REFRESH_COUNT) {
      window.sessionStorage.removeItem(ACTIVITY_PAYMENT_RETURN_KEY)
      return null
    }

    return normalizedPayload
  } catch {
    window.sessionStorage.removeItem(ACTIVITY_PAYMENT_RETURN_KEY)
    return null
  }
}

export function markActivityPaymentReturnSync(payload: Omit<ActivityPaymentReturnPayload, 'createdAt' | 'expiresAt' | 'refreshCount'>) {
  if (!import.meta.client) return

  const createdAt = Date.now()
  window.sessionStorage.setItem(ACTIVITY_PAYMENT_RETURN_KEY, JSON.stringify({
    ...payload,
    createdAt,
    expiresAt: createdAt + ACTIVITY_PAYMENT_RETURN_TTL_MS,
    refreshCount: 0,
  }))
}

export function clearActivityPaymentReturnSync() {
  if (!import.meta.client) return
  window.sessionStorage.removeItem(ACTIVITY_PAYMENT_RETURN_KEY)
}

export function getActivityPaymentReturnSync() {
  return readActivityPaymentReturnPayload()
}

export function bumpActivityPaymentReturnSyncRefreshCount() {
  const payload = readActivityPaymentReturnPayload()
  if (!payload) return null

  const nextPayload = {
    ...payload,
    refreshCount: payload.refreshCount + 1,
  }

  if (nextPayload.refreshCount >= ACTIVITY_PAYMENT_RETURN_MAX_REFRESH_COUNT || Date.now() > nextPayload.expiresAt) {
    clearActivityPaymentReturnSync()
    return null
  }

  window.sessionStorage.setItem(ACTIVITY_PAYMENT_RETURN_KEY, JSON.stringify(nextPayload))
  return nextPayload
}
