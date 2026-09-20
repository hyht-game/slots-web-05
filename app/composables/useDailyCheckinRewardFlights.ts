import { isVisibleRewardType } from '~/constants/reward-types'
import type { HeaderWalletType } from '~/composables/useHeaderWallet'
import type { DailyCheckinRewardView } from '~/composables/useDailyCheckin'
import { REWARD_TYPE } from '~/constants/reward-types'

type DailyCheckinRewardFlightOrigin = { x: number; y: number } | null

export interface DailyCheckinRewardFlightOriginProvider {
  getMilestoneRewardFlyOrigin: (day: number) => HTMLElement | null
  getRewardFlyOrigin: (day: number) => HTMLElement | null
  playMilestoneOpenAnimation?: (day: number) => Promise<void>
}

interface DailyCheckinRewardFlightOrigins {
  extra: DailyCheckinRewardFlightOrigin
  reward: DailyCheckinRewardFlightOrigin
}

function getElementCenterOrigin(element: HTMLElement | null | undefined): DailyCheckinRewardFlightOrigin {
  if (!import.meta.client || !element) return null

  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null

  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  }
}

function getWalletTypeFromRewardType(type: number): HeaderWalletType | null {
  if (type === REWARD_TYPE.GC) return 'GC'
  if (type === REWARD_TYPE.SC) return 'SC'
  if (!isVisibleRewardType(type)) return null
  return null
}

function getWalletTypesFromRewardTypes(types: number[] | undefined) {
  return Array.from(new Set(
    (types ?? [])
      .map(getWalletTypeFromRewardType)
      .filter((type): type is HeaderWalletType => Boolean(type)),
  ))
}

function wait(ms: number) {
  return new Promise<void>(resolve => window.setTimeout(resolve, ms))
}

export function useDailyCheckinRewardFlights() {
  const { playWalletRewardFlights } = useWalletRewardFly()

  function captureDailyCheckinRewardFlightOrigins(
    provider: DailyCheckinRewardFlightOriginProvider | null | undefined,
    day: number,
  ): DailyCheckinRewardFlightOrigins {
    return {
      extra: getElementCenterOrigin(provider?.getMilestoneRewardFlyOrigin(day)),
      reward: getElementCenterOrigin(provider?.getRewardFlyOrigin(day)),
    }
  }

  async function playDailyCheckinRewardFlights(
    reward: DailyCheckinRewardView | null | undefined,
    origins: DailyCheckinRewardFlightOrigins,
    options: { day?: number; provider?: DailyCheckinRewardFlightOriginProvider | null } = {},
  ) {
    if (!import.meta.client || !reward) return

    const rewardTypes = getWalletTypesFromRewardTypes(reward.baseTypes ?? reward.types)
    const extraTypes = getWalletTypesFromRewardTypes(reward.extraTypes)
    const animations: Promise<unknown>[] = []

    if (rewardTypes.length && origins.reward) {
      animations.push(playWalletRewardFlights(rewardTypes, {
        origin: origins.reward,
        showOriginBase: false,
      }))
    }

    if (extraTypes.length && origins.extra) {
      animations.push((async () => {
        if (rewardTypes.length) await wait(120)
        if (options.day) await options.provider?.playMilestoneOpenAnimation?.(options.day)
        await playWalletRewardFlights(extraTypes, {
          origin: origins.extra,
          showOriginBase: false,
        })
      })())
    }

    await Promise.all(animations.map(animation => animation.catch(() => undefined)))
  }

  return {
    captureDailyCheckinRewardFlightOrigins,
    playDailyCheckinRewardFlights,
  }
}
