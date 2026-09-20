export const API_ERROR_MESSAGES: Record<number, string> = {
  400: 'Invalid request. Please check your input and try again.',
  401: 'Your session has expired. Please log in again.',
  404: 'The requested resource was not found.',
  409: 'This request conflicts with the current account state.',
  429: 'Too many requests. Please wait a moment and try again.',
  500: 'Server error. Please try again later.',
  2001: 'Player not found. Please log in again.',
  2002: 'Configuration is unavailable. Please try again later.',
  2003: 'This activity reward has already been claimed.',
  2004: 'Your profile has already been bound and cannot be updated again.',
  2005: 'Insufficient balance.',
  2006: 'The redeem amount is below the minimum withdrawal amount.',
  2007: 'The received amount after fees is invalid.',
  2008: 'Redeem order was not found.',
  2009: 'Redeem order details do not match your wallet record.',
  2010: 'This redeem order has already been completed.',
  2011: 'This redeem order has already been refunded.',
  2012: 'This redeem order is in an invalid state.',
  2013: 'Bonus is not enabled for this site.',
  2014: 'Bonus progress is not enough to redeem.',
  2015: 'Insufficient bonus balance.',
  2016: 'Bonus play is not allowed for this account.',
  2017: 'The bonus conversion amount is invalid.',
  3001: 'This email is already registered for this site.',
  3002: 'Incorrect email or password.',
  3003: 'The verification code is invalid or has expired.',
  3004: 'This account does not support email and password operations.',
  3005: 'This Google account does not match the current account.',
  3006: 'Google login failed because the ID token is invalid.',
}

export const API_NETWORK_ERROR_MESSAGE = 'Network error. Please check your connection and try again.'

type ApiCodeValue = number | string | null | undefined

export interface ApiEnvelope<TData = unknown> {
  code?: ApiCodeValue
  data?: TData
  error?: string
  error_code?: ApiCodeValue
  errorCode?: ApiCodeValue
  error_message?: string
  message?: string
  msg?: string
  statusMessage?: string
}

interface ApiErrorLike {
  code?: ApiCodeValue
  data?: ApiEnvelope
  error?: string
  error_code?: ApiCodeValue
  errorCode?: ApiCodeValue
  error_message?: string
  message?: string
  msg?: string
  name?: string
  response?: {
    status?: number
    _data?: ApiEnvelope
  }
  status?: number
  statusCode?: number
  statusMessage?: string
}

function getFiniteNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

export function getApiErrorCode(error: unknown) {
  if (typeof error !== 'object' || !error) return null

  const record = error as ApiErrorLike

  // 后端业务接口固定返回 HTTP 200，真实成功/失败只看返回体里的 code。
  return getFiniteNumber(record.data?.code)
    ?? getFiniteNumber(record.data?.error_code)
    ?? getFiniteNumber(record.data?.errorCode)
    ?? getFiniteNumber(record.response?._data?.code)
    ?? getFiniteNumber(record.response?._data?.error_code)
    ?? getFiniteNumber(record.response?._data?.errorCode)
    ?? getFiniteNumber(record.code)
    ?? getFiniteNumber(record.error_code)
    ?? getFiniteNumber(record.errorCode)
}


export function getApiHttpStatus(error: unknown) {
  if (typeof error !== 'object' || !error) return null

  const record = error as ApiErrorLike
  return getFiniteNumber(record.statusCode)
    ?? getFiniteNumber(record.status)
    ?? getFiniteNumber(record.response?.status)
}

export function isApiAuthError(error: unknown) {
  const code = getApiErrorCode(error)
  if (code === 401 || code === 403) return true

  // 正常业务错误不会走这里，仅作为代理/网络异常的兜底。
  const status = getApiHttpStatus(error)
  return status === 401 || status === 403
}

function getEnvelopeErrorText(envelope: ApiEnvelope | undefined) {
  return envelope?.message
    || envelope?.msg
    || envelope?.error_message
    || envelope?.error
    || envelope?.statusMessage
    || ''
}

function getApiResponseErrorText(error: unknown) {
  if (typeof error !== 'object' || !error) return ''

  const record = error as ApiErrorLike
  const shouldReadDirectEnvelope = !(error instanceof Error)
    || record.code !== undefined
    || record.error_code !== undefined
    || record.errorCode !== undefined
    || record.msg !== undefined
    || record.error_message !== undefined

  return getEnvelopeErrorText(record.response?._data)
    || getEnvelopeErrorText(record.data)
    || (shouldReadDirectEnvelope ? getEnvelopeErrorText(record as ApiEnvelope) : '')
}

function getGenericErrorText(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error !== 'object' || !error) return ''

  const record = error as ApiErrorLike
  return record.message
    || record.msg
    || record.error_message
    || record.error
    || ''
}

export function isApiNetworkError(error: unknown) {
  const apiMessage = getApiResponseErrorText(error)
  if (apiMessage) return false

  const code = getApiErrorCode(error)
  if (code !== null) return false

  const status = getApiHttpStatus(error)
  if (status !== null && status !== 0) return false
  if (status === 0) return true

  if (!import.meta.server && typeof navigator !== 'undefined' && navigator.onLine === false) return true

  if (typeof error !== 'object' || !error) return false

  const record = error as ApiErrorLike
  const name = record.name || (error instanceof Error ? error.name : '')
  const message = getGenericErrorText(error)
  const normalizedText = `${name} ${message}`.toLowerCase()

  return [
    'fetcherror',
    'failed to fetch',
    'fetch failed',
    'networkerror',
    '<no response>',
    'load failed',
    'internet connection',
    'err_network',
    'err_internet_disconnected',
    'err_connection',
    'no response',
  ].some(pattern => normalizedText.includes(pattern))
}

export class ApiBusinessError extends Error {
  code: number | null
  response: unknown

  constructor(response: unknown, fallback = 'Request failed. Please try again.') {
    super(getApiErrorMessage(response, fallback))
    this.name = 'ApiBusinessError'
    this.code = getApiErrorCode(response)
    this.response = response
  }
}

export function assertApiSuccessResponse<TData = unknown>(response: ApiEnvelope<TData> | unknown, fallback = 'Request failed. Please try again.'): asserts response is ApiEnvelope<TData> {
  if (typeof response !== 'object' || !response || !('code' in response)) return

  const code = getApiErrorCode(response)
  if (code === null || code === 0) return

  throw new ApiBusinessError(response, fallback)
}

export function getApiErrorMessage(error: unknown, fallback = 'Request failed. Please try again.') {
  if (isApiNetworkError(error)) return API_NETWORK_ERROR_MESSAGE

  const apiMessage = getApiResponseErrorText(error)
  if (apiMessage) return apiMessage

  const code = getApiErrorCode(error)
  if (code !== null && API_ERROR_MESSAGES[code]) return API_ERROR_MESSAGES[code]

  const status = getApiHttpStatus(error)
  if (status !== null && API_ERROR_MESSAGES[status]) return API_ERROR_MESSAGES[status]

  const genericMessage = getGenericErrorText(error)
  if (genericMessage) return genericMessage

  return fallback
}

export function toastApiError(error: unknown, fallback = 'Request failed. Please try again.') {
  const { toast } = useToast()
  const message = getApiErrorMessage(error, fallback)
  toast(message, 'error')
  return message
}
