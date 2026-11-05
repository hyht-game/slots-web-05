import type { BrandDefinition } from './types'

export const DEFAULT_BRAND_ID = 'phiboss'

export const BRAND_DEFINITIONS: BrandDefinition[] = [
  {
    id: 'phiboss',
    domains: ['phiboss.com'],
    name: 'Sunset Jack',
    fullName: 'Sunset Jack Casino',
    legalName: 'Sunset Jack',
    assetId: 'sunset-jack',
    assets: {
      appleTouchIcon: '/brands/sunset-jack/pwa/icon-180.png',
      faviconSvg: '/brands/sunset-jack/favicon.png',
      gameLoading: '/brands/sunset-jack/logo.webp',
      iosInstallGuideHand: '/brands/phiboss/ios-pwa/hand.webp',
      iosInstallGuideMain: '/brands/sunset-jack/ios-pwa/main.webp',
      logoMark: '/brands/sunset-jack/logo.webp',
      logoWordmark: '/brands/sunset-jack/logo-wordmark.webp',
      pwaIcon192: '/brands/sunset-jack/pwa/icon-192.png',
      pwaIcon512: '/brands/sunset-jack/pwa/icon-512.png',
    },
    copy: {
      footer: {
        copyright: 'Sunset Jack Casino. All rights reserved. Virtual currency only. No real money gambling.',
        description: 'Join Sunset Jack and discover casino-style games, daily rewards, and fresh promotions.',
      },
    },
    meta: {
      description: 'Join Sunset Jack for casino-style games, daily rewards, and fresh promotions.',
      title: 'Sunset Jack Casino',
    },
  },
]
