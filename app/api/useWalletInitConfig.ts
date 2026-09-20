import { normalizeApiCurrencyAmount } from '~/lib/utils'

type ApiRecord = Record<string, unknown>

interface WalletInitConfigState {
  error: string | null
  file: string
  gcAmount: number
  loadedAt: number | null
  loading: boolean
  scAmount: number
}

const DEFAULT_WALLET_INIT_CONFIG: WalletInitConfigState = {
  error: null,
  file: '',
  gcAmount: 0,
  loadedAt: null,
  loading: false,
  scAmount: 0,
}

let walletInitConfigRequest: Promise<WalletInitConfigState> | null = null

export function formatWalletInitRewardAmount(value: number) {
  if (!Number.isFinite(value)) return '0'
  if (Math.abs(value) < 1000) {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
  }

  const compactValue = Math.trunc((value / 1000) * 10) / 10
  return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(compactValue)}K`
}

function getRecord(value: unknown) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as ApiRecord : null
}

function getNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.replace(/,/g, ''))
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function getFirstNumber(record: ApiRecord | null, keys: string[]) {
  if (!record) return null
  const normalizedRecord = Object.fromEntries(
    Object.entries(record).map(([key, value]) => [key.toLowerCase().replace(/[^a-z0-9]/g, ''), value]),
  )

  for (const key of keys) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '')
    const value = getNumber(record[key]) ?? getNumber(normalizedRecord[normalizedKey])
    if (value !== null) return value
  }
  return null
}

function normalizeWalletInitConfig(value: unknown, file: string): WalletInitConfigState {
  const record = Array.isArray(value) ? getRecord(value[0]) : getRecord(value)
  const gcRaw = getFirstNumber(record, ['Gold', 'gold', 'gc', 'gold_amount', 'gc_amount'])
  const scRaw = getFirstNumber(record, ['Deposit', 'deposit', 'sc', 'deposit_amount', 'sc_amount'])

  return {
    error: null,
    file,
    gcAmount: gcRaw === null ? 0 : normalizeApiCurrencyAmount(gcRaw),
    loadedAt: Date.now(),
    loading: false,
    scAmount: scRaw === null ? 0 : normalizeApiCurrencyAmount(scRaw),
  }
}

export function useWalletInitConfig() {
  const { buildPackageVersionedConfigFile, packageConfig, refreshPackageConfig } = useGameConfig()
  const walletInitConfig = useState<WalletInitConfigState>('wallet-init-config', () => ({ ...DEFAULT_WALLET_INIT_CONFIG }))

  async function refreshWalletInitConfig(options: { force?: boolean } = {}) {
    if (!options.force && walletInitConfig.value.loadedAt && !walletInitConfig.value.error) return walletInitConfig.value
    if (!options.force && walletInitConfigRequest) return await walletInitConfigRequest

    walletInitConfig.value = {
      ...walletInitConfig.value,
      error: null,
      loading: true,
    }

    walletInitConfigRequest = (async () => {
      const nextPackageConfig = await refreshPackageConfig()
      const file = buildPackageVersionedConfigFile(nextPackageConfig, 'tbwalletinit', 'wallet')
        || buildPackageVersionedConfigFile(packageConfig.value, 'tbwalletinit', 'wallet')

      if (!file) {
        const nextState = { ...DEFAULT_WALLET_INIT_CONFIG, error: 'Wallet initialization package configuration is missing.' }
        walletInitConfig.value = nextState
        return nextState
      }

      const response = await $fetch<unknown>('/api/config/asset', {
        query: { path: file },
      })
      const nextConfig = normalizeWalletInitConfig(response, file)
      walletInitConfig.value = nextConfig
      return nextConfig
    })()

    try {
      return await walletInitConfigRequest
    } catch (error) {
      walletInitConfig.value = {
        ...DEFAULT_WALLET_INIT_CONFIG,
        error: error instanceof Error ? error.message : 'Unable to load wallet initialization config.',
      }
      return walletInitConfig.value
    } finally {
      walletInitConfigRequest = null
    }
  }

  return {
    refreshWalletInitConfig,
    walletInitConfig,
  }
}
