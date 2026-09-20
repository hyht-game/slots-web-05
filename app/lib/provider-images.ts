interface ProviderImageSource {
  id?: string
  name?: string
}

const PROVIDER_IMAGE_FILE_MAP: Record<string, string> = {
  '3oaks': '3OAKS.webp',
  askmelot: 'ASKMELOT.webp',
  bg: 'BG.webp',
  bng: 'BNG.webp',
  btg: 'BTG.webp',
  cp: 'CP.webp',
  cq9: 'CQ9.webp',
  evo: 'EVO.webp',
  fachai: 'FaChai.webp',
  g759: 'G759.webp',
  habanero: 'HABANERO.webp',
  hacksaw: 'Hacksaw.webp',
  jdb: 'JDB.webp',
  jili: 'JILI.webp',
  ka: 'KA.webp',
  mascot: 'MASCOT.webp',
  mg: 'MG.webp',
  mini: 'MINI.webp',
  netent: 'NETENT.webp',
  pg: 'PG.webp',
  playtech: 'PLAYTECH.webp',
  popiplay: 'POPIPLAY.webp',
  popok: 'POPOK.webp',
  pp: 'PP.webp',
  ppvideo: 'PPVIDEO.webp',
  r88: 'R88.webp',
  rt: 'RT.webp',
  s7: 'S7.webp',
  spade: 'SPADE.webp',
  tada: 'TADA.webp',
  wg: 'WG.webp',
}

function normalizeProviderImageKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

export function getProviderImageSrc(provider: ProviderImageSource) {
  const id = provider.id || ''
  const candidates = [
    provider.name || '',
    id,
    ...id.split(':'),
  ]

  for (const candidate of candidates) {
    const fileName = PROVIDER_IMAGE_FILE_MAP[normalizeProviderImageKey(candidate)]
    if (fileName) return `/images/providers/${fileName}`
  }

  return ''
}
