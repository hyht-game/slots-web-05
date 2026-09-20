import type { BrandConfig } from './types'
import { createBrandConfig } from './createBrandConfig'
import { BRAND_DEFINITIONS, DEFAULT_BRAND_ID } from './definitions'

export type { BrandConfig, BrandDefinition, BrandInstallGuideContent } from './types'
export { BRAND_DEFINITIONS, DEFAULT_BRAND_ID } from './definitions'

export const BRAND_CONFIGS: Record<string, BrandConfig> = Object.fromEntries(
  BRAND_DEFINITIONS.map(definition => [definition.id, createBrandConfig(definition)]),
)

export const DEFAULT_BRAND = BRAND_CONFIGS[DEFAULT_BRAND_ID]!

function normalizeHostname(hostname: string) {
  return hostname.trim().toLowerCase().replace(/\.$/, '')
}

function hostnameMatchesDomain(hostname: string, domain: string) {
  const normalizedDomain = normalizeHostname(domain)
  return hostname === normalizedDomain || hostname.endsWith(`.${normalizedDomain}`)
}

export function resolveBrandByHostname(hostname: string) {
  const normalizedHostname = normalizeHostname(hostname)
  if (!normalizedHostname) return DEFAULT_BRAND
  return Object.values(BRAND_CONFIGS).find(brand => brand.domains.some(domain => hostnameMatchesDomain(normalizedHostname, domain))) ?? DEFAULT_BRAND
}

export function resolveBrandPackageByHostname(hostname: string) {
  const normalizedHostname = normalizeHostname(hostname)
  if (!normalizedHostname) return ''
  const brand = Object.values(BRAND_CONFIGS).find(item => item.domains.some(domain => hostnameMatchesDomain(normalizedHostname, domain)))
  return brand?.domains[0]?.trim() || ''
}

export function applyBrandTokens(value: string, brand: BrandConfig) {
  const replacements = {
    brandName: brand.name,
    brandFullName: brand.fullName,
    brandLegalName: brand.legalName,
    supportEmail: brand.supportEmail,
  }
  return value.replace(/\{\{(brandName|brandFullName|brandLegalName|supportEmail)\}\}/g, (_, key: keyof typeof replacements) => replacements[key])
}
