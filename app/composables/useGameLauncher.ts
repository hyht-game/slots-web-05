import type { Game } from '~/mock/games'
import { encodeGameRouteId } from '~/lib/game-route-token'

export function useGameLauncher() {
  const { user } = useAuth()
  const { openAuthModal } = useAuthModal()

  async function openGame(game: Pick<Game, 'id' | 'name'>) {
    // 未登录时不直接跳转，而是先把用户带到登录流程。
    if (!user.value) {
      openAuthModal('register')
      return false
    }

    await navigateTo(`/play/${encodeURIComponent(encodeGameRouteId(game.id))}`)
    return true
  }

  return {
    openGame,
  }
}
