export type BrandInstallGuideContent = {
  copy: string
  hint: string
  steps: string[]
  title: string
}

export type BrandConfig = {
  id: string
  domains: string[]
  googleClientId: string
  name: string
  fullName: string
  legalName: string
  supportEmail: string
  assets: {
    appleTouchIcon: string
    faviconSvg: string
    gameLoading: string
    iosInstallGuideHand: string
    iosInstallGuideMain: string
    logoMark: string
    logoWordmark: string
    manifest: string
    pwaIcon192: string
    pwaIcon512: string
  }
  meta: {
    backgroundColor: string
    description: string
    themeColor: string
    title: string
  }
  copy: {
    accessBlocked: {
      description: string
      seoDescription: string
      seoTitle: string
      title: string
    }
    auth: {
      installedIosGoogleWarning: string
      logoutTitle: string
    }
    dailyPwa: {
      description: string
      eyebrow: string
    }
    footer: {
      copyright: string
      description: string
    }
    navigation: {
      picks: string
    }
    promotions: {
      pageDescription: string
      pageTitle: string
    }
    pwaInstallGuide: {
      default: BrandInstallGuideContent
      externalBrowserDefault: BrandInstallGuideContent
      iosChrome: BrandInstallGuideContent
      iosSafari: BrandInstallGuideContent
      macFirefox: BrandInstallGuideContent
    }
    staticPages: {
      aboutDescription: string
      privacyDescription: string
      termsDescription: string
    }
  }
}

export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [Key in keyof T]?: DeepPartial<T[Key]> }
    : T

export type BrandDefinition = {
  id: string
  domains: string[]
  fullName: string
  googleClientId?: string
  legalName?: string
  name: string
  supportEmail?: string
  assetId?: string
  assets?: DeepPartial<BrandConfig['assets']>
  copy?: DeepPartial<BrandConfig['copy']>
  meta?: DeepPartial<BrandConfig['meta']>
}
