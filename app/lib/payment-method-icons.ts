const PAYMENT_METHOD_ICON_MATCHERS = [
  { icon: '/icons/apple-pay.svg', keywords: ['applepay', 'apple'] },
  { icon: '/icons/google-pay.svg', keywords: ['googlepay', 'gpay', 'google'] },
  { icon: '/icons/paypal.svg', keywords: ['paypal'] },
  { icon: '/icons/cash-app.svg', keywords: ['cashapp'] },
  { icon: '/icons/card.svg', keywords: ['creditcard', 'debitcard', 'bankcard', 'card', 'visa', 'mastercard'] },
] as const

export function getPaymentMethodIcon(method: string, label: string) {
  const normalized = `${method} ${label}`.toLowerCase().replace(/[^a-z0-9]+/g, '')
  return PAYMENT_METHOD_ICON_MATCHERS.find(item => (
    item.keywords.some(keyword => normalized.includes(keyword))
  ))?.icon ?? null
}
