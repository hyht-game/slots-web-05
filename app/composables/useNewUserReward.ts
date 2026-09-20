export interface NewUserRewardWallet {
  GC: number
  SC: number
}

interface NewUserRewardClaimRecord {
  claimed: boolean
  claimedAt: number
}

const NEW_USER_REWARD_CLAIMS_STORAGE_KEY = 'spinbison:new-user-reward-claims'
let fallbackClaimRecords: Record<string, NewUserRewardClaimRecord> = {}

function readClaimRecords() {
  if (!import.meta.client) return fallbackClaimRecords

  try {
    const rawValue = window.localStorage.getItem(NEW_USER_REWARD_CLAIMS_STORAGE_KEY)
    if (!rawValue) return fallbackClaimRecords
    const parsedValue = JSON.parse(rawValue)
    if (!parsedValue || typeof parsedValue !== 'object' || Array.isArray(parsedValue)) return fallbackClaimRecords
    fallbackClaimRecords = parsedValue as Record<string, NewUserRewardClaimRecord>
  }
  catch {
    // The in-memory record still protects the active page session.
  }

  return fallbackClaimRecords
}

function writeClaimRecords(records: Record<string, NewUserRewardClaimRecord>) {
  fallbackClaimRecords = records
  if (!import.meta.client) return

  try {
    window.localStorage.setItem(NEW_USER_REWARD_CLAIMS_STORAGE_KEY, JSON.stringify(records))
  }
  catch {
    // Keep the current session consistent when storage is unavailable.
  }
}

export function useNewUserReward() {
  const { authIsNewAccount, authReady, user } = useAuth()
  const { setWalletBalances } = useHeaderWallet()
  const { playWalletRewardFlights } = useWalletRewardFly()
  const storageRevision = useState('new-user-reward-storage-revision', () => 0)
  const stagedUserKey = useState('new-user-reward-staged-user-key', () => '')
  const stagedWallet = useState<NewUserRewardWallet>('new-user-reward-staged-wallet', () => ({ GC: 0, SC: 0 }))
  const isRewardModalOpen = useState('new-user-reward-modal-open', () => false)
  const isCurrencyTutorialOpen = useState('new-user-currency-tutorial-open', () => false)
  const currencyTutorialUserKey = useState('new-user-currency-tutorial-user-key', () => '')
  const installPromptReadyUserKey = useState('new-user-install-prompt-ready-user-key', () => '')
  const isClaimingReward = useState('new-user-reward-claiming', () => false)
  const rewardUserId = computed(() => String(user.value?.accountId || user.value?.id || ''))
  const isNewUserSession = computed(() => authIsNewAccount.value === true)

  const hasClaimedReward = computed(() => {
    storageRevision.value
    const userId = rewardUserId.value
    return Boolean(userId && readClaimRecords()[userId]?.claimed === true)
  })
  const requiresRewardClaim = computed(() => (
    authReady.value
    && isNewUserSession.value
    && Boolean(rewardUserId.value)
    && !hasClaimedReward.value
  ))
  const isInstallPromptReady = computed(() => Boolean(
    rewardUserId.value
    && installPromptReadyUserKey.value === rewardUserId.value,
  ))
  const isOnboardingActive = computed(() => (
    requiresRewardClaim.value
    || isRewardModalOpen.value
    || isCurrencyTutorialOpen.value
    || isClaimingReward.value
  ))

  function shouldWithholdWallet(userKey = rewardUserId.value) {
    return Boolean(
      userKey
      && userKey === rewardUserId.value
      && isNewUserSession.value
      && readClaimRecords()[userKey]?.claimed !== true,
    )
  }

  function stageRewardWallet(userKey: string, wallet: Partial<NewUserRewardWallet>) {
    if (!shouldWithholdWallet(userKey)) return false
    if (wallet.GC === undefined && wallet.SC === undefined) return false

    stagedUserKey.value = userKey
    stagedWallet.value = {
      GC: Number.isFinite(wallet.GC) ? Math.max(0, Number(wallet.GC)) : 0,
      SC: Number.isFinite(wallet.SC) ? Math.max(0, Number(wallet.SC)) : 0,
    }
    return true
  }

  function openRewardModalWhenReady(syncedUserKey: string) {
    if (!requiresRewardClaim.value || !syncedUserKey || syncedUserKey !== rewardUserId.value) return false
    if (stagedUserKey.value !== syncedUserKey) return false
    isRewardModalOpen.value = true
    return true
  }

  function markRewardClaimed(userKey = rewardUserId.value) {
    if (!userKey) return
    const records = { ...readClaimRecords() }
    records[userKey] = {
      claimed: true,
      claimedAt: Date.now(),
    }
    writeClaimRecords(records)
    storageRevision.value += 1
  }

  async function claimStagedReward(origin?: Element | DOMRect | { x: number; y: number } | null) {
    const userKey = rewardUserId.value
    if (!userKey || stagedUserKey.value !== userKey || isClaimingReward.value) return false

    isClaimingReward.value = true
    try {
      const rewardTypes = (['GC', 'SC'] as const).filter(type => stagedWallet.value[type] > 0)
      if (rewardTypes.length) {
        await playWalletRewardFlights(rewardTypes, {
          origin,
          showOriginBase: false,
        }).catch(() => undefined)
      }

      await setWalletBalances(stagedWallet.value, {
        animate: false,
        updatedAt: Date.now(),
      })
      markRewardClaimed(userKey)
      isRewardModalOpen.value = false
      stagedUserKey.value = ''
      stagedWallet.value = { GC: 0, SC: 0 }
      currencyTutorialUserKey.value = userKey
      isCurrencyTutorialOpen.value = true
      return true
    }
    finally {
      isClaimingReward.value = false
    }
  }

  function finishCurrencyTutorial() {
    const userKey = rewardUserId.value
    if (!userKey || currencyTutorialUserKey.value !== userKey) return false
    isCurrencyTutorialOpen.value = false
    currencyTutorialUserKey.value = ''
    installPromptReadyUserKey.value = userKey
    return true
  }

  function consumeInstallPromptReady(userKey = rewardUserId.value) {
    if (!userKey || installPromptReadyUserKey.value !== userKey) return false
    installPromptReadyUserKey.value = ''
    return true
  }

  function resetOnboardingState() {
    stagedUserKey.value = ''
    stagedWallet.value = { GC: 0, SC: 0 }
    isRewardModalOpen.value = false
    isCurrencyTutorialOpen.value = false
    currencyTutorialUserKey.value = ''
    installPromptReadyUserKey.value = ''
    isClaimingReward.value = false
  }

  return {
    claimStagedReward,
    consumeInstallPromptReady,
    finishCurrencyTutorial,
    hasClaimedReward,
    isClaimingReward,
    isOnboardingActive,
    isCurrencyTutorialOpen,
    isInstallPromptReady,
    isRewardModalOpen,
    openRewardModalWhenReady,
    requiresRewardClaim,
    resetOnboardingState,
    shouldWithholdWallet,
    stageRewardWallet,
    stagedUserKey,
    stagedWallet,
  }
}
