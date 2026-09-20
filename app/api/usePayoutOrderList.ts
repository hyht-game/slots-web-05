import { normalizeApiCurrencyAmount } from '~/lib/utils'

interface PayoutOrderListBody {
  cursor?: string
  end_time?: number
  limit?: number
  start_time?: number
}

interface PayoutOrderInfo {
  account?: number | string
  amount?: number | string
  created_at?: number | string
  currency?: string
  failure_reason?: string
  fixed_fee?: number | string
  name?: number | string
  order_id?: number | string
  payment_method?: string
  rate_fee?: number | string
  receive_amount?: number | string
  source?: number | string
  status?: number | string
  submitted_at?: number | string
  succeeded_at?: number | string
  total_fee?: number | string
  updated_at?: number | string
}

interface PayoutOrderListResponseData {
  next_cursor?: string
  orders?: PayoutOrderInfo[]
}

export interface PayoutHistoryRow {
  account: string
  amount: string
  amountValue: number
  canCancel: boolean
  createdAt: string
  currency: string
  failureReason: string
  fixedFee: string
  id: string
  method: string
  name: string
  orderId: number
  receiveAmount: string
  source: string
  status: string
  statusCode: number
  totalFee: string
}

export const PAYOUT_PROCESSING_STATUS_CODES = [0, 1, 2, 7, 8, 9, 10, 11, 12] as const

export function isPayoutOrderProcessing(statusCode: number) {
  return PAYOUT_PROCESSING_STATUS_CODES.some(code => code === statusCode)
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function getString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function formatMoneyFromApiAmount(value: unknown, currency = 'USD') {
  const amount = normalizeApiCurrencyAmount(getNumber(value) ?? 0)
  return new Intl.NumberFormat('en-US', {
    currency: currency || 'USD',
    style: 'currency',
  }).format(amount)
}

function formatTimestamp(value: unknown) {
  const seconds = getNumber(value)
  if (!seconds) return '-'

  return new Intl.DateTimeFormat('en-US', {
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(seconds * 1000))
}

function getStatusLabel(value: unknown) {
  const status = getNumber(value) ?? 0
  if (status === 8) return 'Deducting'
  if (isPayoutOrderProcessing(status)) return status === 0 ? 'Pending Review' : 'Processing'
  if (status === 3) return 'Succeeded'
  if ([4, 6].includes(status)) return 'Failed'
  if (status === 5) return 'Canceled'
  return 'Pending Review'
}

function getSourceLabel(value: unknown) {
  const source = getNumber(value)
  if (source === 1) return 'Redeemable'
  if (source === 2) return 'CashOut'
  return '-'
}

function canCancelPayoutOrder(status: number) {
  return false
}

function normalizePayoutOrder(order: PayoutOrderInfo): PayoutHistoryRow {
  const orderId = getNumber(order.order_id) ?? Date.now()
  const statusCode = getNumber(order.status) ?? 0
  const currency = order.currency || 'USD'
  const amountValue = normalizeApiCurrencyAmount(getNumber(order.amount) ?? 0)
  const timestamp = getNumber(order.created_at) || getNumber(order.submitted_at) || getNumber(order.updated_at)

  return {
    account: getString(order.account) || '-',
    amount: formatMoneyFromApiAmount(order.amount, currency),
    amountValue,
    canCancel: canCancelPayoutOrder(statusCode),
    createdAt: formatTimestamp(timestamp),
    currency,
    failureReason: getString(order.failure_reason),
    fixedFee: formatMoneyFromApiAmount(order.fixed_fee, currency),
    id: `payout-order-${orderId}`,
    method: getString(order.payment_method) || '-',
    name: getString(order.name) || '-',
    orderId: Math.trunc(orderId),
    receiveAmount: formatMoneyFromApiAmount(order.receive_amount, currency),
    source: getSourceLabel(order.source),
    status: getStatusLabel(statusCode),
    statusCode,
    totalFee: formatMoneyFromApiAmount(order.total_fee, currency),
  }
}

export function usePayoutOrderList() {
  const { game } = useApiRequest()
  const payoutOrders = useState<PayoutHistoryRow[]>('payout-order-list', () => [])
  const payoutOrdersCursor = useState<string>('payout-order-list-cursor', () => '')
  const payoutOrdersPending = useState('payout-order-list-pending', () => false)
  const payoutOrdersError = useState<string | null>('payout-order-list-error', () => null)

  async function refreshPayoutOrders(body: PayoutOrderListBody = {}) {
    payoutOrdersPending.value = true
    payoutOrdersError.value = null

    try {
      const response = await game.post<ApiEnvelope<PayoutOrderListResponseData>, PayoutOrderListBody>(
        '/player/payout/orders/list',
        {
          limit: 20,
          ...body,
        },
        { silent: true },
      )
      payoutOrders.value = Array.isArray(response.data?.orders)
        ? response.data.orders.map(normalizePayoutOrder)
        : []
      payoutOrdersCursor.value = response.data?.next_cursor || ''
      return payoutOrders.value
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load redemption history.')
      payoutOrdersError.value = message
      throw new Error(message)
    } finally {
      payoutOrdersPending.value = false
    }
  }

  async function loadMorePayoutOrders() {
    if (!payoutOrdersCursor.value || payoutOrdersPending.value) return payoutOrders.value

    payoutOrdersPending.value = true
    payoutOrdersError.value = null

    try {
      const response = await game.post<ApiEnvelope<PayoutOrderListResponseData>, PayoutOrderListBody>(
        '/player/payout/orders/list',
        {
          cursor: payoutOrdersCursor.value,
          limit: 20,
        },
        { silent: true },
      )
      const nextOrders = Array.isArray(response.data?.orders)
        ? response.data.orders.map(normalizePayoutOrder)
        : []
      payoutOrders.value = [...payoutOrders.value, ...nextOrders]
      payoutOrdersCursor.value = response.data?.next_cursor || ''
      return payoutOrders.value
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load more redemption history.')
      payoutOrdersError.value = message
      throw new Error(message)
    } finally {
      payoutOrdersPending.value = false
    }
  }

  return {
    loadMorePayoutOrders,
    payoutOrders,
    payoutOrdersCursor,
    payoutOrdersError,
    payoutOrdersPending,
    refreshPayoutOrders,
  }
}
