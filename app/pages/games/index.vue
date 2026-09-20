<script setup lang="ts">
import type { Game } from '~/mock/games'

definePageMeta({ layout: 'default' })

type BrowseCategory = {
  gameCount: number
  id: string
  label: string
  order: number
}

const DEFAULT_CATEGORY = 'HOT_WIN'
const gameTagIconMap: Record<string, string> = {
  ALL: '/icons/tab-all.svg',
  FAVORITE: '/icons/tab-favorite.svg',
  FISH: '/icons/tab-fish.svg',
  HISTORY: '/icons/tab-history.svg',
  HOT_WIN: '/icons/tab-hot_win.svg',
  INOUT: '/icons/icon-table_games.svg',
  LIVE: '/icons/tab-live.svg',
  MINIGAME: '/icons/tab-mini_game.svg',
  NewGame: '/icons/tab-new_game.svg',
  SLOT: '/icons/tab-slots.svg',
}

const route = useRoute()
const { gameConfig, refreshGameConfig } = useGameConfig()
const { favoriteGameIds, syncFavoriteGamesFromStorage } = useFavoriteGames()
const { gameHistoryIds, syncGameHistoryFromStorage } = useGameHistory()
const hasMounted = ref(false)
const activeProviderKey = ref('ALL')
const search = ref(getRouteQueryString(route.query.search))
const categoryRailRef = ref<HTMLElement | null>(null)
const filterEndRef = ref<HTMLElement | null>(null)
const showFilterShortcut = ref(false)
let filterObserver: IntersectionObserver | null = null
const activeProviderLabel = computed(() => providerItems.value.find(provider => provider.key === activeProviderKey.value)?.name || 'All providers')

function returnToFilters() {
  categoryRailRef.value?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
}

onMounted(() => {
  filterObserver = new IntersectionObserver(([entry]) => {
    showFilterShortcut.value = Boolean(entry && !entry.isIntersecting && entry.boundingClientRect.bottom < 60)
  }, { rootMargin: '-60px 0px 0px 0px' })
  if (filterEndRef.value) filterObserver.observe(filterEndRef.value)
})
onBeforeUnmount(() => filterObserver?.disconnect())
const canScrollCategoriesLeft = ref(false)
const canScrollCategoriesRight = ref(false)
let categoryRailResizeObserver: ResizeObserver | null = null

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

function isNewGameCategory(categoryId: string) {
  return comparable(categoryId) === 'newgame'
}

function getCategoryIcon(categoryId: string) {
  const normalizedIconMap: Record<string, string> = {
    all: '/icons/tab-all.svg',
    favorite: '/icons/tab-favorite.svg',
    fish: '/icons/tab-fish.svg',
    history: '/icons/tab-history.svg',
    hotwin: '/icons/tab-hot_win.svg',
    inout: '/icons/icon-table_games.svg',
    live: '/icons/tab-live.svg',
    minigame: '/icons/tab-mini_game.svg',
    newgame: '/icons/tab-new_game.svg',
    slot: '/icons/tab-slots.svg',
  }

  return gameTagIconMap[categoryId] || normalizedIconMap[comparable(categoryId)] || '/icons/icon-game.svg'
}

function getProviderKey(game: Game) {
  const providerName = game.providerName || game.provider
  const providerId = game.providerId || providerName.toLowerCase().replace(/[^a-z0-9]+/g, '')
  return `${providerId}:${providerName.toLowerCase().replace(/[^a-z0-9]+/g, '')}`
}

const gameConfigIsLoading = computed(() => !hasMounted.value || (gameConfig.value.loading && gameConfig.value.games.length === 0))

function gamesForCategory(categoryId: string) {
  const normalized = normalizeCategory(categoryId)
  const gameMap = new Map(gameConfig.value.games.map(game => [game.id, game]))

  if (comparable(normalized) === 'favorite') {
    return favoriteGameIds.value
      .map(id => gameMap.get(id))
      .filter((game): game is Game => Boolean(game))
  }
  if (comparable(normalized) === 'history') {
    return gameHistoryIds.value
      .map(id => gameMap.get(id))
      .filter((game): game is Game => Boolean(game))
  }

  return filterGamesByTag(gameConfig.value.games, normalized)
}

const browseCategories = computed<BrowseCategory[]>(() => {
  if (!hasMounted.value) return []
  const configuredTags = gameConfig.value.tags.length
    ? gameConfig.value.tags
    : [{ gameCount: gameConfig.value.games.length, id: 'ALL', label: 'All', order: 0 }]
  const configuredSections = configuredTags
    .map(tag => ({
      gameCount: gamesForCategory(tag.id).length,
      id: tag.id,
      label: tag.label,
      order: tag.order,
    }))
    .filter(section => section.gameCount > 0)
  const favoriteCount = gamesForCategory('FAVORITE').length
  const historyCount = gamesForCategory('HISTORY').length
  const favoriteSection: BrowseCategory | null = favoriteCount
    ? { gameCount: favoriteCount, id: 'FAVORITE', label: 'Favorite', order: -2 }
    : null
  const historySection: BrowseCategory | null = historyCount
    ? { gameCount: historyCount, id: 'HISTORY', label: 'History', order: -1 }
    : null
  const hotWinSection = configuredSections.find(section => isHotWinCategory(section.id)) ?? null
  const allIndex = configuredSections.findIndex(section => comparable(section.id) === 'all')

  if (allIndex < 0) {
    return [
      ...(hotWinSection ? [hotWinSection] : []),
      ...(favoriteSection ? [favoriteSection] : []),
      ...(historySection ? [historySection] : []),
      ...configuredSections.filter(section => !isHotWinCategory(section.id)),
    ]
  }

  const allSection = configuredSections[allIndex]!
  const sectionsBeforeAll = configuredSections
    .slice(0, allIndex)
    .filter(section => comparable(section.id) !== 'favorite' && comparable(section.id) !== 'history' && !isHotWinCategory(section.id))
  const sectionsAfterAll = configuredSections
    .slice(allIndex + 1)
    .filter(section => comparable(section.id) !== 'favorite' && comparable(section.id) !== 'history' && !isHotWinCategory(section.id))
  const orderedSections: BrowseCategory[] = [
    ...sectionsBeforeAll,
    ...(hotWinSection ? [hotWinSection] : []),
    ...(favoriteSection ? [favoriteSection] : []),
    allSection,
    ...sectionsAfterAll,
  ]
  const orderedAllIndex = orderedSections.findIndex(section => comparable(section.id) === 'all')
  const newGameIndex = orderedSections.findIndex(section => isNewGameCategory(section.id))

  if (orderedAllIndex >= 0 && newGameIndex >= 0) {
    const originalAllSection = orderedSections[orderedAllIndex]!
    orderedSections[orderedAllIndex] = orderedSections[newGameIndex]!
    orderedSections[newGameIndex] = originalAllSection
  }

  if (historySection) {
    const updatedAllIndex = orderedSections.findIndex(section => comparable(section.id) === 'all')
    if (updatedAllIndex >= 0) orderedSections.splice(updatedAllIndex, 0, historySection)
  }

  return orderedSections
})

const defaultBrowseCategory = computed(() => browseCategories.value[0]?.id || DEFAULT_CATEGORY)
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

function isCategoryActive(categoryId: string) {
  return comparable(categoryId) === comparable(activeCategory.value)
}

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

function updateCategoryScrollState() {
  const rail = categoryRailRef.value
  if (!rail) return
  const maxScrollLeft = Math.max(0, rail.scrollWidth - rail.clientWidth)
  canScrollCategoriesLeft.value = rail.scrollLeft > 2
  canScrollCategoriesRight.value = rail.scrollLeft < maxScrollLeft - 2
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

watch(browseCategories, async () => {
  await nextTick()
  updateCategoryScrollState()
}, { flush: 'post' })

onMounted(async () => {
  hasMounted.value = true
  await nextTick()
  updateCategoryScrollState()
  if (categoryRailRef.value && 'ResizeObserver' in window) {
    categoryRailResizeObserver = new ResizeObserver(updateCategoryScrollState)
    categoryRailResizeObserver.observe(categoryRailRef.value)
  }
  window.addEventListener('resize', updateCategoryScrollState, { passive: true })
  void Promise.allSettled([
    syncFavoriteGamesFromStorage(),
    syncGameHistoryFromStorage(),
    refreshGameConfig(),
  ])
})

onBeforeUnmount(() => {
  categoryRailResizeObserver?.disconnect()
  window.removeEventListener('resize', updateCategoryScrollState)
})

async function goHomeReplace() {
  await navigateTo('/', { replace: true })
}
</script>

<template>
  <div class="catalog-page">
    <header class="catalog-header">
      <div class="catalog-heading">
        <button type="button" class="catalog-back" aria-label="Back to home" @click="goHomeReplace">
          <img src="/icons/icon-chevron-left.svg" alt="">
        </button>
        <div>
          <h1>Games</h1>
          <p>Find your next favorite.</p>
        </div>
      </div>
      <div class="catalog-search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <input v-model="search" aria-label="Search games or providers" type="search" placeholder="Search games or providers…">
        <button v-if="search" type="button" aria-label="Clear search" @click="clearSearch()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>
      </div>
    </header>

    <nav
      class="catalog-categories"
      :class="{ 'catalog-categories--left': canScrollCategoriesLeft, 'catalog-categories--right': canScrollCategoriesRight }"
      aria-label="Game categories"
    >
      <div ref="categoryRailRef" class="catalog-category-rail" @scroll.passive="updateCategoryScrollState">
        <button
          v-for="category in browseCategories"
          :key="category.id"
          type="button"
          class="catalog-category"
          :class="{ 'catalog-category--active': isCategoryActive(category.id) }"
          :aria-pressed="isCategoryActive(category.id)"
          @click="selectCategory(category.id)"
        >
          <span class="catalog-category__icon"><img :src="getCategoryIcon(category.id)" alt=""></span>
          <span class="catalog-category__label">{{ category.label }}</span>
          <span class="catalog-category__count">{{ category.gameCount }}</span>
        </button>
      </div>
    </nav>

    <section class="catalog-results" aria-labelledby="catalog-results-title">
      <div class="catalog-results__header">
        <div class="catalog-results__title">
          <img :src="getCategoryIcon(activeCategory)" alt="">
          <h2 id="catalog-results-title">{{ activeCategoryLabel }}</h2>
          <span aria-live="polite">{{ resultCountLabel }}</span>
        </div>
        <button v-if="search || activeProviderKey !== 'ALL'" type="button" class="catalog-reset" @click="clearSearch(true)">Clear filters</button>
      </div>

      <div class="catalog-providers">
        <span class="catalog-providers__label">Providers</span>
        <div class="catalog-provider-rail" role="group" aria-label="Filter games by provider">
          <button type="button" :aria-pressed="activeProviderKey === 'ALL'" @click="selectProvider(null)">All providers</button>
          <button
            v-for="provider in providerItems"
            :key="provider.key"
            type="button"
            :aria-pressed="activeProviderKey === provider.key"
            @click="selectProvider(provider)"
          >{{ provider.name }}</button>
        </div>
      </div>

      <div ref="filterEndRef" class="catalog-filter-sentinel" aria-hidden="true" />
      <button v-if="showFilterShortcut" type="button" class="catalog-filter-shortcut" @click="returnToFilters">
        <span>{{ activeCategoryLabel }} · {{ activeProviderLabel }}</span>
        <strong>Filters ↑</strong>
      </button>
      <GameListLoading v-if="gameConfigIsLoading" :count="16" class="catalog-loading" />
      <VirtualGameGrid v-else-if="filteredGames.length" class="catalog-grid" :games="filteredGames" variant="catalog" />
      <div v-else class="catalog-empty" role="status">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
        <h3>No games found</h3>
        <p>Try a different game name, category or provider.</p>
        <button v-if="search || activeProviderKey !== 'ALL'" type="button" @click="clearSearch(true)">Clear filters</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.catalog-filter-sentinel { height: 1px; margin-bottom: -1px; }
.catalog-filter-shortcut { display: none; }
.catalog-category-rail { scroll-margin-top: 68px; }
@media (max-width: 1000px) {
  .catalog-filter-shortcut { position: fixed; top: 52px; left: 10px; right: 10px; z-index: 35; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; padding: 8px 14px; border: 1px solid var(--app-control-border); border-radius: 10px; background: var(--app-control-surface); color: #eee8ff; box-shadow: 0 4px 12px #0004; font-size: 12px; }
  .catalog-filter-shortcut span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .catalog-filter-shortcut strong { flex-shrink: 0; font-weight: 600; }
  .catalog-search > button { min-width: 40px; min-height: 40px; }
}
.catalog-page {
  --catalog-surface: #0d102c;
  --catalog-border: #373261;
  --catalog-muted: #a39abb;
  width: 100%;
  max-width: var(--app-content-max, 1440px);
  margin: 0 auto;
  padding: 28px 20px 64px;
  color: #eee8ff;
  font-family: var(--font-body);
}
.catalog-header, .catalog-heading, .catalog-results__header, .catalog-results__title { display: flex; align-items: center; }
.catalog-header { justify-content: space-between; gap: 24px; }
.catalog-heading { gap: 12px; }
.catalog-heading h1 { margin: 0; font-size: 28px; font-weight: 500; line-height: 1.2; }
.catalog-heading p { margin: 6px 0 0; font-size: 13px; color: var(--catalog-muted); }
.catalog-back { display: none; }
.catalog-search { display: flex; align-items: center; gap: 10px; width: min(440px, 44%); height: 44px; padding: 0 12px; border: 1px solid #494071; border-radius: 10px; background: var(--catalog-surface); }
.catalog-search > svg, .catalog-empty > svg { width: 20px; height: 20px; flex-shrink: 0; stroke: #b7a8d1; fill: none; stroke-width: 1.7; stroke-linecap: round; }
.catalog-search input { width: 100%; min-width: 0; border: 0; background: transparent; outline: none; color: #eee8ff; font: 400 14px var(--font-body); }
.catalog-search input::placeholder { color: #9387aa; }
.catalog-search input::-webkit-search-cancel-button { display: none; }
.catalog-search > button { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; flex-shrink: 0; border-radius: 6px; color: #bba7d1; line-height: 1; }
.catalog-search > button svg { display: block; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.catalog-search:focus-within { border-color: #a073da; box-shadow: 0 0 0 2px #ac79db1f; }
.catalog-categories { position: relative; margin-top: 24px; }
.catalog-category-rail { display: flex; gap: 10px; overflow-x: auto; padding: 3px 1px 9px; scrollbar-width: none; overscroll-behavior-x: contain; }
.catalog-category-rail::-webkit-scrollbar, .catalog-provider-rail::-webkit-scrollbar { display: none; }
.catalog-categories::before, .catalog-categories::after { content: ''; position: absolute; z-index: 2; top: 0; bottom: 0; width: 20px; pointer-events: none; opacity: 0; }
.catalog-categories::before { left: 0; background: linear-gradient(90deg, var(--pb-bg), transparent); }
.catalog-categories::after { right: 0; background: linear-gradient(270deg, var(--pb-bg), transparent); }
.catalog-categories--left::before, .catalog-categories--right::after { opacity: 1; }
.catalog-category { display: flex; align-items: center; justify-content: center; gap: 10px; flex: 1 0 155px; min-width: 0; height: 58px; padding: 0 16px; border: 1px solid var(--catalog-border); border-radius: 10px; background: var(--catalog-surface); transition: border-color 160ms ease; }
.catalog-category--active { border-color: #a066d9; background: linear-gradient(110deg, #352054, #29205b); box-shadow: inset 0 1px 2px #dba4ff20, 0 3px 10px #7749bb26; }
.catalog-category__icon { display: flex; width: 24px; height: 22px; flex-shrink: 0; align-items: center; justify-content: center; }
.catalog-category__icon img { width: 18px; height: 18px; object-fit: contain; }
.catalog-category__icon img[src*='tab-hot_win'] { width: 17px; height: 19px; }
.catalog-category__icon img[src*='tab-all'] { width: 21px; height: 17px; }
.catalog-category__icon img[src*='tab-slots'] { width: 23px; height: 17px; }
.catalog-category__icon img[src*='tab-mini_game'] { width: 17px; height: 20px; }
.catalog-category__label { white-space: nowrap; color: #d5c9e6; font-size: 14px; font-weight: 500; }
.catalog-category--active .catalog-category__label { color: #fff; }
.catalog-category__count { padding: 3px 6px; border-radius: 5px; background: #ffffff08; color: #a99aba; font-size: 11px; font-variant-numeric: tabular-nums; }
.catalog-results { margin-top: 24px; }
.catalog-results__header { justify-content: space-between; gap: 12px; }
.catalog-results__title { flex-wrap: wrap; gap: 10px; min-width: 0; }
.catalog-results__title > img { width: 25px; height: 25px; object-fit: contain; }
.catalog-results__title h2 { margin: 0; font-size: 22px; font-weight: 400; line-height: 1.3; }
.catalog-results__title > span { font-size: 12px; color: var(--catalog-muted); }
.catalog-reset { flex-shrink: 0; padding: 6px 0 6px 10px; color: #c8a5ed; font-size: 12px; }
.catalog-providers { display: flex; align-items: center; gap: 14px; margin: 16px 0 20px; padding-bottom: 16px; border-bottom: 1px solid #29213e; }
.catalog-providers__label { font-size: 12px; color: var(--catalog-muted); }
.catalog-provider-rail { display: flex; gap: 8px; overflow-x: auto; min-width: 0; padding: 3px 1px; scrollbar-width: none; overscroll-behavior-x: contain; }
.catalog-provider-rail button { flex-shrink: 0; height: 32px; padding: 0 12px; border: 1px solid var(--catalog-border); border-radius: 8px; background: var(--catalog-surface); color: #b6accb; font-size: 12px; white-space: nowrap; transition: border-color 160ms ease; }
.catalog-provider-rail button[aria-pressed='true'] { border-color: #9867c6; background: #342052; color: #f2e8ff; }
.catalog-grid :deep(.group\/game-card) { border-radius: var(--app-game-radius) !important; }
.catalog-grid :deep(.game-card-media) { clip-path: none; overflow: hidden; border: 0 !important; border-radius: var(--app-game-radius) !important; box-shadow: var(--app-game-shadow) !important; }
.catalog-grid :deep(.game-card-figma-frame) { display: block; border: 2px solid #484080; border-radius: 8px; }
.catalog-grid :deep(.game-card-figma-gradient) { display: none; }
.catalog-grid :deep(.game-card-media::after) { display: none !important; }



.catalog-loading :deep(.game-list-loading__cards--grid) { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.catalog-empty { display: flex; min-height: 300px; flex-direction: column; align-items: center; justify-content: center; gap: 12px; text-align: center; }
.catalog-empty > svg { width: 36px; height: 36px; }
.catalog-empty h3 { margin: 0; color: #ded2ee; font-size: 18px; font-weight: 500; }
.catalog-empty p { margin: 0; color: var(--catalog-muted); font-size: 13px; }
.catalog-empty button { margin-top: 6px; padding: 10px 18px; border: 1px solid #a073da; border-radius: 8px; background: linear-gradient(180deg, #8050ca, #53309e); color: #fff; font-size: 13px; }
.catalog-page button:focus-visible { outline: 2px solid #cfa1f8; outline-offset: 2px; }
@media (hover: hover) {
  .catalog-search > button:hover { background: #282044; }
  .catalog-reset:hover { color: #eedbff; }
}
@media (min-width: 1001px) and (hover: hover) and (pointer: fine) {
  .catalog-category, .catalog-provider-rail button {
    transition: border-color 180ms ease, color 180ms ease, box-shadow 180ms ease;
  }
  .catalog-category:hover, .catalog-provider-rail button:hover {
    border-color: #7951ad;
    color: #fff;
    box-shadow: inset 0 0 0 1px #7951ad55;
  }
  .catalog-category:hover .catalog-category__label { color: #fff; }
}
@media (hover: hover) and (pointer: fine) {
  .catalog-grid :deep(.game-card-image) { transition: transform 240ms ease, filter 240ms ease; }
  .catalog-grid :deep(.game-card-figma-frame) { transition: border-color 200ms ease; }
  .catalog-grid :deep(.group\/game-card:hover .game-card-image) { transform: scale(1.035); filter: brightness(1.06); }
  .catalog-grid :deep(.group\/game-card:hover .game-card-figma-frame) { border-color: #a479da; }
  .catalog-grid :deep(.group\/game-card:hover .game-card-media) { box-shadow: 0 5px 16px #9154d955 !important; }
}
@media (prefers-reduced-motion: reduce) {
  .catalog-category, .catalog-provider-rail button { transition: none; }
  .catalog-grid :deep(.game-card-image), .catalog-grid :deep(.game-card-figma-frame) { transition: none; }
  .catalog-grid :deep(.group\/game-card:hover .game-card-image) { transform: none; }
}
@media (max-width: 1000px) {
  .catalog-page { padding: 14px 10px 48px; }
  .catalog-header { align-items: stretch; flex-direction: column; gap: 14px; }
  .catalog-heading { gap: 10px; }
  .catalog-heading h1 { font-size: 22px; font-weight: 600; }
  .catalog-heading p { display: none; }
  .catalog-back { display: grid; place-items: center; width: 34px; height: 34px; border: 1px solid #494071; border-radius: 9px; background: #10132f; }
  .catalog-back img { width: 18px; height: 18px; }
  .catalog-search { width: 100%; height: 46px; padding-right: 0; border: 2px solid #39345f; border-radius: 12px; background: #0d102c; }
  .catalog-search input { font-size: 16px; }
  .catalog-categories { margin-top: 12px; border: 1px solid #302b57; border-radius: 12px; background: #0f122e; }
  .catalog-category-rail { min-height: 48px; gap: 4px; padding: 5px; scroll-padding-inline: 5px; }
  .catalog-categories::before, .catalog-categories::after { width: 10px; border-radius: 12px; }
  .catalog-category { flex: 0 0 auto; gap: 6px; height: 38px; padding: 0 12px; border-color: transparent; border-radius: 8px; background: transparent; }
  .catalog-category--active { border-color: #9567d0; background: #382260; box-shadow: inset 0 1px 3px #dba4ff26; }
  .catalog-category__icon { width: 20px; }
  .catalog-category__icon img { max-width: 18px; max-height: 18px; }
  .catalog-category__label { font-size: 12px; }
  .catalog-category__count { display: none; }
  .catalog-results { display: grid; grid-template-columns: minmax(0, 1fr); align-items: center; gap: 10px; margin-top: 14px; }
  .catalog-results__header { align-items: center; gap: 8px; }
  .catalog-results__title { gap: 0; }
  .catalog-results__title > img, .catalog-results__title h2 { display: none; }
  .catalog-results__title > span { font-size: 12px; color: #b7afca; }
  .catalog-reset { padding: 5px 0; font-size: 11px; }
  .catalog-providers { display: block; min-width: 0; margin: 0; padding: 0; border: 0; }
  .catalog-providers__label { display: none; }
  .catalog-provider-rail { gap: 6px; padding: 3px 1px 5px; }
  .catalog-provider-rail button { height: 34px; padding: 0 11px; border-radius: 8px; }
  .catalog-provider-rail button[aria-pressed='true'] { border-color: #a077da; background: #342052; box-shadow: inset 0 1px 3px #dba4ff20, 0 0 6px #9154d926; }
  .catalog-grid, .catalog-loading, .catalog-empty { grid-column: 1 / -1; min-width: 0; }
  .catalog-grid :deep(.game-card-figma-frame) { border-color: var(--app-game-border); }




  .catalog-loading :deep(.game-list-loading__cards--grid) { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
}
</style>
