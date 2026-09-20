const DEFAULT_PAYOUT_CURRENCY = 'USD'

export function usePayoutCurrency() {
  const payoutCurrency = useState('global-payout-currency', () => DEFAULT_PAYOUT_CURRENCY)

  function setPayoutCurrency(currency: string) {
    const nextCurrency = currency.trim().toUpperCase()
    payoutCurrency.value = nextCurrency || DEFAULT_PAYOUT_CURRENCY
  }

  return {
    payoutCurrency,
    setPayoutCurrency,
  }
}
