export interface PurchaseOffer {
  bonusGcAmount?: string
  bonusScAmount?: string
  id: string
  featuredBadge?: string
  kind: 'featured' | 'standard'
  price: string
  promoLabel?: string
  rawPrice?: number
  scAmount: string
  sourceOrderId?: number
  gcAmount: string
  title: string
}
