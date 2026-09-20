const DEFAULT_CONFIG_BASE_URL = 'https://assets.zzdyu.com/dev/config/'

function normalizeConfigPath(value: unknown) {
  const path = typeof value === 'string' && value.trim() ? value.trim() : ''

  if (
    !path
    || path.startsWith('/')
    || path.includes('..')
    || path.includes('\\')
    || path.includes('://')
    || !path.endsWith('.json')
    || !/^[A-Za-z0-9._/-]+$/.test(path)
  ) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid config path.',
    })
  }

  return path
}

export default defineEventHandler(async (event): Promise<unknown> => {
  const query = getQuery(event)
  const path = normalizeConfigPath(query.path)
  const config = useRuntimeConfig(event)
  // 服务端代理统一远程配置的基础地址，同时阻止任意 URL 被转发。
  const configBaseUrl = config.public.configBaseUrl || DEFAULT_CONFIG_BASE_URL
  const targetUrl = new URL(path, configBaseUrl.endsWith('/') ? configBaseUrl : `${configBaseUrl}/`)
  targetUrl.searchParams.set('_fresh', Date.now().toString())

  setHeader(event, 'cache-control', 'no-store')

  return await $fetch<unknown>(targetUrl.toString(), {
    retry: 2,
    retryDelay: 180,
    retryStatusCodes: [400, 408, 425, 429, 500, 502, 503, 504],
  })
})
