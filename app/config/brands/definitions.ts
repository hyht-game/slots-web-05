import type { BrandDefinition } from './types'

export const DEFAULT_BRAND_ID = 'phiboss'

export const BRAND_DEFINITIONS: BrandDefinition[] = [
  {
    id: 'phiboss',
    domains: ['phiboss.com'],
    name: 'PHIBOSS',
    fullName: 'PhiBoss Casino',
    legalName: 'PhiBoss',
    assetId: 'phiboss',
    assets: {
      appleTouchIcon: '/brands/phiboss/pwa/icon-180.webp',
      faviconSvg: '/brands/phiboss/logo.webp',
      gameLoading: '/brands/phiboss/logo.webp',
      iosInstallGuideHand: '/brands/phiboss/ios-pwa/hand.webp',
      iosInstallGuideMain: '/brands/phiboss/ios-pwa/main.webp',
      logoMark: '/brands/phiboss/logo.webp',
      logoWordmark: '/brands/phiboss/logo.webp',
      pwaIcon192: '/brands/phiboss/pwa/icon-192.webp',
      pwaIcon512: '/brands/phiboss/pwa/icon-512.webp',
    },
    copy: {
      footer: {
        copyright: 'PhiBoss Casino. All rights reserved. Virtual currency only. No real money gambling.',
        description: 'Join the Boss and discover casino-style games, daily rewards, and fresh promotions.',
      },
    },
    meta: {
      description: 'Join PhiBoss for casino-style games, daily rewards, and fresh promotions.',
      title: 'PhiBoss Casino',
    },
  },
]
