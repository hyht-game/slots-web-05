interface GameLaunchPayload {
  game_id: string
  reward_type: number
}

interface GameLaunchResponseData {
  url?: string
}

function normalizeLaunchUrl(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

export function useGameLaunch() {
  const { game } = useApiRequest()
  const { markPlayerDataMayChange } = usePlayerDataRefreshGate()
  const gameLaunchPending = useState('game-launch-pending', () => false)
  const gameLaunchError = useState<string | null>('game-launch-error', () => null)

  async function launchGame(payload: GameLaunchPayload) {
    gameLaunchPending.value = true
    gameLaunchError.value = null

    try {
      const response = await game.post<ApiEnvelope<GameLaunchResponseData>>('/player/game/launch', payload)
      const launchUrl = normalizeLaunchUrl(response.data?.url)

      if (!launchUrl) {
        throw new Error('Game launch URL is unavailable.')
      }

      markPlayerDataMayChange()
      return launchUrl
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to launch this game.')
      gameLaunchError.value = message
      throw new Error(message)
    } finally {
      gameLaunchPending.value = false
    }
  }

  return {
    gameLaunchError,
    gameLaunchPending,
    launchGame,
  }
}
