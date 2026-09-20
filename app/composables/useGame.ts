import type { Game, GameCategory } from '~/mock/games'
import { CATEGORY_LABELS } from '~/mock/games'

export function useGame() {
  const { gameConfig } = useGameConfig()

  // 统一把筛选、搜索、排序逻辑收敛到这里，页面层只关心传条件和拿结果。
  function fetchGames(options?: {
    category?: GameCategory | string
    search?: string
    sort?: string
    limit?: number
    offset?: number
  }): { games: Game[]; total: number } {
    let games = filterGamesByTag(gameConfig.value.games, options?.category ? normalizeGameCategoryTag(options.category) : 'ALL')

    if (options?.category) {
      const categoryTag = normalizeGameCategoryTag(options.category)
      games = games.filter(g => g.sortOrderMap?.[categoryTag] !== undefined || g.category === options.category)
    }

    if (options?.search) {
      const q = options.search.toLowerCase()
      games = games.filter(
        g => g.name.toLowerCase().includes(q) || g.provider.toLowerCase().includes(q),
      )
    }

    // “hot / new” 通过重排数组把重点游戏提到前面，剩余数据仍然保留原顺序。
    if (options?.sort === 'hot') {
      games = games.filter(g => g.isHot).concat(games.filter(g => !g.isHot))
    }

    if (options?.sort === 'new') {
      games = games.filter(g => g.isNew).concat(games.filter(g => !g.isNew))
    }

    if (options?.sort === 'a-z') {
      games = [...games].sort((a, b) => a.name.localeCompare(b.name))
    }

    const total = games.length
    const offset = options?.offset || 0
    const limit = options?.limit || 250
    games = games.slice(offset, offset + limit)

    return { games, total }
  }

  function fetchGameBySlug(slug: string): Game | undefined {
    return gameConfig.value.games.find(g => g.slug === slug)
  }

  return {
    fetchGames,
    fetchGameBySlug,
    CATEGORY_LABELS,
  }
}
