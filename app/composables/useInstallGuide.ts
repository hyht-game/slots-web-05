export type InstallGuideMode = 'default' | 'external-browser-default' | 'ios-chrome' | 'ios-safari' | 'mac-firefox'

export function useInstallGuide() {
  const isOpen = useState<boolean>('pwa-install-guide-open', () => false)
  const isLeaving = useState<boolean>('pwa-install-guide-leaving', () => false)
  const mode = useState<InstallGuideMode>('pwa-install-guide-mode', () => 'default')

  function openInstallGuide(nextMode: InstallGuideMode = 'default') {
    mode.value = nextMode
    isLeaving.value = false
    isOpen.value = true
  }

  function closeInstallGuide() {
    if (!isOpen.value) return
    isLeaving.value = true
    isOpen.value = false
  }

  function finishInstallGuideLeave() {
    isLeaving.value = false
  }

  return {
    finishInstallGuideLeave,
    isLeaving,
    isOpen,
    mode,
    openInstallGuide,
    closeInstallGuide,
  }
}
