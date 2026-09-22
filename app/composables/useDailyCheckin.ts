import { isVisibleRewardType } from '~/constants/reward-types'
import { useToast } from '~/composables/useToast'
import { REWARD_TYPE } from '~/constants/reward-types'

export type DailyCheckinCardStatus = 'claimed' | 'available' | 'missed' | 'locked'
export type DailyCheckinAction = 'claim' | 'makeup' | null

export interface DailyCheckinSnapshot {
  claimableDay: number | null
  nextCheckinTargetAt: number | null
  nextCheckinSeconds: number
  todayDay: number
  totalDays: number
  claimedDays: number[]
  extraRewardDays: number[]
  rewards: Record<number, DailyCheckinRewardView>
}

export interface DailyCheckinRewardView {
  baseTypes?: number[]
  extraIcon?: string
  extraLabel?: string
  extraTypes?: number[]
  icon: string
  label: string
  types?: number[]
}

export interface DailyCheckinCardViewModel {
  actionLabel: string
  absoluteDay: number
  clickable: boolean
  disabled: boolean
  displayDay: number
  extraRewardIcon: string
  isToday: boolean
  isWide: boolean
  key: string
  extraRewardLabel: string
  countdownLabel: string
  rewardIcon: string
  rewardIcons: string[]
  rewardLabel: string
  status: DailyCheckinCardStatus
}

export interface DailyCheckinAdapter {
  claim?: (payload: { day: number }) => Promise<Partial<DailyCheckinSnapshot> | void>
  fetchStatus?: () => Promise<Partial<DailyCheckinSnapshot> | DailyCheckinSnapshot>
  makeUp?: (payload: { day: number }) => Promise<Partial<DailyCheckinSnapshot> | void>
}

interface UseDailyCheckinOptions {
  adapter?: DailyCheckinAdapter
  initialSnapshot?: Partial<DailyCheckinSnapshot>
}

const DEFAULT_SNAPSHOT: DailyCheckinSnapshot = {
  claimableDay: 1,
  nextCheckinTargetAt: null,
  nextCheckinSeconds: 0,
  todayDay: 1,
  totalDays: 28,
  claimedDays: [],
  extraRewardDays: [7, 14, 21, 28],
  rewards: {},
}

function getCardRewardIcons(reward?: DailyCheckinRewardView) {
  const rewardTypes = Array.from(new Set(reward?.baseTypes ?? reward?.types ?? []))
    .filter(type => isVisibleRewardType(type))
    .sort((a, b) => {
      const getOrder = (type: number) => type === REWARD_TYPE.SC ? 0 : type === REWARD_TYPE.GC ? 1 : 2
      return getOrder(a) - getOrder(b)
    })
  const icons = rewardTypes.map((type) => {
    if (type === REWARD_TYPE.GC) return '/icons/icon-gc.webp'
    if (type === REWARD_TYPE.SC) return '/icons/icon-sc.webp'
    return ''
  })

  return icons.filter(Boolean).length ? icons.filter(Boolean) : ['/icons/icon-gc.webp']
}

// 把外部输入的快照修正成可安全渲染的结构，避免天数越界或重复领取记录。
function normalizeSnapshot(snapshot: Partial<DailyCheckinSnapshot> = {}): DailyCheckinSnapshot {
  const totalDays = Math.max(snapshot.totalDays ?? DEFAULT_SNAPSHOT.totalDays, 1)
  const todayDay = Math.min(Math.max(snapshot.todayDay ?? DEFAULT_SNAPSHOT.todayDay, 1), totalDays)
  const rawClaimableDay = snapshot.claimableDay === undefined ? DEFAULT_SNAPSHOT.claimableDay : snapshot.claimableDay
  const claimableDay = rawClaimableDay === null
    ? null
    : Math.min(Math.max(rawClaimableDay, 1), totalDays)
  const nextCheckinSeconds = Math.max(Math.trunc(snapshot.nextCheckinSeconds ?? DEFAULT_SNAPSHOT.nextCheckinSeconds), 0)
  const rawNextCheckinTargetAt = Number(snapshot.nextCheckinTargetAt)
  const nextCheckinTargetAt = claimableDay === null && nextCheckinSeconds > 0
    ? Number.isFinite(rawNextCheckinTargetAt) && rawNextCheckinTargetAt > 0
      ? rawNextCheckinTargetAt
      : Date.now() + nextCheckinSeconds * 1000
    : null
  const claimedDays = Array.from(new Set(snapshot.claimedDays ?? DEFAULT_SNAPSHOT.claimedDays))
    .filter(day => day >= 1 && day <= totalDays)
    .sort((a, b) => a - b)
  const extraRewardDays = Array.from(new Set(snapshot.extraRewardDays ?? DEFAULT_SNAPSHOT.extraRewardDays))
    .filter(day => day >= 1 && day <= totalDays)
    .sort((a, b) => a - b)

  return {
    claimableDay,
    nextCheckinTargetAt,
    nextCheckinSeconds,
    todayDay,
    totalDays,
    claimedDays,
    extraRewardDays,
    rewards: snapshot.rewards ?? DEFAULT_SNAPSHOT.rewards,
  }
}

export function useDailyCheckin(options: UseDailyCheckinOptions = {}) {
  const { toast } = useToast()
  const adapter = options.adapter
  const snapshot = ref<DailyCheckinSnapshot>(normalizeSnapshot(options.initialSnapshot))
  const isSubmitting = ref(false)
  const pendingAction = ref<DailyCheckinAction>(null)
  const pendingDay = ref<number | null>(null)
  const nowTick = ref(Date.now())
  const nextCheckinTargetAt = ref<number | null>(null)
  let countdownTimer: ReturnType<typeof setInterval> | null = null

  const claimedDaySet = computed(() => new Set(snapshot.value.claimedDays))
  const claimableDay = computed(() => snapshot.value.claimableDay)
  const nextCheckinSeconds = computed(() => snapshot.value.nextCheckinSeconds)
  const nextCheckinAvailableAt = computed(() => {
    if (claimableDay.value !== null || nextCheckinSeconds.value <= 0) return null
    return nextCheckinTargetAt.value
  })
  const remainingNextCheckinSeconds = computed(() => {
    if (!nextCheckinAvailableAt.value) return 0
    return Math.max(0, Math.ceil((nextCheckinAvailableAt.value - nowTick.value) / 1000))
  })
  const totalDays = computed(() => snapshot.value.totalDays)
  const todayDay = computed(() => snapshot.value.todayDay)
  const extraRewardDays = computed(() => snapshot.value.extraRewardDays)
  const rewards = computed(() => snapshot.value.rewards)
  const progressDay = computed(() => {
    if (!snapshot.value.claimedDays.length) return 0
    return Math.min(Math.max(...snapshot.value.claimedDays), totalDays.value)
  })
  // 签到面板一次展示一周，所以这里按“当前是第几天”反推本周起点。
  const currentWeekStart = computed(() => Math.floor((todayDay.value - 1) / 7) * 7 + 1)
  const todayClaimed = computed(() => claimedDaySet.value.has(todayDay.value))
  const missedDays = computed(() => {
    return Array.from({ length: Math.max(todayDay.value - 1, 0) }, (_, index) => index + 1)
      .filter(day => !claimedDaySet.value.has(day))
  })
  const nextClaimableDay = computed(() => {
    if (claimableDay.value !== null) return null
    return Math.min(progressDay.value + 1, totalDays.value)
  })
  const countdownLabel = computed(() => {
    const seconds = remainingNextCheckinSeconds.value
    if (seconds <= 0) return ''

    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const restSeconds = seconds % 60
    return hours > 0
      ? `${hours}h ${String(minutes).padStart(2, '0')}m ${String(restSeconds).padStart(2, '0')}s`
      : `${minutes}m ${String(restSeconds).padStart(2, '0')}s`
  })

  const cards = computed<DailyCheckinCardViewModel[]>(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const absoluteDay = currentWeekStart.value + index
      const weekDay = index + 1
      const displayDay = absoluteDay
      const isPast = absoluteDay < todayDay.value
      const isToday = absoluteDay === claimableDay.value
      const isClaimed = claimedDaySet.value.has(absoluteDay)
      const isInRange = absoluteDay <= totalDays.value
      const reward = snapshot.value.rewards[absoluteDay]

      let status: DailyCheckinCardStatus = 'locked'
      if (!isInRange) status = 'locked'
      else if (isClaimed) status = 'claimed'
      else if (absoluteDay === claimableDay.value) status = 'available'
      else if (isPast) status = 'locked'

      const isPending = pendingDay.value === absoluteDay
      const isCountdownCard = claimableDay.value === null
        && nextClaimableDay.value === absoluteDay
        && remainingNextCheckinSeconds.value > 0
      const actionLabel = status === 'claimed'
        ? 'CLAIMED'
        : status === 'available'
          ? (isPending ? 'CHECKING IN...' : 'CLAIM REWARD')
          : isCountdownCard
            ? countdownLabel.value
            : 'LOCKED'

      const clickable = status === 'available'

      // 组件层只消费已经整理好的展示模型，模板里不用再重复判断业务状态。
      return {
        actionLabel,
        absoluteDay,
        clickable,
        disabled: !clickable || isSubmitting.value,
        displayDay,
        extraRewardIcon: reward?.extraIcon || '',
        isToday,
        isWide: weekDay === 7,
        key: `checkin-${absoluteDay}`,
        extraRewardLabel: reward?.extraLabel || '',
        countdownLabel: isCountdownCard ? countdownLabel.value : '',
        rewardIcon: reward?.icon || '/icons/icon-gc.webp',
        rewardIcons: getCardRewardIcons(reward),
        rewardLabel: reward?.label || 'Bonus',
        status,
      }
    })
  })

  function mergeClaimedDays(days: number[]) {
    return Array.from(new Set(days))
      .filter(day => day >= 1 && day <= totalDays.value)
      .sort((a, b) => a - b)
  }

  function buildActionSnapshotPatch(day: number, patch?: Partial<DailyCheckinSnapshot> | void) {
    const patchClaimedDays = Array.isArray(patch?.claimedDays) ? patch.claimedDays : []

    return {
      ...patch,
      claimedDays: mergeClaimedDays([
        ...snapshot.value.claimedDays,
        ...patchClaimedDays,
        day,
      ]),
    }
  }

  function applySnapshotPatch(nextSnapshot: Partial<DailyCheckinSnapshot>) {
    // 保留旧快照里未被新数据覆盖的字段，方便接口只返回局部变更。
    snapshot.value = normalizeSnapshot({
      ...snapshot.value,
      ...nextSnapshot,
      claimableDay: nextSnapshot.claimableDay === undefined
        ? snapshot.value.claimableDay
        : nextSnapshot.claimableDay,
      nextCheckinSeconds: nextSnapshot.nextCheckinSeconds === undefined
        ? snapshot.value.nextCheckinSeconds
        : nextSnapshot.nextCheckinSeconds,
      claimedDays: Array.isArray(nextSnapshot.claimedDays)
        ? nextSnapshot.claimedDays
        : snapshot.value.claimedDays,
      extraRewardDays: Array.isArray(nextSnapshot.extraRewardDays)
        ? nextSnapshot.extraRewardDays
        : snapshot.value.extraRewardDays,
      rewards: nextSnapshot.rewards ?? snapshot.value.rewards,
    })
  }

  async function refreshStatus() {
    if (!adapter?.fetchStatus) return snapshot.value

    const nextSnapshot = await adapter.fetchStatus()
    applySnapshotPatch(nextSnapshot)
    return snapshot.value
  }

  async function runAction<T>(action: Exclude<DailyCheckinAction, null>, day: number, handler: () => Promise<T>) {
    // 领取和补签共用同一套提交流程，确保 loading / pending 状态一致。
    isSubmitting.value = true
    pendingAction.value = action
    pendingDay.value = day

    try {
      return await handler()
    } finally {
      isSubmitting.value = false
      pendingAction.value = null
      pendingDay.value = null
    }
  }

  async function claimDay(day: number) {
    if (isSubmitting.value) return false

    if (claimableDay.value === null) {
      toast('Today has already been checked in.', 'info')
      return false
    }

    if (day !== claimableDay.value) {
      toast('Only the available check-in day can be claimed.', 'info')
      return false
    }

    if (todayClaimed.value) {
      toast('Today has already been checked in.', 'info')
      return false
    }

    return runAction('claim', day, async () => {
      const patch = await adapter?.claim?.({ day })
      const nextPatch = adapter?.claim ? patch : buildActionSnapshotPatch(day, patch)
      if (nextPatch) applySnapshotPatch(nextPatch)
      toast(`Day ${day} checked in successfully.`, 'success')
      return true
    })
  }

  async function makeUpDay(day: number) {
    if (day >= todayDay.value) {
      toast('Only missed days can be made up.', 'info')
      return false
    }

    if (claimedDaySet.value.has(day)) {
      toast(`Day ${day} has already been claimed.`, 'info')
      return false
    }

    toast('Make-up check-in is not available yet.', 'info')
    return false
  }

  const ctaLabel = computed(() => {
    return claimableDay.value === null || todayClaimed.value
      ? 'CONTINUE RECEIVING YOUR BONUS TOMORROW!'
      : 'CHECK IN TODAY TO KEEP YOUR BONUS STREAK!'
  })

  function unlockNextCheckinIfDue() {
    nowTick.value = Date.now()
    if (remainingNextCheckinSeconds.value > 0) return false

    snapshot.value = normalizeSnapshot({
      ...snapshot.value,
      claimableDay: nextClaimableDay.value,
      nextCheckinTargetAt: null,
      nextCheckinSeconds: 0,
      todayDay: nextClaimableDay.value ?? snapshot.value.todayDay,
    })
    return true
  }

  watch([nextCheckinSeconds, claimableDay, () => snapshot.value.nextCheckinTargetAt], ([seconds, currentClaimableDay, targetAt]) => {
    if (countdownTimer) {
      clearInterval(countdownTimer)
      countdownTimer = null
    }

    nowTick.value = Date.now()
    if (seconds <= 0 || currentClaimableDay !== null) return

    nextCheckinTargetAt.value = targetAt || Date.now() + seconds * 1000
    if (unlockNextCheckinIfDue()) return

    countdownTimer = setInterval(() => {
      if (!unlockNextCheckinIfDue()) return

      if (countdownTimer) {
        clearInterval(countdownTimer)
        countdownTimer = null
      }
    }, 1000)
  }, { immediate: true })

  onBeforeUnmount(() => {
    if (countdownTimer) clearInterval(countdownTimer)
  })

  return {
    cards,
    countdownLabel,
    claimableDay,
    claimDay,
    ctaLabel,
    currentWeekStart,
    applySnapshotPatch,
    extraRewardDays,
    isSubmitting,
    makeUpDay,
    missedDays,
    pendingAction,
    pendingDay,
    progressDay,
    refreshStatus,
    rewards,
    snapshot,
    todayClaimed,
    todayDay,
    totalDays,
  }
}
