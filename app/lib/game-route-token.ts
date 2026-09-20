const GAME_ROUTE_TOKEN_PREFIX = 'g1_'
const GAME_ROUTE_TOKEN_KEY = 'spinbison-play-route-v1'

function encodeUtf8(value: string) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(value)

  const encoded = encodeURIComponent(value)
  const bytes: number[] = []

  for (let index = 0; index < encoded.length; index += 1) {
    const char = encoded[index] || ''
    if (char === '%' && index + 2 < encoded.length) {
      bytes.push(Number.parseInt(encoded.slice(index + 1, index + 3), 16))
      index += 2
    } else {
      bytes.push(char.charCodeAt(0))
    }
  }

  return new Uint8Array(bytes)
}

function decodeUtf8(bytes: Uint8Array) {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes)

  const escaped = Array.from(bytes, byte => `%${byte.toString(16).padStart(2, '0')}`).join('')
  return decodeURIComponent(escaped)
}

function xorRouteBytes(bytes: Uint8Array) {
  const keyBytes = encodeUtf8(GAME_ROUTE_TOKEN_KEY)
  const output = new Uint8Array(bytes.length)

  bytes.forEach((byte, index) => {
    const positionSalt = (index * 31 + 17) & 0xff
    output[index] = byte ^ (keyBytes[index % keyBytes.length] || 0) ^ positionSalt
  })

  return output
}

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

function hexToBytes(hex: string) {
  if (!hex || hex.length % 2 !== 0 || !/^[\da-f]+$/i.test(hex)) {
    throw new Error('Invalid game route token.')
  }

  const bytes = new Uint8Array(hex.length / 2)

  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16)
  }

  return bytes
}

export function encodeGameRouteId(gameId: string) {
  if (!gameId) return ''
  return `${GAME_ROUTE_TOKEN_PREFIX}${bytesToHex(xorRouteBytes(encodeUtf8(gameId)))}`
}

export function decodeGameRouteId(routeValue: string) {
  if (!routeValue.startsWith(GAME_ROUTE_TOKEN_PREFIX)) return routeValue

  try {
    const tokenHex = routeValue.slice(GAME_ROUTE_TOKEN_PREFIX.length)
    return decodeUtf8(xorRouteBytes(hexToBytes(tokenHex)))
  } catch {
    // 兼容异常路由，避免用户被卡在游戏页空白状态。
    return routeValue
  }
}
