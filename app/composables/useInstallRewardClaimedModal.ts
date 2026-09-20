export interface InstallRewardClaimedModalReward {
  amount: string
  icon: string
  label: string
}

export function useInstallRewardClaimedModal() {
  const isOpen = useState<boolean>('install-reward-claimed-modal-open', () => false)
  const rewards = useState<InstallRewardClaimedModalReward[]>('install-reward-claimed-modal-rewards', () => [])

  function openInstallRewardClaimedModal(nextRewards: InstallRewardClaimedModalReward[] = []) {
    rewards.value = nextRewards
    isOpen.value = true
  }

  function closeInstallRewardClaimedModal() {
    isOpen.value = false
  }

  return {
    closeInstallRewardClaimedModal,
    isOpen,
    openInstallRewardClaimedModal,
    rewards,
  }
}
