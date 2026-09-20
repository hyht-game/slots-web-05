export function useToast() {
  const lastToast = useState('global-last-toast', () => ({ at: 0, message: '', type: '' }))

  function toast(message: string, type: 'success' | 'error' | 'info' = 'info') {
    // 通过 UiSonner 组件使用 sonner
    if (typeof window !== 'undefined') {
      const now = Date.now()
      if (lastToast.value.message === message && lastToast.value.type === type && now - lastToast.value.at < 800) {
        return
      }

      lastToast.value = { at: now, message, type }
      const event = new CustomEvent('toast', { detail: { message, type } })
      window.dispatchEvent(event)
    }
  }

  return { toast }
}
