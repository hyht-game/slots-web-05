export type HeaderWalletType = 'GC' | 'SC'

interface SetWalletBalanceOptions {
  animate?: boolean
  origin?: Element | DOMRect | { x: number; y: number } | null
  origins?: Partial<Record<HeaderWalletType, Element | DOMRect | { x: number; y: number } | null>>
  showOriginBase?: boolean
  updatedAt?: number
}

const DEFAULT_HEADER_WALLET_BALANCES: Record<HeaderWalletType, number> = {
  GC: 0,
  SC: 0,
}

const DEFAULT_HEADER_WALLET_UPDATED_AT: Record<HeaderWalletType, number> = {
  GC: 0,
  SC: 0,
}

function formatWalletBalance(value: number) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value)
}

export function useHeaderWallet() {
  const { playWalletRewardFlights } = useWalletRewardFly()
  const activeWallet = useState<HeaderWalletType>('header-active-wallet', () => 'SC')
  const rawWalletBalances = useState<Record<HeaderWalletType, number>>('header-wallet-balances', () => ({ ...DEFAULT_HEADER_WALLET_BALANCES }))
  const walletBalanceUpdatedAt = useState<Record<HeaderWalletType, number>>('header-wallet-updated-at', () => ({ ...DEFAULT_HEADER_WALLET_UPDATED_AT }))
  if (activeWallet.value !== 'GC' && activeWallet.value !== 'SC') activeWallet.value = 'SC'

  const walletBalances = computed(() => ({
    GC: formatWalletBalance(rawWalletBalances.value.GC),
    SC: formatWalletBalance(rawWalletBalances.value.SC),
  }))
  const currentWalletBalance = computed(() => walletBalances.value[activeWallet.value])

  function setActiveWallet(nextWallet: HeaderWalletType) {
    activeWallet.value = nextWallet
  }

  async function setWalletBalances(nextBalances: Partial<Record<HeaderWalletType, number>>, options: SetWalletBalanceOptions = {}) {
    const updatedAt = options.updatedAt ?? Date.now()
    const increasedTypes: HeaderWalletType[] = []

    ;(['GC', 'SC'] as const).forEach(type => {
      const nextBalance = nextBalances[type]
      // 忽略旧响应，避免更早的轮询结果覆盖较新的钱包快照。
      if (nextBalance === undefined || updatedAt < walletBalanceUpdatedAt.value[type]) return

      const previousBalance = rawWalletBalances.value[type]
      const hasExistingSnapshot = walletBalanceUpdatedAt.value[type] > 0
      if (options.animate === true && hasExistingSnapshot && nextBalance > previousBalance) {
        increasedTypes.push(type)
      }
    })

    if (increasedTypes.length) {
      // 默认沿用新手奖励的无基座飞币效果；仅调用方显式传 true 时展示基座。
      await playWalletRewardFlights(increasedTypes, {
        origin: options.origin,
        origins: options.origins,
        showOriginBase: options.showOriginBase,
      }).catch(() => undefined)
    }

    const mergedBalances = { GC: rawWalletBalances.value.GC, SC: rawWalletBalances.value.SC }
    const mergedUpdatedAt = { GC: walletBalanceUpdatedAt.value.GC, SC: walletBalanceUpdatedAt.value.SC }

    ;(['GC', 'SC'] as const).forEach(type => {
      const nextBalance = nextBalances[type]
      if (nextBalance === undefined || updatedAt < mergedUpdatedAt[type]) return

      mergedBalances[type] = nextBalance
      mergedUpdatedAt[type] = updatedAt
    })

    rawWalletBalances.value = mergedBalances
    walletBalanceUpdatedAt.value = mergedUpdatedAt
  }

  function resetWalletBalances() {
    rawWalletBalances.value = { ...DEFAULT_HEADER_WALLET_BALANCES }
    walletBalanceUpdatedAt.value = { ...DEFAULT_HEADER_WALLET_UPDATED_AT }
  }

  function toggleWallet(walletOptions: readonly HeaderWalletType[] = ['SC', 'GC']) {
    if (walletOptions.length < 2) return

    const currentIndex = walletOptions.indexOf(activeWallet.value)
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % walletOptions.length : 0
    activeWallet.value = walletOptions[nextIndex]!
  }

  return {
    activeWallet,
    rawWalletBalances,
    walletBalanceUpdatedAt,
    walletBalances,
    currentWalletBalance,
    resetWalletBalances,
    setActiveWallet,
    setWalletBalances,
    toggleWallet,
  }
}
