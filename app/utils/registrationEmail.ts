export const REGISTRATION_EMAIL_DOMAINS = [
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'ymail.com',
  'rocketmail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'icloud.com',
  'me.com',
  'mac.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'comcast.net',
  'verizon.net',
  'att.net',
  'sbcglobal.net',
  'bellsouth.net',
  'cox.net',
  'charter.net',
  'spectrum.net',
  'earthlink.net',
  'mail.com',
  'zoho.com',
] as const

export function isValidEmailAddress(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function isSupportedRegistrationEmail(value: string) {
  const email = value.trim()
  if (!isValidEmailAddress(email)) return false

  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase()
  return REGISTRATION_EMAIL_DOMAINS.some(knownDomain => knownDomain === domain)
}

export function buildRegistrationEmailSuggestions(rawValue: string) {
  const value = rawValue.trim()
  const atIndex = value.indexOf('@')
  const localPart = atIndex >= 0 ? value.slice(0, atIndex) : value
  const domainQuery = atIndex >= 0 ? value.slice(atIndex + 1).toLowerCase() : ''

  if (!localPart || atIndex < 0 || value.indexOf('@', atIndex + 1) >= 0) return []

  return REGISTRATION_EMAIL_DOMAINS
    .filter(domain => domain.startsWith(domainQuery) && domain !== domainQuery)
    .map(domain => ({
      domain,
      email: `${localPart}@${domain}`,
    }))
}
