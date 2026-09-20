<script setup lang="ts">
import type { DailyFortuneTestToolResult } from '~/api/useDailyFortuneTestTools'

type ActivityOption = {
  id: number
  label: string
}

const CURRENT_ACTIVITY_OPTIONS = [
  { id: 1001, label: 'New Player Gift' },
  { id: 1002, label: 'Daily Check-In' },
  { id: 1003, label: 'Savings Safari' },
  { id: 1004, label: 'Treasure Vault' },
  { id: 1005, label: 'Daily Fortune' },
  { id: 1006, label: 'Bonus Ladder' },
] as const

const { user } = useAuth()
const {
  activityDisplayConfig,
  activityInfo,
  refreshActivityDisplayConfig,
  refreshActivityInfo,
} = useActivityInfo()
const { toast } = useToast()

const isOpen = ref(false)
const isHydrating = ref(false)

const shouldShow = import.meta.dev
const playerId = computed(() => user.value?.accountId || user.value?.id || '')
const activityOptions = computed<ActivityOption[]>(() => {
  const options = new Map<number, string>()

  function addOption(activityId: number, fallbackLabel: string) {
    if (!Number.isFinite(activityId) || activityId <= 0) return
    const config = activityDisplayConfig.value.find(item => item.id === activityId)
    options.set(activityId, `${config?.name || fallbackLabel} #${activityId}`)
  }

  CURRENT_ACTIVITY_OPTIONS.forEach(option => addOption(option.id, option.label))

  activityDisplayConfig.value.forEach(config => {
    addOption(config.id, config.name || 'Activity')
  })

  const runtimeGroups = [
    activityInfo.value?.chooseOneFromThree,
    activityInfo.value?.cycleSignIn,
    activityInfo.value?.piggy,
    activityInfo.value?.rechargeRebate,
    activityInfo.value?.dailyFortune,
    activityInfo.value?.bonusLadder,
  ]
  runtimeGroups.forEach(group => {
    group?.forEach(activity => addOption(activity.activityId, 'Activity'))
  })

  return Array.from(options.entries())
    .sort(([leftId], [rightId]) => leftId - rightId)
    .map(([id, label]) => ({ id, label }))
})
const selectedActivityId = computed(() => activityOptions.value[0]?.id ?? 1001)

async function hydrateToolData() {
  if (isHydrating.value) return
  isHydrating.value = true

  try {
    await Promise.allSettled([
      activityDisplayConfig.value.length ? Promise.resolve() : refreshActivityDisplayConfig(),
      activityInfo.value?.dailyFortune.length ? Promise.resolve() : refreshActivityInfo({ replace: true }),
    ])
  } finally {
    isHydrating.value = false
  }
}

function openTool() {
  isOpen.value = true
  void hydrateToolData()
}

async function handleSuccess(_result: DailyFortuneTestToolResult) {
  try {
    await refreshActivityInfo({ replace: true })
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to refresh activity info.', 'error')
  }
}
</script>

<template>
  <template v-if="shouldShow">
    <button
      type="button"
      class="fortune-gm-tool"
      :class="{ 'fortune-gm-tool--loading': isHydrating }"
      aria-label="Open Daily Fortune GM tool"
      title="Open GM test tool"
      @click="openTool"
    >
      <span class="fortune-gm-tool__dot"></span>
      <span>GM</span>
    </button>

    <FortuneDayByDayTestModal
      :activity-id="selectedActivityId"
      :activity-options="activityOptions"
      :open="isOpen"
      :player-id="playerId"
      @close="isOpen = false"
      @success="handleSuccess"
    />
  </template>
</template>

<style scoped>
.fortune-gm-tool {
  position: fixed;
  right: -16px;
  top: 52%;
  z-index: 92;
  display: inline-flex;
  width: 32px;
  height: 38px;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-right: 0;
  border-radius: 10px 0 0 10px;
  background: rgba(25, 27, 34, 0.76);
  padding: 0;
  color: rgba(255, 255, 255, 0.8);
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.24);
  opacity: 0.58;
  transform: translateY(-50%);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition: right 0.18s ease, width 0.18s ease, background 0.18s ease, color 0.18s ease, opacity 0.18s ease;
}

.fortune-gm-tool:hover,
.fortune-gm-tool:focus-visible {
  right: 0;
  width: 38px;
  background: rgba(67, 40, 119, 0.9);
  color: #fff;
  opacity: 1;
}

.fortune-gm-tool--loading {
  opacity: 0.82;
}

.fortune-gm-tool__dot {
  width: 4px;
  height: 4px;
  flex: 0 0 4px;
  border-radius: 999px;
  background: #a0fa42;
  box-shadow: 0 0 6px rgba(160, 250, 66, 0.72);
}
</style>
