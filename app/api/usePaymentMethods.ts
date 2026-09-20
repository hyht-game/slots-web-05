export interface PaymentMethodItem {
  id: string
  label: string
  method: string
}

export interface PaymentMethodsRequest {
  amount?: number
  currency?: string
}

interface PaymentMethodConfigItem {
  code?: number | string
  id?: number | string
  label?: number | string
  method?: number | string
  name?: number | string
  payment_method?: number | string
  paymentMethod?: number | string
  title?: number | string
}

interface PaymentMethodsResponseData {
  info?: unknown
  items?: unknown
  list?: unknown
  methods?: unknown
  payment_methods?: unknown
  paymentMethods?: unknown
}

function getString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function getRecord(value: unknown) {
  return typeof value === 'object' && value && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null
}

function getPaymentMethodList(data: unknown): unknown[] {
  if (Array.isArray(data)) return data

  const record = getRecord(data)
  if (!record) return []

  const directList = record.methods
    ?? record.payment_methods
    ?? record.paymentMethods
    ?? record.list
    ?? record.items

  if (Array.isArray(directList)) return directList
  return getPaymentMethodList(record.info)
}

function formatPaymentMethodLabel(method: string) {
  return method
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, letter => letter.toUpperCase())
}

function normalizePaymentMethods(data: unknown): PaymentMethodItem[] {
  const list = getPaymentMethodList(data)
  const seen = new Set<string>()

  return list.reduce<PaymentMethodItem[]>((methods, item) => {
    if (typeof item === 'string' || typeof item === 'number') {
      const method = getString(item)
      if (!method || seen.has(method)) return methods

      seen.add(method)
      methods.push({
        id: method,
        label: formatPaymentMethodLabel(method),
        method,
      })
      return methods
    }

    if (!item || typeof item !== 'object') return methods

    const record = item as PaymentMethodConfigItem
    const method = getString(record.method)
      || getString(record.payment_method)
      || getString(record.paymentMethod)
      || getString(record.code)
      || getString(record.id)
    if (!method || seen.has(method)) return methods

    seen.add(method)
    methods.push({
      id: method,
      label: getString(record.label) || getString(record.name) || getString(record.title) || formatPaymentMethodLabel(method),
      method,
    })
    return methods
  }, [])
}

function normalizePaymentMethodsRequest(options: PaymentMethodsRequest = {}) {
  const body: PaymentMethodsRequest = {}

  if (typeof options.amount === 'number' && Number.isFinite(options.amount) && options.amount > 0) {
    body.amount = Math.trunc(options.amount)
  }

  const currency = options.currency?.trim()
  if (currency) body.currency = currency

  return body
}

let pendingPaymentMethodsRequest: Promise<PaymentMethodItem[]> | null = null
let pendingPaymentMethodsRequestKey = ''

export function usePaymentMethods() {
  const { game } = useApiRequest()
  const paymentMethods = useState<PaymentMethodItem[]>('payment-methods', () => [])
  const paymentMethodsError = useState<string | null>('payment-methods-error', () => null)
  const paymentMethodsPending = useState('payment-methods-pending', () => false)

  async function refreshPaymentMethods(options: PaymentMethodsRequest = {}) {
    const body = normalizePaymentMethodsRequest(options)
    const requestKey = JSON.stringify(body)
    if (pendingPaymentMethodsRequest && pendingPaymentMethodsRequestKey === requestKey) return await pendingPaymentMethodsRequest

    paymentMethodsPending.value = true
    paymentMethodsError.value = null
    pendingPaymentMethodsRequestKey = requestKey

    pendingPaymentMethodsRequest = (async () => {
      // 支付方式以前来自配置，现在由后端按本次请求返回可用列表。
      const response = await game.post<ApiEnvelope<PaymentMethodsResponseData>, PaymentMethodsRequest>(
        '/player/payment/methods',
        body,
        { silent: true },
      )
      const nextPaymentMethods = normalizePaymentMethods(response.data ?? response)

      if (!nextPaymentMethods.length) {
        throw new Error('No payment methods are available right now.')
      }

      paymentMethods.value = nextPaymentMethods
      return nextPaymentMethods
    })()

    try {
      return await pendingPaymentMethodsRequest
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load payment methods.')
      paymentMethodsError.value = message
      throw new Error(message)
    } finally {
      pendingPaymentMethodsRequest = null
      pendingPaymentMethodsRequestKey = ''
      paymentMethodsPending.value = false
    }
  }

  return {
    paymentMethods,
    paymentMethodsError,
    paymentMethodsPending,
    refreshPaymentMethods,
  }
}
