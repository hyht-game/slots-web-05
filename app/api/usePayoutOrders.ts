import { normalizeApiCurrencyAmount } from '~/lib/utils'
import { getBrowserDeviceId } from '~/lib/browser-device-id'

export const PAYOUT_ORDER_SOURCE = {
  REDEEMABLE: 1,
  CASH_OUT: 2,
} as const

// 提现订单来源枚举，当前 redeem 页面默认使用 REDEEMABLE。
export type PayoutOrderSource = typeof PAYOUT_ORDER_SOURCE[keyof typeof PAYOUT_ORDER_SOURCE]

// 创建提现订单接口 body，对应 /player/payout/orders。
export interface CreatePayoutOrderBody {
  // 收款账号，前端会根据 payment_method 做格式校验。
  account: string
  // 提现金额，接口使用分为单位，所以页面提交前会乘以 100。
  amount: number
  // 币种，默认 USD。
  currency?: string
  // 浏览器指纹，由创建订单入口统一生成并附加。
  device_id?: string
  // 不同提现方式的额外字段，例如 ACH routingNumber、Card cardValid。
  extra?: Record<string, string>
  // 收款人姓名。
  name: string
  // 提现方式，例如 ACH / Card / CashApp / Chime / PayPal / Zelle。
  payment_method: string
  // 提现来源。
  source: PayoutOrderSource
}

// 取消提现订单接口 body。
export interface CancelPayoutOrderBody {
  order_id: number
  reason: string
}

// 创建提现订单接口原始返回结构，金额字段仍是接口单位。
interface CreatePayoutOrderResponseData {
  amount?: number | string
  fixed_fee?: number | string
  order_id?: number | string
  rate_fee?: number | string
  receive_amount?: number | string
  total_fee?: number | string
}

// 创建提现订单后给弹窗展示的结果，金额已经统一转成前端展示单位。
export interface PayoutOrderResult {
  amount: number
  fixedFee: number
  orderId: number
  rateFee: number
  receiveAmount: number
  totalFee: number
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

function normalizeApiAmount(value: unknown) {
  return normalizeApiCurrencyAmount(getNumber(value))
}

function normalizeCreatePayoutOrderResult(data: CreatePayoutOrderResponseData | undefined): PayoutOrderResult {
  return {
    amount: normalizeApiAmount(data?.amount),
    fixedFee: normalizeApiAmount(data?.fixed_fee),
    orderId: Math.trunc(getNumber(data?.order_id)),
    rateFee: normalizeApiAmount(data?.rate_fee),
    receiveAmount: normalizeApiAmount(data?.receive_amount),
    totalFee: normalizeApiAmount(data?.total_fee),
  }
}

export function usePayoutOrders() {
  const nuxtApp = useNuxtApp()
  const { game } = useApiRequest()
  const { markPlayerDataMayChange } = usePlayerDataRefreshGate()
  const createPayoutOrderPending = useState('create-payout-order-pending', () => false)
  const createPayoutOrderError = useState<string | null>('create-payout-order-error', () => null)
  const cancelPayoutOrderPendingId = useState<number | null>('cancel-payout-order-pending-id', () => null)
  const cancelPayoutOrderError = useState<string | null>('cancel-payout-order-error', () => null)

  async function createPayoutOrder(body: CreatePayoutOrderBody) {
    createPayoutOrderPending.value = true
    createPayoutOrderError.value = null

    try {
      const payload = {
        ...body,
        device_id: await getBrowserDeviceId(),
      }
      const response = await game.post<ApiEnvelope<CreatePayoutOrderResponseData>, typeof payload>(
        '/player/payout/orders',
        payload,
        { silent: true },
      )
      markPlayerDataMayChange({ repeatForMs: 10 * 60 * 1000 })
      void nuxtApp.$refreshSupportProfile().catch(() => undefined)
      return normalizeCreatePayoutOrderResult(response.data)
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to create payout order.')
      createPayoutOrderError.value = message
      throw new Error(message)
    } finally {
      createPayoutOrderPending.value = false
    }
  }

  async function cancelPayoutOrder(body: CancelPayoutOrderBody) {
    cancelPayoutOrderPendingId.value = body.order_id
    cancelPayoutOrderError.value = null

    try {
      await game.post<ApiEnvelope, CancelPayoutOrderBody>(
        '/player/payout/orders/cancel',
        body,
        { silent: true },
      )
      markPlayerDataMayChange({ repeatForMs: 5 * 60 * 1000 })
      void nuxtApp.$refreshSupportProfile().catch(() => undefined)
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to cancel payout order.')
      cancelPayoutOrderError.value = message
      throw new Error(message)
    } finally {
      cancelPayoutOrderPendingId.value = null
    }
  }

  return {
    cancelPayoutOrder,
    cancelPayoutOrderError,
    cancelPayoutOrderPendingId,
    createPayoutOrder,
    createPayoutOrderError,
    createPayoutOrderPending,
  }
}
