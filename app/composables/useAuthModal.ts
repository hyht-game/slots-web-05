import { readonly, ref } from 'vue'

export type AuthModalTab = 'login' | 'register'

// 弹窗状态放在 composable 顶层，任意页面/组件都能共用同一个登录弹窗。
const isAuthModalOpen = ref(false)
const authModalTab = ref<AuthModalTab>('login')

export function useAuthModal() {
  const authReturnPath = useState<string | null>('auth-return-path', () => null)
  function openAuthModal(tab: AuthModalTab = 'login', returnPath?: string) {
    authReturnPath.value = returnPath?.startsWith('/') && !returnPath.startsWith('//') && !returnPath.startsWith('/auth/') ? returnPath : null
    authModalTab.value = tab
    isAuthModalOpen.value = true
  }

  function closeAuthModal() {
    isAuthModalOpen.value = false
  }

  function setAuthModalTab(tab: AuthModalTab) {
    authModalTab.value = tab
  }

  return {
    isAuthModalOpen: readonly(isAuthModalOpen),
    authModalTab: readonly(authModalTab),
    authReturnPath,
    openAuthModal,
    closeAuthModal,
    setAuthModalTab,
  }
}
