<script setup lang="ts">
const { closeGameSearchModal, isGameSearchModalOpen: isOpen } = useGameSearchModal()
const searchQuery = ref('')
const panelRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLInputElement | null>(null)
const searchResultsRef = ref<HTMLElement | null>(null)
const activeCategory = ref<string>('all')
const { setPageScrollLocked } = usePageScrollLock()
const { gameConfig, refreshGameConfig } = useGameConfig()
const gameConfigIsLoading = computed(() => gameConfig.value.loading && gameConfig.value.games.length === 0)

const categories = computed(() => [
  { id: 'all', label: 'All' },
  ...gameConfig.value.tags
    .filter(tag => tag.id !== 'ALL')
    .map(tag => ({ id: tag.id, label: tag.label })),
].slice(0, 8))

const filteredGames = computed(() => {
  const categoryTag = activeCategory.value === 'all' ? 'ALL' : normalizeGameCategoryTag(activeCategory.value)
  let list = filterGamesByTag(gameConfig.value.games, categoryTag)

  if (searchQuery.value.trim()) {
    const query = searchQuery.value.trim().toLowerCase()
    list = list.filter(game => game.name.toLowerCase().includes(query) || (game.providerName || game.provider).toLowerCase().includes(query) || game.provider.toLowerCase().includes(query))
  }

  return list
})
const searchEntryAnimationKey = computed(() => `${activeCategory.value}|${searchQuery.value.trim().toLowerCase()}|${isOpen.value ? 'open' : 'closed'}`)

const close = () => {
  closeGameSearchModal()
}

async function focusSearchInput() {
  if (!import.meta.client) return

  await nextTick()
  window.requestAnimationFrame(() => {
    searchInputRef.value?.focus({ preventScroll: true })
    searchInputRef.value?.select()
  })
}

function handleGameActivate() {
  close()
}

function getSearchResultsRoute() {
  const query = searchQuery.value.trim()
  if (!query) return '/games'

  return {
    path: activeCategory.value === 'all' ? '/games' : getGameTagPagePath(activeCategory.value),
    query: { search: query },
  }
}

watch(isOpen, (open, wasOpen) => {
  if (!import.meta.client) return

  setPageScrollLocked(open)
  if (open && !wasOpen) {
    searchQuery.value = ''
    activeCategory.value = 'all'
    void refreshGameConfig({ force: true }).catch(() => {
      // 搜索弹窗每次打开都刷新游戏配置；失败时继续展示现有缓存。
    })
    void focusSearchInput()
  }
}, { immediate: true })

watch(searchEntryAnimationKey, () => {
  if (searchResultsRef.value) searchResultsRef.value.scrollTop = 0
})

onMounted(() => {
  onUnmounted(() => {
    setPageScrollLocked(false)
  })
})

// Esc、焦点陷阱与浏览器返回键统一处理；焦点由弹层自身放到搜索框上。
useModalLayer({
  isOpen: () => isOpen.value,
  panel: panelRef,
  onClose: close,
  focusOnOpen: false,
})
</script>

<template>
  <Teleport to="body">
    <Transition name="app-modal" appear>
      <div
        v-if="isOpen"
        class="search-overlay fixed inset-0 z-[100] flex items-center justify-center"
        @click.self="close"
      >
        <div
          ref="panelRef"
          class="app-modal-motion search-modal-panel flex w-full flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="game-search-modal-title"
          @click.stop
        >
          <div class="search-modal-header flex items-center justify-between">
            <div class="search-modal-heading">
              <h2 id="game-search-modal-title" class="search-modal-title">Search Games</h2>
            </div>
            <button
              type="button"
              class="search-modal-close"
              aria-label="Close game search"
              @click="close"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </div>

          <div class="search-modal-input-wrap">
            <div class="search-modal-input-shell">
              <img src="/icons/icon-search.webp" alt="" class="search-modal-input-icon">
              <input
                ref="searchInputRef"
                v-model="searchQuery"
                type="text"
                aria-label="Search games or providers"
                placeholder="Search games or providers..."
                autofocus
                class="search-modal-input"
                @keyup.enter="navigateTo(getSearchResultsRoute()); close()"
              >
              <button
                v-if="searchQuery"
                type="button"
                class="search-modal-input-clear"
                aria-label="Clear search"
                @click="searchQuery = ''; focusSearchInput()"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" /></svg>
              </button>
            </div>
          </div>

          <div class="search-modal-filter-row">
            <div class="search-modal-tabs">
              <button
                v-for="cat in categories"
                :key="cat.id"
                type="button"
                :class="{ 'search-modal-tab--active': activeCategory === cat.id }"
                :aria-pressed="activeCategory === cat.id"
                @click="activeCategory = cat.id"
              >
                {{ cat.label }}
              </button>
            </div>
            <span v-if="!gameConfigIsLoading" class="search-modal-count" aria-live="polite">
              <strong>{{ filteredGames.length }}</strong>
              <small>games</small>
            </span>
          </div>

          <div ref="searchResultsRef" class="search-modal-results min-h-0 flex-1 overflow-y-auto">
            <div v-if="gameConfigIsLoading" class="py-2">
              <GameListLoading :count="12" label="Loading games..." />
            </div>
            <div v-else-if="filteredGames.length === 0" class="search-modal-empty">
              <img src="/icons/icon-search-2.svg" alt="">
              <span>No games found</span>
              <p>Try another game name or category.</p>
            </div>
            <VirtualGameGrid
              v-else
              class="search-results-grid"
              :games="filteredGames"
              scroll-mode="element"
              :scroll-element="searchResultsRef"
              variant="catalog"
              @activate="handleGameActivate"
            />
          </div>

        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.search-overlay { padding: 32px; background: #020411bd; }
.search-modal-panel { width: min(1080px, 100%); height: min(760px, calc(100dvh - 64px)); border: 1px solid #7154ac; border-radius: 14px; background: linear-gradient(145deg, #121432, #251750 70%, #361c65); color: #eee8ff; box-shadow: 0 24px 80px #0009; font-family: var(--font-body); }
.search-modal-header { min-height: 64px; flex-shrink: 0; padding: 16px 20px 8px; border: 0; }
.search-modal-heading { min-width: 0; }
.search-modal-title { margin: 0; font-size: 22px; font-weight: 500; line-height: 1.3; }
.search-modal-close { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 1px solid #705099; border-radius: 8px; background: #1b1639; color: #c7b9dc; }
.search-modal-close svg { display: block; width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.search-modal-input-wrap { flex-shrink: 0; padding: 8px 20px 16px; }
.search-modal-input-shell { display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px; border: 1px solid #48345f; border-radius: 8px; background: #0d102c; }
.search-modal-input-shell:focus-within { border-color: #a073da; box-shadow: 0 0 0 2px #ac79db1f; }
.search-modal-input-icon { width: 18px; height: 18px; flex-shrink: 0; filter: grayscale(1); opacity: .7; }
.search-modal-input { width: 100%; min-width: 0; height: 100%; padding: 0; border: 0; background: transparent; color: #eee8ff; outline: none; font: 400 14px var(--font-body); }
.search-modal-input::placeholder { color: #978bab; }
.search-modal-input-clear { display: grid; place-items: center; width: 28px; height: 28px; padding: 0; flex-shrink: 0; border-radius: 6px; color: #c7b9dc; }
.search-modal-input-clear svg { width: 16px; height: 16px; display: block; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.search-modal-filter-row { display: flex; align-items: center; gap: 12px; flex-shrink: 0; padding: 0 20px 14px; border-bottom: 1px solid #48345f; }
.search-modal-tabs { display: flex; gap: 8px; flex: 1; min-width: 0; overflow-x: auto; padding: 3px 1px; scrollbar-width: none; }
.search-modal-tabs::-webkit-scrollbar { display: none; }
.search-modal-tabs button { height: 34px; flex-shrink: 0; padding: 0 16px; border: 1px solid #48345f; border-radius: 20px; background: #0d102c; color: #b4a7cc; font-size: 13px; font-weight: 500; white-space: nowrap; }
.search-modal-tabs .search-modal-tab--active { border-color: #a066d9; background: linear-gradient(110deg, #60307f, #4631b3); color: #fff; }
.search-modal-count { display: flex; gap: 5px; align-items: baseline; flex-shrink: 0; color: #b4a7cc; white-space: nowrap; }
.search-modal-count strong { font-size: 14px; font-weight: 500; font-variant-numeric: tabular-nums; color: #ddd0ee; }
.search-modal-count small { font-size: 11px; }
.search-modal-results { padding: 18px 20px 20px; overscroll-behavior: contain; scrollbar-color: #76549e transparent; scrollbar-width: thin; }
.search-modal-results::-webkit-scrollbar { width: 5px; }
.search-modal-results::-webkit-scrollbar-thumb { background: #76549e; border-radius: 8px; }
.search-modal-empty { display: flex; min-height: 260px; height: 100%; align-items: center; justify-content: center; flex-direction: column; gap: 12px; color: #dfd1ed; font-size: 16px; }
.search-modal-empty img { width: 32px; height: 32px; filter: grayscale(1); opacity: .65; }
.search-modal-empty p { margin: 0; color: #a99aba; font-size: 13px; text-align: center; }
.search-results-grid :deep(.group\/game-card) { border-radius: 8px !important; }
.search-results-grid :deep(.game-card-media) { border: 0 !important; border-radius: 8px !important; clip-path: none; overflow: hidden; box-shadow: 0 3px 10px #7749bb33 !important; }
.search-results-grid :deep(.game-card-figma-frame) { border: 2px solid #484080; border-radius: 8px; }
.search-results-grid :deep(.game-card-figma-gradient) { display: none; }
.search-results-grid :deep(.game-card-caption) { min-height: 40%; padding: 24px 6px 9px !important; background: linear-gradient(180deg, transparent, #040719ad 50%, #040719e6) !important; }
.search-results-grid :deep(.game-card-title) { font-family: var(--font-body); font-size: 14px !important; font-weight: 600; line-height: 1.25; min-height: 2.5em; letter-spacing: 0; -webkit-text-stroke: 0; text-shadow: 0 1px 3px #000a; filter: none; }
.search-results-grid :deep(.game-card-provider) { margin-top: 4px; color: #a3a8c3; font-size: 10px !important; font-weight: 400; }
.search-modal-panel button:focus-visible { outline: 2px solid #d2a4ff; outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .search-modal-input-clear:hover { background: #30204d; color: #fff; }
  .search-results-grid :deep(.game-card-image) { transition: transform 240ms ease, filter 240ms ease; }
  .search-results-grid :deep(.game-card-figma-frame) { transition: border-color 200ms ease; }
  .search-results-grid :deep(.group\/game-card:hover .game-card-image) { transform: scale(1.035); filter: brightness(1.06); }
  .search-results-grid :deep(.group\/game-card:hover .game-card-figma-frame) { border-color: #a479da; }
}
@media (max-width: 1000px) {
  .search-overlay { padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom)); }
  .search-modal-panel { height: calc(100dvh - max(12px, env(safe-area-inset-top)) - max(12px, env(safe-area-inset-bottom))); }
  .search-modal-header { min-height: 56px; padding: 12px 12px 6px; }
  .search-modal-input-wrap { padding: 8px 12px 12px; }
  .search-modal-input { font-size: 16px; }
  .search-modal-filter-row { padding: 0 12px 10px; gap: 8px; }
  .search-modal-tabs { gap: 6px; }
  .search-modal-tabs button { padding: 0 12px; font-size: 12px; }
  .search-modal-count { gap: 3px; }
  .search-modal-count strong { font-size: 12px; }
  .search-modal-count small { font-size: 10px; }
  .search-modal-results { padding: 12px; }
  .search-results-grid :deep(.game-card-caption) { padding: 18px 3px 7px !important; }
  .search-results-grid :deep(.game-card-title) { font-size: 11px !important; }
  .search-results-grid :deep(.game-card-provider) { font-size: 9px !important; }
}
@media (prefers-reduced-motion: reduce) {
  .search-results-grid :deep(.game-card-image), .search-results-grid :deep(.game-card-figma-frame) { transition: none; }
  .search-results-grid :deep(.group\/game-card:hover .game-card-image) { transform: none; }
}
</style>
