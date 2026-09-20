export function useGameSearchModal() {
  const isGameSearchModalOpen = useState('game-search-modal-open', () => false)

  function openGameSearchModal() {
    isGameSearchModalOpen.value = true
  }

  function closeGameSearchModal() {
    isGameSearchModalOpen.value = false
  }

  return {
    closeGameSearchModal,
    isGameSearchModalOpen,
    openGameSearchModal,
  }
}
