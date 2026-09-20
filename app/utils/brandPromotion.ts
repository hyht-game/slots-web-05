import type { BrandConfig } from '~/config/brands'
import { applyBrandTokens } from '~/config/brands'
import type { Promotion } from '~/mock/promotions'

export function applyBrandToPromotion(promotion: Promotion, brand: BrandConfig): Promotion {
  return {
    ...promotion,
    cardSubtitle: applyBrandTokens(promotion.cardSubtitle, brand),
    cardTitle: applyBrandTokens(promotion.cardTitle, brand),
    contentTitle: applyBrandTokens(promotion.contentTitle, brand),
    highlights: promotion.highlights.map(highlight => ({
      label: applyBrandTokens(highlight.label, brand),
      text: applyBrandTokens(highlight.text, brand),
    })),
    paragraphs: promotion.paragraphs.map(paragraph => applyBrandTokens(paragraph, brand)),
    subtitle: applyBrandTokens(promotion.subtitle, brand),
    title: applyBrandTokens(promotion.title, brand),
  }
}
