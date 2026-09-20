import { createApiUrl, isAbsoluteApiUrl, normalizeApiPath } from './apiBase'

type ApiMethod = 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT'

interface ApiRequestOptions<TBody = unknown> {
  body?: TBody
  headers?: HeadersInit
  method?: ApiMethod
  query?: Record<string, unknown>
  silent?: boolean
  skipAuth?: boolean
}

function createRequestUrl(path: string) {
  if (isAbsoluteApiUrl(path)) return path

  const normalizedPath = normalizeApiPath(path)

  if (normalizedPath.startsWith('/admin/v1')) return createApiUrl(normalizedPath)
  if (normalizedPath.startsWith('/auth/v1')) return createApiUrl(normalizedPath)
  if (normalizedPath.startsWith('/game/v1')) return createApiUrl(normalizedPath)

  return normalizedPath
}

function createApiRequestError(error: unknown, message: string) {
  const requestError = new Error(message) as Error & {
    code?: number | null
    originalError?: unknown
    status?: number | null
  }
  requestError.code = getApiErrorCode(error)
  requestError.status = getApiHttpStatus(error)
  requestError.originalError = error
  return requestError
}

export function useApiRequest() {
  const { authToken, authTokenType, ensureFreshAuthToken, refreshAuthToken } = useAuth()

  function createHeaders(options: ApiRequestOptions) {
    const headers = new Headers(options.headers)

    if (!options.skipAuth && authToken.value && !headers.has('Authorization')) {
      const tokenType = authTokenType.value?.trim() || 'Bearer'
      headers.set('Authorization', `${tokenType} ${authToken.value}`)
    }

    return headers
  }

  async function executeRequest<TResponse, TBody = unknown>(path: string, options: ApiRequestOptions<TBody>, headers: Headers) {
    const response = await $fetch<TResponse>(createRequestUrl(path), {
      body: ('body' in options ? options.body : undefined) as Record<string, any> | BodyInit | null | undefined,
      headers,
      method: options.method,
      query: options.query,
    })
    assertApiSuccessResponse(response)
    return response
  }

  async function request<TResponse, TBody = unknown>(path: string, options: ApiRequestOptions<TBody> = {}) {
    try {
      if (!options.skipAuth && !new Headers(options.headers).has('Authorization')) {
        // 请求前先刷新即将过期的 token，减少可避免的 401。
        await ensureFreshAuthToken(60, { silent: options.silent })
      }

      return await executeRequest<TResponse, TBody>(path, options, createHeaders(options))
    } catch (error) {
      if (isApiAuthError(error) && authToken.value && !options.skipAuth && !new Headers(options.headers).has('Authorization')) {
        try {
          // 如果后端仍然拒绝当前 token，就刷新一次并重试原请求。
          await refreshAuthToken({ silent: options.silent })
        } catch (refreshError) {
          const message = options.silent
            ? getApiErrorMessage(refreshError, 'Your session has expired. Please log in again.')
            : toastApiError(refreshError, 'Your session has expired. Please log in again.')
          throw createApiRequestError(refreshError, message)
        }

        try {
          return await executeRequest<TResponse, TBody>(path, options, createHeaders(options))
        } catch (retryError) {
          const message = options.silent ? getApiErrorMessage(retryError) : toastApiError(retryError)
          throw createApiRequestError(retryError, message)
        }
      }

      const message = options.silent ? getApiErrorMessage(error) : toastApiError(error)
      throw createApiRequestError(error, message)
    }
  }

  return {
    admin: {
      delete: <TResponse>(path: string, options?: Omit<ApiRequestOptions, 'method'>) => request<TResponse>(createApiUrl(`/admin/v1${normalizeApiPath(path)}`), { ...options, method: 'DELETE' }),
      get: <TResponse>(path: string, options?: Omit<ApiRequestOptions, 'method'>) => request<TResponse>(createApiUrl(`/admin/v1${normalizeApiPath(path)}`), { ...options, method: 'GET' }),
      patch: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/admin/v1${normalizeApiPath(path)}`), { ...options, body, method: 'PATCH' }),
      post: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/admin/v1${normalizeApiPath(path)}`), { ...options, body, method: 'POST' }),
      put: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/admin/v1${normalizeApiPath(path)}`), { ...options, body, method: 'PUT' }),
    },
    auth: {
      delete: <TResponse>(path: string, options?: Omit<ApiRequestOptions, 'method'>) => request<TResponse>(createApiUrl(`/auth/v1${normalizeApiPath(path)}`), { ...options, method: 'DELETE' }),
      get: <TResponse>(path: string, options?: Omit<ApiRequestOptions, 'method'>) => request<TResponse>(createApiUrl(`/auth/v1${normalizeApiPath(path)}`), { ...options, method: 'GET' }),
      patch: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/auth/v1${normalizeApiPath(path)}`), { ...options, body, method: 'PATCH' }),
      post: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/auth/v1${normalizeApiPath(path)}`), { ...options, body, method: 'POST' }),
      put: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/auth/v1${normalizeApiPath(path)}`), { ...options, body, method: 'PUT' }),
    },
    game: {
      delete: <TResponse>(path: string, options?: Omit<ApiRequestOptions, 'method'>) => request<TResponse>(createApiUrl(`/game/v1${normalizeApiPath(path)}`), { ...options, method: 'DELETE' }),
      get: <TResponse>(path: string, options?: Omit<ApiRequestOptions, 'method'>) => request<TResponse>(createApiUrl(`/game/v1${normalizeApiPath(path)}`), { ...options, method: 'GET' }),
      patch: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/game/v1${normalizeApiPath(path)}`), { ...options, body, method: 'PATCH' }),
      post: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/game/v1${normalizeApiPath(path)}`), { ...options, body, method: 'POST' }),
      put: <TResponse, TBody = unknown>(path: string, body?: TBody, options?: Omit<ApiRequestOptions<TBody>, 'body' | 'method'>) => request<TResponse, TBody>(createApiUrl(`/game/v1${normalizeApiPath(path)}`), { ...options, body, method: 'PUT' }),
    },
    request,
  }
}
