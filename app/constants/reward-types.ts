export const REWARD_TYPE = {
  GC: 1,
  SC: 2,
} as const

// Ignore the legacy upstream bonus currency while retaining tickets and other rewards.
export function isVisibleRewardType(type: unknown) {
  const value = Number(type)
  return Number.isFinite(value) && value !== 3
}

export const STANDARD_REWARD_TYPE = REWARD_TYPE
export const CHOOSE_ONE_FROM_THREE_REWARD_TYPE = REWARD_TYPE
export const GAME_REWARD_TYPE = REWARD_TYPE
