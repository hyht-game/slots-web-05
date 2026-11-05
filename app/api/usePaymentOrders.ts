import { stripEventSourceUrlParams } from '~/utils/eventSourceUrl'
import { getBrowserDeviceId } from '~/lib/browser-device-id'

export const PAYMENT_ORDER_SOURCE = {
  UNSPECIFIED: 0,
  SHOP: 1,
  ACTIVITY_CHOOSE_ONE_FROM_THREE: 2,
  ACTIVITY_PIGGY: 3,
  ACTIVITY_RECHARGE_REBATE: 4,
  ACTIVITY_DAILY_FORTUNE_PREMIUM: 'ORDER_SOURCE_ACTIVITY_DAILY_FORTUNE_PREMIUM',
  ACTIVITY_DAILY_FORTUNE_ULTIMATE: 'ORDER_SOURCE_ACTIVITY_DAILY_FORTUNE_ULTIMATE',
  ACTIVITY_BONUS_LADDER: 7,
  ACTIVITY_CARNIVAL: 8,
} as const

export type PaymentOrderSource = typeof PAYMENT_ORDER_SOURCE[keyof typeof PAYMENT_ORDER_SOURCE]
export type PaymentMethodCode = string

export interface CreatePaymentOrderBody {
  device_id?: string
  event_source_url?: string
  order_source: PaymentOrderSource
  payment_method: PaymentMethodCode
  source_order_id: number
}

interface CreatePaymentOrderResponseData {
  payment_link?: string
}

function getPaymentLink(data: unknown) {
  if (typeof data !== 'object' || !data) return ''

  const record = data as {
    paymentLink?: unknown
    payment_link?: unknown
  }

  if (typeof record.payment_link === 'string') return record.payment_link.trim()
  if (typeof record.paymentLink === 'string') return record.paymentLink.trim()
  return ''
}

function getDefaultEventSourceUrl() {
  if (!import.meta.client) return ''
  return window.location.href
}

export function usePaymentOrders() {
  const { game } = useApiRequest()
  const { markPaymentRewardAnimationPending, markPlayerDataMayChange } = usePlayerDataRefreshGate()
  const createPaymentOrderPendingKey = useState<string | null>('create-payment-order-pending-key', () => null)
  const createPaymentOrderPendingId = useState<number | null>('create-payment-order-pending-id', () => null)
  const createPaymentOrderError = useState<string | null>('create-payment-order-error', () => null)

  function getPaymentOrderPendingKey(body: Pick<CreatePaymentOrderBody, 'order_source' | 'source_order_id'>) {
    return `${body.order_source}:${body.source_order_id}`
  }

  function isCreatingPaymentOrder(orderSource: PaymentOrderSource, sourceOrderId?: number) {
    return typeof sourceOrderId === 'number'
      && createPaymentOrderPendingKey.value === getPaymentOrderPendingKey({
        order_source: orderSource,
        source_order_id: sourceOrderId,
      })
  }

  async function createPaymentOrder(body: CreatePaymentOrderBody) {
    // 记录当前卡片的 pending key，确保只有被点击的套餐展示 loading。
    createPaymentOrderPendingKey.value = getPaymentOrderPendingKey(body)
    createPaymentOrderPendingId.value = body.source_order_id
    createPaymentOrderError.value = null

    try {
      const requestBody: CreatePaymentOrderBody = {
        ...body,
        device_id: await getBrowserDeviceId(),
        event_source_url: stripEventSourceUrlParams(body.event_source_url?.trim() || getDefaultEventSourceUrl()),
      }
      const response = await game.post<ApiEnvelope<CreatePaymentOrderResponseData>, CreatePaymentOrderBody>('/player/payment/orders', requestBody, { silent: true })
      const paymentLink = getPaymentLink(response.data)

      if (!paymentLink) {
        throw new Error('Payment link is missing. Please try again later.')
      }

      const paymentReturnRefreshMs = 10 * 60 * 1000
      markPlayerDataMayChange({ repeatForMs: paymentReturnRefreshMs })
      markPaymentRewardAnimationPending(paymentReturnRefreshMs)
      // 支付在站外完成，用户可能付款成功后才返回，所以短时间内保持余额/VIP 等数据可刷新。
      return paymentLink
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to create payment order.')
      createPaymentOrderError.value = message
      throw new Error(message)
    } finally {
      createPaymentOrderPendingKey.value = null
      createPaymentOrderPendingId.value = null
    }
  }

  return {
    createPaymentOrder,
    createPaymentOrderError,
    createPaymentOrderPendingId,
    createPaymentOrderPendingKey,
    isCreatingPaymentOrder,
  }
}
