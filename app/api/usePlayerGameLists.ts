interface PlayerGameIdListResponseData {
  game_ids?: Array<number | string>
  gameIds?: Array<number | string>
}

interface PlayerGameFavoriteBody {
  game_id: string
}

function normalizeGameIdList(data?: PlayerGameIdListResponseData) {
  const rawGameIds = data?.game_ids ?? data?.gameIds ?? []
  return Array.from(new Set(
    rawGameIds
      .map(id => String(id).trim())
      .filter(Boolean),
  ))
}

export function usePlayerGameLists() {
  const { game } = useApiRequest()
  const favoriteGameIds = useState<string[]>('favorite-game-ids', () => [])
  const recentGameIds = useState<string[]>('game-history-ids', () => [])
  const favoriteGamesPending = useState('favorite-games-pending', () => false)
  const recentGamesPending = useState('recent-games-pending', () => false)
  const favoriteGamesError = useState<string | null>('favorite-games-error', () => null)
  const recentGamesError = useState<string | null>('recent-games-error', () => null)

  async function refreshFavoriteGameIds(options: { silent?: boolean } = {}) {
    favoriteGamesPending.value = true
    favoriteGamesError.value = null

    try {
      const response = await game.post<ApiEnvelope<PlayerGameIdListResponseData>>(
        '/player/game/favorites',
        undefined,
        { silent: options.silent ?? true },
      )
      favoriteGameIds.value = normalizeGameIdList(response.data)
      return favoriteGameIds.value
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load favorite games.')
      favoriteGamesError.value = message
      throw new Error(message)
    } finally {
      favoriteGamesPending.value = false
    }
  }

  async function refreshRecentGameIds(options: { silent?: boolean } = {}) {
    recentGamesPending.value = true
    recentGamesError.value = null

    try {
      const response = await game.post<ApiEnvelope<PlayerGameIdListResponseData>>(
        '/player/game/recent',
        undefined,
        { silent: options.silent ?? true },
      )
      recentGameIds.value = normalizeGameIdList(response.data)
      return recentGameIds.value
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to load game history.')
      recentGamesError.value = message
      throw new Error(message)
    } finally {
      recentGamesPending.value = false
    }
  }

  async function favoriteGame(gameId: string, options: { silent?: boolean } = {}) {
    await game.post<ApiEnvelope, PlayerGameFavoriteBody>(
      '/player/game/favorite',
      { game_id: gameId },
      { silent: options.silent ?? true },
    )
  }

  async function unfavoriteGame(gameId: string, options: { silent?: boolean } = {}) {
    await game.post<ApiEnvelope, PlayerGameFavoriteBody>(
      '/player/game/unfavorite',
      { game_id: gameId },
      { silent: options.silent ?? true },
    )
  }

  return {
    favoriteGameIds,
    favoriteGamesError,
    favoriteGamesPending,
    favoriteGame,
    recentGameIds,
    recentGamesError,
    recentGamesPending,
    refreshFavoriteGameIds,
    refreshRecentGameIds,
    unfavoriteGame,
  }
}
