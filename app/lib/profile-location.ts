export interface ProfileSelectOption {
  code: string
  label: string
}

export const PROFILE_COUNTRY_OPTIONS: ProfileSelectOption[] = [
  { code: 'US', label: 'United States' },
]

export const PROFILE_STATE_OPTIONS: ProfileSelectOption[] = [
  { code: 'AL', label: 'Alabama' },
  { code: 'AK', label: 'Alaska' },
  { code: 'AZ', label: 'Arizona' },
  { code: 'AR', label: 'Arkansas' },
  { code: 'CA', label: 'California' },
  { code: 'CO', label: 'Colorado' },
  { code: 'CT', label: 'Connecticut' },
  { code: 'DE', label: 'Delaware' },
  { code: 'DC', label: 'District of Columbia' },
  { code: 'FL', label: 'Florida' },
  { code: 'GA', label: 'Georgia' },
  { code: 'HI', label: 'Hawaii' },
  { code: 'ID', label: 'Idaho' },
  { code: 'IL', label: 'Illinois' },
  { code: 'IN', label: 'Indiana' },
  { code: 'IA', label: 'Iowa' },
  { code: 'KS', label: 'Kansas' },
  { code: 'KY', label: 'Kentucky' },
  { code: 'LA', label: 'Louisiana' },
  { code: 'ME', label: 'Maine' },
  { code: 'MD', label: 'Maryland' },
  { code: 'MA', label: 'Massachusetts' },
  { code: 'MI', label: 'Michigan' },
  { code: 'MN', label: 'Minnesota' },
  { code: 'MS', label: 'Mississippi' },
  { code: 'MO', label: 'Missouri' },
  { code: 'MT', label: 'Montana' },
  { code: 'NE', label: 'Nebraska' },
  { code: 'NV', label: 'Nevada' },
  { code: 'NH', label: 'New Hampshire' },
  { code: 'NJ', label: 'New Jersey' },
  { code: 'NM', label: 'New Mexico' },
  { code: 'NY', label: 'New York' },
  { code: 'NC', label: 'North Carolina' },
  { code: 'ND', label: 'North Dakota' },
  { code: 'OH', label: 'Ohio' },
  { code: 'OK', label: 'Oklahoma' },
  { code: 'OR', label: 'Oregon' },
  { code: 'PA', label: 'Pennsylvania' },
  { code: 'RI', label: 'Rhode Island' },
  { code: 'SC', label: 'South Carolina' },
  { code: 'SD', label: 'South Dakota' },
  { code: 'TN', label: 'Tennessee' },
  { code: 'TX', label: 'Texas' },
  { code: 'UT', label: 'Utah' },
  { code: 'VT', label: 'Vermont' },
  { code: 'VA', label: 'Virginia' },
  { code: 'WA', label: 'Washington' },
  { code: 'WV', label: 'West Virginia' },
  { code: 'WI', label: 'Wisconsin' },
  { code: 'WY', label: 'Wyoming' },
]

function normalizeText(value: string | undefined) {
  return value?.trim().toLowerCase() || ''
}

function normalizeCode(value: string | undefined) {
  return value?.trim().toUpperCase() || ''
}

function findOption(value: string | undefined, options: ProfileSelectOption[]) {
  const normalizedCode = normalizeCode(value)
  const normalizedText = normalizeText(value)

  return options.find(option => (
    option.code === normalizedCode
    || option.label.toLowerCase() === normalizedText
  )) || null
}

export function normalizeCountryCode(value: string | undefined) {
  const normalizedValue = normalizeText(value)
  if (normalizedValue === 'usa' || normalizedValue === 'united states of america') return 'US'
  return findOption(value, PROFILE_COUNTRY_OPTIONS)?.code || ''
}

export function normalizeStateCode(value: string | undefined) {
  return findOption(value, PROFILE_STATE_OPTIONS)?.code || ''
}

export function getCountryLabel(value: string | undefined) {
  return findOption(value, PROFILE_COUNTRY_OPTIONS)?.label || ''
}

export function getStateLabel(value: string | undefined) {
  return findOption(value, PROFILE_STATE_OPTIONS)?.label || ''
}

export function isValidUsZipCode(value: string) {
  return /^\d{5}(?:-\d{4})?$/.test(value.trim())
}

export function containsChineseText(value: string) {
  return /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(value)
}
