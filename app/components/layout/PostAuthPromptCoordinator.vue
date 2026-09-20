<script setup lang="ts">
import { shouldShowDailyPwaPrompt } from '~/utils/postRegistrationPwaPrompt'

const route = useRoute()
const { authIsNewAccount, authReady, authUserKey } = useAuth()
const { enterHall, enterHallSyncedUserKey, hasClaimedInstallReward } = usePlayerHall()
const { isAuthModalOpen } = useAuthModal()
const { isLeaving: isInstallGuideLeaving, isOpen: isInstallGuideOpen } = useInstallGuide()
const {
  beginPromptGate,
  finishInstallGuideHandoff,
  isFallbackGuidePending,
  isGatePending,
  isLeaving: isDailyPwaPromptLeaving,
  isOpen: isDailyPwaPromptOpen,
  openDailyPwaPrompt,
  releasePromptGate,
} = useDailyPwaPromptModal()
const { isInAppBrowser } = useExternalBrowser()
const { isInstalled: isPwaInstalled, refreshInstalledState } = usePwaInstall()
const {
  consumeInstallPromptReady,
  isInstallPromptReady,
  isOnboardingActive,
} = useNewUserReward()
const isDevBuild = import.meta.dev
const isChecking = ref(false)
const isNotificationPermissionOpen = useState('notification-permission-modal-open', () => false)
const promptDebugStage = ref('idle')
let hallSyncPromise: Promise<unknown> | null = null
let promptCheckTimer: number | null = null
const installPromptGameVisitUserKey = useState<string>('new-user-install-prompt-game-visit-user-key', () => '')
const showInstallRewardBadge = computed(() => !isPwaInstalled.value && !hasClaimedInstallReward.value)
const isNewUserSession = computed(() => authIsNewAccount.value === true)

function setPromptDebugStage(stage: string) {
  if (isDevBuild) promptDebugStage.value = stage
}

function isStandalonePwaLaunch() {
  if (!import.meta.client) return false
  return window.matchMedia('(display-mode: standalone)').matches
    || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
}

function releaseGate() {
  if (isGatePending.value) releasePromptGate()
}

function completeInstallPromptStep(userKey: string) {
  consumeInstallPromptReady(userKey)
  if (installPromptGameVisitUserKey.value === userKey) installPromptGameVisitUserKey.value = ''
  releaseGate()
}

function keepGatePending() {
  if (!isGatePending.value) beginPromptGate()
}

function deferInstallPromptUntilGameReturn(userKey: string) {
  const path = String(route.path)
  if (path.startsWith('/play/')) {
    installPromptGameVisitUserKey.value = userKey
    setPromptDebugStage('suspended-game')
    return true
  }
  if (path === '/' && installPromptGameVisitUserKey.value === userKey) return false
  setPromptDebugStage(path === '/' ? 'waiting-game-return' : 'waiting-home')
  return true
}

async function checkDailyPwaInstallPrompt() {
  if (isNotificationPermissionOpen.value) return
  if (!import.meta.client || isChecking.value || document.hidden) return
  if (isDailyPwaPromptOpen.value || isDailyPwaPromptLeaving.value || isFallbackGuidePending.value) return
  if (route.path.startsWith('/play/')) {
    const userKey = authUserKey.value
    if (userKey && isInstallPromptReady.value) installPromptGameVisitUserKey.value = userKey
    setPromptDebugStage('suspended-game')
    return
  }

  isChecking.value = true
  setPromptDebugStage('checking')
  try {
    if (!authReady.value) {
      setPromptDebugStage('waiting-auth')
      keepGatePending()
      return
    }

    const userKey = authUserKey.value
    if (!userKey) {
      setPromptDebugStage('guest')
      releaseGate()
      return
    }

    if (!isNewUserSession.value) {
      setPromptDebugStage('not-new-user')
      releaseGate()
      return
    }

    if (!isInstallPromptReady.value) {
      setPromptDebugStage(isOnboardingActive.value ? 'waiting-onboarding' : 'onboarding-complete')
      if (isOnboardingActive.value) keepGatePending()
      else releaseGate()
      return
    }

    keepGatePending()

    if (deferInstallPromptUntilGameReturn(userKey)) return

    if (enterHallSyncedUserKey.value !== userKey) {
      setPromptDebugStage('waiting-enter-hall')
      syncHallIfNeeded(userKey)
      return
    }

    if (isAuthModalOpen.value || isInstallGuideOpen.value || isInstallGuideLeaving.value || isOnboardingActive.value) {
      setPromptDebugStage('waiting-existing-modal')
      return
    }

    if (isInAppBrowser() || isStandalonePwaLaunch()) {
      setPromptDebugStage(isStandalonePwaLaunch() ? 'standalone-pwa' : 'in-app-browser')
      completeInstallPromptStep(userKey)
      return
    }

    setPromptDebugStage('refreshing-header-install-state')
    await refreshInstalledState().catch(() => false)
    await nextTick()

    if (authUserKey.value !== userKey || enterHallSyncedUserKey.value !== userKey) return
    if (isAuthModalOpen.value || isInstallGuideOpen.value || isInstallGuideLeaving.value || isOnboardingActive.value || document.hidden) return

    if (!showInstallRewardBadge.value) {
      setPromptDebugStage('no-install-reward-badge')
      completeInstallPromptStep(userKey)
      return
    }

    if (!shouldShowDailyPwaPrompt(String(userKey))) {
      setPromptDebugStage('already-reminded-today')
      completeInstallPromptStep(userKey)
      return
    }

    if (deferInstallPromptUntilGameReturn(userKey)) return

    openDailyPwaPrompt()
    await nextTick()
    if (isDailyPwaPromptOpen.value) {
      consumeInstallPromptReady(userKey)
      if (installPromptGameVisitUserKey.value === userKey) installPromptGameVisitUserKey.value = ''
      setPromptDebugStage('open')
    }
  }
  finally {
    isChecking.value = false
  }
}

function scheduleDailyPwaInstallPromptCheck(delay = 0) {
  if (!import.meta.client) return
  if (promptCheckTimer !== null) window.clearTimeout(promptCheckTimer)
  promptCheckTimer = window.setTimeout(() => {
    promptCheckTimer = null
    if (document.hidden) return
    void checkDailyPwaInstallPrompt()
  }, delay)
}

function requestDailyPwaInstallPromptCheck(delay = 0) {
  if (!import.meta.client) return
  scheduleDailyPwaInstallPromptCheck(delay)
}

function handleVisibilityChange() {
  if (!document.hidden) requestDailyPwaInstallPromptCheck()
}

function handlePageResume() {
  requestDailyPwaInstallPromptCheck()
}

function handleAuthSuccess() {
  keepGatePending()
  requestDailyPwaInstallPromptCheck()
}

function syncHallIfNeeded(userKey: string) {
  if (enterHallSyncedUserKey.value === userKey || hallSyncPromise) return

  const requestedUserKey = userKey
  hallSyncPromise = enterHall({ silent: true, userKey })
    .catch(() => {
      setPromptDebugStage('enter-hall-failed')
      return undefined
    })
    .finally(() => {
      hallSyncPromise = null
      const currentUserKey = authUserKey.value
      if (
        currentUserKey
        && currentUserKey !== requestedUserKey
        && enterHallSyncedUserKey.value !== currentUserKey
      ) {
        syncHallIfNeeded(currentUserKey)
        return
      }
      requestDailyPwaInstallPromptCheck()
    })
}

watch(
  [
    authIsNewAccount,
    authReady,
    authUserKey,
    enterHallSyncedUserKey,
    isInstallPromptReady,
    isOnboardingActive,
    showInstallRewardBadge,
  ],
  () => requestDailyPwaInstallPromptCheck(),
  { immediate: true },
)

watch(isNotificationPermissionOpen, open => {
  if (!open) requestDailyPwaInstallPromptCheck(180)
})

watch(isAuthModalOpen, open => {
  if (!open) requestDailyPwaInstallPromptCheck(180)
})

watch(isInstallGuideOpen, (open, wasOpen) => {
  if (!open && wasOpen) setPromptDebugStage('install-guide-leaving')
})

watch(isInstallGuideLeaving, (leaving, wasLeaving) => {
  if (leaving || !wasLeaving) return

  if (isFallbackGuidePending.value) {
    finishInstallGuideHandoff()
    releaseGate()
    return
  }

  requestDailyPwaInstallPromptCheck()
})

watch(() => route.fullPath, () => requestDailyPwaInstallPromptCheck())

onMounted(() => {
  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('focus', handlePageResume)
  window.addEventListener('online', handlePageResume)
  window.addEventListener('pageshow', handlePageResume)
  window.addEventListener('spinbison:auth-success', handleAuthSuccess)
  requestDailyPwaInstallPromptCheck()
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('focus', handlePageResume)
  window.removeEventListener('online', handlePageResume)
  window.removeEventListener('pageshow', handlePageResume)
  window.removeEventListener('spinbison:auth-success', handleAuthSuccess)
  if (promptCheckTimer !== null) window.clearTimeout(promptCheckTimer)
  promptCheckTimer = null
})
</script>

<template>
  <span
    class="hidden"
    aria-hidden="true"
    data-post-auth-prompt-coordinator
    :data-pwa-prompt-stage="isDevBuild ? promptDebugStage : undefined"
  ></span>
</template>
