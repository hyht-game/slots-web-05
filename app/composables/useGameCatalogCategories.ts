import type { Ref } from 'vue'
import type { Game } from '~/mock/games'

const categoryAssetNames: Record<string, string> = {
  all: 'all', favorite: 'favorite', history: 'history', hotwin: 'top',
  minigame: 'mini', providers: 'providers', slot: 'slots', topgames: 'top',
}
const fallbackIcons: Record<string, string> = {
  FISH: '/icons/tab-fish.svg', INOUT: '/icons/icon-table_games.svg',
  LIVE: '/icons/tab-live.svg', NewGame: '/icons/tab-new_game.svg',
}

export function getCatalogCategoryKey(id: string) {
  return normalizeGameCategoryTag(id).toLowerCase().replace(/[^a-z0-9]+/g, '')
}

export function getCatalogCategoryIcon(id: string, selected = false, heading = false) {
  const key = getCatalogCategoryKey(id)
  const asset = heading && key === 'hotwin' ? 'hot' : categoryAssetNames[key]
  return asset
    ? `/images/games/categories/${asset}-${selected ? 'active' : 'idle'}.webp`
    : fallbackIcons[id] || '/icons/icon-game.svg'
}

export function useGameCatalogCategories(ready: Ref<boolean>) {
  const { gameConfig } = useGameConfig()
  const { favoriteGameIds } = useFavoriteGames()
  const { gameHistoryIds } = useGameHistory()
  const gameMap = computed(() => new Map(gameConfig.value.games.map(game => [game.id, game])))

  function gamesForCategory(id: string) {
    const key = getCatalogCategoryKey(id)
    const savedIds = key === 'favorite' ? favoriteGameIds.value : key === 'history' ? gameHistoryIds.value : null
    if (savedIds) return savedIds.map(gameId => gameMap.value.get(gameId)).filter((game): game is Game => Boolean(game))
    return filterGamesByTag(gameConfig.value.games, normalizeGameCategoryTag(id))
  }

  const browseCategories = computed(() => {
    if (!ready.value) return []
    const sections = gameConfig.value.tags.map(tag => ({ ...tag, gameCount: gamesForCategory(tag.id).length }))
      .filter(section => section.gameCount > 0)
    const find = (key: string) => sections.find(section => getCatalogCategoryKey(section.id) === key)
    const hot = find('hotwin')
    const all = find('all') || { gameCount: gameConfig.value.games.length, id: 'ALL', label: 'All Games', order: 0 }
    const slots = find('slot')
    return [
      ...(hot ? [hot] : []),
      { gameCount: gamesForCategory('HISTORY').length, id: 'HISTORY', label: 'History', order: -1 },
      { ...all, label: 'All Games' },
      ...(slots ? [slots] : []),
      ...sections.filter(section => !['hotwin', 'history', 'all', 'slot', 'favorite'].includes(getCatalogCategoryKey(section.id))),
      { gameCount: gamesForCategory('FAVORITE').length, id: 'FAVORITE', label: 'Favorite', order: -2 },
    ]
  })
  const categoryNavigation = computed(() => browseCategories.value.map(category => ({
    ...category, icon: getCatalogCategoryIcon(category.id), activeIcon: getCatalogCategoryIcon(category.id, true),
  })))

  return { browseCategories, categoryNavigation, gamesForCategory }
}
