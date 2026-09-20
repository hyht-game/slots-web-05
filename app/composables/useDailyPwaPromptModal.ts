export function useDailyPwaPromptModal() {
  const isOpen = useState<boolean>('daily-pwa-prompt-open', () => false)
  const isLeaving = useState<boolean>('daily-pwa-prompt-leaving', () => false)
  const isFallbackGuidePending = useState<boolean>('daily-pwa-fallback-guide-pending', () => false)
  const isGatePending = useState<boolean>('daily-pwa-prompt-gate-pending', () => true)

  function beginPromptGate() {
    isGatePending.value = true
  }

  function releasePromptGate() {
    isGatePending.value = false
  }

  function openDailyPwaPrompt() {
    isFallbackGuidePending.value = false
    isLeaving.value = false
    isGatePending.value = true
    isOpen.value = true
  }

  function closeDailyPwaPrompt() {
    if (!isOpen.value) return
    isLeaving.value = true
    isOpen.value = false
  }

  function handoffToInstallGuide() {
    isFallbackGuidePending.value = true
    isLeaving.value = true
    isOpen.value = false
  }

  function finishDailyPwaPromptLeave() {
    isLeaving.value = false
    if (!isFallbackGuidePending.value) releasePromptGate()
  }

  function finishInstallGuideHandoff() {
    isFallbackGuidePending.value = false
  }

  return {
    beginPromptGate,
    closeDailyPwaPrompt,
    finishDailyPwaPromptLeave,
    finishInstallGuideHandoff,
    handoffToInstallGuide,
    isFallbackGuidePending,
    isGatePending,
    isLeaving,
    isOpen,
    openDailyPwaPrompt,
    releasePromptGate,
  }
}
