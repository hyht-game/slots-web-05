const PWA_PROMPT_STATE_STORAGE_KEY = 'spinbison:pwa-prompt-state'

interface DailyPwaPromptRecord {
  acknowledgedDate?: string
}

type DailyPwaPromptRecords = Record<string, DailyPwaPromptRecord>

let fallbackRecords: DailyPwaPromptRecords = {}

function getLocalDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function normalizeRecords(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}

  return Object.entries(value).reduce<DailyPwaPromptRecords>((records, [userKey, rawRecord]) => {
    if (!userKey || !rawRecord || typeof rawRecord !== 'object' || Array.isArray(rawRecord)) return records
    const acknowledgedDate = (rawRecord as Partial<DailyPwaPromptRecord>).acknowledgedDate
    records[userKey] = typeof acknowledgedDate === 'string' && acknowledgedDate
      ? { acknowledgedDate }
      : {}
    return records
  }, {})
}

function readRecords() {
  if (!import.meta.client) return fallbackRecords

  try {
    const rawValue = window.localStorage.getItem(PWA_PROMPT_STATE_STORAGE_KEY)
    if (rawValue) fallbackRecords = normalizeRecords(JSON.parse(rawValue))
  }
  catch {
    // Keep the active session working when browser storage is unavailable.
  }

  return fallbackRecords
}

function writeRecords(records: DailyPwaPromptRecords) {
  fallbackRecords = records
  if (!import.meta.client) return

  try {
    window.localStorage.setItem(PWA_PROMPT_STATE_STORAGE_KEY, JSON.stringify(records))
  }
  catch {
    // The in-memory record still enforces once per day for this page session.
  }
}

export function shouldShowDailyPwaPrompt(userKey: string) {
  const normalizedUserKey = userKey.trim()
  if (!normalizedUserKey) return false
  return readRecords()[normalizedUserKey]?.acknowledgedDate !== getLocalDateKey()
}

export function acknowledgeDailyPwaPrompt(userKey: string) {
  const normalizedUserKey = userKey.trim()
  if (!normalizedUserKey) return

  const records = readRecords()
  writeRecords({
    ...records,
    [normalizedUserKey]: {
      acknowledgedDate: getLocalDateKey(),
    },
  })
}
