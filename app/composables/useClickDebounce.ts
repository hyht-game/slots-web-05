const DEFAULT_CLICK_DEBOUNCE_MS = 800

export function useClickDebounce(defaultDelayMs = DEFAULT_CLICK_DEBOUNCE_MS) {
  const blockedUntil = new Map<string, number>()

  function runDebounced(key: string, action: () => void, delayMs = defaultDelayMs) {
    const now = Date.now()
    if ((blockedUntil.get(key) ?? 0) > now) return false

    blockedUntil.set(key, now + delayMs)
    action()
    return true
  }

  return { runDebounced }
}
