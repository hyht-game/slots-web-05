import type { Game, GameCategory } from '~/mock/games'
import { normalizeApiCurrencyAmount } from '~/lib/utils'

const DEFAULT_GAMES_CONFIG_FILE = 'tbgames.json'
const PACKAGE_CONFIG_FILE = 'tbpackage.json'
const DEFAULT_GAME_IMAGE_BASE_URL = 'https://assets.zzdyu.com/images/'
const GAME_CONFIG_STORAGE_KEY = 'hyht-game-config-v5'

type GameSortEntry = [string, number | string]

interface RemoteGameConfigItem {
  color?: string
  game_name?: string
  icon?: string
  icon_url?: string
  iconUrl?: string
  id?: number | string
  image?: string
  image_url?: string
  imageUrl?: string
  provider?: number | string
  provider_name?: string
  rank?: number | string
  sort?: GameSortEntry[]
  thumbnail?: string
}

interface RemotePackageConfigItem {
  area?: string
  activity_version?: string
  activityVersion?: string
  bonus_version?: string
  bonusVersion?: string
  icon?: string
  install?: number | string
  installReward?: number | string
  pkg?: string
  payment_version?: string
  paymentVersion?: string
  provider_games_version?: string
  providerGamesVersion?: string
  shop_version?: string
  shopVersion?: string
  vip_version?: string
  vipVersion?: string
  wallet_version?: string
  walletVersion?: string
}

export interface GameProviderItem {
  id: string
  name: string
  gameCount: number
}

export interface GameTagItem {
  id: string
  label: string
  order: number
  gameCount: number
}

interface GameConfigState {
  error: string | null
  file: string
  games: Game[]
  loadedAt: number | null
  loading: boolean
  providers: GameProviderItem[]
  tags: GameTagItem[]
}

interface PackageConfigState {
  area: string
  error: string | null
  file: string
  icon: string
  installReward: number
  loadedAt: number | null
  loading: boolean
  packageName: string
  versions: Partial<Record<PackageConfigVersionKey, string>>
}

type PackageConfigVersionKey = 'activity' | 'bonus' | 'payment' | 'providerGames' | 'shop' | 'vip' | 'wallet'

const CATEGORY_TAG_MAP: Partial<Record<string, GameCategory>> = {
  BACCARAT: 'baccarat',
  BLACKJACK: 'blackjack',
  CARD: 'card',
  FISH: 'arcade',
  GAME_SHOW: 'game_show',
  GAMESHOW: 'game_show',
  JACKPOT: 'jackpot',
  LIVE: 'live',
  MINIGAME: 'arcade',
  ORIGINALS: 'originals',
  POKER: 'poker',
  PUZZLE: 'puzzle',
  ROULETTE: 'roulette',
  SLOT: 'slots',
  SLOTS: 'slots',
  TABLE: 'table',
}

const FALLBACK_ACCENT_COLORS = [
  '#FF1075',
  '#FFB709',
  '#8B5CF6',
  '#1B5B90',
  '#00C6A7',
  '#FF6A1A',
  '#316CF4',
  '#EA2D37',
]

function createEmptyGameConfigState(): GameConfigState {
  return {
    error: null,
    file: '',
    games: [],
    loadedAt: null,
    loading: false,
    providers: [],
    tags: [],
  }
}

function createEmptyPackageConfigState(): PackageConfigState {
  return {
    area: '',
    error: null,
    file: '',
    icon: '',
    installReward: 0,
    loadedAt: null,
    loading: false,
    packageName: '',
    versions: {},
  }
}

function getString(value: unknown) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function normalizeComparableTag(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function normalizeConfigFile(value: unknown) {
  const file = getString(value)
  return file || DEFAULT_GAMES_CONFIG_FILE
}

function normalizePackageConfigPart(value: unknown) {
  return getString(value).replace(/[^A-Za-z0-9_-]/g, '')
}

function getPackageVersion(record: RemotePackageConfigItem, key: PackageConfigVersionKey) {
  const versionKeys: Record<PackageConfigVersionKey, Array<keyof RemotePackageConfigItem>> = {
    activity: ['activity_version', 'activityVersion'],
    bonus: ['bonus_version', 'bonusVersion'],
    payment: ['payment_version', 'paymentVersion'],
    providerGames: ['provider_games_version', 'providerGamesVersion'],
    shop: ['shop_version', 'shopVersion'],
    vip: ['vip_version', 'vipVersion'],
    wallet: ['wallet_version', 'walletVersion'],
  }

  for (const versionKey of versionKeys[key]) {
    const version = normalizePackageConfigPart(record[versionKey])
    if (version) return version
  }

  return ''
}

function buildPackageConfigState(value: unknown, packageName = ''): PackageConfigState | null {
  if (!Array.isArray(value)) return null

  const packageRecords = value
    .filter((item): item is RemotePackageConfigItem => Boolean(item && typeof item === 'object'))
  // tbpackage 是根配置：先选中当前包，再用 area/version 拼出其他配置文件。
  const matchedPackage = packageRecords.find(item => getString(item.pkg) === packageName) || packageRecords[0]
  if (!matchedPackage) return null

  const area = normalizePackageConfigPart(matchedPackage.area)
  const providerGamesVersion = getPackageVersion(matchedPackage, 'providerGames')
  if (!area || !providerGamesVersion) return null

  const versions: PackageConfigState['versions'] = {
    activity: getPackageVersion(matchedPackage, 'activity') || undefined,
    bonus: getPackageVersion(matchedPackage, 'bonus') || undefined,
    payment: getPackageVersion(matchedPackage, 'payment') || undefined,
    providerGames: providerGamesVersion,
    shop: getPackageVersion(matchedPackage, 'shop') || undefined,
    vip: getPackageVersion(matchedPackage, 'vip') || undefined,
    wallet: getPackageVersion(matchedPackage, 'wallet') || undefined,
  }

  return {
    area,
    error: null,
    file: `tbgames.${area}.${providerGamesVersion}.json`,
    icon: normalizePackageConfigPart(matchedPackage.icon),
    installReward: normalizeApiCurrencyAmount(getNumber(matchedPackage.install ?? matchedPackage.installReward)) ?? 0,
    loadedAt: Date.now(),
    loading: false,
    packageName,
    versions,
  }
}

function buildPackageVersionedConfigFile(packageConfig: PackageConfigState | null, prefix: string, versionKey: PackageConfigVersionKey) {
  const area = packageConfig?.area
  const version = packageConfig?.versions[versionKey]
  if (!area || !version) return ''

  // 配置文件统一使用 tbshop.us.v1.json / tbactivity.us.v1.json 这种命名。
  return `${prefix}.${area}.${version}.json`
}

function getFirstStringField(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = getString(record[key])
    if (value) return value
  }

  return ''
}

function normalizeSlug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function formatTagLabel(tag: string) {
  const knownLabels: Record<string, string> = {
    ALL: 'All',
    FISH: 'Fish',
    HOT_WIN: 'Hot & Win',
    INOUT: 'In Out',
    LIVE: 'Live',
    MINIGAME: 'Mini Game',
    NewGame: 'New Game',
    SLOT: 'Slots',
  }

  if (knownLabels[tag]) return knownLabels[tag]
  const normalizedTag = normalizeGameCategoryTag(tag)
  if (knownLabels[normalizedTag]) return knownLabels[normalizedTag]

  return tag
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
}

function normalizeImageBaseUrl(value: unknown) {
  const baseUrl = getString(value) || DEFAULT_GAME_IMAGE_BASE_URL
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
}

function ensureIconFileExtension(icon: string) {
  if (/^(data:|blob:)/i.test(icon)) return icon

  const suffixIndex = icon.search(/[?#]/)
  const path = suffixIndex >= 0 ? icon.slice(0, suffixIndex) : icon
  const suffix = suffixIndex >= 0 ? icon.slice(suffixIndex) : ''
  const fileName = path.slice(path.lastIndexOf('/') + 1)

  if (!fileName || /\.[A-Za-z0-9]+$/.test(fileName)) return icon
  return `${path}.webp${suffix}`
}

function buildPackageIconPath(iconPath: string, packageIcon: string, imageBaseUrl: string) {
  const cleanIcon = iconPath.replace(/^\/+/, '')
  const cleanPackageIcon = normalizePackageConfigPart(packageIcon)
  if (!cleanPackageIcon) return new URL(cleanIcon.replace(/^images\/+/, ''), imageBaseUrl).toString()

  // 游戏配置可能返回 /images/pg_3.webp，但线上资源实际在 package 的 icon 目录下。
  if (cleanIcon.startsWith('images/')) {
    const rest = cleanIcon.replace(/^images\/+/, '')
    if (rest.startsWith(`${cleanPackageIcon}/`)) {
      return new URL(rest, imageBaseUrl).toString()
    }

    return new URL(`${cleanPackageIcon}/${rest}`, imageBaseUrl).toString()
  }

  if (cleanIcon.startsWith(`${cleanPackageIcon}/`)) {
    return new URL(cleanIcon, imageBaseUrl).toString()
  }

  return new URL(`${cleanPackageIcon}/${cleanIcon}`, imageBaseUrl).toString()
}

function resolveIconUrl(icon: string, packageIcon = '', imageBaseUrl = DEFAULT_GAME_IMAGE_BASE_URL) {
  const normalizedIcon = ensureIconFileExtension(icon.trim())
  if (!normalizedIcon) return ''
  if (normalizedIcon.startsWith('//')) return `https:${normalizedIcon}`

  if (/^(data:|blob:)/i.test(normalizedIcon)) return normalizedIcon

  if (/^https?:/i.test(normalizedIcon)) {
    const cleanPackageIcon = normalizePackageConfigPart(packageIcon)
    if (!cleanPackageIcon || !normalizedIcon.startsWith(imageBaseUrl)) return normalizedIcon

    const rest = normalizedIcon.slice(imageBaseUrl.length).replace(/^\/+/, '')
    if (!rest || rest.startsWith(`${cleanPackageIcon}/`)) return normalizedIcon

    return new URL(`${cleanPackageIcon}/${rest}`, imageBaseUrl).toString()
  }

  return buildPackageIconPath(normalizedIcon, packageIcon, imageBaseUrl)
}

function getFallbackAccentColor(seed: string) {
  let hash = 0

  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }

  return FALLBACK_ACCENT_COLORS[hash % FALLBACK_ACCENT_COLORS.length] || FALLBACK_ACCENT_COLORS[0]
}

function normalizeSortEntries(value: unknown) {
  if (!Array.isArray(value)) return []

  const entries: Array<{ tag: string; order: number }> = []
  const seenTags = new Set<string>()

  for (const entry of value) {
    if (!Array.isArray(entry)) continue

    const tag = getString(entry[0])
    const order = getNumber(entry[1])
    if (!tag || order === null || seenTags.has(tag)) continue

    seenTags.add(tag)
    entries.push({ tag, order })
  }

  return entries
}

function inferCategory(sortTags: string[]): GameCategory {
  for (const tag of sortTags) {
    const category = CATEGORY_TAG_MAP[tag.toUpperCase()]
    if (category) return category
  }

  return 'slots'
}

function normalizeGameCategoryTag(category: string) {
  const map: Record<string, string> = {
    arcade: 'MINIGAME',
    baccarat: 'BACCARAT',
    blackjack: 'BLACKJACK',
    card: 'CARD',
    fish: 'FISH',
    'game-show': 'GAME_SHOW',
    game_show: 'GAME_SHOW',
    gameshow: 'GAME_SHOW',
    hot: 'HOT_WIN',
    'hot&win': 'HOT_WIN',
    'hot & win': 'HOT_WIN',
    'hot-win': 'HOT_WIN',
    hot_win: 'HOT_WIN',
    hotwin: 'HOT_WIN',
    jackpot: 'JACKPOT',
    live: 'LIVE',
    mini_game: 'MINIGAME',
    minigame: 'MINIGAME',
    new: 'NewGame',
    newgame: 'NewGame',
    originals: 'ORIGINALS',
    poker: 'POKER',
    puzzle: 'PUZZLE',
    roulette: 'ROULETTE',
    slot: 'SLOT',
    slots: 'SLOT',
    table: 'TABLE',
  }

  return map[category] || map[category.toLowerCase()] || category
}

function getGameTagPagePath(tag: string) {
  const normalizedTag = normalizeGameCategoryTag(getString(tag) || 'ALL')
  if (!normalizedTag || normalizedTag.toUpperCase() === 'ALL') return '/games'

  return `/games/${encodeURIComponent(normalizedTag)}`
}

function getGameProviderPagePath(provider: Pick<GameProviderItem, 'id'> | string) {
  const id = typeof provider === 'string' ? provider : provider.id
  const providerId = getString(id)

  return providerId
    ? `/games?category=ALL&provider=${encodeURIComponent(providerId)}`
    : '/games?category=ALL'
}

function appendAssetVersion(url: string, version = '') {
  if (!url || !version || /^(data:|blob:)/i.test(url)) return url

  try {
    const versionedUrl = new URL(url)
    versionedUrl.searchParams.set('v', version)
    return versionedUrl.toString()
  } catch {
    return url
  }
}

function normalizeRemoteGame(item: RemoteGameConfigItem, index: number, packageIcon = '', imageBaseUrl = DEFAULT_GAME_IMAGE_BASE_URL, assetVersion = ''): Game | null {
  const id = getString(item.id)
  const name = getString(item.game_name)
  if (!id || !name) return null

  const providerId = getString(item.provider)
  const providerName = getString(item.provider_name) || 'Unknown Provider'
  const remoteColor = getString(item.color)
  const rank = getNumber(item.rank)
  const remoteIcon = getFirstStringField(item as Record<string, unknown>, [
    'icon',
    'icon_url',
    'iconUrl',
    'image',
    'image_url',
    'imageUrl',
    'thumbnail',
  ])
  const sortEntries = normalizeSortEntries(item.sort)
  const sortOrderMap = sortEntries.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.tag] = entry.order
    return acc
  }, {})
  const sortTags = sortEntries.map(entry => entry.tag)
  const slug = normalizeSlug(`${providerName}-${name}-${id}`) || id
  const accentColor = remoteColor || getFallbackAccentColor(`${providerId}-${providerName}`) || ''

  return {
    accentColor,
    category: inferCategory(sortTags),
    description: `${name} by ${providerName}.`,
    id,
    isHot: index < 24,
    isNew: sortTags.includes('NewGame'),
    maxBet: '',
    minBet: '',
    name,
    provider: providerName,
    providerId,
    providerName,
    rank: rank !== null && rank > 0 ? rank : 0,
    remoteColor,
    remoteIcon,
    rtp: 0,
    slug,
    sortEntries,
    sortOrderMap,
    sortTags,
    tags: sortTags,
    thumbnail: appendAssetVersion(resolveIconUrl(remoteIcon, packageIcon, imageBaseUrl), assetVersion),
    volatility: 'medium',
  }
}

function normalizeRemoteGames(value: unknown, packageIcon = '', imageBaseUrl = DEFAULT_GAME_IMAGE_BASE_URL, assetVersion = '') {
  if (!Array.isArray(value)) return []

  return value
    .map((item, index) => (item && typeof item === 'object' ? normalizeRemoteGame(item as RemoteGameConfigItem, index, packageIcon, imageBaseUrl, assetVersion) : null))
    .filter((item): item is Game => Boolean(item))
}

function getGameTagPriority(tagId: string) {
  const normalizedTagId = normalizeGameCategoryTag(tagId).toUpperCase()
  const priorityMap: Record<string, number> = {
    HOT_WIN: 0,
    ALL: 1,
    NEWGAME: 2,
    SLOT: 3,
    FISH: 4,
    MINIGAME: 5,
    LIVE: 6,
  }

  return priorityMap[normalizedTagId] ?? 100
}

function buildProviderComparableSet(games: Game[]) {
  const providerTags = new Set<string>()

  for (const game of games) {
    const providerName = game.providerName || game.provider
    if (providerName) providerTags.add(normalizeComparableTag(providerName))
  }

  return providerTags
}

function buildGameTags(games: Game[]): GameTagItem[] {
  const providerTags = buildProviderComparableSet(games)
  const tagMap = new Map<string, GameTagItem>()

  tagMap.set('ALL', {
    gameCount: games.length,
    id: 'ALL',
    label: 'All',
    order: Number.MIN_SAFE_INTEGER,
  })

  for (const game of games) {
    for (const entry of game.sortEntries ?? []) {
      if (entry.tag === 'ALL') continue
      if (providerTags.has(normalizeComparableTag(entry.tag))) continue

      const current = tagMap.get(entry.tag)
      if (!current) {
        tagMap.set(entry.tag, {
          gameCount: 1,
          id: entry.tag,
          label: formatTagLabel(entry.tag),
          order: entry.order,
        })
        continue
      }

      current.gameCount += 1
      current.order = Math.min(current.order, entry.order)
    }
  }

  return [...tagMap.values()].sort((a, b) => {
    const priorityDiff = getGameTagPriority(a.id) - getGameTagPriority(b.id)
    if (priorityDiff !== 0) return priorityDiff
    return a.order - b.order || a.label.localeCompare(b.label)
  })
}

function buildGameProviders(games: Game[]): GameProviderItem[] {
  const providerMap = new Map<string, GameProviderItem>()

  for (const game of games) {
    const providerName = game.providerName || game.provider
    const providerId = game.providerId || normalizeComparableTag(providerName)
    if (!providerName) continue

    const key = `${providerId}:${normalizeComparableTag(providerName)}`
    const current = providerMap.get(key)
    if (current) {
      current.gameCount += 1
      continue
    }

    providerMap.set(key, {
      gameCount: 1,
      id: key,
      name: providerName,
    })
  }

  return [...providerMap.values()].sort((a, b) => b.gameCount - a.gameCount || a.name.localeCompare(b.name))
}

function getGameSortOrder(game: Game, tag = 'ALL') {
  const exactOrder = game.sortOrderMap?.[tag]
  if (exactOrder !== undefined) return exactOrder

  const comparableTag = normalizeComparableTag(normalizeGameCategoryTag(tag))
  const matchingEntry = Object.entries(game.sortOrderMap ?? {}).find(([configuredTag]) => (
    normalizeComparableTag(normalizeGameCategoryTag(configuredTag)) === comparableTag
  ))
  if (matchingEntry) return matchingEntry[1]

  return tag === 'ALL'
    ? game.sortOrderMap?.ALL ?? Number.MAX_SAFE_INTEGER
    : Number.MAX_SAFE_INTEGER
}

function getGameProviderKey(game: Game) {
  const providerName = game.providerName || game.provider
  const providerId = game.providerId || normalizeComparableTag(providerName)

  return `${providerId}:${normalizeComparableTag(providerName)}`
}

function filterGamesByProvider(games: Game[], providerId: string) {
  const normalizedProviderId = decodeURIComponent(providerId || '')

  return games
    .filter(game => getGameProviderKey(game) === normalizedProviderId)
    .sort((a, b) => getGameSortOrder(a, 'ALL') - getGameSortOrder(b, 'ALL') || a.name.localeCompare(b.name))
}

function filterGamesByTag(games: Game[], tag = 'ALL') {
  const normalizedTag = normalizeGameCategoryTag(tag || 'ALL')
  const filtered = normalizeComparableTag(normalizedTag) === 'all'
    ? games
    : games.filter(game => getGameSortOrder(game, normalizedTag) !== Number.MAX_SAFE_INTEGER)

  return [...filtered].sort((a, b) => {
    return getGameSortOrder(a, normalizedTag) - getGameSortOrder(b, normalizedTag)
      || a.name.localeCompare(b.name)
  })
}

function readCachedGameConfig() {
  if (!import.meta.client) return null

  try {
    const raw = window.localStorage.getItem(GAME_CONFIG_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<GameConfigState>
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.games)) return null
    if (parsed.games.some(game => typeof game?.thumbnail === 'string' && /(?:^|\/\/)(?:fastly\.)?picsum\.photos\//i.test(game.thumbnail))) {
      window.localStorage.removeItem(GAME_CONFIG_STORAGE_KEY)
      return null
    }
    const cachedGames = parsed.games.map(game => ({
      ...game,
      thumbnail: ensureIconFileExtension(getString(game?.thumbnail)),
    })) as Game[]

    return {
      ...createEmptyGameConfigState(),
      ...parsed,
      error: null,
      games: cachedGames,
      loading: false,
      providers: buildGameProviders(cachedGames),
      tags: buildGameTags(cachedGames),
    }
  } catch {
    return null
  }
}

function writeCachedGameConfig(state: GameConfigState) {
  if (!import.meta.client) return

  window.localStorage.setItem(GAME_CONFIG_STORAGE_KEY, JSON.stringify({
    file: state.file,
    games: state.games,
    loadedAt: state.loadedAt,
    providers: state.providers,
    tags: state.tags,
  }))
}

let gameConfigRequest: Promise<GameConfigState> | null = null
let gameConfigRequestFile = ''
let packageConfigRequest: Promise<PackageConfigState> | null = null
let packageConfigRequestPackageName = ''

export function useGameConfig() {
  const runtimeConfig = useRuntimeConfig()
  const brand = useBrand()
  const gameConfig = useState<GameConfigState>('game-config', createEmptyGameConfigState)
  const packageConfig = useState<PackageConfigState>('game-package-config', createEmptyPackageConfigState)
  const publicPackageName = computed(() => {
    if (import.meta.dev) return getString(runtimeConfig.public.authPkg) || 'test.com'

    return getString(brand.domains[0])
      || getString(runtimeConfig.public.authPkg)
      || 'test.com'
  })
  const imageBaseUrl = computed(() => normalizeImageBaseUrl(runtimeConfig.public.imageBaseUrl))
  const targetConfigFile = computed(() => normalizeConfigFile(packageConfig.value.file || DEFAULT_GAMES_CONFIG_FILE))

  async function fetchConfigAsset<TResponse>(path: string) {
    // 远程配置统一走 Nuxt 接口，方便集中管理资源域名和基础路径。
    return await $fetch<TResponse>('/api/config/asset', {
      query: { path },
    })
  }

  async function refreshPackageConfig(options: { force?: boolean } = {}) {
    const packageName = publicPackageName.value
    if (
      !options.force
      && packageConfig.value.file
      && packageConfig.value.packageName === packageName
      && !packageConfig.value.error
    ) {
      return packageConfig.value
    }

    if (!options.force && packageConfigRequest && packageConfigRequestPackageName === packageName) {
      return await packageConfigRequest
    }

    packageConfig.value = {
      ...packageConfig.value,
      error: null,
      loading: true,
      packageName,
    }

    packageConfigRequestPackageName = packageName
    packageConfigRequest = (async () => {
      // 所有带版本的远程配置都依赖 tbpackage，所以要先加载它再加载 games/shop/activity/vip/bonus。
      const nextPackageConfig = buildPackageConfigState(
        await fetchConfigAsset<unknown>(PACKAGE_CONFIG_FILE),
        packageName,
      )

      if (!nextPackageConfig) {
        throw new Error('Provider games package configuration is missing.')
      }

      packageConfig.value = {
        ...nextPackageConfig,
      }

      return packageConfig.value
    })()

    try {
      return await packageConfigRequest
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to load package configuration.'
      packageConfig.value = {
        ...packageConfig.value,
        error: message,
        loading: false,
      }
      throw new Error(message)
    } finally {
      packageConfigRequest = null
      packageConfigRequestPackageName = ''
    }
  }

  function hydrateGameConfigCache() {
    const cached = readCachedGameConfig()
    if (!cached) return null

    gameConfig.value = {
      ...gameConfig.value,
      ...cached,
      loading: false,
    }

    return cached
  }

  async function refreshGameConfig(options: { file?: string; force?: boolean } = {}) {
    const nextPackageConfig = await refreshPackageConfig()
    const file = options.file ? normalizeConfigFile(options.file) : normalizeConfigFile(nextPackageConfig.file)
    const packageIcon = nextPackageConfig.icon

    // 页面和弹窗同时请求同一个游戏配置时，复用请求，避免重复下载。
    if (!options.force && gameConfigRequest && gameConfigRequestFile === file) return await gameConfigRequest
    if (!options.force && gameConfig.value.file === file && gameConfig.value.games.length && !gameConfig.value.error) {
      return gameConfig.value
    }

    gameConfig.value = {
      ...gameConfig.value,
      error: null,
      loading: true,
    }

    gameConfigRequestFile = file
    gameConfigRequest = (async () => {
      try {
        const remoteGames = normalizeRemoteGames(
          await fetchConfigAsset<unknown>(file),
          packageIcon,
          imageBaseUrl.value,
          nextPackageConfig.versions.providerGames || '',
        )
        if (!remoteGames.length) {
          throw new Error('Game configuration is empty.')
        }

        const nextState: GameConfigState = {
          error: null,
          file,
          games: remoteGames,
          loadedAt: Date.now(),
          loading: false,
          providers: buildGameProviders(remoteGames),
          tags: buildGameTags(remoteGames),
        }

        gameConfig.value = nextState
        writeCachedGameConfig(nextState)
        return nextState
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to load game configuration.'
        gameConfig.value = {
          ...gameConfig.value,
          error: message,
          loading: false,
        }
        throw new Error(message)
      } finally {
        gameConfigRequest = null
        gameConfigRequestFile = ''
      }
    })()

    return await gameConfigRequest
  }

  function getGamesByTag(tag = 'ALL') {
    return filterGamesByTag(gameConfig.value.games, tag)
  }

  return {
    buildPackageVersionedConfigFile,
    gameConfig,
    getGamesByTag,
    hydrateGameConfigCache,
    packageConfig,
    refreshGameConfig,
    refreshPackageConfig,
    targetConfigFile,
  }
}

export {
  filterGamesByProvider,
  filterGamesByTag,
  formatTagLabel,
  getGameProviderPagePath,
  getGameTagPagePath,
  getGameSortOrder,
  normalizeGameCategoryTag,
}
