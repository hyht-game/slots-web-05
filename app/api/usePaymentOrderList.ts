interface PaymentOrderListBody {
  cursor?: string
  end_time?: number
  limit?: number
  start_time?: number
}

interface PaymentOrderInfo {
  amount?: number | string
  created_at?: number | string
  createdAt?: number | string
  currency?: string
  failure_reason?: string
  failureReason?: string
  order_id?: number | string
  orderId?: number | string
  order_source?: number | string
  orderSource?: number | string
  order_status?: number | string
  orderStatus?: number | string
  paid_at?: number | string
  paidAt?: number | string
  payment_status?: number | string
  paymentStatus?: number | string
  payment_method?: string
  paymentMethod?: string
  shipped_at?: number | string
  shippedAt?: number | string
  source_order_id?: number | string
  sourceOrderId?: number | string
  status?: number | string
  updated_at?: number | string
  updatedAt?: number | string
}

interface PaymentOrderListResponseData {
  next_cursor?: string
  orders?: PaymentOrderInfo[]
}

export interface PaymentHistoryRow {
  gcAmount: string
  id: string
  purchasedAt: string
  scAmount: string
  status: string
  total: string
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

function getFirstValue(record: PaymentOrderInfo, keys: Array<keyof PaymentOrderInfo>) {
  for (const key of keys) {
    const value = record[key]
    if (value !== undefined && value !== null && value !== '') return value
  }

  return undefined
}

function formatMoneyFromCents(value: unknown, currency = 'USD') {
  const cents = getNumber(value) ?? 0
  return new Intl.NumberFormat('en-US', {
    currency: currency || 'USD',
    style: 'currency',
  }).format(cents / 100)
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
  const status = getNumber(value)
  if (status === 2 || status === 3 || status === 4) return 'Completed'
  if (status === 0 || status === 1) return 'Pending'
  if (status === 5 || status === 6 || status === 7) return 'Failed'

  const normalizedStatus = getString(value).toLowerCase().replace(/[\s_-]+/g, '')
  if ([
    'complete',
    'completed',
    'paid',
    'paysuccess',
    'paymentcompleted',
    'paymentsuccess',
    'paymentsucceeded',
    'success',
    'succeeded',
    'shipped',
  ].includes(normalizedStatus)) return 'Completed'

  if ([
    'cancel',
    'canceled',
    'cancelled',
    'closed',
    'expired',
    'fail',
    'failed',
    'paymentfailed',
    'reject',
    'rejected',
  ].includes(normalizedStatus)) return 'Failed'

  if ([
    'created',
    'new',
    'open',
    'pending',
    'processing',
    'unpaid',
    'waiting',
  ].includes(normalizedStatus)) return 'Pending'

  const rawStatus = getString(value)
  if (rawStatus) {
    return rawStatus
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, letter => letter.toUpperCase())
  }

  return 'Pending'
}

function normalizePaymentOrder(order: PaymentOrderInfo): PaymentHistoryRow {
  const statusValue = getFirstValue(order, ['status', 'payment_status', 'paymentStatus', 'order_status', 'orderStatus'])
  const orderId = getNumber(order.order_id)
    ?? getNumber(order.orderId)
    ?? getNumber(order.source_order_id)
    ?? getNumber(order.sourceOrderId)
    ?? Date.now()
  const timestamp = getNumber(order.paid_at)
    || getNumber(order.paidAt)
    || getNumber(order.shipped_at)
    || getNumber(order.shippedAt)
    || getNumber(order.updated_at)
    || getNumber(order.updatedAt)
    || getNumber(order.created_at)
    || getNumber(order.createdAt)

  return {
    gcAmount: '-',
    id: `payment-order-${orderId}`,
    purchasedAt: formatTimestamp(timestamp),
    scAmount: '-',
    status: getStatusLabel(statusValue),
    total: formatMoneyFromCents(order.amount, order.currency || 'USD'),
  }
}

export function usePaymentOrderList() {
  const { game } = useApiRequest()
  const paymentOrders = useState<PaymentHistoryRow[]>('payment-order-list', () => [])
  const paymentOrdersCursor = useState<string>('payment-order-list-cursor', () => '')
  const paymentOrdersPending = useState('payment-order-list-pending', () => false)
  const paymentOrdersError = useState<string | null>('payment-order-list-error', () => null)

  async function refreshPaymentOrders(body: PaymentOrderListBody = {}, options: { append?: boolean } = {}) {
    if (paymentOrdersPending.value) return paymentOrders.value
    paymentOrdersPending.value = true
    paymentOrdersError.value = null

    try {
      const response = await game.post<ApiEnvelope<PaymentOrderListResponseData>, PaymentOrderListBody>(
        '/player/payment/orders/list',
        {
          limit: 20,
          ...body,
        },
      )
      const nextOrders = Array.isArray(response.data?.orders)
        ? response.data.orders.map(normalizePaymentOrder)
        : []
      paymentOrders.value = options.append
        ? [...new Map([...paymentOrders.value, ...nextOrders].map(order => [order.id, order])).values()]
        : nextOrders
      paymentOrdersCursor.value = response.data?.next_cursor || ''
      return paymentOrders.value
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load purchase history.')
      paymentOrdersError.value = message
      throw new Error(message)
    } finally {
      paymentOrdersPending.value = false
    }
  }

  return {
    loadMorePaymentOrders: () => paymentOrdersCursor.value
      ? refreshPaymentOrders({ cursor: paymentOrdersCursor.value }, { append: true })
      : Promise.resolve(paymentOrders.value),
    paymentOrders,
    paymentOrdersCursor,
    paymentOrdersError,
    paymentOrdersPending,
    refreshPaymentOrders,
  }
}
