<script setup lang="ts">
import type { DailyFortuneTestToolResult } from '~/api/useDailyFortuneTestTools'

type DailyFortuneActivityOption = {
  id: number | string
  label?: string
}

type PendingAction = 'period' | 'progress' | 'simulate'
type PeriodMode = 'startedAt' | 'endAt'
type ToolView = 'progress' | 'time'

const props = defineProps<{
  activityId?: number | string | null
  activityOptions?: DailyFortuneActivityOption[]
  open: boolean
  playerId?: number | string | null
}>()

const emit = defineEmits<{
  close: []
  success: [result: DailyFortuneTestToolResult]
}>()

const { setDailyFortunePeriod, setDailyFortuneProgress, simulateDailyFortuneLogin } = useDailyFortuneTestTools()
const { toast } = useToast()

const modalBodyRef = ref<HTMLElement | null>(null)
const activeTool = ref<ToolView>('time')
const playerIdInput = ref('')
const activityIdInput = ref('')
const atInput = ref('')
const unixInput = ref('')
const includeStartedAt = ref(true)
const includeEndAt = ref(true)
const startedAtInput = ref('')
const startedAtUnixInput = ref('')
const endAtInput = ref('')
const endAtUnixInput = ref('')
const clientIpInput = ref('127.0.0.1')
const remarkInput = ref('')
const adminAuthInput = ref('')
const progressPlayerIdInput = ref('')
const progressActivityIdInput = ref('')
const progressCurrentDayInput = ref('20')
const progressLoginDaysInput = ref('15')
const progressClaimedBasicDayInput = ref('14')
const progressClaimedPremiumDayInput = ref('14')
const progressClaimedUltimateDayInput = ref('14')
const progressPremiumOpened = ref(true)
const progressUltimateOpened = ref(true)
const progressClearEndAtOverride = ref(true)
const progressRemarkInput = ref('test final claim on day 20')
const progressAdminAuthInput = ref('')
const pendingAction = ref<PendingAction | null>(null)
const errorMessage = ref('')
const latestResult = ref<DailyFortuneTestToolResult | null>(null)
let clientIpRequestId = 0

const pending = computed(() => Boolean(pendingAction.value))
const normalizedActivityOptions = computed(() => {
  return normalizeActivityOptions(props.activityOptions, props.activityId, 'Activity', 1001)
})

function normalizeActivityOptions(
  sourceOptions: DailyFortuneActivityOption[] | undefined,
  activityId: number | string | null | undefined,
  fallbackLabel: string,
  fallbackActivityId: number,
) {
  const seen = new Set<number>()
  const options: Array<{ id: number; label: string }> = []

  function pushOption(value: unknown, label?: string) {
    const activityId = Math.trunc(Number(value))
    if (!Number.isFinite(activityId) || activityId <= 0 || seen.has(activityId)) return
    seen.add(activityId)
    options.push({
      id: activityId,
      label: label?.trim() || `${fallbackLabel} #${activityId}`,
    })
  }

  sourceOptions?.forEach(option => pushOption(option.id, option.label))
  pushOption(activityId, activityId ? `${fallbackLabel} #${activityId}` : '')

  if (!options.length) {
    pushOption(fallbackActivityId, `${fallbackLabel} #${fallbackActivityId}`)
  }

  return options
}

const dailyFortuneResult = computed(() => {
  const info = latestResult.value?.activityInfo
  return info?.daily_fortune?.[0] ?? info?.dailyFortune?.[0] ?? null
})

const resultSummary = computed(() => {
  const result = latestResult.value
  const record = toRecord(result)
  const fortune = dailyFortuneResult.value
  const rows: Array<[string, string]> = []

  const playerId = getScalarString(record.playerId)
  const activityId = getScalarString(record.activityId)
  const startedAt = getScalarString(record.startedAt)
  const endAt = getScalarString(record.endAt)
  const currentDay = getScalarString(record.currentDay)
  const loginDays = getScalarString(record.loginDays)
  const claimedBasicDay = getScalarString(record.claimedBasicDay)
  const claimedPremiumDay = getScalarString(record.claimedPremiumDay)
  const claimedUltimateDay = getScalarString(record.claimedUltimateDay)

  if (playerId) rows.push(['Player ID', playerId])
  if (activityId) rows.push(['Activity ID', activityId])
  if (startedAt) rows.push(['Started At', formatDisplayTime(startedAt)])
  if (endAt) rows.push(['End At', formatDisplayTime(endAt)])
  if (currentDay) rows.push(['Current Day', currentDay])

  if (!fortune) {
    if (loginDays) rows.push(['Login Days', loginDays])
    if (claimedBasicDay) rows.push(['Claimed Basic', claimedBasicDay])
    if (claimedPremiumDay) rows.push(['Claimed Premium', claimedPremiumDay])
    if (claimedUltimateDay) rows.push(['Claimed Deluxe', claimedUltimateDay])
  }

  if (!fortune) return rows

  rows.push(
    ['Login Days', getScalarString(fortune.login_days ?? fortune.loginDays) || '-'],
    ['Claimed Basic', getScalarString(fortune.claimed_basic_day ?? fortune.claimedBasicDay) || '-'],
    ['Claimed Premium', getScalarString(fortune.claimed_premium_day ?? fortune.claimedPremiumDay) || '-'],
    ['Claimed Deluxe', getScalarString(fortune.claimed_ultimate_day ?? fortune.claimedUltimateDay) || '-'],
    ['Next Login', formatDuration(Number(fortune.next_login_seconds ?? fortune.nextLoginSeconds ?? 0))],
  )

  return rows
})

const resultJson = computed(() => latestResult.value ? JSON.stringify(latestResult.value, null, 2) : '')
const resultDisplayTime = computed(() => {
  const result = toRecord(latestResult.value)
  return formatDisplayTime(result.at ?? result.endAt ?? result.startedAt)
})

watch(() => props.open, open => {
  if (!open) return
  resetForm()
}, { immediate: true })

watch(() => props.playerId, playerId => {
  if (!props.open) return
  playerIdInput.value = playerId ? String(playerId) : playerIdInput.value
  progressPlayerIdInput.value = playerId ? String(playerId) : progressPlayerIdInput.value
})

watch([normalizedActivityOptions, () => props.activityId], () => {
  if (!props.open) return
  ensureSelectedActivityId()
}, { immediate: true })

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function toRecord(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

function getScalarString(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string') return value
  return ''
}

function padNumber(value: number) {
  return String(value).padStart(2, '0')
}

function formatDateTimeLocal(date: Date) {
  return [
    date.getFullYear(),
    padNumber(date.getMonth() + 1),
    padNumber(date.getDate()),
  ].join('-') + `T${padNumber(date.getHours())}:${padNumber(date.getMinutes())}`
}

function formatDisplayTime(seconds: unknown) {
  const normalized = Number(seconds)
  if (!Number.isFinite(normalized) || normalized <= 0) return '-'
  return new Date(normalized * 1000).toLocaleString()
}

function formatDuration(totalSeconds: number) {
  const normalized = Math.max(0, Math.trunc(totalSeconds))
  if (!normalized) return 'Ready'

  const days = Math.floor(normalized / 86400)
  const hours = Math.floor((normalized % 86400) / 3600)
  const minutes = Math.floor((normalized % 3600) / 60)
  const seconds = normalized % 60
  const parts: string[] = []

  if (days) parts.push(`${days}D`)
  if (hours || parts.length) parts.push(`${hours}H`)
  if (minutes || parts.length) parts.push(`${minutes}M`)
  parts.push(`${seconds}S`)
  return parts.join(':')
}

function isIpv4(value: string) {
  const parts = value.split('.')
  return parts.length === 4 && parts.every((part) => {
    if (!/^\d+$/.test(part)) return false
    const number = Number(part)
    return Number.isInteger(number) && number >= 0 && number <= 255
  })
}

function isLoopbackHost(value: string) {
  return value === 'localhost' || value === '127.0.0.1' || value === '::1'
}

function getClientIpFromLocation() {
  if (!import.meta.client) return ''

  const hostname = window.location.hostname.trim().replace(/^\[/, '').replace(/\]$/, '')
  return hostname && isIpv4(hostname) && !isLoopbackHost(hostname) ? hostname : ''
}

function shouldReplaceClientIp(value: string) {
  const normalized = value.trim()
  return !normalized || normalized === '127.0.0.1' || normalized === 'localhost' || normalized === '::1'
}

async function hydrateClientIp() {
  if (!import.meta.client) return

  const requestId = ++clientIpRequestId
  const currentValue = clientIpInput.value

  try {
    const response = await $fetch<{ ip?: string }>('/api/dev/local-ip')
    const ip = typeof response.ip === 'string' ? response.ip.trim() : ''
    if (requestId !== clientIpRequestId || !ip || !isIpv4(ip)) return
    if (clientIpInput.value !== currentValue || !shouldReplaceClientIp(clientIpInput.value)) return

    clientIpInput.value = ip
  } catch {
    // The test modal can still submit with the loopback fallback if local IP probing fails.
  }
}

function syncUnixFromDateInput() {
  const date = new Date(atInput.value)
  const seconds = Math.floor(date.getTime() / 1000)
  if (Number.isFinite(seconds)) unixInput.value = String(seconds)
}

function syncPeriodUnixFromDateInput(mode: PeriodMode) {
  const date = new Date(mode === 'startedAt' ? startedAtInput.value : endAtInput.value)
  const seconds = Math.floor(date.getTime() / 1000)
  if (!Number.isFinite(seconds)) return

  if (mode === 'startedAt') startedAtUnixInput.value = String(seconds)
  else endAtUnixInput.value = String(seconds)
}

function syncDateInputFromUnix() {
  const seconds = Number(unixInput.value)
  if (!Number.isFinite(seconds) || seconds <= 0) return
  atInput.value = formatDateTimeLocal(new Date(seconds * 1000))
}

function syncPeriodDateInputFromUnix(mode: PeriodMode) {
  const seconds = Number(mode === 'startedAt' ? startedAtUnixInput.value : endAtUnixInput.value)
  if (!Number.isFinite(seconds) || seconds <= 0) return

  const dateTime = formatDateTimeLocal(new Date(seconds * 1000))
  if (mode === 'startedAt') startedAtInput.value = dateTime
  else endAtInput.value = dateTime
}

function setSimulatedDate(date: Date, options: { updateRemark?: boolean } = {}) {
  atInput.value = formatDateTimeLocal(date)
  unixInput.value = String(Math.floor(date.getTime() / 1000))
  if (options.updateRemark !== false) {
    remarkInput.value = `Daily Fortune test ${date.toLocaleString()}`
  }
}

function setPeriodDateForMode(mode: PeriodMode, date: Date) {
  const dateTime = formatDateTimeLocal(date)
  const unixSeconds = String(Math.floor(date.getTime() / 1000))
  if (mode === 'startedAt') {
    startedAtInput.value = dateTime
    startedAtUnixInput.value = unixSeconds
  } else {
    endAtInput.value = dateTime
    endAtUnixInput.value = unixSeconds
  }
}

function setPeriodDate(mode: PeriodMode, date: Date, options: { updateRemark?: boolean } = {}) {
  setPeriodDateForMode(mode, date)
  if (options.updateRemark !== false) {
    remarkInput.value = `Daily Fortune ${mode === 'endAt' ? 'end time' : 'start time'} test ${date.toLocaleString()}`
  }
}

function setOffsetDay(dayOffset: number) {
  const date = new Date()
  date.setDate(date.getDate() + dayOffset)
  date.setHours(12, 0, 0, 0)
  setSimulatedDate(date)
}

function setPeriodOffsetDay(mode: PeriodMode, dayOffset: number) {
  const date = new Date()
  date.setDate(date.getDate() + dayOffset)
  date.setHours(mode === 'startedAt' ? 0 : 23, mode === 'startedAt' ? 0 : 59, 0, 0)
  setPeriodDate(mode, date)
}

function resetForm() {
  const date = new Date()
  date.setSeconds(0, 0)
  const periodDate = new Date(date)
  periodDate.setDate(periodDate.getDate() + 15)
  periodDate.setHours(23, 59, 0, 0)
  playerIdInput.value = props.playerId ? String(props.playerId) : ''
  progressPlayerIdInput.value = props.playerId ? String(props.playerId) : ''
  clientIpInput.value = getClientIpFromLocation() || '127.0.0.1'
  errorMessage.value = ''
  latestResult.value = null
  activeTool.value = 'time'
  includeStartedAt.value = true
  includeEndAt.value = true
  ensureSelectedActivityId()
  setSimulatedDate(date, { updateRemark: false })
  setPeriodDateForMode('startedAt', date)
  setPeriodDateForMode('endAt', periodDate)
  remarkInput.value = `Daily Fortune GM test ${date.toLocaleString()}`
  resetProgressForm()
  void hydrateClientIp()
}

function resetProgressForm() {
  progressCurrentDayInput.value = '20'
  progressLoginDaysInput.value = '15'
  progressClaimedBasicDayInput.value = '14'
  progressClaimedPremiumDayInput.value = '14'
  progressClaimedUltimateDayInput.value = '14'
  progressPremiumOpened.value = true
  progressUltimateOpened.value = true
  progressClearEndAtOverride.value = true
  progressRemarkInput.value = 'test final claim on day 20'
}

function ensureSelectedActivityId() {
  const options = normalizedActivityOptions.value
  const propActivityId = Math.trunc(Number(props.activityId))
  const currentActivityId = Math.trunc(Number(activityIdInput.value))
  const propOption = options.find(option => option.id === propActivityId)
  const currentOption = options.find(option => option.id === currentActivityId)

  if (!currentOption) {
    activityIdInput.value = propOption
      ? String(propOption.id)
      : options[0] ? String(options[0].id) : ''
  }

  const currentProgressActivityId = Math.trunc(Number(progressActivityIdInput.value))
  if (!options.some(option => option.id === currentProgressActivityId)) {
    progressActivityIdInput.value = propOption
      ? String(propOption.id)
      : options[0] ? String(options[0].id) : ''
  }
}

function setActiveTool(tool: ToolView) {
  if (pending.value || activeTool.value === tool) return
  activeTool.value = tool
  errorMessage.value = ''
  latestResult.value = null
  nextTick(() => {
    if (modalBodyRef.value) modalBodyRef.value.scrollTop = 0
  })
}

function setProgressScenario(mode: 'all' | 'basic') {
  resetProgressForm()
  if (mode === 'basic') {
    progressClaimedPremiumDayInput.value = '0'
    progressClaimedUltimateDayInput.value = '0'
    progressPremiumOpened.value = false
    progressUltimateOpened.value = false
    progressRemarkInput.value = 'test basic final claim'
  }
}

function getIntegerInput(value: string) {
  const normalized = Number(value)
  return Number.isInteger(normalized) ? normalized : Number.NaN
}

function getSubmitAt() {
  const unixSeconds = Number(unixInput.value)
  if (Number.isFinite(unixSeconds) && unixSeconds > 0) return Math.trunc(unixSeconds)

  const date = new Date(atInput.value)
  const seconds = Math.floor(date.getTime() / 1000)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0
}

function getSubmitPeriodAt(mode: PeriodMode) {
  const unixSeconds = Number(mode === 'startedAt' ? startedAtUnixInput.value : endAtUnixInput.value)
  if (Number.isFinite(unixSeconds) && unixSeconds > 0) return Math.trunc(unixSeconds)

  const date = new Date(mode === 'startedAt' ? startedAtInput.value : endAtInput.value)
  const seconds = Math.floor(date.getTime() / 1000)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0
}

function getSelectedActivityId() {
  const activityId = Math.trunc(Number(activityIdInput.value))
  return Number.isFinite(activityId) && activityId > 0 ? activityId : 0
}

function close() {
  if (pending.value) return
  emit('close')
}

async function submitSimulateLogin() {
  if (pending.value) return

  const playerId = playerIdInput.value.trim()
  const at = getSubmitAt()
  const remark = remarkInput.value.trim()

  if (!playerId) {
    errorMessage.value = 'Please enter player ID.'
    return
  }
  if (!at) {
    errorMessage.value = 'Please enter a valid simulate time.'
    return
  }
  if (!remark) {
    errorMessage.value = 'Remark is required by admin API.'
    return
  }

  pendingAction.value = 'simulate'
  errorMessage.value = ''

  try {
    const result = await simulateDailyFortuneLogin(playerId, {
      at,
      clientIp: clientIpInput.value,
      remark,
    }, {
      authorization: adminAuthInput.value,
    })
    latestResult.value = result
    toast('Daily Fortune simulated. Activity info refreshed.', 'success')
    emit('success', result)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Unable to simulate Daily Fortune login.'
  } finally {
    pendingAction.value = null
  }
}

async function submitPeriod() {
  if (pending.value) return

  const playerId = playerIdInput.value.trim()
  const activityId = getSelectedActivityId()
  const startedAt = includeStartedAt.value ? getSubmitPeriodAt('startedAt') : undefined
  const endAt = includeEndAt.value ? getSubmitPeriodAt('endAt') : undefined
  const remark = remarkInput.value.trim()

  if (!playerId) {
    errorMessage.value = 'Please enter player ID.'
    return
  }
  if (!activityId) {
    errorMessage.value = 'Please select activity ID.'
    return
  }
  if (!includeStartedAt.value && !includeEndAt.value) {
    errorMessage.value = 'Please enable Started At or End At.'
    return
  }
  if (includeStartedAt.value && !startedAt) {
    errorMessage.value = 'Please enter a valid start time.'
    return
  }
  if (includeEndAt.value && !endAt) {
    errorMessage.value = 'Please enter a valid end time.'
    return
  }
  if (startedAt && endAt && endAt <= startedAt) {
    errorMessage.value = 'End At must be later than Started At.'
    return
  }
  if (!remark) {
    errorMessage.value = 'Remark is required by admin API.'
    return
  }

  pendingAction.value = 'period'
  errorMessage.value = ''

  try {
    const result = await setDailyFortunePeriod(playerId, {
      activityId,
      ...(startedAt !== undefined ? { startedAt } : {}),
      ...(endAt !== undefined ? { endAt } : {}),
      remark,
    }, {
      authorization: adminAuthInput.value,
    })
    latestResult.value = result
    toast('Daily Fortune period updated. Activity info refreshed.', 'success')
    emit('success', result)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Unable to set Daily Fortune period.'
  } finally {
    pendingAction.value = null
  }
}

async function submitProgress() {
  if (pending.value) return

  const playerId = progressPlayerIdInput.value.trim()
  const activityId = Math.trunc(Number(progressActivityIdInput.value))
  const currentDay = getIntegerInput(progressCurrentDayInput.value)
  const loginDays = getIntegerInput(progressLoginDaysInput.value)
  const claimedBasicDay = getIntegerInput(progressClaimedBasicDayInput.value)
  const claimedPremiumDay = getIntegerInput(progressClaimedPremiumDayInput.value)
  const claimedUltimateDay = getIntegerInput(progressClaimedUltimateDayInput.value)
  const claimedDays = [claimedBasicDay, claimedPremiumDay, claimedUltimateDay]
  const remark = progressRemarkInput.value.trim()

  if (!playerId) {
    errorMessage.value = 'Please enter player ID.'
    return
  }
  if (!Number.isFinite(activityId) || activityId <= 0) {
    errorMessage.value = 'Please select activity ID.'
    return
  }
  if (!Number.isFinite(currentDay) || currentDay < 1) {
    errorMessage.value = 'Current Day must be an integer greater than or equal to 1.'
    return
  }
  if (!Number.isFinite(loginDays) || loginDays < 0 || loginDays > currentDay) {
    errorMessage.value = 'Login Days must be between 0 and Current Day.'
    return
  }
  if (claimedDays.some(day => !Number.isFinite(day) || day < 0 || day > loginDays)) {
    errorMessage.value = 'Claimed reward days must be between 0 and Login Days.'
    return
  }
  if (!remark) {
    errorMessage.value = 'Remark is required by admin API.'
    return
  }

  pendingAction.value = 'progress'
  errorMessage.value = ''

  try {
    const result = await setDailyFortuneProgress(playerId, {
      activityId,
      currentDay,
      loginDays,
      claimedBasicDay,
      claimedPremiumDay,
      claimedUltimateDay,
      premiumOpened: progressPremiumOpened.value,
      ultimateOpened: progressUltimateOpened.value,
      clearEndAtOverride: progressClearEndAtOverride.value,
      remark,
    }, {
      authorization: progressAdminAuthInput.value,
    })
    latestResult.value = result
    toast('Daily Fortune progress updated. Activity info refreshed.', 'success')
    emit('success', result)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Unable to set Daily Fortune progress.'
  } finally {
    pendingAction.value = null
  }
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fortune-test-modal">
      <div v-if="open" class="fortune-test-backdrop" @click.self="close">
        <section class="fortune-test-modal" role="dialog" aria-modal="true" aria-label="Daily Fortune test tools">
          <header class="fortune-test-modal__header">
            <button type="button" class="fortune-test-modal__close" :disabled="pending" aria-label="Close" @click="close">
              ×
            </button>

            <p class="fortune-test-modal__eyebrow">GM Test Tool</p>
            <h2>{{ activeTool === 'time' ? 'Daily Fortune Time' : 'Daily Fortune Progress' }}</h2>
            <p class="fortune-test-modal__desc">
              {{ activeTool === 'time'
                ? 'Update the activity period or simulate a player entering the hall at a specific timestamp.'
                : 'Set a player activity day, unlocked logins, claimed rewards, and tier access.'
              }}
            </p>

            <div class="fortune-test-modal__tabs" role="tablist" aria-label="Daily Fortune GM tools">
              <button
                type="button"
                role="tab"
                :aria-selected="activeTool === 'time'"
                :class="{ 'fortune-test-modal__tab--active': activeTool === 'time' }"
                :disabled="pending"
                @click="setActiveTool('time')"
              >
                Time &amp; Simulation
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeTool === 'progress'"
                :class="{ 'fortune-test-modal__tab--active': activeTool === 'progress' }"
                :disabled="pending"
                @click="setActiveTool('progress')"
              >
                Set Progress
              </button>
            </div>
          </header>

          <div ref="modalBodyRef" class="fortune-test-modal__body">
            <template v-if="activeTool === 'time'">
              <div class="fortune-test-modal__grid">
              <label>
                <span>Player ID</span>
                <input v-model="playerIdInput" :disabled="pending" inputmode="numeric" placeholder="10001" />
              </label>
              <label>
                <span>Activity ID</span>
                <select v-model="activityIdInput" :disabled="pending">
                  <option v-for="option in normalizedActivityOptions" :key="option.id" :value="String(option.id)">
                    {{ option.label }}
                  </option>
                </select>
              </label>
            </div>

            <section class="fortune-test-modal__section">
              <div class="fortune-test-modal__section-head">
                <strong>Set Period</strong>
                <span>Enable either boundary or send both</span>
              </div>

              <div class="fortune-test-modal__periods">
                <div class="fortune-test-modal__period" :class="{ 'fortune-test-modal__period--disabled': !includeStartedAt }">
                  <label class="fortune-test-modal__period-toggle">
                    <input v-model="includeStartedAt" type="checkbox" :disabled="pending" />
                    <span>Started At</span>
                  </label>

                  <div class="fortune-test-modal__presets">
                    <button type="button" :disabled="pending || !includeStartedAt" @click="setPeriodOffsetDay('startedAt', 0)">Today</button>
                    <button type="button" :disabled="pending || !includeStartedAt" @click="setPeriodOffsetDay('startedAt', 1)">+1D</button>
                    <button type="button" :disabled="pending || !includeStartedAt" @click="setPeriodOffsetDay('startedAt', 7)">+7D</button>
                    <button type="button" :disabled="pending || !includeStartedAt" @click="setPeriodOffsetDay('startedAt', 15)">+15D</button>
                    <button type="button" :disabled="pending || !includeStartedAt" @click="setPeriodOffsetDay('startedAt', 20)">+20D</button>
                  </div>

                  <label>
                    <span>Date &amp; Time</span>
                    <input v-model="startedAtInput" :disabled="pending || !includeStartedAt" type="datetime-local" @change="syncPeriodUnixFromDateInput('startedAt')" />
                  </label>
                  <label>
                    <span>Unix Seconds</span>
                    <input v-model="startedAtUnixInput" :disabled="pending || !includeStartedAt" inputmode="numeric" placeholder="1783500000" @change="syncPeriodDateInputFromUnix('startedAt')" />
                  </label>
                </div>

                <div class="fortune-test-modal__period" :class="{ 'fortune-test-modal__period--disabled': !includeEndAt }">
                  <label class="fortune-test-modal__period-toggle">
                    <input v-model="includeEndAt" type="checkbox" :disabled="pending" />
                    <span>End At</span>
                  </label>

                  <div class="fortune-test-modal__presets">
                    <button type="button" :disabled="pending || !includeEndAt" @click="setPeriodOffsetDay('endAt', 0)">Today</button>
                    <button type="button" :disabled="pending || !includeEndAt" @click="setPeriodOffsetDay('endAt', 1)">+1D</button>
                    <button type="button" :disabled="pending || !includeEndAt" @click="setPeriodOffsetDay('endAt', 7)">+7D</button>
                    <button type="button" :disabled="pending || !includeEndAt" @click="setPeriodOffsetDay('endAt', 15)">+15D</button>
                    <button type="button" :disabled="pending || !includeEndAt" @click="setPeriodOffsetDay('endAt', 20)">+20D</button>
                  </div>

                  <label>
                    <span>Date &amp; Time</span>
                    <input v-model="endAtInput" :disabled="pending || !includeEndAt" type="datetime-local" @change="syncPeriodUnixFromDateInput('endAt')" />
                  </label>
                  <label>
                    <span>Unix Seconds</span>
                    <input v-model="endAtUnixInput" :disabled="pending || !includeEndAt" inputmode="numeric" placeholder="1784865600" @change="syncPeriodDateInputFromUnix('endAt')" />
                  </label>
                </div>
              </div>
            </section>

            <section class="fortune-test-modal__section">
              <div class="fortune-test-modal__section-head">
                <strong>Simulate Login</strong>
                <span>Trigger PlayerEnteredHall for the selected player</span>
              </div>

              <div class="fortune-test-modal__presets">
                <button type="button" :disabled="pending" @click="setOffsetDay(0)">Today</button>
                <button type="button" :disabled="pending" @click="setOffsetDay(1)">+1D</button>
                <button type="button" :disabled="pending" @click="setOffsetDay(2)">+2D</button>
                <button type="button" :disabled="pending" @click="setOffsetDay(7)">+7D</button>
                <button type="button" :disabled="pending" @click="setOffsetDay(15)">+15D</button>
              </div>

              <div class="fortune-test-modal__grid">
                <label>
                  <span>Login Time</span>
                  <input v-model="atInput" :disabled="pending" type="datetime-local" @change="syncUnixFromDateInput" />
                </label>
                <label>
                  <span>Unix Seconds</span>
                  <input v-model="unixInput" :disabled="pending" inputmode="numeric" placeholder="1783500000" @change="syncDateInputFromUnix" />
                </label>
              </div>

              <label>
                <span>Client IP</span>
                <input v-model="clientIpInput" :disabled="pending" placeholder="127.0.0.1" />
              </label>
            </section>

            <label>
              <span>Remark</span>
              <textarea v-model="remarkInput" :disabled="pending" rows="3" placeholder="Daily Fortune day 2 test"></textarea>
            </label>

            <details class="fortune-test-modal__admin-auth">
              <summary>Admin authorization override</summary>
              <label>
                <span>Authorization</span>
                <textarea
                  v-model="adminAuthInput"
                  :disabled="pending"
                  rows="2"
                  placeholder="Optional: Bearer admin_access_token"
                ></textarea>
              </label>
              </details>
            </template>

            <template v-else>
              <div class="fortune-test-modal__grid">
                <label>
                  <span>Player ID</span>
                  <input v-model="progressPlayerIdInput" :disabled="pending" inputmode="numeric" placeholder="10001" />
                </label>
                <label>
                  <span>Activity ID</span>
                  <select v-model="progressActivityIdInput" :disabled="pending">
                    <option v-for="option in normalizedActivityOptions" :key="option.id" :value="String(option.id)">
                      {{ option.label }}
                    </option>
                  </select>
                </label>
              </div>

              <section class="fortune-test-modal__section">
                <div class="fortune-test-modal__section-head">
                  <strong>Progress State</strong>
                  <span>Claimed days cannot exceed unlocked login days</span>
                </div>

                <div class="fortune-test-modal__scenarios" aria-label="Progress scenarios">
                  <button type="button" :disabled="pending" @click="setProgressScenario('all')">
                    Day 20 · All Tiers
                  </button>
                  <button type="button" :disabled="pending" @click="setProgressScenario('basic')">
                    Day 20 · Basic Only
                  </button>
                </div>

                <div class="fortune-test-modal__grid">
                  <label>
                    <span>Current Day</span>
                    <input v-model="progressCurrentDayInput" :disabled="pending" type="number" min="1" step="1" />
                  </label>
                  <label>
                    <span>Login Days</span>
                    <input v-model="progressLoginDaysInput" :disabled="pending" type="number" min="0" :max="progressCurrentDayInput" step="1" />
                  </label>
                </div>

                <div class="fortune-test-modal__claims-grid">
                  <label>
                    <span>Claimed Basic Day</span>
                    <input v-model="progressClaimedBasicDayInput" :disabled="pending" type="number" min="0" :max="progressLoginDaysInput" step="1" />
                  </label>
                  <label>
                    <span>Claimed Premium Day</span>
                    <input v-model="progressClaimedPremiumDayInput" :disabled="pending" type="number" min="0" :max="progressLoginDaysInput" step="1" />
                  </label>
                  <label>
                    <span>Claimed Ultimate Day</span>
                    <input v-model="progressClaimedUltimateDayInput" :disabled="pending" type="number" min="0" :max="progressLoginDaysInput" step="1" />
                  </label>
                </div>

                <div class="fortune-test-modal__progress-options">
                  <label class="fortune-test-modal__check-option">
                    <input v-model="progressPremiumOpened" type="checkbox" :disabled="pending" />
                    <span>Premium Opened</span>
                  </label>
                  <label class="fortune-test-modal__check-option">
                    <input v-model="progressUltimateOpened" type="checkbox" :disabled="pending" />
                    <span>Ultimate Opened</span>
                  </label>
                  <label class="fortune-test-modal__check-option">
                    <input v-model="progressClearEndAtOverride" type="checkbox" :disabled="pending" />
                    <span>Clear End At Override</span>
                  </label>
                </div>
              </section>

              <label>
                <span>Remark</span>
                <textarea v-model="progressRemarkInput" :disabled="pending" rows="3" placeholder="test final claim on day 20"></textarea>
              </label>

              <details class="fortune-test-modal__admin-auth">
                <summary>Admin authorization override</summary>
                <label>
                  <span>Authorization</span>
                  <textarea
                    v-model="progressAdminAuthInput"
                    :disabled="pending"
                    rows="2"
                    placeholder="Optional: Bearer admin_access_token"
                  ></textarea>
                </label>
              </details>
            </template>

            <p v-if="errorMessage" class="fortune-test-modal__error">{{ errorMessage }}</p>

            <div v-if="latestResult" class="fortune-test-modal__result">
              <div class="fortune-test-modal__result-head">
                <strong>Result</strong>
                <span>{{ resultDisplayTime }}</span>
              </div>
              <dl v-if="resultSummary.length">
                <template v-for="[label, value] in resultSummary" :key="label">
                  <dt>{{ label }}</dt>
                  <dd>{{ value }}</dd>
                </template>
              </dl>
              <details>
                <summary>Raw response</summary>
                <pre>{{ resultJson }}</pre>
              </details>
            </div>
          </div>

          <footer class="fortune-test-modal__actions" :class="{ 'fortune-test-modal__actions--single': activeTool === 'progress' }">
            <template v-if="activeTool === 'time'">
              <button type="button" class="fortune-test-modal__submit" :disabled="pending" @click="submitPeriod">
                {{ pendingAction === 'period' ? 'Setting...' : 'Set Period' }}
              </button>
              <button type="button" class="fortune-test-modal__submit fortune-test-modal__submit--secondary" :disabled="pending" @click="submitSimulateLogin">
                {{ pendingAction === 'simulate' ? 'Simulating...' : 'Simulate Login' }}
              </button>
            </template>
            <button v-else type="button" class="fortune-test-modal__submit" :disabled="pending" @click="submitProgress">
              {{ pendingAction === 'progress' ? 'Setting...' : 'Set Progress' }}
            </button>
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.fortune-test-backdrop {
  position: fixed;
  inset: 0;
  z-index: 220;
  display: grid;
  place-items: center;
  overflow: hidden;
  background: rgba(0, 0, 0, 0.64);
  padding: 18px;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.fortune-test-modal {
  position: relative;
  display: flex;
  width: min(760px, 100%);
  max-height: min(88vh, 840px);
  max-height: min(88dvh, 840px);
  flex-direction: column;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 26px;
  background:
    radial-gradient(circle at 18% 0%, rgba(133, 92, 241, 0.34), transparent 38%),
    radial-gradient(circle at 88% 12%, rgba(160, 250, 66, 0.12), transparent 34%),
    linear-gradient(180deg, #242834 0%, #151922 100%);
  color: #fff;
  box-shadow: 0 28px 88px rgba(0, 0, 0, 0.52);
}

.fortune-test-modal__header {
  position: relative;
  flex: 0 0 auto;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  padding: 24px 64px 20px 26px;
}

.fortune-test-modal__body {
  min-height: 0;
  flex: 1 1 auto;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 5px 26px 22px;
  -webkit-overflow-scrolling: touch;
}

.fortune-test-modal__close {
  position: absolute;
  top: 12px;
  right: 12px;
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.76);
  font-size: 24px;
  line-height: 1;
}

.fortune-test-modal__eyebrow {
  color: #a0fa42;
  font-size: 12px;
  font-weight: 950;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.fortune-test-modal h2 {
  margin-top: 6px;
  font-family: var(--font-heading);
  font-size: 34px;
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: 0;
  overflow-wrap: anywhere;
  text-wrap: balance;
}

.fortune-test-modal__desc {
  margin-top: 10px;
  color: rgba(255, 255, 255, 0.55);
  font-size: 13px;
  font-weight: 700;
  line-height: 1.45;
}

.fortune-test-modal__tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-top: 14px;
  border-radius: 15px;
  background: rgba(0, 0, 0, 0.2);
  padding: 5px;
}

.fortune-test-modal__tabs button {
  min-height: 36px;
  border-radius: 11px;
  color: rgba(255, 255, 255, 0.62);
  font-size: 12px;
  font-weight: 950;
}

.fortune-test-modal__tabs .fortune-test-modal__tab--active {
  background: #602ee3;
  color: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
}

.fortune-test-modal__presets {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.fortune-test-modal__presets button {
  min-height: 34px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.82);
  font-size: 12px;
  font-weight: 900;
}

.fortune-test-modal__periods {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin-top: 12px;
}

.fortune-test-modal__period {
  min-width: 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  background: rgba(0, 0, 0, 0.16);
  padding: 12px;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.fortune-test-modal__period--disabled {
  border-color: rgba(255, 255, 255, 0.05);
  background: rgba(0, 0, 0, 0.08);
}

.fortune-test-modal label.fortune-test-modal__period-toggle {
  display: flex;
  min-height: 24px;
  align-items: center;
  gap: 9px;
  margin-top: 0;
  cursor: pointer;
}

.fortune-test-modal__period-toggle input[type='checkbox'] {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  margin: 0;
  border: 0;
  border-radius: 5px;
  padding: 0;
  accent-color: #7b46f1;
}

.fortune-test-modal label.fortune-test-modal__period-toggle span {
  color: #fff;
  font-size: 12px;
}

.fortune-test-modal__scenarios {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.fortune-test-modal__scenarios button {
  min-height: 38px;
  border-radius: 12px;
  background: rgba(123, 70, 241, 0.18);
  color: rgba(255, 255, 255, 0.88);
  font-size: 12px;
  font-weight: 900;
}

.fortune-test-modal__claims-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.fortune-test-modal__progress-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 14px;
}

.fortune-test-modal label.fortune-test-modal__check-option {
  display: flex;
  min-height: 46px;
  align-items: center;
  gap: 9px;
  margin-top: 0;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 13px;
  background: rgba(0, 0, 0, 0.14);
  padding: 10px;
  cursor: pointer;
}

.fortune-test-modal__check-option input[type='checkbox'] {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  margin: 0;
  border: 0;
  padding: 0;
  accent-color: #7b46f1;
}

.fortune-test-modal label.fortune-test-modal__check-option span {
  color: rgba(255, 255, 255, 0.82);
  font-size: 10px;
  line-height: 1.3;
}

.fortune-test-modal label {
  display: grid;
  gap: 7px;
  margin-top: 13px;
}

.fortune-test-modal label span {
  color: rgba(255, 255, 255, 0.52);
  font-size: 11px;
  font-weight: 950;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.fortune-test-modal input,
.fortune-test-modal select,
.fortune-test-modal textarea {
  width: 100%;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 15px;
  background: rgba(0, 0, 0, 0.24);
  padding: 12px 13px;
  color: #fff;
  font-size: 14px;
  font-weight: 800;
  outline: none;
}

.fortune-test-modal select {
  appearance: none;
  background:
    linear-gradient(45deg, transparent 50%, rgba(255, 255, 255, 0.72) 50%) right 18px center / 7px 7px no-repeat,
    linear-gradient(135deg, rgba(255, 255, 255, 0.72) 50%, transparent 50%) right 13px center / 7px 7px no-repeat,
    rgba(0, 0, 0, 0.24);
  padding-right: 34px;
}

.fortune-test-modal textarea {
  resize: vertical;
}

.fortune-test-modal__section {
  margin-top: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 20px;
  background: rgba(255, 255, 255, 0.04);
  padding: 14px;
}

.fortune-test-modal__section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.fortune-test-modal__section-head strong {
  color: #fff;
  font-size: 14px;
  font-weight: 950;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.fortune-test-modal__section-head span {
  color: rgba(255, 255, 255, 0.46);
  font-size: 12px;
  font-weight: 750;
  text-align: right;
}

.fortune-test-modal__admin-auth {
  margin-top: 13px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.04);
  padding: 11px 12px 12px;
}

.fortune-test-modal__admin-auth summary {
  cursor: pointer;
  color: rgba(255, 255, 255, 0.58);
  font-size: 12px;
  font-weight: 850;
}

.fortune-test-modal__admin-auth label {
  margin-top: 10px;
}

.fortune-test-modal input:focus,
.fortune-test-modal select:focus,
.fortune-test-modal textarea:focus {
  border-color: rgba(180, 148, 254, 0.78);
}

.fortune-test-modal__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.fortune-test-modal__error {
  margin-top: 12px;
  border-radius: 14px;
  background: rgba(255, 92, 103, 0.14);
  padding: 10px 12px;
  color: #ff9fac;
  font-size: 12px;
  font-weight: 850;
}

.fortune-test-modal__result {
  margin-top: 14px;
  overflow: hidden;
  border: 1px solid rgba(160, 250, 66, 0.16);
  border-radius: 18px;
  background: rgba(160, 250, 66, 0.07);
}

.fortune-test-modal__result-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 13px;
  color: rgba(255, 255, 255, 0.86);
  font-size: 12px;
}

.fortune-test-modal__result dl {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 8px 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  padding: 12px 13px;
}

.fortune-test-modal__result dt {
  color: rgba(255, 255, 255, 0.52);
  font-size: 12px;
  font-weight: 800;
}

.fortune-test-modal__result dd {
  color: #fff;
  font-size: 12px;
  font-weight: 950;
}

.fortune-test-modal__result details {
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  padding: 10px 13px 13px;
}

.fortune-test-modal__result summary {
  cursor: pointer;
  color: rgba(255, 255, 255, 0.62);
  font-size: 12px;
  font-weight: 850;
}

.fortune-test-modal__result pre {
  max-height: 160px;
  overflow: auto;
  margin-top: 10px;
  border-radius: 12px;
  background: rgba(0, 0, 0, 0.26);
  padding: 10px;
  color: rgba(255, 255, 255, 0.78);
  font-size: 11px;
  line-height: 1.45;
}

.fortune-test-modal__submit {
  width: 100%;
  min-height: 48px;
  border-radius: 16px;
  background: #602ee3;
  color: #fff;
  font-size: 14px;
  font-weight: 950;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 14px 26px rgba(96, 46, 227, 0.26);
}

.fortune-test-modal__submit--secondary {
  background: rgba(255, 255, 255, 0.1);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
}

.fortune-test-modal__actions {
  display: grid;
  flex: 0 0 auto;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(18, 21, 29, 0.96);
  padding: 16px 26px 20px;
  box-shadow: 0 -12px 28px rgba(0, 0, 0, 0.18);
}

.fortune-test-modal__actions--single {
  grid-template-columns: 1fr;
}

.fortune-test-modal button:disabled,
.fortune-test-modal input:disabled,
.fortune-test-modal select:disabled,
.fortune-test-modal textarea:disabled {
  cursor: not-allowed;
  opacity: 0.56;
}

.fortune-test-modal-enter-active,
.fortune-test-modal-leave-active {
  transition: opacity 0.18s ease;
}

.fortune-test-modal-enter-active .fortune-test-modal,
.fortune-test-modal-leave-active .fortune-test-modal {
  transition: transform 0.22s cubic-bezier(0.18, 0.9, 0.24, 1), opacity 0.18s ease;
}

.fortune-test-modal-enter-from,
.fortune-test-modal-leave-to {
  opacity: 0;
}

.fortune-test-modal-enter-from .fortune-test-modal,
.fortune-test-modal-leave-to .fortune-test-modal {
  opacity: 0;
  transform: translateY(12px) scale(0.98);
}

@media (max-width: 560px) {
  .fortune-test-modal {
    max-height: min(86vh, 720px);
    max-height: min(86dvh, 720px);
    border-radius: 20px;
  }

  .fortune-test-modal__header {
    padding: 20px 54px 16px 18px;
  }

  .fortune-test-modal__body {
    padding: 3px 18px 18px;
  }

  .fortune-test-modal__actions {
    padding: 12px 18px max(14px, env(safe-area-inset-bottom));
  }

  .fortune-test-modal h2 {
    font-size: 29px;
  }

  .fortune-test-modal__grid,
  .fortune-test-modal__claims-grid,
  .fortune-test-modal__periods,
  .fortune-test-modal__progress-options,
  .fortune-test-modal__section-head {
    grid-template-columns: 1fr;
  }

  .fortune-test-modal__section-head {
    display: grid;
  }

  .fortune-test-modal__section-head span {
    text-align: left;
  }
}
</style>
