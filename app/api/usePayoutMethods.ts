export interface PayoutMethodItem {
  extraFields: PayoutMethodExtraField[]
  id: string
  label: string
  method: string
}

export interface PayoutMethodExtraField {
  help?: string
  key: string
  label: string
  required: boolean
  type: string
}

export interface PayoutMethodsRequest {
  amount?: number
  currency?: string
}

interface PayoutMethodsResponseData {
  payment_methods?: unknown
  paymentMethods?: unknown
  methods?: unknown
}

interface PayoutMethodResponseItem {
  extra_fields?: unknown
  extraFields?: unknown
  method?: unknown
  name?: unknown
}

function getString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function formatPayoutMethodLabel(method: string) {
  return method
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, letter => letter.toUpperCase())
}

function getPayoutMethodList(data: unknown): unknown[] {
  if (Array.isArray(data)) return data
  if (!data || typeof data !== 'object') return []

  const record = data as PayoutMethodsResponseData
  const list = record.payment_methods ?? record.paymentMethods ?? record.methods
  return Array.isArray(list) ? list : []
}

function normalizePayoutMethods(data: unknown): PayoutMethodItem[] {
  const seen = new Set<string>()

  return getPayoutMethodList(data).reduce<PayoutMethodItem[]>((methods, item) => {
    if (item && typeof item === 'object') {
      const record = item as PayoutMethodResponseItem
      const method = getString(record.method)
      if (!method || seen.has(method)) return methods

      seen.add(method)
      methods.push({
        extraFields: normalizePayoutMethodExtraFields(record.extra_fields ?? record.extraFields),
        id: method,
        label: getString(record.name) || formatPayoutMethodLabel(method),
        method,
      })
      return methods
    }

    const method = getString(item)
    if (!method || seen.has(method)) return methods

    seen.add(method)
    methods.push({
      extraFields: [],
      id: method,
      label: formatPayoutMethodLabel(method),
      method,
    })
    return methods
  }, [])
}

function normalizePayoutMethodExtraFields(data: unknown): PayoutMethodExtraField[] {
  if (!Array.isArray(data)) return []

  return data.reduce<PayoutMethodExtraField[]>((fields, item) => {
    if (!item || typeof item !== 'object') return fields

    const record = item as Record<string, unknown>
    const key = getString(record.key)
    if (!key) return fields

    fields.push({
      help: getString(record.help) || undefined,
      key,
      label: getString(record.label) || formatPayoutMethodLabel(key),
      required: Boolean(record.required),
      type: getString(record.type) || 'string',
    })
    return fields
  }, [])
}

function normalizePayoutMethodsRequest(options: PayoutMethodsRequest = {}) {
  const body: PayoutMethodsRequest = {}

  if (typeof options.amount === 'number' && Number.isFinite(options.amount) && options.amount > 0) {
    body.amount = Math.trunc(options.amount)
  }

  const currency = options.currency?.trim()
  if (currency) body.currency = currency

  return body
}

let pendingPayoutMethodsRequest: Promise<PayoutMethodItem[]> | null = null
let pendingPayoutMethodsRequestKey = ''

export function usePayoutMethods() {
  const { game } = useApiRequest()
  const payoutMethods = useState<PayoutMethodItem[]>('payout-methods', () => [])
  const payoutMethodsError = useState<string | null>('payout-methods-error', () => null)
  const payoutMethodsPending = useState('payout-methods-pending', () => false)

  async function refreshPayoutMethods(options: PayoutMethodsRequest = {}) {
    const body = normalizePayoutMethodsRequest(options)
    const requestKey = JSON.stringify(body)
    if (pendingPayoutMethodsRequest && pendingPayoutMethodsRequestKey === requestKey) return await pendingPayoutMethodsRequest

    payoutMethodsPending.value = true
    payoutMethodsError.value = null
    pendingPayoutMethodsRequestKey = requestKey

    pendingPayoutMethodsRequest = (async () => {
      const response = await game.post<ApiEnvelope<PayoutMethodsResponseData>, PayoutMethodsRequest>(
        '/player/payout/methods',
        body,
        { silent: true },
      )
      const nextPayoutMethods = normalizePayoutMethods(response.data ?? response)

      if (!nextPayoutMethods.length) {
        throw new Error('No payout methods are available right now.')
      }

      payoutMethods.value = nextPayoutMethods
      return nextPayoutMethods
    })()

    try {
      return await pendingPayoutMethodsRequest
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load payout methods.')
      payoutMethodsError.value = message
      throw new Error(message)
    } finally {
      pendingPayoutMethodsRequest = null
      pendingPayoutMethodsRequestKey = ''
      payoutMethodsPending.value = false
    }
  }

  return {
    payoutMethods,
    payoutMethodsError,
    payoutMethodsPending,
    refreshPayoutMethods,
  }
}
