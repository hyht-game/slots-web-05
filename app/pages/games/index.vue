<script setup lang="ts">
import type { Game } from '~/mock/games'

definePageMeta({ layout: 'default' })

const DEFAULT_CATEGORY = 'HOT_WIN'

const route = useRoute()
const { gameConfig, refreshGameConfig } = useGameConfig()
const { syncFavoriteGamesFromStorage } = useFavoriteGames()
const { syncGameHistoryFromStorage } = useGameHistory()
const hasMounted = ref(false)
const { browseCategories, categoryNavigation, gamesForCategory } = useGameCatalogCategories(hasMounted)
const activeProviderKey = ref('ALL')
const search = ref(getRouteQueryString(route.query.search))

function getRouteQueryString(value: unknown) {
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : ''
  return typeof value === 'string' ? value : ''
}

function normalizeCategory(value: string) {
  const normalized = value.trim().toLowerCase()
  if (normalized === 'favorite' || normalized === 'favorites') return 'FAVORITE'
  if (normalized === 'history' || normalized === 'recent' || normalized === 'recently-played') return 'HISTORY'
  return normalizeGameCategoryTag(value || DEFAULT_CATEGORY)
}

function comparable(value: string) {
  return normalizeCategory(value).toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function isHotWinCategory(categoryId: string) {
  return comparable(categoryId) === 'hotwin'
}

const getCategoryIcon = getCatalogCategoryIcon

function getCategoryAccent(categoryId: string) {
  const accents: Record<string, string> = {
    all: '#32e6ba', favorite: '#f4398b', history: '#19a7fb', hotwin: '#ff5a1c',
    minigame: '#06d588', providers: '#a99bff', slot: '#df38f2', topgames: '#ffcf4f',
  }
  return accents[comparable(categoryId)] || '#b3a0ff'
}

function getProviderKey(game: Game) {
  const providerName = game.providerName || game.provider
  const providerId = game.providerId || providerName.toLowerCase().replace(/[^a-z0-9]+/g, '')
  return `${providerId}:${providerName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`
}

const gameConfigIsLoading = computed(() => !hasMounted.value || (gameConfig.value.loading && gameConfig.value.games.length === 0))

const defaultBrowseCategory = computed(() => browseCategories.value.find(category => isHotWinCategory(category.id))?.id || 'ALL')
const activeCategory = computed(() => normalizeCategory(
  getRouteQueryString(route.query.category) || defaultBrowseCategory.value,
))

const categoryGames = computed(() => hasMounted.value ? gamesForCategory(activeCategory.value) : [])
const activeBrowseCategory = computed(() => (
  browseCategories.value.find(category => comparable(category.id) === comparable(activeCategory.value))
))
const activeCategoryLabel = computed(() => {
  if (activeBrowseCategory.value) return activeBrowseCategory.value.label
  if (comparable(activeCategory.value) === 'history') return 'History'
  if (comparable(activeCategory.value) === 'all') return 'All Games'
  return gameConfig.value.tags.find(tag => comparable(tag.id) === comparable(activeCategory.value))?.label
    || formatTagLabel(activeCategory.value)
})
const activeHeadingLabel = computed(() => isHotWinCategory(activeCategory.value) ? 'Hot&Win' : activeCategoryLabel.value)
const providerItems = computed(() => {
  const providers = new Map<string, { key: string; id: string; name: string; count: number }>()

  for (const game of categoryGames.value) {
    const key = getProviderKey(game)
    const current = providers.get(key)
    if (current) current.count += 1
    else providers.set(key, {
      key,
      id: game.providerId || game.provider,
      name: game.providerName || game.provider,
      count: 1,
    })
  }

  return [...providers.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
})
const filteredGames = computed(() => {
  let games = categoryGames.value
  if (activeProviderKey.value !== 'ALL') {
    games = games.filter(game => getProviderKey(game) === activeProviderKey.value)
  }

  const query = search.value.trim().toLowerCase()
  if (query) {
    games = games.filter(game => (
      game.name.toLowerCase().includes(query)
      || game.provider.toLowerCase().includes(query)
      || game.providerName?.toLowerCase().includes(query)
    ))
  }

  return games
})
const resultCountLabel = computed(() => (
  gameConfigIsLoading.value
    ? 'Loading games...'
    : `${new Intl.NumberFormat('en').format(filteredGames.value.length)} games available`
))

async function selectCategory(categoryId: string) {
  activeProviderKey.value = 'ALL'
  const query = { ...route.query }
  delete query.provider
  if (comparable(categoryId) === comparable(defaultBrowseCategory.value)) delete query.category
  else query.category = normalizeCategory(categoryId)
  await navigateTo({ path: '/games', query })
}

async function selectProvider(provider: { key: string; id: string } | null) {
  activeProviderKey.value = provider?.key || 'ALL'
  const query = { ...route.query }
  if (provider) query.provider = provider.key
  else delete query.provider
  await navigateTo({ path: '/games', query })
}

async function clearSearch(resetProvider = false) {
  search.value = ''
  const query = { ...route.query }
  delete query.search
  if (resetProvider) {
    activeProviderKey.value = 'ALL'
    delete query.provider
  }
  await navigateTo({ path: '/games', query }, { replace: true })
}

watch(() => route.query.search, value => {
  search.value = getRouteQueryString(value)
})

watch([providerItems, () => route.query.provider], ([providers, routeProvider]) => {
  const requestedProvider = getRouteQueryString(routeProvider).trim().toLowerCase()
  if (!requestedProvider) {
    activeProviderKey.value = 'ALL'
    return
  }

  const normalizedRequestedProvider = requestedProvider.replace(/[^a-z0-9]+/g, '')
  const exactKeyMatch = providers.find(provider => provider.key.toLowerCase() === requestedProvider)
  const exactNameMatch = providers.find(provider => (
    provider.name.toLowerCase().replace(/[^a-z0-9]+/g, '') === normalizedRequestedProvider
  ))
  const idMatches = providers.filter(provider => provider.id.toLowerCase() === requestedProvider)
  const activeIdMatch = idMatches.find(provider => provider.key === activeProviderKey.value)
  const match = exactKeyMatch || exactNameMatch || activeIdMatch || (idMatches.length === 1 ? idMatches[0] : null)
  activeProviderKey.value = match?.key || 'ALL'
}, { immediate: true })

onMounted(async () => {
  hasMounted.value = true
  void Promise.allSettled([
    syncFavoriteGamesFromStorage(),
    syncGameHistoryFromStorage(),
    refreshGameConfig(),
  ])
})

</script>

<template>
  <div class="catalog-page" :style="{ '--catalog-accent': getCategoryAccent(activeCategory) }">
    <h1 class="sr-only">Games</h1>
    <CatalogCategoryRail
      :categories="categoryNavigation"
      :active-id="activeBrowseCategory?.id || activeCategory"
      @select="selectCategory"
    />
    <section class="catalog-results" aria-labelledby="catalog-results-title">
      <div class="catalog-toolbar">
        <div class="catalog-results__title">
          <img :src="getCategoryIcon(activeCategory, true, true)" alt="">
          <h2 id="catalog-results-title">{{ activeHeadingLabel }}</h2>
          <span class="sr-only" aria-live="polite">{{ resultCountLabel }}</span>
        </div>
        <div class="catalog-search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5.5 5.5"/></svg>
          <input v-model="search" aria-label="Search games or providers" type="search" placeholder="Search games or providers...">
          <button v-if="search" type="button" aria-label="Clear search" @click="clearSearch()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
      </div>
      <CatalogProviderFilter :providers="providerItems" :active-key="activeProviderKey" @select="selectProvider" />
      <GameListLoading v-if="gameConfigIsLoading" :count="28" class="catalog-loading" />
      <VirtualGameGrid v-else-if="filteredGames.length" class="catalog-grid" :games="filteredGames" variant="catalog" />
      <div v-else class="catalog-empty" role="status">
        <img :src="getCategoryIcon(activeCategory, true)" alt="">
        <template v-if="!search && activeProviderKey === 'ALL' && comparable(activeCategory) === 'history'">
          <h3>No recently played games</h3><p>Games you play will appear here.</p>
        </template>
        <template v-else-if="!search && activeProviderKey === 'ALL' && comparable(activeCategory) === 'favorite'">
          <h3>No favorite games yet</h3><p>Save your favorite games to find them here.</p>
        </template>
        <template v-else>
          <h3>No games found</h3><p>Try a different game name, category or provider.</p>
        </template>
        <button v-if="search || activeProviderKey !== 'ALL'" type="button" @click="clearSearch(true)">Clear filters</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalog-page {
  --catalog-muted: #939cc9;
  --catalog-card-radius: 12px;
  width: 100%;
  max-width: var(--app-content-max, 1440px);
  margin: 0 auto;
  padding: 16px 12px 64px;
  color: #eee8ff;
  font-family: var(--font-body);
}
.catalog-results { min-width: 0; margin-top: 24px; }
.catalog-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; margin-bottom: 24px; }
.catalog-results__title { display: flex; align-items: center; min-width: 0; gap: 4px; color: var(--catalog-accent); }
.catalog-results__title > img { width: 28px; height: 28px; flex-shrink: 0; object-fit: contain; }
.catalog-results__title h2 { margin: 0; font-size: 22px; font-weight: 400; line-height: 1.25; white-space: nowrap; text-shadow: 0 0 15px color-mix(in srgb, var(--catalog-accent), transparent 55%); }
.catalog-search { display: flex; align-items: center; gap: 8px; width: min(440px, 44%); height: 32px; min-width: 0; padding: 0 9px; border: 2px solid #232351; border-radius: 24px; background: #090e29; }
.catalog-search > svg { width: 24px; height: 24px; flex-shrink: 0; stroke: #939cc9; fill: none; stroke-width: 1.8; stroke-linecap: round; }
.catalog-search input { width: 100%; min-width: 0; border: 0; background: transparent; outline: none; color: #e5e8fb; font: 400 14px var(--font-body); text-overflow: ellipsis; }
.catalog-search input::placeholder { color: var(--catalog-muted); opacity: 1; }
.catalog-search input::-webkit-search-cancel-button { display: none; }
.catalog-search > button { display: grid; place-items: center; width: 24px; height: 28px; padding: 0; flex-shrink: 0; border: 0; background: transparent; color: #939cc9; }
.catalog-search > button svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.catalog-search:focus-within { border-color: #8e68d5; }
.catalog-grid, .catalog-loading, .catalog-empty { margin-top: 56px; }
.catalog-grid :deep(.group\/game-card),
.catalog-grid :deep(.game-card-media) { border-radius: var(--catalog-card-radius) !important; }
.catalog-grid :deep(.game-card-media) { clip-path: none; overflow: hidden; border: 0 !important; box-shadow: var(--app-game-shadow) !important; }
.catalog-grid :deep(.game-card-figma-frame) { display: block; border: 2px solid var(--app-game-border); border-radius: var(--catalog-card-radius); }
.catalog-grid :deep(.game-card-figma-gradient), .catalog-grid :deep(.game-card-media::after) { display: none !important; }
.catalog-grid :deep(.game-card-caption .game-card-title) { font-size: var(--game-title-fitted-size, 14px) !important; }
.catalog-loading :deep(.game-list-loading__cards--grid) { grid-template-columns: repeat(auto-fit, minmax(138px, 1fr)); gap: 10px; }
.catalog-loading :deep(.game-list-loading__card) { aspect-ratio: 219 / 259; border-radius: var(--catalog-card-radius); }
.catalog-empty { display: flex; min-height: 300px; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; }
.catalog-empty > img { width: 60px; height: 60px; object-fit: contain; }
.catalog-empty h3 { margin: 0; color: #ded2ee; font-size: 18px; font-weight: 500; }
.catalog-empty p { margin: 0; color: var(--catalog-muted); font-size: 13px; }
.catalog-empty > button { margin-top: 6px; padding: 10px 18px; border: 0; border-image: url('/images/common/home-control.webp') 8 fill / 8px / 0 stretch; color: #d5d9f0; font-size: 13px; }
.catalog-page button:focus-visible { outline: 2px solid #d7c1ff; outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .catalog-search > button:hover { color: #fff; }
  .catalog-grid :deep(.game-card-image) { transition: transform 240ms ease, filter 240ms ease; }
  .catalog-grid :deep(.group\/game-card:hover .game-card-image) { transform: scale(1.035); filter: brightness(1.06); }
}
@media (prefers-reduced-motion: reduce) {
  .catalog-grid :deep(.game-card-image) { transition: none; }
  .catalog-grid :deep(.group\/game-card:hover .game-card-image) { transform: none; }
}
@media (max-width: 1000px) {
  .catalog-page { --catalog-card-radius: 6px; padding: 8px 4px 32px; }
  .catalog-results { margin-top: 12px; }
  .catalog-toolbar { gap: 10px; margin-bottom: 12px; }
  .catalog-results__title { gap: 0; flex-shrink: 0; }
  .catalog-results__title > img { width: clamp(23px, 5.8vw, 30px); height: clamp(23px, 5.8vw, 30px); }
  .catalog-results__title h2 { font-size: clamp(17px, 4.5vw, 23px); }
  .catalog-search { flex: 1; width: auto; height: clamp(32px, 7.8vw, 40px); gap: 5px; padding-left: 5px; padding-right: 3px; }
  .catalog-search > svg { width: clamp(22px, 5.6vw, 29px); height: clamp(22px, 5.6vw, 29px); }
  .catalog-search input { font-size: clamp(11px, 3vw, 15px); }
  .catalog-search > button { position: relative; width: 24px; height: 28px; }
  .catalog-search > button::after { content: ''; position: absolute; inset: -7px; }
  .catalog-grid, .catalog-loading, .catalog-empty { margin-top: 12px; }
  .catalog-grid :deep(.game-card-caption .game-card-title) { font-size: var(--game-title-fitted-size, 10px) !important; }
  .catalog-grid :deep(.game-card-caption .game-card-provider) { font-size: 8px !important; }
  .catalog-loading :deep(.game-list-loading__cards--grid) { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .catalog-loading :deep(.game-list-loading__card) { aspect-ratio: 4 / 5; }
}
</style>
