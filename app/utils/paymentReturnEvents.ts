export const PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT = 'spinbison:payment-return-player-data-refresh'
export const PAYMENT_RETURN_CLAIMABLE_POPUP_MIN_DELAY_MS = 2_200

export interface PaymentReturnPlayerDataRefreshDetail {
  attempt: number
  claimablePopupDelayMs?: number
  reason: 'payment-return'
  source: 'payment'
  userKey: string
}

export function dispatchPaymentReturnPlayerDataRefresh(detail: PaymentReturnPlayerDataRefreshDetail) {
  if (!import.meta.client) return

  window.dispatchEvent(new CustomEvent<PaymentReturnPlayerDataRefreshDetail>(
    PAYMENT_RETURN_PLAYER_DATA_REFRESH_EVENT,
    { detail },
  ))
}
