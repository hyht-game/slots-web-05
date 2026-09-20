export const DEFAULT_API_BASE_URL = 'https://api.zzdyu.com'

const ABSOLUTE_URL_RE = /^https?:\/\//i

export function normalizeApiPath(path: string) {
  return path.startsWith('/') ? path : `/${path}`
}

export function isAbsoluteApiUrl(path: string) {
  return ABSOLUTE_URL_RE.test(path)
}

function getRuntimeConfigString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function resolveApiBaseUrl(path: string) {
  const config = useRuntimeConfig()
  const publicConfig = config.public
  const adminApiBaseUrl = getRuntimeConfigString(publicConfig.adminApiBaseUrl)
  const apiBaseUrl = getRuntimeConfigString(publicConfig.apiBaseUrl)
  const authApiBaseUrl = getRuntimeConfigString(publicConfig.authApiBaseUrl)
  const gameApiBaseUrl = getRuntimeConfigString(publicConfig.gameApiBaseUrl)

  if (path.startsWith('/admin/v1') && adminApiBaseUrl) return adminApiBaseUrl
  if (path.startsWith('/auth/v1') && authApiBaseUrl) return authApiBaseUrl
  if (path.startsWith('/game/v1') && gameApiBaseUrl) return gameApiBaseUrl
  return apiBaseUrl || DEFAULT_API_BASE_URL
}

export function createApiUrl(path: string) {
  if (isAbsoluteApiUrl(path)) return path

  const normalizedPath = normalizeApiPath(path)
  const apiBaseUrl = resolveApiBaseUrl(normalizedPath)

  return `${apiBaseUrl.replace(/\/+$/, '')}${normalizedPath}`
}
