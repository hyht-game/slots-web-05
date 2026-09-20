function normalizeHostIp(value: string) {
  const host = value.trim().replace(/^\[/, '').replace(/\]$/, '')
  if (host.includes(':') && !host.includes('.')) return ''
  return host.split(':')[0] || ''
}

function isIpv4(value: string) {
  const parts = value.split('.')
  return parts.length === 4 && parts.every((part) => {
    if (!/^\d+$/.test(part)) return false
    const number = Number(part)
    return Number.isInteger(number) && number >= 0 && number <= 255
  })
}

function isLoopbackIp(value: string) {
  return value === '127.0.0.1' || value === '::1' || value === 'localhost'
}

function getPrivateIpv4Rank(value: string) {
  if (!isIpv4(value)) return 0
  const [first = 0, second = 0] = value.split('.').map(Number)
  if (first === 192 && second === 168) return 4
  if (first === 10) return 3
  if (first === 172 && second >= 16 && second <= 31) return 2
  if (first === 169 && second === 254) return 1
  return 0
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'cache-control', 'no-store')

  const hostIp = normalizeHostIp(getHeader(event, 'host') || '')
  if (hostIp && !isLoopbackIp(hostIp) && isIpv4(hostIp)) {
    return {
      ip: hostIp,
      source: 'host',
    }
  }

  try {
    const { networkInterfaces } = await import('node:os')
    const candidates = Object.values(networkInterfaces())
      .flatMap(item => item ?? [])
      .filter(item => item.family === 'IPv4' && !item.internal && isIpv4(item.address))
      .map(item => item.address)
      .sort((left, right) => getPrivateIpv4Rank(right) - getPrivateIpv4Rank(left))

    return {
      ip: candidates[0] || '127.0.0.1',
      source: candidates[0] ? 'network-interface' : 'fallback',
    }
  } catch {
    return {
      ip: '127.0.0.1',
      source: 'fallback',
    }
  }
})
