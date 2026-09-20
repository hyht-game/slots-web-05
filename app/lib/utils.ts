import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const API_CURRENCY_DISPLAY_DIVISOR = 100

export function normalizeApiCurrencyAmount(value: number): number
export function normalizeApiCurrencyAmount(value: null): null
export function normalizeApiCurrencyAmount(value: number | null): number | null
export function normalizeApiCurrencyAmount(value: number | null) {
  return value === null ? null : value / API_CURRENCY_DISPLAY_DIVISOR
}

export function isMobileLikeBrowser() {
  if (!import.meta.client) return false

  const userAgent = navigator.userAgent
  const isPhoneSize = window.matchMedia('(max-width: 1000px)').matches
  const isIpad = /iPad/i.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && window.matchMedia('(max-width: 1366px)').matches)
  const isAndroidTablet = /Android/i.test(userAgent) && !/Mobile/i.test(userAgent)

  return isPhoneSize || isIpad || isAndroidTablet
}

export function openPendingExternalTab(options: { mobileOnly?: boolean } = {}) {
  if (!import.meta.client) return false
  if (options.mobileOnly && !isMobileLikeBrowser()) return null

  const popup = window.open('about:blank', '_blank')
  if (popup) {
    popup.opener = null
    return popup
  }

  return false
}

export function redirectPendingExternalTab(tab: Window | false | null, url: string) {
  if (!import.meta.client) return false

  if (!tab) {
    const popup = window.open(url, '_blank')
    if (popup) {
      popup.opener = null
      return true
    }

    return false
  }

  if (tab.closed) return false

  try {
    tab.location.href = url
    return true
  } catch {
    return false
  }
}
