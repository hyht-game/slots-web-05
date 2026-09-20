const GAME_HISTORY_LIMIT = 50

export function useGameHistory() {
  const { user } = useAuth()
  const {
    recentGameIds,
    recentGamesError,
    recentGamesPending,
    refreshRecentGameIds,
  } = usePlayerGameLists()
  const gameHistoryIdSet = computed(() => new Set(recentGameIds.value))

  async function syncGameHistoryFromStorage() {
    if (!user.value) {
      recentGameIds.value = []
      return []
    }

    return await refreshRecentGameIds({ silent: true })
  }

  function recordGameHistory(gameId: string) {
    if (!gameId || !user.value) return

    recentGameIds.value = [
      gameId,
      ...recentGameIds.value.filter(id => id !== gameId),
    ].slice(0, GAME_HISTORY_LIMIT)
  }

  return {
    gameHistoryIds: recentGameIds,
    gameHistoryIdSet,
    recentGamesError,
    recentGamesPending,
    recordGameHistory,
    syncGameHistoryFromStorage,
  }
}
