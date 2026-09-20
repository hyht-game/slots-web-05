<script setup lang="ts">
import type { AuthModalTab } from '~/composables/useAuthModal'
import { formatWalletInitRewardAmount, useWalletInitConfig } from '~/api/useWalletInitConfig'
import { buildRegistrationEmailSuggestions, isSupportedRegistrationEmail, isValidEmailAddress as isValidEmail } from '~/utils/registrationEmail'

const route = useRoute()
const { toast } = useToast()
const {
  authPending,
  loginWithPassword,
  renderGoogleSignInButton,
  registerWithPassword,
  resetForgotPassword,
  resetAuthState,
  sendForgotPasswordEmailCode,
  sendRegisterEmailCode,
} = useAuth()
const { authModalTab, authReturnPath, closeAuthModal, isAuthModalOpen, setAuthModalTab } = useAuthModal()
const modalRef = ref<HTMLElement | null>(null)
let previousFocus: HTMLElement | null = null
const { setPageScrollLocked } = usePageScrollLock()
const { refreshWalletInitConfig, walletInitConfig } = useWalletInitConfig()

const loginForm = reactive({
  identifier: '',
  password: '',
})
const rememberLoginPassword = ref(false)

const registerForm = reactive({
  username: '',
  email: '',
  code: '',
  password: '',
})

const forgotForm = reactive({
  email: '',
  code: '',
  password: '',
})

const showLoginPassword = ref(false)
const showRegisterPassword = ref(false)
const showForgotPassword = ref(false)
const isForgotPasswordMode = ref(false)
const registerCodePending = ref(false)
const registerCodeCooldown = ref(0)
const forgotCodePending = ref(false)
const forgotCodeCooldown = ref(0)
const googleButtonRef = ref<HTMLElement | null>(null)
const googleButtonReady = ref(false)
const googleButtonUnavailable = ref(false)
const googleLoginWaiting = ref(false)
const isMobileViewport = ref(false)
const isLoginEmailFocused = ref(false)
const activeLoginEmailSuggestionIndex = ref(0)
const loginEmailSuggestionsRef = ref<HTMLElement | null>(null)
const isRegisterEmailFocused = ref(false)
const activeRegisterEmailSuggestionIndex = ref(0)
const registerEmailSuggestionsRef = ref<HTMLElement | null>(null)

let registerCodeTimer: ReturnType<typeof setInterval> | null = null
let forgotCodeTimer: ReturnType<typeof setInterval> | null = null
let googleLoginWaitingDelayTimer: ReturnType<typeof setTimeout> | null = null
let googleLoginWaitingTimer: ReturnType<typeof setTimeout> | null = null
let mobileViewportQuery: MediaQueryList | null = null
let mobileViewportListener: (() => void) | null = null
let googleButtonMountRequestId = 0
let mobileFocusTimer: ReturnType<typeof setTimeout> | null = null
const REMEMBER_LOGIN_STORAGE_KEY = 'hyht:remember-login'
const REMEMBER_LOGIN_CRYPTO_VERSION = 1
const REMEMBER_LOGIN_CRYPTO_ALGORITHM = 'AES-GCM'

interface RememberedLoginPayload {
  identifier: string
  password: string
}

interface EncryptedRememberedLoginPayload {
  alg: typeof REMEMBER_LOGIN_CRYPTO_ALGORITHM
  data: string
  iv: string
  version: typeof REMEMBER_LOGIN_CRYPTO_VERSION
}

const isLoginTab = computed(() => authModalTab.value === 'login')
const brand = useBrand()
const googleConfigured = Boolean(brand.googleClientId || useRuntimeConfig().public.googleClientId)
const REGISTER_PASSWORD_MIN_LENGTH = 8
const REGISTER_PASSWORD_MAX_LENGTH = 20
const showLoginForm = computed(() => isLoginTab.value && !isForgotPasswordMode.value)
const registerGcRewardLabel = computed(() => formatWalletInitRewardAmount(walletInitConfig.value.gcAmount))
const registerScRewardLabel = computed(() => formatWalletInitRewardAmount(walletInitConfig.value.scAmount))
const submitButtonLabel = computed(() => {
  if (isForgotPasswordMode.value) return 'Reset Password'
  return isLoginTab.value ? 'Log In' : 'Sign Up & Claim'
})
// const modalImageSrc = '/images/login-bg.webp'
const registerCodeButtonLabel = computed(() => {
  if (registerCodeCooldown.value > 0) return `${registerCodeCooldown.value}s`
  return registerCodePending.value ? 'Sending...' : 'Send Code'
})
const forgotCodeButtonLabel = computed(() => {
  if (forgotCodeCooldown.value > 0) return `${forgotCodeCooldown.value}s`
  return forgotCodePending.value ? 'Sending...' : 'Send Code'
})

const googleLoginHint = computed(() => (isLoginTab.value ? loginForm.identifier : registerForm.email).trim())
const loginEmailSuggestions = computed(() => (
  isLoginEmailFocused.value ? buildRegistrationEmailSuggestions(loginForm.identifier) : []
))
const registerEmailSuggestions = computed(() => (
  isRegisterEmailFocused.value ? buildRegistrationEmailSuggestions(registerForm.email) : []
))
const isStandalonePwa = computed(() => {
  if (!import.meta.client) return false
  return window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & { standalone?: boolean }).standalone === true
})

function handleAuthFieldFocus(event: FocusEvent) {
  if (!isMobileViewport.value || !(event.target instanceof HTMLInputElement)) return
  if (mobileFocusTimer) clearTimeout(mobileFocusTimer)

  const input = event.target
  mobileFocusTimer = setTimeout(() => {
    mobileFocusTimer = null
    if (!input.isConnected || document.activeElement !== input) return
    input.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
  }, 280)
}

function handleAuthFieldBlur() {
  if (mobileFocusTimer) {
    clearTimeout(mobileFocusTimer)
    mobileFocusTimer = null
  }
}

function switchTab(tab: AuthModalTab) {
  setAuthModalTab(tab)
  resetAuthState()
}

function openForgotPasswordMode() {
  forgotForm.email = loginForm.identifier.trim()
  forgotForm.code = ''
  forgotForm.password = ''
  showForgotPassword.value = false
  isForgotPasswordMode.value = true
  resetAuthState()
}

function closeForgotPasswordMode() {
  isForgotPasswordMode.value = false
  forgotForm.email = ''
  forgotForm.code = ''
  forgotForm.password = ''
  showForgotPassword.value = false
  forgotCodePending.value = false
  clearForgotCodeCooldown()
  resetAuthState()
}

function handleClose() {
  stopGoogleLoginWaiting()
  setPageScrollLocked(false)
  closeAuthModal()
  previousFocus?.focus({ preventScroll: true })
}

function handleAuthSuccess() {
  const returnPath = authReturnPath.value
  authReturnPath.value = null
  handleClose()
  if (returnPath) void navigateTo(returnPath)
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === event.currentTarget) handleClose()
}

// Esc、Tab 焦点陷阱与浏览器返回键统一交给 useModalLayer 处理。
// 焦点本身仍由本组件的 previousFocus / modalRef 逻辑负责（含 Google iframe 挂载）。
useModalLayer({
  isOpen: () => isAuthModalOpen.value,
  panel: modalRef,
  onClose: handleClose,
  focusOnOpen: false,
  restoreFocus: false,
})

async function mountGoogleButton() {
  if (
    !import.meta.client
    || isForgotPasswordMode.value
    || !isAuthModalOpen.value
    || !googleButtonRef.value
  ) return

  const requestId = ++googleButtonMountRequestId
  googleButtonReady.value = false
  googleButtonUnavailable.value = !googleConfigured
  if (!googleConfigured) return
  const buttonWidth = Math.max(180, Math.round(googleButtonRef.value.getBoundingClientRect().width || 320))

  try {
    await renderGoogleSignInButton(googleButtonRef.value, {
      fallbackEmail: () => googleLoginHint.value,
      onError: (error) => {
        stopGoogleLoginWaiting()
        toast(error.message || 'Google login failed. Please try again.', 'error')
      },
      onSuccess: () => {
        stopGoogleLoginWaiting()
        toast('Logged in successfully.', 'success')
        handleAuthSuccess()
      },
      button: {
        click_listener: startGoogleLoginWaiting,
        text: isLoginTab.value ? 'signin_with' : 'signup_with',
        width: buttonWidth,
      },
      useFedcmForButton: isMobileViewport.value,
      uxMode: 'popup',
    })
    if (requestId === googleButtonMountRequestId) {
      googleButtonReady.value = true
    }
  } catch (error) {
    if (requestId === googleButtonMountRequestId) {
      googleButtonReady.value = false
      googleButtonUnavailable.value = true
    }
    stopGoogleLoginWaiting()
  }
}

function clearGoogleLoginWaitingTimer() {
  if (googleLoginWaitingDelayTimer) {
    clearTimeout(googleLoginWaitingDelayTimer)
    googleLoginWaitingDelayTimer = null
  }

  if (!googleLoginWaitingTimer) return
  clearTimeout(googleLoginWaitingTimer)
  googleLoginWaitingTimer = null
}

function startGoogleLoginWaiting() {
  clearGoogleLoginWaitingTimer()

  // 移动端浏览器需要在原始 tap 事件里完成 Google 弹窗/FedCM 调起；
  // loading 遮罩稍晚出现，避免同一次点击中抢走焦点或盖住官方按钮。
  googleLoginWaitingDelayTimer = setTimeout(() => {
    googleLoginWaiting.value = true
    googleLoginWaitingDelayTimer = null
    googleLoginWaitingTimer = setTimeout(() => {
      googleLoginWaiting.value = false
      googleLoginWaitingTimer = null
      if (isStandalonePwa.value) {
        toast(brand.copy.auth.installedIosGoogleWarning, 'info')
      }
    }, isStandalonePwa.value ? 12_000 : 90_000)
  }, 180)
}

function stopGoogleLoginWaiting() {
  googleLoginWaiting.value = false
  clearGoogleLoginWaitingTimer()
}

function handleForgotPassword() {
  openForgotPasswordMode()
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return window.btoa(binary)
}

function base64ToBytes(value: string) {
  const binary = window.atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function isEncryptedRememberedLoginPayload(value: unknown): value is EncryptedRememberedLoginPayload {
  if (!value || typeof value !== 'object') return false

  const payload = value as Partial<EncryptedRememberedLoginPayload>
  return payload.version === REMEMBER_LOGIN_CRYPTO_VERSION
    && payload.alg === REMEMBER_LOGIN_CRYPTO_ALGORITHM
    && typeof payload.iv === 'string'
    && typeof payload.data === 'string'
}

async function getRememberLoginCryptoKey() {
  // 这是“记住密码”的本地加密处理，密钥限制在当前站点来源下。
  const keySource = new TextEncoder().encode(`${window.location.origin}:hyht:remember-login:v1`)
  const keyBytes = await window.crypto.subtle.digest('SHA-256', keySource)
  return await window.crypto.subtle.importKey('raw', keyBytes, REMEMBER_LOGIN_CRYPTO_ALGORITHM, false, ['decrypt', 'encrypt'])
}

async function encryptRememberedLogin(payload: RememberedLoginPayload) {
  const key = await getRememberLoginCryptoKey()
  const iv = window.crypto.getRandomValues(new Uint8Array(12))
  const encodedPayload = new TextEncoder().encode(JSON.stringify(payload))
  const encryptedPayload = await window.crypto.subtle.encrypt({ name: REMEMBER_LOGIN_CRYPTO_ALGORITHM, iv }, key, encodedPayload)

  return JSON.stringify({
    alg: REMEMBER_LOGIN_CRYPTO_ALGORITHM,
    data: bytesToBase64(new Uint8Array(encryptedPayload)),
    iv: bytesToBase64(iv),
    version: REMEMBER_LOGIN_CRYPTO_VERSION,
  } satisfies EncryptedRememberedLoginPayload)
}

async function decryptRememberedLogin(payload: EncryptedRememberedLoginPayload): Promise<RememberedLoginPayload> {
  const key = await getRememberLoginCryptoKey()
  const decryptedPayload = await window.crypto.subtle.decrypt(
    { name: REMEMBER_LOGIN_CRYPTO_ALGORITHM, iv: base64ToBytes(payload.iv) },
    key,
    base64ToBytes(payload.data),
  )
  const parsedPayload = JSON.parse(new TextDecoder().decode(decryptedPayload)) as Partial<RememberedLoginPayload>

  return {
    identifier: typeof parsedPayload.identifier === 'string' ? parsedPayload.identifier : '',
    password: typeof parsedPayload.password === 'string' ? parsedPayload.password : '',
  }
}

async function loadRememberedLogin() {
  if (!import.meta.client) return

  try {
    const rawValue = window.localStorage.getItem(REMEMBER_LOGIN_STORAGE_KEY)
    if (!rawValue) {
      rememberLoginPassword.value = false
      return
    }

    const parsedValue = JSON.parse(rawValue) as unknown
    const isLegacyPlaintextPayload = !isEncryptedRememberedLoginPayload(parsedValue)
    const savedLogin = isEncryptedRememberedLoginPayload(parsedValue)
      ? await decryptRememberedLogin(parsedValue)
      : parsedValue as Partial<RememberedLoginPayload>

    if (!isAuthModalOpen.value) return

    loginForm.identifier = typeof savedLogin.identifier === 'string' ? savedLogin.identifier : ''
    loginForm.password = typeof savedLogin.password === 'string' ? savedLogin.password : ''
    rememberLoginPassword.value = Boolean(loginForm.identifier || loginForm.password)

    if (isLegacyPlaintextPayload && rememberLoginPassword.value) {
      // 旧版本记住密码是明文，读取成功后立即重写成加密格式。
      void syncRememberedLogin()
    }
  } catch {
    window.localStorage.removeItem(REMEMBER_LOGIN_STORAGE_KEY)
    rememberLoginPassword.value = false
  }
}

async function syncRememberedLogin() {
  if (!import.meta.client) return

  if (!rememberLoginPassword.value) {
    window.localStorage.removeItem(REMEMBER_LOGIN_STORAGE_KEY)
    return
  }

  const encryptedLogin = await encryptRememberedLogin({
    identifier: loginForm.identifier.trim(),
    password: loginForm.password,
  })
  window.localStorage.setItem(REMEMBER_LOGIN_STORAGE_KEY, encryptedLogin)
}

function applyRegisterEmailSuggestion(email: string) {
  registerForm.email = email
  activeRegisterEmailSuggestionIndex.value = 0
}

function applyLoginEmailSuggestion(email: string) {
  loginForm.identifier = email
  activeLoginEmailSuggestionIndex.value = 0
}

function scrollActiveLoginEmailSuggestionIntoView() {
  nextTick(() => {
    const activeOption = loginEmailSuggestionsRef.value?.children[activeLoginEmailSuggestionIndex.value]
    if (activeOption instanceof HTMLElement) activeOption.scrollIntoView({ block: 'nearest' })
  })
}

function handleLoginEmailKeydown(event: KeyboardEvent) {
  const suggestions = loginEmailSuggestions.value
  if (!suggestions.length) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeLoginEmailSuggestionIndex.value = (activeLoginEmailSuggestionIndex.value + 1) % suggestions.length
    scrollActiveLoginEmailSuggestionIntoView()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeLoginEmailSuggestionIndex.value = (activeLoginEmailSuggestionIndex.value - 1 + suggestions.length) % suggestions.length
    scrollActiveLoginEmailSuggestionIntoView()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const selectedSuggestion = suggestions[activeLoginEmailSuggestionIndex.value] ?? suggestions[0]
    if (selectedSuggestion) applyLoginEmailSuggestion(selectedSuggestion.email)
  } else if (event.key === 'Tab') {
    const selectedSuggestion = suggestions[activeLoginEmailSuggestionIndex.value] ?? suggestions[0]
    if (selectedSuggestion) applyLoginEmailSuggestion(selectedSuggestion.email)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    isLoginEmailFocused.value = false
  }
}

function scrollActiveRegisterEmailSuggestionIntoView() {
  nextTick(() => {
    const activeOption = registerEmailSuggestionsRef.value?.children[activeRegisterEmailSuggestionIndex.value]
    if (activeOption instanceof HTMLElement) activeOption.scrollIntoView({ block: 'nearest' })
  })
}

function handleRegisterEmailKeydown(event: KeyboardEvent) {
  const suggestions = registerEmailSuggestions.value
  if (!suggestions.length) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeRegisterEmailSuggestionIndex.value = (activeRegisterEmailSuggestionIndex.value + 1) % suggestions.length
    scrollActiveRegisterEmailSuggestionIntoView()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeRegisterEmailSuggestionIndex.value = (activeRegisterEmailSuggestionIndex.value - 1 + suggestions.length) % suggestions.length
    scrollActiveRegisterEmailSuggestionIntoView()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const selectedSuggestion = suggestions[activeRegisterEmailSuggestionIndex.value] ?? suggestions[0]
    if (selectedSuggestion) applyRegisterEmailSuggestion(selectedSuggestion.email)
  } else if (event.key === 'Tab') {
    const selectedSuggestion = suggestions[activeRegisterEmailSuggestionIndex.value] ?? suggestions[0]
    if (selectedSuggestion) applyRegisterEmailSuggestion(selectedSuggestion.email)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    isRegisterEmailFocused.value = false
  }
}

function clearRegisterCodeCooldown() {
  if (registerCodeTimer) {
    clearInterval(registerCodeTimer)
    registerCodeTimer = null
  }

  registerCodeCooldown.value = 0
}

function clearForgotCodeCooldown() {
  if (forgotCodeTimer) {
    clearInterval(forgotCodeTimer)
    forgotCodeTimer = null
  }

  forgotCodeCooldown.value = 0
}

function startRegisterCodeCooldown() {
  clearRegisterCodeCooldown()
  registerCodeCooldown.value = 60

  registerCodeTimer = setInterval(() => {
    registerCodeCooldown.value -= 1
    if (registerCodeCooldown.value <= 0) clearRegisterCodeCooldown()
  }, 1000)
}

function startForgotCodeCooldown() {
  clearForgotCodeCooldown()
  forgotCodeCooldown.value = 60

  forgotCodeTimer = setInterval(() => {
    forgotCodeCooldown.value -= 1
    if (forgotCodeCooldown.value <= 0) clearForgotCodeCooldown()
  }, 1000)
}

async function handleSendRegisterCode() {
  const email = registerForm.email.trim()

  if (!email || !isSupportedRegistrationEmail(email)) {
    toast('Unsupported email domain or invalid email format.', 'error')
    return
  }

  registerCodePending.value = true

  try {
    await sendRegisterEmailCode({ email })
    toast('Verification code sent.', 'success')
    startRegisterCodeCooldown()
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to send verification code.', 'error')
  } finally {
    registerCodePending.value = false
  }
}

async function handleSendForgotCode() {
  const email = forgotForm.email.trim()

  if (!email || !isValidEmail(email)) {
    toast('Please enter a valid email first.', 'error')
    return
  }

  forgotCodePending.value = true

  try {
    await sendForgotPasswordEmailCode(email)
    toast('Verification code sent.', 'success')
    startForgotCodeCooldown()
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Unable to send password reset code.', 'error')
  } finally {
    forgotCodePending.value = false
  }
}

async function submitCurrentForm() {
  if (isForgotPasswordMode.value) {
    if (!forgotForm.email.trim() || !forgotForm.code.trim() || !forgotForm.password) {
      toast('Please complete all reset password fields.', 'error')
      return
    }

    try {
      await resetForgotPassword({
        code: forgotForm.code,
        email: forgotForm.email,
        newPassword: forgotForm.password,
      })
      toast('Password reset successfully.', 'success')
      closeForgotPasswordMode()
      setAuthModalTab('login')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Unable to reset password.', 'error')
    }
    return
  }

  if (isLoginTab.value) {
    const loginEmail = loginForm.identifier.trim()

    if (!loginEmail || !loginForm.password) {
      toast('Please enter your email and password.', 'error')
      return
    }

    if (!isValidEmail(loginEmail)) {
      toast('Please enter a valid email address.', 'error')
      return
    }

    try {
      await syncRememberedLogin()
      await loginWithPassword({
        email: loginEmail,
        password: loginForm.password,
      }, { reload: false })
      toast('Logged in successfully.', 'success')
      handleAuthSuccess()
    } catch (error) {
      if (rememberLoginPassword.value) {
        window.localStorage.removeItem(REMEMBER_LOGIN_STORAGE_KEY)
      }
      toast(error instanceof Error ? error.message : 'Login failed. Please try again.', 'error')
    }
    return
  }

  if (!registerForm.username.trim() || !registerForm.email.trim() || !registerForm.code.trim() || !registerForm.password) {
    toast('Please complete all registration fields.', 'error')
    return
  }

  const registerEmail = registerForm.email.trim()
  if (!isSupportedRegistrationEmail(registerEmail)) {
    toast('Unsupported email domain or invalid email format.', 'error')
    return
  }

  if (
    registerForm.password.length < REGISTER_PASSWORD_MIN_LENGTH
    || registerForm.password.length > REGISTER_PASSWORD_MAX_LENGTH
  ) {
    toast(`Password must be ${REGISTER_PASSWORD_MIN_LENGTH}-${REGISTER_PASSWORD_MAX_LENGTH} characters.`, 'error')
    return
  }

  try {
    await registerWithPassword({
      code: registerForm.code,
      displayName: registerForm.username,
      email: registerEmail,
      password: registerForm.password,
    }, { reload: false })
    toast('Account created successfully.', 'success')
    handleAuthSuccess()
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Registration failed. Please try again.', 'error')
  }
}

function resetAuthModalState() {
  loginForm.identifier = ''
  loginForm.password = ''
  rememberLoginPassword.value = false
  isLoginEmailFocused.value = false
  activeLoginEmailSuggestionIndex.value = 0
  registerForm.username = ''
  registerForm.email = ''
  isRegisterEmailFocused.value = false
  activeRegisterEmailSuggestionIndex.value = 0
  registerForm.code = ''
  registerForm.password = ''
  forgotForm.email = ''
  forgotForm.code = ''
  forgotForm.password = ''
  showLoginPassword.value = false
  showRegisterPassword.value = false
  showForgotPassword.value = false
  isForgotPasswordMode.value = false
  registerCodePending.value = false
  forgotCodePending.value = false
  googleButtonReady.value = false
  googleButtonMountRequestId += 1
  stopGoogleLoginWaiting()
  clearRegisterCodeCooldown()
  clearForgotCodeCooldown()
  resetAuthState()
}

watch(() => route.path, () => {
  if (isAuthModalOpen.value) handleClose()
})

watch(() => registerForm.email, () => {
  activeRegisterEmailSuggestionIndex.value = 0
})

watch(() => loginForm.identifier, () => {
  activeLoginEmailSuggestionIndex.value = 0
})

watch(authModalTab, () => {
  showLoginPassword.value = false
  showRegisterPassword.value = false
  showForgotPassword.value = false
  isForgotPasswordMode.value = false
  nextTick(() => {
    void mountGoogleButton()
  })
  if (authModalTab.value === 'register') void refreshWalletInitConfig()
})

watch(isAuthModalOpen, (open, wasOpen) => {
  if (!import.meta.client) return

  // 弹窗打开时锁住页面滚动，防止背景内容跟着一起滚。
  setPageScrollLocked(open)

  if (open && !wasOpen) {
    previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    resetAuthModalState()
    void loadRememberedLogin()
    if (authModalTab.value === 'register') void refreshWalletInitConfig()
    nextTick(() => {
      modalRef.value?.focus({ preventScroll: true })
      void mountGoogleButton()
    })
    return
  }

  if (!open) {
    resetAuthModalState()
  }
}, { immediate: true })

watch(isForgotPasswordMode, () => {
  nextTick(() => {
    void mountGoogleButton()
  })
})

onMounted(() => {
  if (!import.meta.client) return
  mobileViewportQuery = window.matchMedia('(max-width: 1000px)')
  mobileViewportListener = () => {
    isMobileViewport.value = Boolean(mobileViewportQuery?.matches)
    nextTick(() => {
      void mountGoogleButton()
    })
  }

  mobileViewportListener()
  if (typeof mobileViewportQuery.addEventListener === 'function') {
    mobileViewportQuery.addEventListener('change', mobileViewportListener)
  } else {
    mobileViewportQuery.addListener?.(mobileViewportListener)
  }
  window.addEventListener('spinbison:auth-success', handleAuthSuccess)
})

onUnmounted(() => {
  if (!import.meta.client) return
  if (mobileViewportQuery && mobileViewportListener) {
    if (typeof mobileViewportQuery.removeEventListener === 'function') {
      mobileViewportQuery.removeEventListener('change', mobileViewportListener)
    } else {
      mobileViewportQuery.removeListener?.(mobileViewportListener)
    }
  }
  mobileViewportQuery = null
  mobileViewportListener = null
  window.removeEventListener('spinbison:auth-success', handleAuthSuccess)
  if (mobileFocusTimer) clearTimeout(mobileFocusTimer)
  mobileFocusTimer = null
  clearRegisterCodeCooldown()
  clearForgotCodeCooldown()
  stopGoogleLoginWaiting()
  setPageScrollLocked(false)
})
</script>

<template>
  <Transition name="app-modal" appear>
    <div
      v-if="isAuthModalOpen"
      class="auth-modal-backdrop phiboss-auth fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/62 px-4 py-6"
      @click="handleBackdropClick"
    >
      <div
        ref="modalRef"
        tabindex="-1"
        class="auth-modal-shell app-modal-motion grid w-full max-w-[672px] overflow-hidden rounded-[16px] shadow-[0_30px_80px_rgba(0,0,0,0.52)] md:grid-cols-[332px_minmax(0,1fr)]"
        :class="{
          'auth-modal-shell--login': showLoginForm,
          'auth-modal-shell--register': !isLoginTab && !isForgotPasswordMode,
          'auth-modal-shell--forgot': isForgotPasswordMode,
        }"
        role="dialog"
        aria-modal="true"
        :aria-label="isForgotPasswordMode ? 'Reset password' : isLoginTab ? 'Log in' : 'Sign up'"
        @click.stop
      >
        <!-- <div class="auth-modal-visual hidden md:block">
          <img :src="modalImageSrc" alt="Casino games" class="h-full w-full object-cover" />
        </div> -->

        <div class="auth-modal-form-panel relative flex flex-col px-7 pb-7 pt-5 md:px-8 md:pb-8 md:pt-5">
          <button
            type="button"
            class="auth-close"
            aria-label="Close auth modal"
            @click="handleClose"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" class="h-5 w-5">
              <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="3.2" d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>

          <div v-if="isLoginTab || isForgotPasswordMode" class="auth-brand" aria-hidden="true">
            <img :src="brand.assets.logoWordmark" alt="" class="auth-brand__logo">
            <p class="auth-brand__intro">Log in to continue.</p>
          </div>

          <div v-if="!isForgotPasswordMode" class="auth-tabs mt-8">
            <div class="auth-tabs__row">
              <button
                type="button"
                class="auth-tab"
                :class="!isLoginTab ? 'auth-tab--active' : ''"
                @click="switchTab('register')"
              >
                Sign Up
              </button>
              <button
                type="button"
                class="auth-tab"
                :class="isLoginTab ? 'auth-tab--active' : ''"
                @click="switchTab('login')"
              >
                Log In
              </button>
            </div>
          </div>

          <h2 v-else class="auth-reset-title">Reset password</h2>

          <AuthSignupReward
            v-if="!isLoginTab && !isForgotPasswordMode"
            :gc-amount="registerGcRewardLabel"
            :loading="walletInitConfig.loading"
            :sc-amount="registerScRewardLabel"
            :available="Boolean(walletInitConfig.loadedAt && (walletInitConfig.gcAmount > 0 || walletInitConfig.scAmount > 0))"
          />

          <form class="auth-form mt-7 flex flex-1 flex-col" @focusin="handleAuthFieldFocus" @focusout="handleAuthFieldBlur" @submit.prevent="submitCurrentForm">
            <div v-if="showLoginForm" class="auth-fields space-y-[1.05rem]">
              <div class="auth-field auth-email-field">
                <label for="login-email" class="auth-field__label">Email*</label>
                <span class="auth-input auth-input--with-leading">
                  <span class="auth-input__leading" aria-hidden="true">
                    <img src="/images/login/icom-email.svg" alt="">
                  </span>
                  <input
                    id="login-email"
                    v-model="loginForm.identifier"
                    type="email"
                    inputmode="email"
                    autocomplete="email"
                    placeholder="Enter Email"
                    class="auth-input__control"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-controls="login-email-suggestions"
                    :aria-expanded="loginEmailSuggestions.length > 0"
                    :aria-activedescendant="loginEmailSuggestions.length ? `login-email-suggestion-${activeLoginEmailSuggestionIndex}` : undefined"
                    @focus="isLoginEmailFocused = true"
                    @blur="isLoginEmailFocused = false"
                    @keydown="handleLoginEmailKeydown"
                  >
                </span>
                <ul
                  v-if="loginEmailSuggestions.length"
                  id="login-email-suggestions"
                  ref="loginEmailSuggestionsRef"
                  class="auth-email-suggestions"
                  role="listbox"
                  aria-label="Email domain suggestions"
                >
                  <li
                    v-for="(suggestion, index) in loginEmailSuggestions"
                    :id="`login-email-suggestion-${index}`"
                    :key="suggestion.domain"
                    role="option"
                    :aria-selected="index === activeLoginEmailSuggestionIndex"
                  >
                    <button
                      type="button"
                      class="auth-email-suggestion"
                      :class="{ 'auth-email-suggestion--active': index === activeLoginEmailSuggestionIndex }"
                      tabindex="-1"
                      @pointerdown.prevent
                      @pointerup.stop.prevent="applyLoginEmailSuggestion(suggestion.email)"
                      @click.stop.prevent="applyLoginEmailSuggestion(suggestion.email)"
                      @mouseenter="activeLoginEmailSuggestionIndex = index"
                    >
                      <span>{{ suggestion.email.slice(0, suggestion.email.indexOf('@')) }}</span><strong>@{{ suggestion.domain }}</strong>
                    </button>
                  </li>
                </ul>
              </div>

              <label class="auth-field">
                <span class="auth-field__label">Password*</span>
                <span class="auth-input auth-input--with-leading auth-input--with-icon">
                  <span class="auth-input__leading" aria-hidden="true">
                    <img src="/images/login/icon-lock.svg" alt="">
                  </span>
                  <input
                    v-model="loginForm.password"
                    :type="showLoginPassword ? 'text' : 'password'"
                    placeholder="Enter Password"
                    class="auth-input__control"
                  >
                  <button type="button" class="auth-input__icon" :aria-label="showLoginPassword ? 'Hide password' : 'Show password'" :aria-pressed="showLoginPassword" @pointerdown.prevent @click="showLoginPassword = !showLoginPassword">
                    <img :src="showLoginPassword ? '/images/login/password-visible.webp' : '/images/login/password-hidden.webp'" alt="" draggable="false">
                  </button>
                </span>
              </label>

              <div class="auth-login-options">
                <label class="auth-remember">
                  <input v-model="rememberLoginPassword" type="checkbox" class="auth-remember__input">
                  <span class="auth-remember__box" aria-hidden="true">
                    <svg viewBox="0 0 16 16">
                      <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.2" d="m3.5 8 3 3 6-6" />
                    </svg>
                  </span>
                  <span>Remember password</span>
                </label>
                <button type="button" class="auth-helper" @click="handleForgotPassword">
                  Forgot password?
                </button>
              </div>
            </div>

            <div v-else-if="isForgotPasswordMode" class="auth-fields space-y-[1.05rem]">
              <button type="button" class="auth-forgot-back" @click="closeForgotPasswordMode">
                Back to Login
              </button>
              <p class="auth-forgot-intro">
                Enter your email, verification code, and new password to reset your account password.
              </p>

              <label class="auth-field">
                <span class="auth-field__label">Email*</span>
                <span class="auth-input auth-input--with-leading">
                  <span class="auth-input__leading" aria-hidden="true">
                    <img src="/images/login/icom-email.svg" alt="">
                  </span>
                  <input
                    v-model="forgotForm.email"
                    type="email"
                    placeholder="Enter Email"
                    class="auth-input__control"
                  >
                </span>
              </label>

              <label class="auth-field">
                <span class="auth-field__label">Verification Code*</span>
                <span class="auth-code-row">
                  <span class="auth-input auth-input--with-leading auth-code-row__input">
                    <span class="auth-input__leading" aria-hidden="true">
                      <img src="/images/login/icon-safe.svg" alt="">
                    </span>
                    <input
                      v-model="forgotForm.code"
                      type="text"
                      inputmode="numeric"
                      autocomplete="one-time-code"
                      placeholder="Enter Code"
                      class="auth-input__control"
                    >
                  </span>
                  <button
                    type="button"
                    class="auth-code-row__button"
                    :disabled="authPending || forgotCodePending || forgotCodeCooldown > 0"
                    @click="handleSendForgotCode"
                  >
                    {{ forgotCodeButtonLabel }}
                  </button>
                </span>
              </label>

              <label class="auth-field">
                <span class="auth-field__label">New Password*</span>
                <span class="auth-input auth-input--with-leading auth-input--with-icon">
                  <span class="auth-input__leading" aria-hidden="true">
                    <img src="/images/login/icon-lock.svg" alt="">
                  </span>
                  <input
                    v-model="forgotForm.password"
                    :type="showForgotPassword ? 'text' : 'password'"
                    placeholder="Enter New Password"
                    class="auth-input__control"
                  >
                  <button type="button" class="auth-input__icon" :aria-label="showForgotPassword ? 'Hide password' : 'Show password'" :aria-pressed="showForgotPassword" @pointerdown.prevent @click="showForgotPassword = !showForgotPassword">
                    <img :src="showForgotPassword ? '/images/login/password-visible.webp' : '/images/login/password-hidden.webp'" alt="" draggable="false">
                  </button>
                </span>
              </label>
            </div>

            <div v-else class="auth-fields">
              <label class="auth-field">
                <span class="auth-field__label">Username*</span>
                <span class="auth-input auth-input--with-leading">
                  <span class="auth-input__leading" aria-hidden="true">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="7.3" r="3.2" /><path d="M5 20v-2.1a7 7 0 0 1 14 0V20" /></svg>
                  </span>
                  <input
                    v-model="registerForm.username"
                    type="text"
                    placeholder="Enter Username"
                    class="auth-input__control"
                  >
                </span>
              </label>

              <div class="auth-field auth-email-field">
                <label for="register-email" class="auth-field__label">Email*</label>
                <span class="auth-input auth-input--with-leading">
                  <span class="auth-input__leading" aria-hidden="true">
                    <img src="/images/login/icom-email.svg" alt="">
                  </span>
                  <input
                    id="register-email"
                    v-model="registerForm.email"
                    type="email"
                    inputmode="email"
                    autocomplete="email"
                    placeholder="Enter Email"
                    class="auth-input__control"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-controls="register-email-suggestions"
                    :aria-expanded="registerEmailSuggestions.length > 0"
                    :aria-activedescendant="registerEmailSuggestions.length ? `register-email-suggestion-${activeRegisterEmailSuggestionIndex}` : undefined"
                    @focus="isRegisterEmailFocused = true"
                    @blur="isRegisterEmailFocused = false"
                    @keydown="handleRegisterEmailKeydown"
                  >
                </span>
                <ul
                  v-if="registerEmailSuggestions.length"
                  id="register-email-suggestions"
                  ref="registerEmailSuggestionsRef"
                  class="auth-email-suggestions"
                  role="listbox"
                  aria-label="Email domain suggestions"
                >
                  <li
                    v-for="(suggestion, index) in registerEmailSuggestions"
                    :id="`register-email-suggestion-${index}`"
                    :key="suggestion.domain"
                    role="option"
                    :aria-selected="index === activeRegisterEmailSuggestionIndex"
                  >
                    <button
                      type="button"
                      class="auth-email-suggestion"
                      :class="{ 'auth-email-suggestion--active': index === activeRegisterEmailSuggestionIndex }"
                      tabindex="-1"
                      @pointerdown.prevent
                      @pointerup.stop.prevent="applyRegisterEmailSuggestion(suggestion.email)"
                      @click.stop.prevent="applyRegisterEmailSuggestion(suggestion.email)"
                      @mouseenter="activeRegisterEmailSuggestionIndex = index"
                    >
                      <span>{{ suggestion.email.slice(0, suggestion.email.indexOf('@')) }}</span><strong>@{{ suggestion.domain }}</strong>
                    </button>
                  </li>
                </ul>
              </div>

              <label class="auth-field">
                <span class="auth-field__label">Verification Code*</span>
                <span class="auth-code-row">
                  <span class="auth-input auth-input--with-leading auth-code-row__input">
                    <span class="auth-input__leading" aria-hidden="true">
                      <img src="/images/login/icon-safe.svg" alt="">
                    </span>
                    <input
                      v-model="registerForm.code"
                      type="text"
                      inputmode="numeric"
                      autocomplete="one-time-code"
                      placeholder="Enter Code"
                      class="auth-input__control"
                    >
                  </span>
                  <button
                    type="button"
                    class="auth-code-row__button"
                    :disabled="authPending || registerCodePending || registerCodeCooldown > 0"
                    @click="handleSendRegisterCode"
                  >
                    {{ registerCodeButtonLabel }}
                  </button>
                </span>
                <span class="auth-field__hint">
                  Didn't get the email? Check your junk or spam folder.
                </span>
              </label>

              <label class="auth-field">
                <span class="auth-field__label">Password*</span>
                <span class="auth-input auth-input--with-leading auth-input--with-icon">
                  <span class="auth-input__leading" aria-hidden="true">
                    <img src="/images/login/icon-lock.svg" alt="">
                  </span>
                  <input
                    v-model="registerForm.password"
                    :type="showRegisterPassword ? 'text' : 'password'"
                    :minlength="REGISTER_PASSWORD_MIN_LENGTH"
                    :maxlength="REGISTER_PASSWORD_MAX_LENGTH"
                    placeholder="8-20 characters"
                    class="auth-input__control"
                  >
                  <button type="button" class="auth-input__icon" :aria-label="showRegisterPassword ? 'Hide password' : 'Show password'" :aria-pressed="showRegisterPassword" @pointerdown.prevent @click="showRegisterPassword = !showRegisterPassword">
                    <img :src="showRegisterPassword ? '/images/login/password-visible.webp' : '/images/login/password-hidden.webp'" alt="" draggable="false">
                  </button>
                </span>
              </label>
            </div>

            <button
              type="submit"
              class="auth-submit"
              :class="!showLoginForm ? 'auth-submit--register' : ''"
              :disabled="authPending"
            >
              <span>{{ authPending ? 'Please wait...' : submitButtonLabel }}</span>
              <svg class="auth-submit__arrow" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h13M13 6l6 6-6 6" />
              </svg>
            </button>

            <button
              v-if="isLoginTab && !isForgotPasswordMode"
              type="button"
              class="auth-switch-action"
              @click="switchTab('register')"
            >
              REGISTER
            </button>

            <p v-else-if="!isForgotPasswordMode" class="auth-signin-copy">
              Already have an account?
              <button type="button" @click="switchTab('login')">Log In</button>
            </p>

            <div v-if="!isForgotPasswordMode" class="auth-divider">
              Or continue with
            </div>

            <div v-if="!isForgotPasswordMode" class="mt-4">
              <div
                class="auth-google-custom"
                :class="{ 'auth-google-custom--loading': !googleButtonReady }"
                :aria-busy="!googleButtonReady && !googleButtonUnavailable"
                :aria-disabled="googleButtonUnavailable"
              >
                <span class="auth-social__content auth-google-custom__content" aria-hidden="true">
                  <img src="/images/login/icon-google.svg" alt="" class="auth-social__icon">
                  <span class="auth-social__label">{{ googleButtonUnavailable ? 'Google unavailable' : googleButtonReady ? 'Google' : 'Loading Google…' }}</span>
                </span>
                <div ref="googleButtonRef" class="auth-google-button"></div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  </Transition>

  <Transition name="auth-google-lock">
    <div
      v-if="googleLoginWaiting"
      class="auth-google-lock"
      role="status"
      aria-live="polite"
      aria-label="Waiting for Google login"
    >
      <div class="auth-google-lock__panel">
        <span class="auth-google-lock__mark" aria-hidden="true">
          <span class="auth-google-lock__ring"></span>
          <img src="/images/login/icon-google.svg" alt="" class="auth-google-lock__icon">
        </span>
        <div class="auth-google-lock__text">
          <strong>Waiting for Google</strong>
          <span>Please complete the sign in to continue.</span>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.auth-modal-shell {
  min-height: 510px;
  border: 1px solid transparent;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(105deg, rgba(71, 229, 255, 0.72), rgba(125, 61, 255, 0.56), rgba(255, 43, 214, 0.64)) border-box;
  box-shadow: 0 30px 84px rgba(0, 0, 0, 0.58), 0 0 24px rgba(125, 61, 255, 0.18);
}

.auth-modal-shell--register {
  max-width: 560px;
  grid-template-columns: minmax(0, 1fr);
}

.auth-modal-shell--register .auth-modal-visual {
  display: none;
}

.auth-modal-shell--register .auth-modal-form-panel {
  padding: 24px 38px 28px;
}

.auth-modal-shell--register .auth-form {
  margin-top: 10px;
}

.auth-modal-shell--register .auth-fields {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.auth-modal-shell--register .auth-submit--register {
  margin-top: 0.95rem;
}

.auth-signin-copy {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.42rem;
  margin: 0.75rem 0 0;
  color: rgba(224, 221, 238, 0.68);
  font-size: 0.7rem;
}

.auth-signin-copy button {
  color: #68a7ff;
  font-weight: 800;
  text-decoration: underline;
  text-decoration-color: rgba(104, 167, 255, 0.36);
  text-underline-offset: 0.16rem;
}

.auth-modal-form-panel {
  background: linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98));
}

.auth-modal-visual {
  position: relative;
  min-height: 100%;
  background: #111216;
}

.auth-modal-visual img {
  object-position: center center;
  filter: saturate(1.04) contrast(1.03);
}

.auth-modal-visual::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(0, 0, 0, 0) 70%, rgba(0, 0, 0, 0.08) 100%);
}

.auth-close {
  position: absolute;
  right: 1.2rem;
  top: 1rem;
  color: #fff;
  opacity: 0.98;
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.auth-close:hover {
  opacity: 1;
  transform: scale(1.05);
}

.auth-brand,
.auth-input__leading,
.auth-submit__arrow,
.auth-switch-action {
  display: none;
}

.auth-tabs {
  border-bottom: 1px solid rgba(46, 184, 240, 0.2);
}

.auth-register-reward {
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  margin-top: 12px;
  border: 1px solid transparent;
  border-radius: 10px;
  padding: 7px 10px;
  background:
    linear-gradient(100deg, rgba(9, 22, 48, 0.92), rgba(32, 12, 53, 0.92)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.62), rgba(125, 61, 255, 0.56), rgba(255, 43, 214, 0.62)) border-box;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 0 12px rgba(125, 61, 255, 0.1);
  color: rgba(236, 242, 255, 0.84);
  font-size: 11px;
  font-weight: 700;
}

.auth-register-reward__title {
  color: rgba(255, 255, 255, 0.72);
  white-space: nowrap;
}

.auth-register-reward__coin {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #fff;
  white-space: nowrap;
}

.auth-register-reward__coin img {
  width: 21px;
  height: 21px;
  object-fit: contain;
}

.auth-register-reward__coin strong {
  font-size: 12px;
  font-weight: 900;
}

.auth-register-reward__plus {
  color: rgba(255, 255, 255, 0.42);
}

.auth-register-reward__loading {
  color: rgba(255, 255, 255, 0.52);
}

.auth-tabs__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: end;
}

.auth-tab {
  position: relative;
  padding-bottom: 1rem;
  color: rgba(255, 255, 255, 0.92);
  font-size: 0.98rem;
  font-weight: 500;
  text-align: center;
  transition: color 0.2s ease;
}

.auth-tab::after {
  content: '';
  position: absolute;
  left: 12%;
  right: 12%;
  bottom: -1px;
  height: 2px;
  background: transparent;
  transition: background-color 0.2s ease;
}

.auth-tab--active {
  color: var(--nova-accent-secondary);
}

.auth-tab--active::after {
  background: var(--nova-gradient-primary);
  box-shadow: 0 0 8px rgba(255, 43, 214, 0.26);
}

.auth-field {
  display: block;
}

.auth-email-field {
  position: relative;
  z-index: 20;
}

.auth-email-suggestions {
  position: absolute;
  top: calc(100% + 0.35rem);
  left: 0;
  z-index: 30;
  width: 100%;
  max-height: 10.5rem;
  overflow-y: auto;
  border: 1px solid transparent;
  border-radius: 0.65rem;
  padding: 0.3rem;
  background:
    linear-gradient(rgba(8, 12, 34, 0.98), rgba(17, 6, 31, 0.98)) padding-box,
    linear-gradient(103.24deg, rgba(0, 245, 255, 0.72), rgba(125, 61, 255, 0.62), rgba(255, 43, 214, 0.72)) border-box;
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.48), 0 0 18px rgba(125, 61, 255, 0.16);
  scrollbar-color: rgba(126, 250, 255, 0.58) transparent;
  scrollbar-width: thin;
}

.auth-email-suggestion {
  display: block;
  width: 100%;
  overflow: hidden;
  border-radius: 0.42rem;
  padding: 0.5rem 0.68rem;
  color: rgba(224, 232, 255, 0.78);
  font-size: 0.74rem;
  line-height: 1.15;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.auth-email-suggestion strong {
  color: #7efaff;
  font-weight: 700;
}

.auth-email-suggestion:hover,
.auth-email-suggestion--active {
  background: linear-gradient(90deg, rgba(0, 245, 255, 0.12), rgba(125, 61, 255, 0.2), rgba(255, 43, 214, 0.14));
  color: #fff;
}

.auth-field__label {
  display: block;
  margin-bottom: 0.46rem;
  color: rgba(255, 255, 255, 0.76);
  font-size: 0.6rem;
  font-weight: 500;
  letter-spacing: 0;
}

.auth-field__hint {
  display: block;
  margin-top: 0.42rem;
  color: rgba(213, 220, 242, 0.56);
  font-size: 0.6rem;
  line-height: 1.4;
  white-space: nowrap;
}

.auth-input {
  display: flex;
  width: 100%;
  height: 2.15rem;
  align-items: center;
  border: 1px solid transparent;
  border-radius: 0.55rem;
  background: rgba(17, 28, 61, 0.92);
  outline: none;
  padding: 0 0.95rem;
  color: #fff;
  font-size: 0.84rem;
  transition: background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.auth-input::placeholder,
.auth-input__control::placeholder {
  color: rgba(255, 255, 255, 0.38);
}

.auth-input:focus-within,
.auth-input:focus {
  border-color: rgba(126, 250, 255, 0.62);
  background: rgba(21, 38, 78, 0.96);
  box-shadow: 0 0 0 2px rgba(0, 245, 255, 0.08);
}

.auth-input--with-icon {
  padding-right: 0.45rem;
}

.auth-input__control {
  flex: 1;
  min-width: 0;
  background: transparent;
  color: #fff;
  font-size: 0.84rem;
  outline: none;
}

.auth-input__control:-webkit-autofill,
.auth-input__control:-webkit-autofill:hover,
.auth-input__control:-webkit-autofill:focus {
  -webkit-text-fill-color: #fff;
  caret-color: #fff;
  transition: background-color 9999s ease-out 0s;
}

.auth-input__icon {
  display: inline-flex;
  height: 1.9rem;
  width: 1.9rem;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.68);
}

.auth-code-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 6.35rem;
  align-items: center;
  gap: 0.55rem;
}

.auth-code-row__input {
  min-width: 0;
}

.auth-code-row__button {
  display: inline-flex;
  height: 2.15rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.48rem;
  background: var(--nova-gradient-primary);
  color: #fff;
  font-size: 0.72rem;
  font-weight: 800;
  line-height: 1;
  white-space: nowrap;
  box-shadow: 0 10px 18px rgba(161, 25, 255, 0.22);
  transition: filter 0.2s ease, opacity 0.2s ease, transform 0.2s ease;
}

.auth-code-row__button:hover {
  filter: brightness(1.04);
  transform: translateY(-1px);
}

.auth-code-row__button:disabled {
  cursor: not-allowed;
  background: linear-gradient(103.24deg, rgba(0, 245, 255, 0.24) 0%, rgba(125, 61, 255, 0.24) 47.62%, rgba(255, 43, 214, 0.24) 95.24%);
  opacity: 1;
  transform: none;
}

.auth-forgot-back {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  color: rgba(255, 255, 255, 0.72);
  font-size: 0.68rem;
  font-weight: 700;
  transition: color 0.2s ease, transform 0.2s ease;
}

.auth-forgot-back::before {
  content: '';
  width: 0.38rem;
  height: 0.38rem;
  margin-right: 0.42rem;
  border-left: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: rotate(45deg);
}

.auth-forgot-back:hover {
  color: #fff;
  transform: translateX(-2px);
}

.auth-forgot-intro {
  margin-top: -0.2rem;
  color: rgba(255, 255, 255, 0.56);
  font-size: 0.68rem;
  line-height: 1.45;
}

.auth-helper {
  color: rgba(255, 255, 255, 0.72);
  font-size: 0.68rem;
}

.auth-login-options {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.auth-remember {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  color: rgba(255, 255, 255, 0.72);
  cursor: pointer;
  font-size: 0.68rem;
  line-height: 1;
  user-select: none;
}

.auth-remember__input {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
}

.auth-remember__box {
  display: inline-flex;
  height: 0.92rem;
  width: 0.92rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(255, 255, 255, 0.26);
  border-radius: 0.24rem;
  background: rgba(255, 255, 255, 0.08);
  color: transparent;
  transition: background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
}

.auth-remember__box svg {
  height: 0.68rem;
  width: 0.68rem;
}

.auth-remember__input:checked + .auth-remember__box {
  border-color: rgba(126, 250, 255, 0.8);
  background: var(--nova-gradient-primary);
  box-shadow: 0 0 0 2px rgba(0, 245, 255, 0.08);
  color: white;
}

.auth-remember:hover {
  color: rgba(255, 255, 255, 0.9);
}

.auth-submit {
  margin-top: auto;
  display: inline-flex;
  width: 100%;
  height: 2.95rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.6rem;
  background: var(--nova-gradient-primary);
  color: #fff;
  font-size: 0.98rem;
  font-weight: 800;
  box-shadow: 0 10px 24px rgba(125, 61, 255, 0.3);
  transition: transform 0.2s ease, filter 0.2s ease;
}

.auth-submit--register {
  margin-top: 2.1rem;
}

.auth-submit:hover {
  filter: brightness(1.04);
  transform: translateY(-1px);
}

.auth-submit:disabled,
.auth-social:disabled {
  cursor: not-allowed;
  opacity: 1;
  transform: none;
}

.auth-submit:disabled {
  background: linear-gradient(103.24deg, rgba(0, 245, 255, 0.24) 0%, rgba(125, 61, 255, 0.24) 47.62%, rgba(255, 43, 214, 0.24) 95.24%);
}

.auth-social:disabled {
  background: rgba(255, 255, 255, 0.018);
}

.auth-divider {
  margin-top: 1.15rem;
  text-align: center;
  color: rgba(255, 255, 255, 0.8);
  font-size: 0.86rem;
}

.auth-social {
  display: inline-flex;
  width: 100%;
  height: 2.55rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.58rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  padding: 0 0.75rem;
  color: #fff;
  font-size: 0.92rem;
  font-weight: 700;
  transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.auth-social:hover {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.28);
  transform: translateY(-1px);
}

.auth-google-custom {
  position: relative;
  display: flex;
  width: 100%;
  height: 2.55rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.58rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: #fff;
  overflow: hidden;
  transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}

.auth-google-mobile {
  appearance: none;
  cursor: pointer;
}

.auth-google-mobile:disabled {
  cursor: not-allowed;
  background: rgba(255, 255, 255, 0.018);
  opacity: 1;
  transform: none;
}

.auth-google-custom:hover {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.28);
  transform: translateY(-1px);
}

.auth-google-custom--loading {
  cursor: wait;
  border-color: rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.018);
  opacity: 1;
}

.auth-google-custom--loading:hover {
  transform: none;
}

.auth-google-custom__content {
  pointer-events: none;
}

.auth-google-button {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0.02;
}

.auth-google-custom--loading .auth-google-button {
  pointer-events: none;
}

.auth-google-button :deep(div[role='button']) {
  width: 100% !important;
  max-width: none;
  height: 2.55rem !important;
  cursor: pointer !important;
}

.auth-google-button :deep(iframe) {
  width: 100% !important;
  max-width: none !important;
  cursor: pointer !important;
}

.auth-social__content {
  display: grid;
  width: min(7.1rem, 100%);
  grid-template-columns: 1.2rem minmax(0, 1fr);
  align-items: center;
  column-gap: 0.62rem;
}

.auth-social__icon {
  width: 1.2rem;
  height: 1.2rem;
  flex-shrink: 0;
  object-fit: contain;
}

.auth-social__label {
  min-width: 0;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.auth-google-lock {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: rgba(1, 3, 12, 0.76);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  cursor: wait;
  touch-action: none;
}

.auth-google-lock__panel {
  position: relative;
  display: grid;
  min-width: min(20rem, calc(100vw - 3rem));
  grid-template-columns: 2.4rem minmax(0, 1fr);
  align-items: center;
  gap: 0.9rem;
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: 0.85rem;
  padding: 1rem 1.1rem;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(105deg, rgba(71, 229, 255, 0.72), rgba(125, 61, 255, 0.56), rgba(255, 43, 214, 0.64)) border-box;
  box-shadow: 0 24px 70px rgba(0, 0, 0, 0.5), 0 0 24px rgba(125, 61, 255, 0.18);
  color: #fff;
}

.auth-google-lock__panel::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(110deg, transparent 0%, rgba(255, 255, 255, 0.09) 45%, transparent 58%);
  transform: translateX(-120%);
  animation: auth-google-lock-sheen 1.9s ease-in-out infinite;
}

.auth-google-lock__icon {
  position: relative;
  z-index: 1;
  width: 2.1rem;
  height: 2.1rem;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.96);
  padding: 0.38rem;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.28);
}

.auth-google-lock__mark {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 2.72rem;
  height: 2.72rem;
  align-items: center;
  justify-content: center;
}

.auth-google-lock__ring {
  position: absolute;
  inset: 0;
  width: 2.72rem;
  height: 2.72rem;
  border-radius: 50%;
  border: 2px solid rgba(126, 250, 255, 0.18);
  border-top-color: var(--nova-accent-secondary);
  transform: rotate(0deg);
  animation: auth-google-lock-spin 0.86s linear infinite;
}

.auth-google-lock__text {
  position: relative;
  z-index: 1;
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.16rem;
}

.auth-google-lock__text strong {
  font-size: 0.96rem;
  font-weight: 850;
  letter-spacing: 0.01em;
}

.auth-google-lock__text span {
  color: rgba(255, 255, 255, 0.66);
  font-size: 0.74rem;
  font-weight: 650;
}

.auth-google-lock-enter-active,
.auth-google-lock-leave-active {
  transition: opacity 0.18s ease;
}

.auth-google-lock-enter-active .auth-google-lock__panel,
.auth-google-lock-leave-active .auth-google-lock__panel {
  transition: transform 0.22s cubic-bezier(0.2, 0.9, 0.2, 1), opacity 0.18s ease;
}

.auth-google-lock-enter-from,
.auth-google-lock-leave-to {
  opacity: 0;
}

.auth-google-lock-enter-from .auth-google-lock__panel,
.auth-google-lock-leave-to .auth-google-lock__panel {
  opacity: 0;
  transform: translateY(0.5rem) scale(0.97);
}

@keyframes auth-google-lock-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes auth-google-lock-sheen {
  0% {
    transform: translateX(-120%);
  }

  52%,
  100% {
    transform: translateX(120%);
  }
}

@media (max-width: 1000px) {
  .auth-modal-backdrop {
    align-items: flex-start;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior-y: contain;
    padding: max(12px, env(safe-area-inset-top)) 16px max(12px, env(safe-area-inset-bottom));
    background: rgba(1, 2, 12, 0.76);
    scroll-padding-block: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-bottom));
    scrollbar-color: rgba(126, 250, 255, 0.42) transparent;
    scrollbar-gutter: stable;
    scrollbar-width: thin;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    -webkit-overflow-scrolling: touch;
  }

  .auth-modal-shell {
    position: relative;
    min-height: auto;
    width: min(100%, 22rem);
    max-width: none;
    max-height: none;
    flex: 0 0 auto;
    margin-block: auto;
    overflow: hidden;
    border: 2px solid transparent;
    border-radius: 1.35rem;
    background:
      linear-gradient(112deg, rgba(6, 9, 30, 0.975), rgba(17, 5, 29, 0.975)) padding-box,
      linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%) border-box;
    box-shadow:
      -7px 0 17px rgba(0, 229, 255, 0.32),
      8px 0 20px rgba(255, 43, 214, 0.36),
      0 20px 55px rgba(0, 0, 0, 0.62);
    scrollbar-width: none;
  }

  .auth-modal-backdrop::-webkit-scrollbar {
    width: 4px;
  }

  .auth-modal-backdrop::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: rgba(126, 250, 255, 0.38);
  }

  .auth-modal-shell--register .auth-modal-form-panel {
    padding: 1.1rem 0.82rem 1.15rem;
  }

  .auth-modal-shell::after {
    content: '';
    position: absolute;
    z-index: 4;
    inset: 7px;
    border: 1px solid rgba(91, 95, 153, 0.38);
    border-radius: 0.98rem;
    pointer-events: none;
  }

  .auth-modal-shell::-webkit-scrollbar {
    display: none;
  }

  .auth-modal-form-panel {
    min-width: 0;
    padding: 1.55rem 0.82rem 1.2rem;
    background:
      radial-gradient(circle at 100% 34%, rgba(255, 43, 214, 0.085), transparent 39%),
      linear-gradient(112deg, rgba(6, 9, 30, 0.975), rgba(17, 5, 29, 0.975));
  }

  .auth-close {
    display: none;
  }

  .auth-brand {
    display: flex;
    align-items: center;
    flex-direction: column;
    gap: 0.62rem;
  }

  .auth-brand__logo {
    width: clamp(7.8rem, 38vw, 9rem);
    height: auto;
    object-fit: contain;
  }

  .auth-brand__intro {
    color: rgba(209, 205, 225, 0.72);
    font-size: clamp(0.58rem, 2.85vw, 0.68rem);
    line-height: 1.35;
    text-align: center;
  }

  .auth-tabs {
    display: none;
  }

  .auth-form {
    margin-top: 1rem;
  }

  .auth-fields {
    display: flex;
    flex-direction: column;
    gap: 0.62rem;
  }

  .auth-fields > * + * {
    margin-top: 0 !important;
  }

  .auth-field__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .auth-email-suggestion {
    min-height: 44px;
    padding: 0.7rem 0.75rem;
    touch-action: manipulation;
  }

  .auth-input {
    height: 2.68rem;
    border: 1px solid transparent;
    border-radius: 0.72rem;
    padding: 0 0.78rem;
    background:
      linear-gradient(rgba(5, 7, 25, 0.96), rgba(5, 7, 25, 0.96)) padding-box,
      linear-gradient(97deg, rgba(0, 213, 255, 0.92), rgba(93, 67, 255, 0.76) 52%, rgba(255, 43, 214, 0.9)) border-box;
    box-shadow: inset 0 0 14px rgba(2, 10, 30, 0.38);
  }

  .auth-input:focus-within,
  .auth-input:focus {
    border-color: transparent;
    background:
      linear-gradient(rgba(8, 10, 34, 0.98), rgba(8, 10, 34, 0.98)) padding-box,
      linear-gradient(97deg, #00f5ff, #7d3dff 52%, #ff2bd6) border-box;
    box-shadow: 0 0 0 2px rgba(46, 184, 240, 0.08), 0 0 14px rgba(125, 61, 255, 0.13);
  }

  .auth-input--with-leading {
    gap: 0.72rem;
  }

  .auth-input__leading {
    display: inline-flex;
    width: 1.28rem;
    height: 1.28rem;
    flex: 0 0 1.28rem;
    align-items: center;
    justify-content: center;
    color: #c5d9f5;
  }

  .auth-input__leading svg {
    width: 100%;
    height: 100%;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.65;
  }

  .auth-input__leading img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .auth-login-options {
    min-height: 1.2rem;
    align-items: center;
    gap: 0.45rem;
    margin-top: 0.72rem;
  }

  .auth-remember,
  .auth-helper {
    color: rgba(232, 229, 244, 0.82);
    font-size: clamp(0.55rem, 2.8vw, 0.65rem);
    white-space: nowrap;
  }

  .auth-remember {
    gap: 0.48rem;
  }

  .auth-remember__box {
    width: 1rem;
    height: 1rem;
    border-color: rgba(215, 222, 245, 0.76);
    border-radius: 0.18rem;
    background: transparent;
  }

  .auth-input,
  .auth-input__control {
    font-size: clamp(0.72rem, 3.6vw, 0.86rem);
  }

  .auth-submit {
    position: relative;
    height: 2.75rem;
    margin-top: 1.08rem;
    border: 1.2px solid rgba(242, 248, 255, 0.9);
    border-radius: 0.72rem;
    background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
    font-size: clamp(0.76rem, 3.7vw, 0.9rem);
    font-weight: 800;
    text-transform: uppercase;
    box-shadow:
      0 0 11px rgba(166, 51, 255, 0.48),
      0 -1px 3px rgba(255, 255, 255, 0.32) inset,
      0 5px 11px rgba(0, 0, 0, 0.36);
  }

  .auth-submit--register {
    margin-top: 1.08rem;
  }

  .auth-submit__arrow {
    position: absolute;
    right: 0.9rem;
    display: block;
    width: 1.18rem;
    height: 1.18rem;
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 2;
  }

  .auth-submit:disabled .auth-submit__arrow {
    opacity: 0.58;
  }

  .auth-switch-action {
    display: inline-flex;
    width: 100%;
    height: 2.75rem;
    align-items: center;
    justify-content: center;
    margin-top: 0.62rem;
    border: 1px solid transparent;
    border-radius: 0.72rem;
    background:
      linear-gradient(rgba(5, 6, 23, 0.96), rgba(5, 6, 23, 0.96)) padding-box,
      linear-gradient(96deg, rgba(160, 41, 255, 0.9), rgba(255, 43, 214, 0.76)) border-box;
    color: #fff;
    font-size: clamp(0.76rem, 3.7vw, 0.9rem);
    font-weight: 800;
    transition: transform 0.18s ease, filter 0.18s ease;
  }

  .auth-switch-action:active {
    filter: brightness(1.08);
    transform: scale(0.99);
  }

  .auth-divider {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 0.8rem;
    margin-top: 0.98rem;
    color: rgba(197, 194, 216, 0.72);
    font-size: clamp(0.48rem, 2.35vw, 0.58rem);
    line-height: 1;
    white-space: nowrap;
  }

  .auth-divider::before,
  .auth-divider::after {
    content: '';
    height: 1px;
    background: rgba(148, 163, 204, 0.42);
  }

  .auth-code-row {
    grid-template-columns: minmax(0, 1fr) minmax(5.35rem, 30%);
    gap: 0.72rem;
  }

  .auth-code-row__button {
    height: 2.68rem;
    border: 1px solid rgba(235, 248, 255, 0.72);
    border-radius: 0.72rem;
    background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
    font-size: clamp(0.72rem, 3.5vw, 0.84rem);
    font-weight: 600;
    text-transform: lowercase;
    box-shadow: 0 0 9px rgba(166, 51, 255, 0.3), 0 -1px 3px rgba(255, 255, 255, 0.22) inset;
  }

  .auth-forgot-intro,
  .auth-helper {
    font-size: clamp(0.55rem, 2.8vw, 0.65rem);
  }

  .auth-social,
  .auth-google-custom,
  .auth-google-button :deep(div[role='button']) {
    height: 2.75rem !important;
  }

  .auth-google-custom {
    margin-top: -0.12rem;
    border-color: rgba(82, 101, 159, 0.72);
    border-radius: 0.72rem;
    background: rgba(4, 8, 25, 0.78);
  }

  .auth-google-custom:hover {
    border-color: rgba(111, 136, 201, 0.86);
    background: rgba(8, 13, 34, 0.9);
    transform: none;
  }

  .auth-social__content {
    width: min(6.8rem, 100%);
    grid-template-columns: 1.15rem minmax(0, 1fr);
    column-gap: 0.62rem;
  }

  .auth-social__icon {
    width: 1.15rem;
    height: 1.15rem;
  }

  .auth-social__label {
    font-size: clamp(0.75rem, 3.7vw, 0.9rem);
    font-weight: 500;
  }

  .auth-modal-form-panel > .auth-form > .mt-4 {
    margin-top: 0.78rem;
  }

  .auth-modal-shell--forgot .auth-brand {
    margin-bottom: 0.2rem;
  }

  .auth-modal-shell--forgot .auth-submit {
    margin-top: 1rem;
  }

  @media (max-height: 620px) {
    .auth-modal-shell {
      align-self: center;
    }

    .auth-modal-form-panel {
      padding-top: 1.1rem;
      padding-bottom: 1rem;
    }

    .auth-brand {
      gap: 0.35rem;
    }

    .auth-brand__logo {
      width: 7.2rem;
    }

    .auth-form {
      margin-top: 0.7rem;
    }
  }
}
</style>
