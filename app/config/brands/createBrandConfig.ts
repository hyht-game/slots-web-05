import type { BrandConfig, BrandDefinition, DeepPartial } from './types'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function mergeConfig<T>(base: T, overrides?: DeepPartial<T>): T {
  if (!isPlainObject(base) || !isPlainObject(overrides)) return (overrides ?? base) as T

  const result: Record<string, unknown> = { ...base }
  Object.entries(overrides).forEach(([key, overrideValue]) => {
    if (overrideValue === undefined) return
    const baseValue = result[key]
    result[key] = isPlainObject(baseValue) && isPlainObject(overrideValue)
      ? mergeConfig(baseValue, overrideValue)
      : overrideValue
  })
  return result as T
}

export function createBrandConfig(definition: BrandDefinition): BrandConfig {
  const assetRoot = `/brands/${definition.assetId || definition.id}`
  const { name, fullName } = definition
  const primaryDomain = definition.domains[0] || ''
  const legalName = definition.legalName || fullName
  const supportEmail = definition.supportEmail || `support@${primaryDomain}`

  const assets: BrandConfig['assets'] = {
    appleTouchIcon: `${assetRoot}/pwa/apple-touch-icon.png`,
    faviconSvg: `${assetRoot}/favicon.svg`,
    gameLoading: `${assetRoot}/loading.gif`,
    iosInstallGuideHand: `${assetRoot}/ios-pwa/hand.webp`,
    iosInstallGuideMain: `${assetRoot}/ios-pwa/main.webp`,
    logoMark: `${assetRoot}/logo.webp`,
    logoWordmark: `${assetRoot}/logo.gif`,
    manifest: '/manifest.webmanifest',
    pwaIcon192: `${assetRoot}/pwa/icon-192.png`,
    pwaIcon512: `${assetRoot}/pwa/icon-512.png`,
  }

  const meta: BrandConfig['meta'] = {
    backgroundColor: '#03050f',
    description: `Play casino-style games with virtual coins at ${name}.`,
    themeColor: '#070a18',
    title: fullName,
  }

  const copy: BrandConfig['copy'] = {
    accessBlocked: {
      description: `Due to regional restrictions, we are unable to provide access to ${name} from your current location.`,
      seoDescription: `${name} is not available in your current region.`,
      seoTitle: `Access Restricted | ${name}`,
      title: `${name} is not available in your current region.`,
    },
    auth: {
      installedIosGoogleWarning: `Google sign-in may not work inside the installed iPhone app. Please open ${name} in Safari and sign in there.`,
      logoutTitle: `Sign out of ${name}?`,
    },
    dailyPwa: {
      description: `Add ${name} to your device for quick access and a clean, full-screen experience.`,
      eyebrow: `${name} APP`,
    },
    footer: {
      copyright: `${name}. All rights reserved. Virtual currency only. No real money gambling.`,
      description: 'Play casino-style games with virtual coins, daily rewards, and fresh promotions.',
    },
    navigation: { picks: `${name} Picks` },
    promotions: {
      pageDescription: `Browse all active ${name} promotions, including welcome offers, rebates, daily rewards, and limited-time bonus events.`,
      pageTitle: `Promotions | ${name}`,
    },
    pwaInstallGuide: {
      default: {
        copy: `Add ${name} to your device for a faster launch, cleaner full-screen play, and one-tap access back to the lobby.`,
        hint: 'If the install option does not appear, refresh once or check your browser menu.',
        steps: ['Find the install icon near your browser address bar or open the browser menu.', 'Choose Install App or Add to Home Screen.', `Confirm the prompt, then launch ${name} directly from your device.`],
        title: `Install ${fullName}`,
      },
      externalBrowserDefault: {
        copy: `Open ${name} in your device browser for a smoother and more reliable account experience.`,
        hint: 'Copy this page link, then paste it into Safari, Chrome, or your preferred browser.',
        steps: ['Tap Copy URL below.', 'Open your device browser.', `Paste the URL to continue on the ${name} homepage.`],
        title: 'Open in your browser',
      },
      iosChrome: {
        copy: `This browser cannot install web apps directly on iPhone. Tap Got It to copy the URL, then open ${name} in Safari.`,
        hint: `After opening the copied URL in Safari, use the Share menu to add ${name} to your Home Screen.`,
        steps: ['Tap Got It to copy the URL.', 'Open Safari and paste the copied URL.', 'Tap the Share button at the bottom of Safari.'],
        title: 'Open in Safari to install',
      },
      iosSafari: {
        copy: `Install ${name} from Safari by adding it to your Home Screen for a cleaner full-screen launch.`,
        hint: 'If you do not see Add to Home Screen, scroll the share menu or refresh the page once.',
        steps: ['Tap the Share button at the bottom of Safari.', 'Choose Add to Home Screen from the share menu.', `Tap Add, then launch ${name} from your Home Screen.`],
        title: `Add ${name} to Home Screen`,
      },
      macFirefox: {
        copy: `Firefox on Mac does not support installing ${name} as a desktop web app. Use Chrome or Edge, or use Safari on macOS Sonoma or later to add ${name} to your Dock.`,
        hint: 'Your account and rewards stay the same. Open this site in a supported browser and install from there.',
        steps: [`Open ${name} in Chrome or Microsoft Edge on your Mac.`, 'Use the install icon near the address bar, or open the browser menu and choose Install App.', 'If you prefer Safari, open the site there and choose File > Add to Dock.'],
        title: 'Install from Chrome or Edge',
      },
    },
    staticPages: {
      aboutDescription: `The ${name} story page is being prepared.`,
      privacyDescription: `How ${name} collects, uses, shares, and protects personal information.`,
      termsDescription: `Terms governing access to and use of ${name} services.`,
    },
  }

  return {
    id: definition.id,
    domains: definition.domains,
    googleClientId: definition.googleClientId?.trim() || '',
    name,
    fullName,
    legalName,
    supportEmail,
    assets: mergeConfig<BrandConfig['assets']>(assets, definition.assets),
    meta: mergeConfig<BrandConfig['meta']>(meta, definition.meta),
    copy: mergeConfig<BrandConfig['copy']>(copy, definition.copy),
  }
}
