export function useFavoriteGames() {
  const { user } = useAuth()
  const { openAuthModal } = useAuthModal()
  const { toast } = useToast()
  const {
    favoriteGame,
    favoriteGameIds,
    favoriteGamesError,
    favoriteGamesPending,
    refreshFavoriteGameIds,
    unfavoriteGame,
  } = usePlayerGameLists()
  const favoriteGameIdSet = computed(() => new Set(favoriteGameIds.value))
  const pendingFavoriteGameIds = useState<string[]>('pending-favorite-game-ids', () => [])
  const pendingFavoriteGameIdSet = computed(() => new Set(pendingFavoriteGameIds.value))

  function isGameFavorited(gameId: string) {
    return favoriteGameIdSet.value.has(gameId)
  }

  function setFavoriteGameIds(nextGameIds: string[]) {
    favoriteGameIds.value = Array.from(new Set(nextGameIds.filter(Boolean)))
  }

  function setFavoritePending(gameId: string, pending: boolean) {
    pendingFavoriteGameIds.value = pending
      ? Array.from(new Set([...pendingFavoriteGameIds.value, gameId]))
      : pendingFavoriteGameIds.value.filter(id => id !== gameId)
  }

  async function syncFavoriteGamesFromStorage() {
    if (!user.value) {
      favoriteGameIds.value = []
      return []
    }

    return await refreshFavoriteGameIds({ silent: true })
  }

  async function toggleFavoriteGame(gameId: string) {
    if (!gameId || pendingFavoriteGameIdSet.value.has(gameId)) return

    if (!user.value) {
      openAuthModal('register')
      return
    }

    const wasFavorited = isGameFavorited(gameId)
    const previousGameIds = [...favoriteGameIds.value]
    setFavoritePending(gameId, true)
    setFavoriteGameIds(wasFavorited
      ? favoriteGameIds.value.filter(id => id !== gameId)
      : [gameId, ...favoriteGameIds.value],
    )

    try {
      if (wasFavorited) {
        await unfavoriteGame(gameId, { silent: true })
      } else {
        await favoriteGame(gameId, { silent: true })
      }
    } catch (error) {
      favoriteGameIds.value = previousGameIds
      toast(error instanceof Error ? error.message : 'Unable to update favorite games.', 'error')
    } finally {
      setFavoritePending(gameId, false)
    }
  }

  return {
    favoriteGameIds,
    favoriteGamesError,
    favoriteGamesPending,
    isGameFavorited,
    syncFavoriteGamesFromStorage,
    toggleFavoriteGame,
  }
}
