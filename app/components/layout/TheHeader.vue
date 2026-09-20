<script setup lang="ts">
import { MAIL_ENABLED } from '~/constants/mail'
import { DEFAULT_VIP_TIER_LIST } from '~/config/vip'
import type { HeaderWalletType } from '~/composables/useHeaderWallet'

const { authUserKey, logout, user } = useAuth()
const brand = useBrand()
const { hasClaimedInstallReward, playerVip, playerVipUserKey } = usePlayerHall()
const { remoteConfig } = useRemoteConfig()
const { requestAuth } = useSignupAction()
const { openAuthModal } = useAuthModal()
const { toast } = useToast()
const { $openSupportChat } = useNuxtApp()
const { activeWallet, currentWalletBalance, walletBalances, setActiveWallet, toggleWallet } = useHeaderWallet()
const { installApp } = useInstallAppAction()
const { isInstalled: isPwaInstalled, refreshInstalledState } = usePwaInstall()
const { packageConfig } = useGameConfig()
const { setPageScrollLocked } = usePageScrollLock()
const { openGameSearchModal } = useGameSearchModal()
const route = useRoute()
const { toggle: toggleSidebar } = useSidebar()

const hasMounted = ref(false)

// Persisted auth is restored after Nuxt starts hydrating. Keep the first client
// render on the same guest branch as SSR, then reveal the signed-in header.
const isLoggedIn = computed(() => hasMounted.value && Boolean(user.value))
const walletSwitchOptions = computed(() => ['GC', 'SC'] as const)
const visibleWalletType = computed(() => activeWallet.value)
const visibleWalletBalance = computed(() => currentWalletBalance.value)
const visibleWalletBalanceLengthClass = computed(() => {
  const digitLength = String(visibleWalletBalance.value).replace(/\D/g, '').length
  if (digitLength > 12) return 'header-balance--very-long'
  if (digitLength > 9) return 'header-balance--long'
  return ''
})
const visibleWalletAccentColor = computed(() => {
  if (visibleWalletType.value === 'GC') return '#FDD015'
  if (visibleWalletType.value === 'SC') return '#68EE4F'
  return '#C774FF'
})
const headerBalanceReelDigits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
// 余额拆成单字符：数字走 0-9 两段滚轮滚到目标位，逗号/小数点保持静止。
// key 只带位置和目标字符，轮询里没变的数字不会重播动画。
function buildWalletBalanceChars(value: string) {
  return String(value).split('').map((char, index) => ({
    char,
    digitOffset: /\d/.test(char) ? Number(char) + 10 : 0,
    id: `${index}-${char}`,
    index,
    isDigit: /\d/.test(char),
    rollDelay: `${Math.min(index, 7) * 26}ms`,
  }))
}
function getWalletBalanceSizeClass(value: string) {
  const digitLength = String(value).replace(/\D/g, '').length
  if (digitLength > 12) return 'header-currency-tab__amount--very-long'
  if (digitLength > 9) return 'header-currency-tab__amount--long'
  return ''
}
const walletBalanceChars = computed(() => ({
  GC: { chars: buildWalletBalanceChars(walletBalances.value.GC), sizeClass: getWalletBalanceSizeClass(walletBalances.value.GC) },
  SC: { chars: buildWalletBalanceChars(walletBalances.value.SC), sizeClass: getWalletBalanceSizeClass(walletBalances.value.SC) },
}))
// Replay only the newly selected wallet's digits; unchanged polling stays still.
const walletReelVersion = reactive<Record<string, number>>({ GC: 0, SC: 0 })
watch(activeWallet, currency => {
  walletReelVersion[currency] = (walletReelVersion[currency] ?? 0) + 1
})
const showLogoutConfirm = ref(false)
const logoutConfirmRef = ref<HTMLElement | null>(null)
const isLogoutPending = ref(false)
const accountMenuRef = ref<HTMLElement | null>(null)
const showAccountMenu = ref(false)
const supportChatPending = ref(false)
const { counts: mailCounts, openMailBox } = usePlayerMail()
const mailNotificationCount = computed(() => MAIL_ENABLED ? Math.max(mailCounts.value.unread, mailCounts.value.claimable) : 0)
const mailNotificationLabel = computed(() => mailNotificationCount.value > 99 ? '99+' : String(mailNotificationCount.value))
const supportUnreadCount = useState('support-chat-unread-count', () => 0)
const supportUnreadLabel = computed(() => supportUnreadCount.value > 99 ? '99+' : String(supportUnreadCount.value))
const accountNotificationCount = computed(() => Math.max(0, supportUnreadCount.value) + mailNotificationCount.value)
const accountNotificationLabel = computed(() => accountNotificationCount.value > 99 ? '99+' : String(accountNotificationCount.value))
const walletSwitchMotion = ref<'to-end' | 'to-start' | null>(null)
let walletSwitchMotionTimer: ReturnType<typeof setTimeout> | null = null

const vipTierList = computed(() => remoteConfig.value.vipTierList.length ? remoteConfig.value.vipTierList : DEFAULT_VIP_TIER_LIST)
const currentUserVipKey = computed(() => authUserKey.value)
const hasLoadedCurrentVipInfo = computed(() => Boolean(
  currentUserVipKey.value &&
  playerVipUserKey.value === currentUserVipKey.value &&
  typeof playerVip.value?.lv === 'number',
))
const currentVipLevel = computed(() => {
  const level = hasLoadedCurrentVipInfo.value ? playerVip.value?.lv ?? 0 : null
  if (level === null) return null
  const tier = vipTierList.value.find(item => item.level === level) ?? vipTierList.value[0]
  return { level, name: tier?.name ?? '', titleColor: tier?.titleColor ?? '#FFD269' }
})

const currentLevelIcon = computed(() => {
  if (!currentVipLevel.value) return ''
  const level = Math.min(9, Math.max(0, Math.trunc(currentVipLevel.value.level)))
  return `/images/vip/level-icon/v${level + 1}.webp`
})
const currentVipLabel = computed(() => {
  if (!currentVipLevel.value) return 'VIP'
  const level = Math.min(9, Math.max(0, Math.trunc(currentVipLevel.value.level)))
  return `VIP ${level + 1}`
})
const showDesktopInstallButton = computed(() => !hasMounted.value || !isPwaInstalled.value)
const installRewardBadgeLabel = computed(() => {
  const reward = Number(packageConfig.value.installReward)
  if (!Number.isFinite(reward) || reward <= 0) return ''
  const amount = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(reward)
  return `+${amount} SC`
})
const showInstallRewardBadge = computed(() => (
  hasMounted.value
  && !isPwaInstalled.value
  && !hasClaimedInstallReward.value
  && Boolean(installRewardBadgeLabel.value)
))
const headerLinks = [
  { label: 'Home', path: '/' },
  { label: 'Games', path: '/games' },
  { label: 'Redeem', path: '/redeem' },
  { label: 'Buy', path: '/recharge' },
  { label: 'VIP', path: '/vip' },
  { label: 'Promos', path: '/promotions' },
] as const

function isHeaderLinkActive(path: typeof headerLinks[number]['path']) {
  if (path === '/') return route.path === '/'
  if (path === '/recharge') {
    return route.path === '/recharge'
      || route.path.startsWith('/recharge/')
      || route.path === '/purchase-history'
      || route.path.startsWith('/purchase-history/')
  }
  return route.path === path || route.path.startsWith(`${path}/`)
}

function centerHeaderNavLink(event: MouseEvent) {
  const link = event.currentTarget as HTMLElement | null
  const nav = link?.closest<HTMLElement>('.nova-header-nav')
  if (!link || !nav || nav.scrollWidth <= nav.clientWidth) return

  const linkRect = link.getBoundingClientRect()
  const navRect = nav.getBoundingClientRect()
  const targetLeft = nav.scrollLeft
    + linkRect.left - navRect.left
    - (nav.clientWidth - linkRect.width) / 2
  const maxScrollLeft = nav.scrollWidth - nav.clientWidth

  nav.scrollTo({
    behavior: 'smooth',
    left: Math.max(0, Math.min(targetLeft, maxScrollLeft)),
  })
}

function handleLoginClick() {
  requestAuth(() => {
    openAuthModal('login')
  })
}

function handleSignupClick() {
  requestAuth(() => {
    openAuthModal('register')
  })
}

const headerWalletSwitchStyle = computed(() => ({
  '--header-wallet-active-triangle': visibleWalletAccentColor.value,
  '--header-wallet-switch-glow': visibleWalletType.value === 'GC'
    ? 'rgba(253, 208, 21, 0.18)'
    : visibleWalletType.value === 'SC'
      ? 'rgba(104, 238, 79, 0.18)'
      : 'rgba(199, 116, 255, 0.18)',
}))

function getWalletIcon(walletType: HeaderWalletType) {
  if (walletType === 'GC') return '/icons/icon-gc.webp'
  if (walletType === 'SC') return '/icons/icon-sc.webp'
  return '/icons/icon-sc.webp'
}

async function goToRecharge() {
  await navigateTo('/recharge')
}

function toggleVisibleWallet() {
  walletSwitchMotion.value = visibleWalletType.value === walletSwitchOptions.value[0] ? 'to-end' : 'to-start'
  if (walletSwitchMotionTimer) clearTimeout(walletSwitchMotionTimer)
  walletSwitchMotionTimer = setTimeout(() => {
    walletSwitchMotion.value = null
    walletSwitchMotionTimer = null
  }, 560)
  toggleWallet(walletSwitchOptions.value)
}

async function handleBrandClick() {
  if (route.path === '/') {
    window.scrollTo({ behavior: 'smooth', top: 0 })
    return
  }

  await navigateTo('/')
}

function openLogoutConfirm() {
  showAccountMenu.value = false
  showLogoutConfirm.value = true
}

function toggleAccountMenu() {
  showAccountMenu.value = !showAccountMenu.value
}

function closeAccountMenu() {
  showAccountMenu.value = false
}

function handleHeaderPointerDown(event: PointerEvent) {
  if (!showAccountMenu.value) return
  if (accountMenuRef.value?.contains(event.target as Node | null)) return
  closeAccountMenu()
}

async function openHeaderSupportChat() {
  if (supportChatPending.value) return
  closeAccountMenu()

  if (!authUserKey.value) {
    openAuthModal('register')
    return
  }

  supportChatPending.value = true
  try {
    await $openSupportChat()
  } catch (error) {
    toast(error instanceof Error ? error.message : 'Support chat is unavailable. Please try again later.', 'error')
  } finally {
    supportChatPending.value = false
  }
}

function closeLogoutConfirm() {
  if (isLogoutPending.value) return
  showLogoutConfirm.value = false
}

async function confirmLogout() {
  try {
    isLogoutPending.value = true
    await logout()
    showLogoutConfirm.value = false
    toast('Signed out successfully.', 'success')
  } catch (error) {
    showLogoutConfirm.value = false
    toast(error instanceof Error ? `${error.message} You have been signed out on this device.` : 'You have been signed out on this device.', 'error')
  } finally {
    isLogoutPending.value = false
  }
}

function handleLogoutEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  closeAccountMenu()
  closeLogoutConfirm()
}

watch(showLogoutConfirm, visible => {
  setPageScrollLocked(visible)
})

// Esc、焦点陷阱与浏览器返回键统一处理。
useModalLayer({
  isOpen: () => showLogoutConfirm.value,
  panel: logoutConfirmRef,
  onClose: closeLogoutConfirm,
})

watch(walletSwitchOptions, options => {
  if ((options as readonly HeaderWalletType[]).includes(activeWallet.value)) return
  setActiveWallet(options[0])
}, { immediate: true })

watch(() => route.fullPath, closeAccountMenu)

onMounted(() => {
  if (!import.meta.client) return
  hasMounted.value = true
  void refreshInstalledState()
  document.addEventListener('pointerdown', handleHeaderPointerDown)
  window.addEventListener('keydown', handleLogoutEscape)
})

onUnmounted(() => {
  if (!import.meta.client) return
  document.removeEventListener('pointerdown', handleHeaderPointerDown)
  window.removeEventListener('keydown', handleLogoutEscape)
  if (walletSwitchMotionTimer) clearTimeout(walletSwitchMotionTimer)
  walletSwitchMotionTimer = null
  setPageScrollLocked(false)
})
</script>

<template>
  <header
    class="desktop-header fixed top-3 z-[70] hidden h-[76px] items-center justify-between px-3 backdrop-blur-xl transition-[left,right] duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] min-[1001px]:flex lg:px-5"
  >
    <template v-if="isLoggedIn">
      <div key="wallet-left" class="nova-header-left flex min-w-0 items-center gap-2 xl:gap-4">
        <button type="button" class="header-entry header-brand-button" style="--header-entry-delay: 70ms" :aria-label="`${brand.name} home`" @click="handleBrandClick">
          <picture class="header-brand-picture">
            <source media="(min-width: 1201px)" :srcset="brand.assets.logoWordmark" />
            <img :src="brand.assets.logoMark" alt="" class="header-brand-logo" />
          </picture>
        </button>
        <div class="header-design-tools">
          <button type="button" class="header-design-tool" aria-label="Toggle navigation" @click="toggleSidebar()">
            <img src="/images/header/menu.webp" alt="" />
          </button>
          <span class="header-design-install-wrap">
            <button type="button" class="header-design-tool header-design-tool--install" data-pwa-install-origin :aria-label="installRewardBadgeLabel ? `Install app and get ${installRewardBadgeLabel}` : 'Install app'" @click="installApp()">
              <img src="/icons/icon-download.svg" alt="" />
            </button>
            <span v-if="showInstallRewardBadge" class="install-reward-badge install-reward-badge--design" aria-hidden="true">
              <span>{{ installRewardBadgeLabel }}</span>
            </span>
          </span>
        </div>
        <nav class="nova-header-nav" aria-label="Primary navigation">
          <NuxtLink
            v-for="link in headerLinks"
            :key="link.path"
            :to="link.path"
            class="nova-header-nav__link"
            :class="{ 'nova-header-nav__link--active': isHeaderLinkActive(link.path) }"
            @click="centerHeaderNavLink"
          >
            {{ link.label }}
          </NuxtLink>
        </nav>
      </div>

      <div key="wallet-actions" class="header-actions nova-header-actions flex items-center gap-2">
        <button type="button" class="nova-header-search" aria-label="Search games" @click="openGameSearchModal">
          <img src="/icons/icon-search.webp" alt="" />
          <span>Search games</span>
        </button>

        <div class="header-currency-bar" :class="`header-currency-bar--${activeWallet.toLowerCase()}`" data-currency-tutorial-target="wallets" role="group" aria-label="Wallet currency">
          <button
            v-for="currency in walletSwitchOptions"
            :key="currency"
            type="button"
            class="header-currency-tab"
            :class="{ 'header-currency-tab--active': activeWallet === currency }"
            :aria-pressed="activeWallet === currency"
            :aria-label="`${currency} balance ${walletBalances[currency]}`"
            :data-wallet-fly-target="currency"
            data-wallet-fly-tab="true"
            @click="setActiveWallet(currency)"
          >
            <span class="header-currency-symbol"><img :src="getWalletIcon(currency)" alt=""><span class="header-currency-tab__code">{{ currency }}</span></span>
            <span class="header-currency-tab__amount" :class="walletBalanceChars[currency].sizeClass" :title="walletBalances[currency]" :data-wallet-fly-target="currency" data-wallet-fly-value="true">
              <span
                v-for="item in walletBalanceChars[currency].chars"
                :key="item.id"
                class="header-currency-reel__char"
                :class="item.isDigit ? 'header-currency-reel__char--digit' : 'header-currency-reel__char--symbol'"
              >
                <span
                  v-if="item.isDigit"
                  :key="walletReelVersion[currency]"
                  class="header-currency-reel__digit-reel"
                  :style="{ '--digit-offset': String(item.digitOffset), '--roll-delay': item.rollDelay }"
                >
                  <span v-for="(digit, digitIndex) in headerBalanceReelDigits" :key="digitIndex" class="header-currency-reel__digit">{{ digit }}</span>
                </span>
                <template v-else>{{ item.char }}</template>
              </span>
            </span>
          </button>
        </div>

        <button type="button" class="header-design-buy" @click="goToRecharge">
          <img src="/images/header/shop.webp" alt="" />
          <span>BUY</span>
        </button>

        <span v-if="showDesktopInstallButton" class="header-entry header-install-wrap header-install-wrap--icon inline-flex" style="--header-entry-delay: 450ms">
          <button type="button" class="header-icon-button header-install-icon-button" data-pwa-install-origin :aria-label="installRewardBadgeLabel ? `Install app and get ${installRewardBadgeLabel}` : 'Install app'" @click="installApp()">
            <img src="/icons/icon-download.svg" alt="" class="header-install-icon-button__icon" />
          </button>
          <span v-if="showInstallRewardBadge" class="install-reward-badge install-reward-badge--compact" aria-hidden="true">
            <span>{{ installRewardBadgeLabel }}</span>
          </span>
        </span>

        <div ref="accountMenuRef" class="header-entry header-account-menu" style="--header-entry-delay: 580ms">
          <button
            type="button"
            class="header-account-trigger"
            :class="{ 'header-account-trigger--active': showAccountMenu }"
            aria-label="Open account menu"
            aria-haspopup="menu"
            :aria-expanded="showAccountMenu"
            @click="toggleAccountMenu"
          >
            <img :src="currentLevelIcon || '/images/header/account/profile.svg'" alt="" class="header-account-trigger__image" />
            <span class="header-account-trigger__label">My Profile</span>
            <img src="/images/header/account/dropdown.webp" alt="" class="header-account-trigger__arrow" />
            <span v-if="accountNotificationCount > 0" class="header-account-trigger__badge" aria-label="Account notifications">{{ accountNotificationLabel }}</span>
          </button>

          <Transition name="header-account-menu">
            <div v-if="showAccountMenu" class="header-account-dropdown" role="menu" aria-label="Account menu">
              <NuxtLink to="/profile" class="header-account-dropdown__item" role="menuitem" @click="closeAccountMenu">
                <img src="/images/header/account/profile.svg" alt="" />
                <span>Profile</span>
              </NuxtLink>
              <button v-if="MAIL_ENABLED" type="button" class="header-account-dropdown__item" role="menuitem" @click="closeAccountMenu(); openMailBox()">
                <img src="/images/header/account/email.svg" alt="" />
                <span>Email</span>
                <span v-if="mailNotificationCount > 0" class="header-account-dropdown__badge">{{ mailNotificationLabel }}</span>
              </button>
              <button
                type="button"
                class="header-account-dropdown__item"
                role="menuitem"
                :disabled="supportChatPending"
                @click="openHeaderSupportChat"
              >
                <img src="/images/header/account/support.svg" alt="" />
                <span>{{ supportChatPending ? 'Opening...' : 'Support' }}</span>
                <span v-if="supportUnreadCount > 0" class="header-account-dropdown__badge">{{ supportUnreadLabel }}</span>
              </button>
              <button type="button" class="header-account-dropdown__item header-account-dropdown__item--logout" role="menuitem" @click="openLogoutConfirm">
                <img src="/images/header/account/logout.svg" alt="" />
                <span>Sign out</span>
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </template>

    <template v-else>
      <div key="guest-left" class="nova-header-left flex min-w-0 items-center gap-2 xl:gap-4">
        <NuxtLink to="/" class="header-entry guest-brand min-w-0" style="--header-entry-delay: 80ms">
          <picture class="header-brand-picture">
            <source media="(min-width: 1201px)" :srcset="brand.assets.logoWordmark" />
            <img :src="brand.assets.logoMark" :alt="brand.name" class="header-brand-logo header-brand-logo--guest" />
          </picture>
        </NuxtLink>
        <div class="header-design-tools">
          <button type="button" class="header-design-tool" aria-label="Toggle navigation" @click="toggleSidebar()">
            <img src="/images/header/menu.webp" alt="" />
          </button>
        </div>
        <nav class="nova-header-nav" aria-label="Primary navigation">
          <NuxtLink
            v-for="link in headerLinks"
            :key="link.path"
            :to="link.path"
            class="nova-header-nav__link"
            :class="{ 'nova-header-nav__link--active': isHeaderLinkActive(link.path) }"
            @click="centerHeaderNavLink"
          >
            {{ link.label }}
          </NuxtLink>
        </nav>
      </div>

      <div key="guest-actions" class="header-actions nova-header-actions nova-header-actions--guest flex items-center gap-2">
        <button type="button" class="header-entry guest-action guest-action--login" style="--header-entry-delay: 230ms" @click="handleLoginClick">
          Log In
        </button>
        <button type="button" class="header-entry guest-action guest-action--register" style="--header-entry-delay: 310ms" @click="handleSignupClick">
          Sign Up
        </button>
      </div>
    </template>
  </header>

  <Teleport to="body">
    <Transition name="app-modal" appear>
      <div
        v-if="showLogoutConfirm"
        class="pb-dialog-backdrop fixed inset-0 z-[95] flex items-center justify-center bg-black/62 px-4 backdrop-blur-[10px]"
        @click.self="closeLogoutConfirm"
      >
        <div ref="logoutConfirmRef" class="logout-confirm-panel app-modal-motion" role="dialog" aria-modal="true" aria-labelledby="logout-confirm-title">
          <button
            type="button"
            class="logout-confirm-close"
            aria-label="Close sign-out confirmation"
            :disabled="isLogoutPending"
            @click="closeLogoutConfirm"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" class="h-4 w-4">
              <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.8" d="M7 7l10 10M17 7 7 17" />
            </svg>
          </button>
          <div class="logout-confirm-icon">
            <img src="/icons/icon-logout.svg" alt="" class="h-7 w-7" />
          </div>
          <p class="logout-confirm-eyebrow">Account session</p>
          <h2 id="logout-confirm-title" class="logout-confirm-title">{{ brand.copy.auth.logoutTitle }}</h2>
          <p class="logout-confirm-description">Your current game session will be closed on this device. You can sign in again anytime.</p>
          <div class="mt-7 grid grid-cols-2 gap-3">
            <button type="button" class="logout-confirm-action logout-confirm-action--ghost" :disabled="isLogoutPending" @click="closeLogoutConfirm">
              Cancel
            </button>
            <button type="button" class="logout-confirm-action logout-confirm-action--primary" :disabled="isLogoutPending" @click="confirmLogout">
              {{ isLogoutPending ? 'Signing out...' : 'Sign out' }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.header-brand-button {
  display: inline-flex;
  height: 52px;
  min-width: 0;
  align-items: center;
  justify-content: center;
  line-height: 1;
}

.header-brand-picture {
  display: flex;
  align-items: center;
  justify-content: center;
}

.header-brand-logo {
  display: block;
  width: auto;
  height: 50px;
  object-fit: contain;
}

.header-brand-logo--guest {
  height: 50px;
}

.guest-brand {
  display: inline-flex;
  height: 52px;
  min-width: 0;
  align-items: center;
  gap: 0.55rem;
  color: #fff;
}

.guest-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 6.55rem;
  height: 2.5rem;
  padding: 0 1.25rem;
  border-radius: 0.9rem;
  font-size: 0.92rem;
  font-weight: 900;
  letter-spacing: -0.02em;
  color: #fff;
  transition: transform 0.2s ease, filter 0.2s ease, background-color 0.2s ease;
}

.guest-action--register,
.guest-action--login {
  width: 98px;
  min-width: 98px;
  height: 44px;
  flex: 0 0 98px;
  border-radius: 999px;
  padding: 6px 0;
  font-size: 14px;
  font-weight: 800;
  letter-spacing: 0;
}

:root[data-brand='phiboss'] .guest-action--register,
:root[data-brand='phiboss'] .guest-action--login {
  border: 2px solid transparent;
  border-radius: 10px;
  height: 44px;
  background-clip: padding-box;
  color: #fff;
  font-size: 20px;
  font-weight: 700;
  box-shadow: inset 0 1px 2px rgba(255,255,255,.32), 0 0 10px rgba(68,190,255,.45);
}
:root[data-brand='phiboss'] .guest-action--register {
  background: linear-gradient(180deg, #4ee957, #08ad6b);
  border-color: #7bff85;
  box-shadow: inset 0 1px 2px rgba(255,255,255,.36), 0 0 12px rgba(67,240,113,.72);
}
:root[data-brand='phiboss'] .guest-action--login {
  background: linear-gradient(180deg, #4ba5ff, #0c59ee);
  border-color: #7bdcff;
  box-shadow: inset 0 1px 2px rgba(255,255,255,.36), 0 0 12px rgba(48,147,255,.7);
}

.guest-action--register {
  border: 0;
  background: linear-gradient(103.24deg, #00d9ff 0%, #635bff 52%, #a82bff 100%);
  box-shadow: 0 2px 14px rgba(99, 91, 255, 0.34);
  color: #fff;
}

.guest-action--login {
  border: 1px solid rgba(73, 207, 255, 0.7);
  background: rgba(12, 33, 86, 0.9);
  box-shadow: none;
  color: #d8f8ff;
  font-size: 13px;
  font-weight: 500;
}

.guest-action:hover {
  filter: brightness(1.05);
  transform: translateY(-1px);
}

.header-entry {
  animation: header-entry-drift 740ms cubic-bezier(0.18, 0.9, 0.22, 1.06) both;
  animation-delay: var(--header-entry-delay, 0ms);
  transform-origin: 50% 58%;
  will-change: opacity, transform, filter;
}

@keyframes header-entry-drift {
  0% {
    opacity: 0;
    filter: brightness(0.72) saturate(0.84);
    transform: translate3d(0, -14px, 0) scale(0.94);
  }

  58% {
    opacity: 1;
    filter: brightness(1.08) saturate(1.08);
    transform: translate3d(0, 3px, 0) scale(1.014);
  }

  100% {
    opacity: 1;
    filter: brightness(1) saturate(1);
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.guest-action--ghost {
  background: #464952;
}

.guest-action--primary {
  background: linear-gradient(180deg, #b031ff 0%, #7e19e7 100%);
  box-shadow: 0 10px 22px rgba(145, 35, 232, 0.28);
}

.header-chip {
  position: relative;
  overflow: hidden;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  height: 2.5rem;
  padding: 0 0.92rem;
  border-radius: 0.85rem;
  border: 1px solid rgba(255, 255, 255, 0.05);
  color: #fff;
  font-size: 0.95rem;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.header-chip::before {
  content: '';
  position: absolute;
  inset: -50% -70%;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 40%, rgba(255, 255, 255, 0.22) 50%, transparent 60%);
  opacity: 0;
  transform: translateX(-52%);
  transition:
    opacity 0.2s ease,
    transform 0.68s cubic-bezier(0.18, 0.9, 0.24, 1);
}

.header-chip:hover::before {
  opacity: 1;
  transform: translateX(52%);
}

.header-chip--dark {
  background: #0c0d11;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.02);
}

.header-chip--purple {
  background: linear-gradient(180deg, #5f378d 0%, #4b286f 100%);
}

.header-chip--link {
  transition: transform 0.2s ease, filter 0.2s ease, box-shadow 0.2s ease;
}

.header-chip--link:hover {
  filter: brightness(1.06);
  transform: translateY(-1px);
}

.header-chip--vip-level {
  width: auto;
  min-width: 100px;
  height: 40px;
  flex: 0 0 auto;
  gap: 8px;
  border: 1px solid transparent;
  border-radius: 20px;
  padding: 0 12px 0 8px;
  background:
    linear-gradient(90deg, rgba(5, 20, 43, 0.94) 0%, rgba(23, 6, 48, 0.92) 52%, rgba(46, 6, 41, 0.9) 100%) padding-box,
    linear-gradient(90deg, rgba(0, 209, 255, 0.82) 0%, rgba(133, 71, 255, 0.72) 52%, rgba(255, 20, 173, 0.82) 100%) border-box;
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  box-shadow:
    inset 0 1px 2px rgba(255, 255, 255, 0.12),
    0 2px 8px rgba(153, 31, 255, 0.24);
}

.header-chip__vip-icon {
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  object-fit: contain;
}

.header-chip__vip-label {
  white-space: nowrap;
}

.header-wallet-coin {
  display: block;
  width: 1.4rem;
  height: 1.4rem;
  flex: 0 0 auto;
  object-fit: contain;
}

.header-wallet-switch {
  position: relative;
  isolation: isolate;
  overflow: visible;
  display: inline-flex;
  width: 54px;
  min-width: 54px;
  height: 34px;
  flex: 0 0 54px;
  align-items: center;
  padding: 0;
  border: 1px solid rgba(253, 208, 21, 0.72);
  border-radius: 17px;
  background: rgba(69, 47, 4, 0.92);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.08),
    0 0 12px var(--header-wallet-switch-glow, rgba(253, 208, 21, 0.18));
  transition: border-color 140ms ease, background-color 140ms ease;
}


.header-wallet-switch--sc {
  border-color: rgba(104, 238, 79, 0.72);
  background: rgba(19, 58, 18, 0.92);
}

.header-wallet-switch__coin {
  --wallet-switch-thumb-x: 0px;
  --wallet-switch-thumb-travel: 23px;
  position: absolute;
  top: 50%;
  left: -4px;
  z-index: 1;
  display: block;
  width: 36px;
  height: 36px;
  max-width: none;
  object-fit: contain;
  transform: translate3d(var(--wallet-switch-thumb-x), -50%, 0);
  filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.28));
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.header-wallet-switch__coin--end {
  --wallet-switch-thumb-x: 23px;
}

.header-wallet-switch__tab::after {
  content: '';
  position: absolute;
  inset: 1px 1px auto;
  height: 45%;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.22), transparent);
  opacity: 0;
  transition: opacity 0.2s ease;
}

.header-wallet-switch__tab:not(.header-wallet-switch__tab--active):hover {
  color: rgba(255, 255, 255, 0.84);
  background: rgba(255, 255, 255, 0.055);
}

.header-wallet-switch__tab--active {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.22), transparent 34%),
    linear-gradient(180deg, #b031ff 0%, #8a17f0 100%);
  color: #fff;
  box-shadow:
    0 8px 18px rgba(138, 23, 240, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
  transform: translateY(-1px);
}

.header-wallet-switch__tab--active::after {
  opacity: 0.78;
}


.header-wallet-switch__tab--active-gc {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.25), transparent 34%),
    linear-gradient(180deg, #FDD015 0%, #D29800 100%);
  box-shadow:
    0 8px 18px rgba(210, 152, 0, 0.26),
    inset 0 1px 0 rgba(255, 255, 255, 0.2);
}

.header-wallet-switch__tab--active-sc {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.22), transparent 34%),
    linear-gradient(180deg, #78F45A 0%, #2FAD29 100%);
  box-shadow:
    0 8px 18px rgba(80, 220, 65, 0.26),
    inset 0 1px 0 rgba(255, 255, 255, 0.18);
}

.header-wallet-switch__compact {
  position: relative;
  display: none;
  height: 2rem;
  min-width: 3.8rem;
  align-items: center;
  justify-content: space-between;
  gap: 0.55rem;
  overflow: hidden;
  border-radius: 0.72rem;
  padding: 0 0.72rem 0 0.82rem;
  background:
    radial-gradient(circle at 0% 0%, var(--header-wallet-switch-glow, rgba(199, 116, 255, 0.16)), transparent 42%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.075), rgba(255, 255, 255, 0.035));
  color: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  transition: transform 0.2s ease, filter 0.2s ease;
}

.header-wallet-switch__compact:active {
  transform: scale(0.98);
}

.header-wallet-switch__compact-label {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.92rem;
  font-weight: 900;
  line-height: 1;
  letter-spacing: -0.02em;
  text-shadow: 0 0 12px rgba(217, 184, 255, 0.28);
}

.header-wallet-switch__compact-arrows {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
  filter: drop-shadow(0 0 6px rgba(199, 116, 255, 0.2));
}

.header-wallet-switch__compact-arrow {
  width: 0;
  height: 0;
  border-right: 5px solid transparent;
  border-left: 5px solid transparent;
  transition: border-color 0.2s ease;
}

.header-wallet-switch__compact-arrow--up {
  border-bottom: 8px solid rgba(255, 255, 255, 0.45);
}

.header-wallet-switch__compact-arrow--down {
  border-top: 8px solid rgba(255, 255, 255, 0.45);
}

.header-locked-sc {
  position: relative;
  display: inline-flex;
  overflow: visible;
  height: 36px;
  min-width: 100px;
  align-items: center;
  gap: 0;
  padding: 0 6px 0 12px;
  border: 1px solid rgba(104, 238, 79, 0.58);
  border-radius: 18px;
  background: rgba(18, 54, 17, 0.88);
  color: rgba(104, 238, 79, 0.72);
  cursor: not-allowed;
  user-select: none;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}

.header-locked-sc__coin {
  display: block;
  width: 36px;
  height: 36px;
  max-width: none;
  flex: 0 0 36px;
  margin-left: -4px;
  object-fit: contain;
}

.header-locked-sc__amount {
  position: relative;
  z-index: 1;
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  color: rgba(226, 230, 238, 0.72);
  font-size: 0.88rem;
  font-weight: 850;
  line-height: 1;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-locked-sc__info {
  position: relative;
  z-index: 2;
  display: inline-flex;
  width: 1rem;
  height: 1rem;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: rgba(255, 255, 255, 0.48);
  background: rgba(255, 255, 255, 0.055);
}

.header-locked-sc__info svg {
  width: 0.86rem;
  height: 0.86rem;
}

.header-locked-sc__tooltip {
  position: absolute;
  top: calc(100% + 0.6rem);
  left: 50%;
  z-index: 20;
  width: max-content;
  max-width: 15rem;
  padding: 0.55rem 0.68rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(14, 16, 22, 0.96);
  color: rgba(255, 255, 255, 0.88);
  font-size: 0.72rem;
  font-weight: 800;
  line-height: 1.35;
  text-align: center;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  opacity: 0;
  pointer-events: none;
  transform: translate3d(-50%, -0.25rem, 0) scale(0.96);
  transform-origin: 50% 0%;
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.header-locked-sc__tooltip::after {
  content: '';
  position: absolute;
  bottom: 100%;
  left: 50%;
  width: 0.55rem;
  height: 0.55rem;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  border-left: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(14, 16, 22, 0.96);
  transform: translate(-50%, 50%) rotate(45deg);
}

.header-locked-sc:hover .header-locked-sc__tooltip {
  opacity: 1;
  transform: translate3d(-50%, 0, 0) scale(1);
}

.header-balance {
  position: relative;
  isolation: isolate;
  overflow: visible;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: 162px;
  min-width: 162px;
  max-width: 162px;
  height: 36px;
  padding: 0;
  border: 1px solid rgba(253, 208, 21, 0.58);
  border-radius: 18px;
  background: rgba(68, 42, 2, 0.92);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
}


.header-balance--sc {
  border-color: rgba(104, 238, 79, 0.58);
  background: rgba(18, 54, 17, 0.92);
}

.header-balance--long {
  width: 162px;
  min-width: 162px;
  max-width: 162px;
}

.header-balance--very-long {
  width: 182px;
  min-width: 182px;
  max-width: 182px;
}

.header-balance__amount {
  position: relative;
  z-index: 1;
  display: inline-flex;
  flex: 1 1 auto;
  align-items: baseline;
  justify-content: flex-start;
  min-width: 0;
  max-width: 6.65rem;
  overflow: hidden;
  padding-left: 14px;
  color: rgba(255, 255, 255, 0.96);
  text-align: left;
  line-height: 1.1;
  perspective: 9rem;
  text-shadow: 0 1px 0 rgba(0, 0, 0, 0.26), 0 0 16px rgba(255, 255, 255, 0.08);
}

.header-balance__add {
  position: relative;
  z-index: 1;
  display: inline-flex;
  width: 16px;
  height: 20px;
  flex: 0 0 16px;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  margin-right: 6px;
  padding: 0;
  background: transparent;
}

.header-balance__add img {
  display: block;
  width: 12px;
  height: 12px;
  max-width: none;
}

.header-currency-tab__amount--long {
  font-size: 11px;
}

.header-currency-tab__amount--very-long {
  font-size: 9.5px;
}

.header-currency-reel__char {
  display: inline-block;
  height: 1.1em;
  line-height: 1.1;
  vertical-align: bottom;
  white-space: nowrap;
  will-change: transform, opacity;
}

.header-currency-reel__char--digit {
  position: relative;
  min-width: 0.58em;
  height: 1.1em;
  overflow: hidden;
  text-align: center;
  transform: translateZ(0);
}

.header-currency-reel__char--symbol {
  opacity: 0.84;
}

.header-currency-reel__digit-reel {
  display: flex;
  flex-direction: column;
  animation: header-currency-reel-spin 0.72s cubic-bezier(0.2, 0.76, 0.22, 1) both;
  animation-delay: var(--roll-delay);
  transform: translate3d(0, 0, 0);
  will-change: transform;
}

.header-currency-reel__digit {
  display: block;
  height: 1.1em;
  line-height: 1.1;
}

@keyframes header-currency-reel-spin {
  0% {
    transform: translate3d(0, 0, 0);
  }

  100% {
    transform: translate3d(0, calc(var(--digit-offset) * -1.1em), 0);
  }
}

.header-cta {
  box-sizing: border-box;
  position: relative;
  overflow: hidden;
  inline-size: auto;
  min-inline-size: max-content;
  height: 2.5rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.85rem;
  padding: 0 1.25rem;
  color: #fff;
  font-size: 0.92rem;
  font-weight: 900;
  letter-spacing: -0.02em;
  white-space: nowrap;
  isolation: isolate;
  transform: translateZ(0);
  transition:
    transform 0.22s cubic-bezier(0.18, 0.9, 0.24, 1),
    filter 0.22s ease,
    box-shadow 0.22s ease;
}

.header-cta--store {
  gap: 0.5rem;
  padding-inline: 1.08rem;
  font-size: 1rem;
  letter-spacing: -0.025em;
}

.header-install-wrap {
  position: relative;
  align-items: center;
  justify-content: center;
  overflow: visible;
}

.header-install-cta {
  overflow: hidden;
  min-inline-size: 6.15rem;
  padding-inline: 1.08rem;
}

.header-cta.header-install-cta:hover {
  filter: brightness(1.05);
  transform: translateZ(0);
}

.header-install-cta__label {
  position: relative;
  z-index: 2;
}

.header-cta.header-install-cta::before {
  content: '';
  position: absolute;
  inset: 2px;
  z-index: 1;
  height: auto;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0));
  opacity: 0.36;
  transform: none;
  transition: opacity 0.2s ease;
}

.header-cta.header-install-cta::after {
  content: '';
  position: absolute;
  top: 4px;
  bottom: 4px;
  left: -34%;
  z-index: 1;
  width: 24%;
  border-radius: inherit;
  pointer-events: none;
  background: linear-gradient(112deg, transparent 0%, rgba(255, 255, 255, 0.24) 50%, transparent 100%);
  opacity: 0;
  filter: none;
  transform: skewX(-18deg) translateX(0);
  transition:
    opacity 0.14s ease,
    transform 0.52s cubic-bezier(0.18, 0.9, 0.24, 1);
}

.header-cta.header-install-cta:hover::before {
  opacity: 0.52;
  transform: none;
}

.header-cta.header-install-cta:hover::after {
  opacity: 0.62;
  transform: skewX(-18deg) translateX(560%);
}

.install-reward-badge {
  position: absolute;
  z-index: 4;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.2rem;
  border: 0;
  background: #ffd21f;
  color: #241600;
  font-size: 0.64rem;
  font-weight: 950;
  letter-spacing: 0;
  line-height: 1;
  text-shadow: none;
  box-shadow: none;
  pointer-events: none;
  border-radius: 0.5rem 0.5rem 0.5rem 0;
  white-space: nowrap;
}

.install-reward-badge--header {
  top: -0.56rem;
  right: -0.62rem;
  min-width: 3.8rem;
  height: 1.18rem;
  padding: 0 0.42rem 0 0.34rem;
}

.install-reward-badge--compact {
  top: -0.5rem;
  right: -0.58rem;
  height: 1.08rem;
  min-width: 2.92rem;
  padding: 0 0.34rem 0 0.28rem;
  font-size: 0.58rem;
}

.header-design-install-wrap {
  position: relative;
  display: inline-flex;
  overflow: visible;
}

.install-reward-badge--design {
  top: -0.42rem;
  right: -0.68rem;
  min-width: 2.92rem;
  height: 1.02rem;
  padding: 0 0.3rem 0 0.24rem;
  font-size: 0.54rem;
}

.header-cta::before {
  content: '';
  position: absolute;
  inset: -55% -80%;
  pointer-events: none;
  background: linear-gradient(105deg, transparent 38%, rgba(255, 255, 255, 0.3) 50%, transparent 62%);
  opacity: 0;
  transform: translateX(-48%) rotate(6deg);
  transition:
    opacity 0.18s ease,
    transform 0.68s cubic-bezier(0.18, 0.9, 0.24, 1);
}

.header-cta:hover {
  filter: brightness(1.05);
  transform: translateY(-1px);
}

.header-cta:hover::before {
  opacity: 1;
  transform: translateX(48%) rotate(6deg);
}

.header-cta:active {
  transform: translateY(0) scale(0.985);
}

.header-cta--primary {
  background: linear-gradient(180deg, #b031ff 0%, #7e19e7 100%);
  box-shadow: 0 10px 22px rgba(145, 35, 232, 0.3);
}

.header-cta--secondary {
  background: linear-gradient(180deg, #a53aff 0%, #731be0 100%);
  box-shadow: 0 10px 22px rgba(123, 47, 190, 0.26);
}

.header-icon-button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 0.85rem;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: background-color 0.2s ease, transform 0.2s ease;
}

.header-icon-button::after {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.18), transparent 62%);
  opacity: 0;
  transition: opacity 0.2s ease;
}

.header-icon-button:hover {
  background: rgba(255, 255, 255, 0.14);
  transform: translateY(-1px);
}

.header-icon-button:hover::after {
  opacity: 1;
}

.header-install-icon-button {
  overflow: hidden;
  border-color: rgba(217, 184, 255, 0.12);
  background:
    radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.16), transparent 62%),
    linear-gradient(145deg, rgba(164, 31, 253, 0.16), rgba(255, 255, 255, 0.07));
}

.header-install-icon-button::after {
  display: block;
  inset: 3px;
  z-index: 0;
  background: radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.14), transparent 62%);
}

.header-install-icon-button:hover {
  background:
    radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.12), transparent 54%),
    linear-gradient(145deg, rgba(164, 31, 253, 0.16), rgba(255, 255, 255, 0.07));
  transform: none;
}

.header-install-icon-button:hover::after {
  display: block;
  opacity: 0.72;
}

.header-install-icon-button__icon {
  position: relative;
  z-index: 1;
  width: 1.45rem;
  height: 1.45rem;
  object-fit: contain;
  opacity: 0.94;
  filter: drop-shadow(0 5px 10px rgba(0, 0, 0, 0.24));
}

.logout-confirm-panel {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  width: min(22.5rem, 100%);
  border-radius: 1rem;
  border: 1px solid transparent;
  background:
    linear-gradient(112deg, rgba(10, 24, 50, 0.98), rgba(18, 12, 42, 0.98)) padding-box,
    linear-gradient(105deg, rgba(71, 229, 255, 0.72), rgba(125, 61, 255, 0.56), rgba(255, 43, 214, 0.64)) border-box;
  padding: 2rem 1.7rem 1.7rem;
  box-shadow: 0 30px 84px rgba(0, 0, 0, 0.58), 0 0 24px rgba(125, 61, 255, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.logout-confirm-panel::before {
  display: none;
}

.logout-confirm-panel::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  background: linear-gradient(135deg, rgba(32, 220, 255, 0.08), transparent 40%, rgba(255, 43, 214, 0.08));
  pointer-events: none;
}

.logout-confirm-close {
  position: absolute;
  top: 0.85rem;
  right: 0.85rem;
  display: inline-flex;
  width: 2.05rem;
  height: 2.05rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.625rem;
  color: rgba(196, 207, 235, 0.72);
  background: rgba(17, 28, 61, 0.86);
  border: 1px solid rgba(46, 184, 240, 0.28);
  transition: color 0.2s ease, background-color 0.2s ease, transform 0.2s ease, opacity 0.2s ease;
}

.logout-confirm-close:hover:not(:disabled) {
  color: #fff;
  background: rgba(26, 47, 91, 0.9);
  transform: translateY(-1px);
}

.logout-confirm-close:disabled {
  cursor: not-allowed;
  background: rgba(17, 28, 61, 0.34);
  opacity: 1;
}

.logout-confirm-icon {
  position: relative;
  display: flex;
  width: 4.05rem;
  height: 4.05rem;
  align-items: center;
  justify-content: center;
  margin: 0 auto;
  border-radius: 1rem;
  background: linear-gradient(135deg, rgba(255, 94, 138, 0.22), rgba(125, 61, 255, 0.24));
  color: #fff;
  border: 1px solid rgba(255, 94, 138, 0.4);
  box-shadow: 0 14px 32px rgba(125, 61, 255, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.logout-confirm-icon::before {
  display: none;
}

.logout-confirm-eyebrow {
  margin-top: 1.15rem;
  text-align: center;
  color: #7efaff;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.logout-confirm-title {
  margin-top: 0.42rem;
  text-align: center;
  color: #fff;
  font-size: 1.48rem;
  font-weight: 700;
  line-height: 1.08;
}

.logout-confirm-description {
  max-width: 18rem;
  margin: 0.78rem auto 0;
  text-align: center;
  color: rgba(196, 207, 235, 0.72);
  font-size: 0.88rem;
  font-weight: 500;
  line-height: 1.65;
}

.logout-confirm-action {
  display: inline-flex;
  min-width: 0;
  height: 2.8rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.7rem;
  padding: 0 1rem;
  color: #fff;
  font-size: 0.92rem;
  font-weight: 700;
  letter-spacing: 0;
  transition: transform 0.2s ease, filter 0.2s ease, opacity 0.2s ease, background-color 0.2s ease;
}

.logout-confirm-action:hover:not(:disabled) {
  filter: brightness(1.05);
  transform: translateY(-1px);
}

.logout-confirm-action:active:not(:disabled) {
  filter: brightness(0.96);
  transform: translateY(2px) scale(0.982);
}

.logout-confirm-action:disabled {
  cursor: not-allowed;
  opacity: 1;
}

.logout-confirm-action--ghost {
  background: rgba(17, 28, 61, 0.82);
  border: 1px solid rgba(46, 184, 240, 0.28);
  color: rgba(213, 220, 242, 0.9);
}

.logout-confirm-action--primary {
  background: linear-gradient(103.24deg, #00f5ff 0%, #7d3dff 47.62%, #ff2bd6 95.24%);
  box-shadow: 0 8px 22px rgba(125, 61, 255, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.16);
}

.logout-confirm-action--ghost:disabled {
  background: rgba(17, 28, 61, 0.34);
}

.logout-confirm-action--primary:disabled {
  background: linear-gradient(103.24deg, rgba(0, 245, 255, 0.24) 0%, rgba(125, 61, 255, 0.24) 47.62%, rgba(255, 43, 214, 0.24) 95.24%);
}

@media (max-width: 1200px) {
  .guest-action {
    width: 98px;
    min-width: 98px;
    height: 44px;
    padding: 0;
    font-size: 14px;
  }

  .header-chip {
    min-width: auto;
    padding-inline: 0.82rem;
    font-size: 0.84rem;
  }

}

@media (min-width: 1201px) {
  .header-brand-logo {
    width: 150px;
    height: 39px;
  }
}

@media (max-width: 959px) {
  .header-wallet-switch {
    padding: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .header-entry {
    animation: none;
  }

  .header-chip::before,
  .header-cta::before,
  .header-icon-button::after {
    display: none;
  }

  .header-chip,
  .header-cta,
  .header-icon-button {
    transition-duration: 1ms;
  }

  .header-currency-reel__digit-reel {
    animation-duration: 1ms;
    animation-delay: 0ms;
  }

  .header-chip:hover,
  .header-cta:hover,
  .header-cta:active,
  .header-icon-button:hover {
    transform: none;
  }
}

.desktop-header {
  left: 50%;
  right: auto;
  width: max(
    calc(100vw - var(--nova-page-gutter) - var(--nova-page-gutter)),
    min(1824px, calc(100vw - 12px))
  );
  border: 1px solid transparent;
  border-radius: 18px;
  background:
    linear-gradient(90deg, rgba(11, 26, 51, 0.95) 0%, rgba(17, 19, 46, 0.93) 55%, rgba(41, 14, 56, 0.94) 100%) padding-box,
    linear-gradient(90deg, rgba(26, 230, 255, 0.44) 0%, rgba(115, 97, 255, 0.24) 50%, rgba(255, 56, 209, 0.42) 100%) border-box;
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  box-shadow: 0 6px 20px rgba(5, 102, 178, 0.1);
  transform: translateX(-50%);
}

.nova-header-left {
  flex: 1 1 auto;
  margin-right: clamp(16px, 1.25vw, 24px);
  overflow: hidden;
}

.nova-header-nav {
  display: flex;
  height: 52px;
  min-width: 0;
  flex: 1 1 auto;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  touch-action: pan-x;
}

.nova-header-nav::-webkit-scrollbar {
  display: none;
}

.nova-header-nav__link {
  position: relative;
  display: inline-flex;
  min-width: 100px;
  height: 40px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  border: 1px solid transparent;
  border-radius: 20px;
  padding: 0 16px;
  color: rgba(196, 207, 235, 1);
  font-size: 15px;
  font-weight: 500;
  letter-spacing: .01em;
  line-height: 1;
  letter-spacing: 0;
  transition: border-color 120ms ease, background 140ms ease, color 120ms ease, text-shadow 140ms ease;
}

.nova-header-nav__link::after {
  position: absolute;
  bottom: 3px;
  left: 50%;
  width: 0;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(90deg, #20b8ff 0%, #ff48b8 100%);
  box-shadow: 0 0 7px rgba(32, 184, 255, 0.48);
  content: '';
  opacity: 0;
  transform: translateX(-50%);
  transition: width 160ms ease, opacity 120ms ease;
}

.nova-header-nav__link:hover:not(.nova-header-nav__link--active) {
  border-color: transparent;
  background: transparent;
  color: #7efaff;
  text-shadow: 0 0 8px rgba(126, 250, 255, 0.32);
}

.nova-header-nav__link:hover:not(.nova-header-nav__link--active)::after {
  width: 34px;
  opacity: 1;
}

.nova-header-nav__link--active {
  border-color: rgba(26, 229, 255, 0.68);
  background: linear-gradient(90deg, rgba(13, 219, 255, 0.3) 0%, rgba(117, 77, 255, 0.28) 100%);
  color: #fff;
  font-weight: 500;
  transition-duration: 180ms;
}

.nova-header-nav__link--active::after {
  width: 0;
  opacity: 0;
}

.nova-header-actions {
  min-width: 0;
  flex: 0 0 auto;
}

.nova-header-search {
  display: flex;
  width: clamp(130px, 14.47916667vw, 278px);
  height: 44px;
  min-width: 0;
  align-items: center;
  gap: 8px;
  border: 1px solid rgba(30, 159, 211, 0.4);
  border-radius: 999px;
  padding: 0 11px;
  background: rgba(4, 17, 43, 0.86);
  color: #21dcff;
}

.nova-header-search:hover,
.nova-header-search:focus-visible {
  border-color: #20ddff;
  box-shadow: 0 0 0 2px rgba(32, 221, 255, 0.08), 0 0 12px rgba(125, 61, 255, 0.12);
  outline: none;
}

.nova-header-search img {
  width: 19px;
  height: 19px;
  flex: 0 0 auto;
}

.nova-header-search span {
  width: 100%;
  min-width: 0;
  overflow: hidden;
  color: #7180a5;
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-header-wallets {
  display: flex;
  align-items: center;
  gap: 6px;
}

.nova-header-wallet {
  display: inline-flex;
  min-width: 92px;
  height: 52px;
  align-items: center;
  gap: 6px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  padding: 0 6px 0 8px;
  background: rgba(5, 19, 45, 0.92);
  color: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
  transition: border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease;
}

.nova-header-wallet:hover {
  transform: translateY(-1px);
}

.nova-header-wallet--sc {
  border-color: rgba(104, 238, 79, 0.42);
}

.nova-header-wallet--gc {
  border-color: rgba(253, 208, 21, 0.48);
}


.nova-header-wallet--active {
  box-shadow: inset 0 0 12px rgba(255, 255, 255, 0.06), 0 0 12px rgba(37, 212, 255, 0.12);
}

.nova-header-wallet__coin {
  width: 30px;
  height: 30px;
  flex: 0 0 auto;
  object-fit: contain;
}

.nova-header-wallet__amount {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  color: #fff;
  font-size: 14px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0;
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nova-header-wallet__add {
  display: inline-flex;
  width: 20px;
  height: 20px;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #a57700;
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  line-height: 1;
}

.nova-header-wallet--sc .nova-header-wallet__add {
  background: #329d2b;
}


.nova-guest-wallet-preview {
  display: flex;
  align-items: center;
  gap: 5px;
}

.nova-guest-wallet-preview .nova-header-wallet {
  min-width: 84px;
  height: 52px;
}

.nova-guest-wallet-token {
  display: inline-flex;
  width: 46px;
  height: 46px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(39, 183, 255, 0.42);
  border-radius: 50%;
  background: rgba(5, 22, 48, 0.92);
}

.nova-guest-wallet-token img {
  width: 34px;
  height: 34px;
  object-fit: contain;
}

.nova-header-actions .header-icon-button {
  width: 52px;
  min-width: 52px;
  height: 52px;
  border: 1px solid rgba(39, 183, 255, 0.34);
  border-radius: 50%;
  background: rgba(5, 22, 48, 0.92);
  box-shadow: none;
}

.header-account-menu {
  position: relative;
  z-index: 12;
  width: 40px;
  min-width: 40px;
  height: 40px;
  flex: 0 0 40px;
}

.header-account-trigger {
  position: relative;
  display: flex;
  width: 40px;
  height: 40px;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(26, 229, 255, 0.68);
  border-radius: 50%;
  padding: 2px;
  background:
    linear-gradient(90deg, rgba(8, 199, 255, 0.855) 0%, rgba(97, 51, 255, 0.846) 50%, rgba(255, 20, 173, 0.846) 100%),
    linear-gradient(90deg, rgba(13, 219, 255, 0.3) 0%, rgba(117, 77, 255, 0.28) 100%);
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(13, 184, 255, 0.18);
  transition: filter 160ms ease, transform 160ms ease, box-shadow 160ms ease;
}

.header-account-trigger:hover,
.header-account-trigger--active {
  filter: brightness(1.08);
  box-shadow: 0 3px 12px rgba(0, 245, 255, 0.18), 0 3px 14px rgba(255, 43, 214, 0.2);
}

.header-account-trigger:active {
  transform: scale(0.97);
}

.header-account-trigger:focus-visible {
  outline: 2px solid rgba(126, 250, 255, 0.9);
  outline-offset: 3px;
}

.header-account-trigger__image {
  display: block;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: contain;
}

.header-account-trigger__badge {
  position: absolute;
  top: -5px;
  right: -6px;
  z-index: 2;
  display: inline-flex;
  min-width: 20px;
  height: 20px;
  align-items: center;
  justify-content: center;
  border: 2px solid rgba(6, 10, 30, 0.96);
  border-radius: 999px;
  padding: 0 5px;
  background: #ff334d;
  color: #fff;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  box-shadow: 0 0 8px rgba(255, 51, 77, 0.48);
  pointer-events: none;
}

.header-account-dropdown {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 20;
  width: 176px;
  padding: 6px;
  border: 0;
  border-radius: 10px;
  background: linear-gradient(96deg, rgba(17, 37, 68, 0.92), rgba(43, 17, 62, 0.92));
  -webkit-backdrop-filter: blur(18px);
  backdrop-filter: blur(18px);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.08), 0 12px 30px rgba(0, 0, 0, 0.42), 0 4px 18px rgba(125, 61, 255, 0.16);
  transform-origin: top right;
}

.header-account-dropdown__item {
  display: flex;
  width: 100%;
  height: 42px;
  align-items: center;
  gap: 10px;
  border: 0;
  border-radius: 6px;
  padding: 0 12px;
  background: transparent;
  color: rgba(224, 232, 255, 0.88);
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  line-height: 1;
  text-align: left;
  transition: background 140ms ease, color 140ms ease;
}

.header-account-dropdown__item:not(:last-child) {
  border-bottom: 1px solid rgba(126, 250, 255, 0.18);
}

.header-account-dropdown__item img {
  display: block;
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
  object-fit: contain;
}

:root[data-brand='phiboss'] .header-account-dropdown {
  top: 100%;
  width: 174px;
  padding: 0;
  border: 1px solid #7432c3;
  border-top: 0;
  border-radius: 0 0 8px 8px;
  background: rgba(0, 0, 0, 0.5);
  box-shadow: inset 0 0 16px rgba(108, 55, 210, .14), 0 12px 22px rgba(0,0,0,.38), 0 0 12px rgba(145,67,235,.18);
}
:root[data-brand='phiboss'] .header-account-dropdown__item {
  height: 32px;
  gap: 10px;
  border-bottom: 0;
  border-radius: 0;
  padding: 0 14px;
  color: #8da6dc;
  font-size: 14px;
  font-weight: 400;
}
:root[data-brand='phiboss'] .header-account-dropdown__item img { width: 18px; height: 18px; flex-basis: 18px; }
:root[data-brand='phiboss'] .header-account-dropdown__item:hover { background: linear-gradient(100deg, rgba(146,47,188,.56), rgba(46,37,128,.42)); color: #fff; }
:root[data-brand='phiboss'] .header-account-menu { width: 174px; min-width: 174px; height: 40px; flex-basis: 174px; }
:root[data-brand='phiboss'] .header-account-trigger { width: 174px; height: 40px; justify-content: flex-start; gap: 8px; border: 1px solid #9143d9; border-radius: 7px; padding: 2px 8px 2px 4px; background: #090b25; box-shadow: inset 0 0 10px rgba(113,52,197,.18); }
:root[data-brand='phiboss'] .header-account-trigger__image { width: 42px; height: 42px; border-radius: 50%; filter: grayscale(.2); }
:root[data-brand='phiboss'] .header-account-trigger__label { color: #eee9f7; font-family: var(--font-body); font-size: 15px; font-weight: 400; line-height: 1.2; letter-spacing: -.015em; white-space: nowrap; }
:root[data-brand='phiboss'] .header-account-trigger__arrow { width: 14px; height: 14px; margin-left: auto; object-fit: contain; }
:root[data-brand='phiboss'] .header-account-dropdown__item:hover img,
:root[data-brand='phiboss'] .header-account-dropdown__item:focus-visible img { filter: brightness(0) invert(1); }
:root[data-brand='phiboss'] .header-account-menu-enter-active,
:root[data-brand='phiboss'] .header-account-menu-leave-active { transition: opacity 180ms ease, transform 180ms ease; transform-origin: top center; }
:root[data-brand='phiboss'] .header-account-menu-enter-from,
:root[data-brand='phiboss'] .header-account-menu-leave-to { opacity: 0; transform: scaleY(.72); }

.header-account-dropdown__item:hover,
.header-account-dropdown__item:focus-visible {
  outline: none;
  background: linear-gradient(90deg, rgba(0, 245, 255, 0.12), rgba(125, 61, 255, 0.12) 52%, rgba(255, 43, 214, 0.12));
  color: #fff;
}

.header-account-dropdown__item--logout {
  color: rgba(255, 176, 218, 0.9);
}

.header-account-dropdown__item:disabled {
  cursor: wait;
  color: rgba(196, 207, 235, 0.58);
}

.header-account-dropdown__badge {
  display: inline-flex;
  min-width: 20px;
  height: 20px;
  margin-left: auto;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  border: 1px solid rgba(255, 126, 139, 0.72);
  border-radius: 999px;
  padding: 0 4px;
  background: #ff334d;
  color: #fff;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  box-shadow: 0 0 7px rgba(255, 51, 77, 0.42);
}

.header-account-menu-enter-active,
.header-account-menu-leave-active {
  transition: opacity 140ms ease, transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.header-account-menu-enter-from,
.header-account-menu-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}

.nova-header-actions .header-install-icon-button {
  width: 40px;
  min-width: 40px;
  height: 40px;
  border: 1px solid rgba(26, 229, 255, 0.68);
  background: linear-gradient(90deg, rgba(13, 219, 255, 0.3) 0%, rgba(117, 77, 255, 0.28) 100%);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  box-shadow: 0 2px 8px rgba(13, 184, 255, 0.18);
}

.nova-header-actions .header-install-icon-button::after,
.nova-header-actions .header-install-icon-button:hover::after {
  display: none;
}

.nova-header-actions .header-install-icon-button__icon {
  width: 30px;
  height: 30px;
  max-width: none;
}

.nova-header-actions .header-install-icon-button.pwa-install-origin--feedback {
  animation: header-install-origin-feedback 720ms cubic-bezier(0.2, 0.88, 0.24, 1) both;
}

@keyframes header-install-origin-feedback {
  0% {
    filter: brightness(1.3) saturate(1.16);
    transform: scale(0.92);
    box-shadow: 0 0 0 0 rgba(45, 229, 255, 0.52), 0 2px 8px rgba(13, 184, 255, 0.18);
  }

  38% {
    filter: brightness(1.14) saturate(1.08);
    transform: scale(1.08);
    box-shadow: 0 0 0 4px rgba(45, 229, 255, 0.1), 0 0 18px rgba(133, 84, 255, 0.42);
  }

  66% {
    filter: brightness(1.08);
    transform: scale(0.99);
  }

  100% {
    filter: none;
    transform: scale(1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .nova-header-actions .header-install-icon-button.pwa-install-origin--feedback {
    animation: none;
  }
}

@media (max-width: 1680px) {
  .nova-header-wallet {
    min-width: 82px;
  }

  .nova-guest-wallet-token,
  .nova-guest-wallet-preview .nova-header-wallet:first-of-type {
    display: none;
  }
}

@media (max-width: 1360px) {
  .nova-header-search {
    width: clamp(130px, 18vw, 180px);
  }

  .nova-guest-wallet-preview {
    display: none;
  }
}

@media (max-width: 800px) {
  .nova-header-search {
    display: none;
  }

  .nova-header-wallet {
    min-width: 76px;
  }
}

.header-design-tools,
.header-design-buy {
  display: none;
}

@media (min-width: 1001px) {
  .desktop-header {
    top: 0;
    right: 0;
    left: 0;
    width: 100%;
    height: 60px;
    border: 0;
    border-bottom: 2px solid rgba(49, 77, 190, 0.34);
    border-radius: 0;
    padding: 0 26px;
    /* 右侧操作区与正文列右缘对齐：把内容列两侧的居中留白补进右内边距。
       左侧保持 26px，与侧边栏图标列对齐。 */
    padding-right: max(26px, calc((100% - var(--app-sidebar-width, 0px) - var(--app-content-max, 1440px)) / 2));
    background: linear-gradient(296.57deg, #151440 33.33%, #0b0c28 100%);
    box-shadow: 0 5px 18px rgba(0, 3, 24, 0.34);
    transform: none;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
  }

  .nova-header-left {
    flex: 0 0 auto;
    margin-right: 0;
    overflow: visible;
  }

  .header-brand-button,
  .guest-brand {
    width: 116px;
    height: 40px;
    flex: 0 0 116px;
  }

  .header-brand-logo,
  .header-brand-logo--guest {
    width: 116px;
    height: 40px;
    max-width: none;
    object-fit: contain;
  }

  .header-design-tools {
    display: flex;
    align-items: center;
    gap: 20px;
    margin-left: 120px;
  }

  .header-design-tool {
    display: inline-flex;
    width: 30px;
    height: 36px;
    align-items: center;
    justify-content: center;
    border: 0;
    padding: 0;
    background: transparent;
    transition: filter 160ms ease, transform 160ms ease;
  }

  .header-design-tool:hover,
  .header-design-tool:focus-visible {
    outline: none;
    filter: brightness(1.25) drop-shadow(0 0 8px rgba(117, 162, 255, 0.42));
    transform: translateY(-1px);
  }

  .header-design-tool img {
    width: 23px;
    height: 24px;
    max-width: none;
    object-fit: contain;
  }

  .header-design-tool--install img {
    width: 30px;
    height: 30px;
  }

  .nova-header-nav,
  .nova-header-search,
  .header-install-wrap {
    display: none !important;
  }

  .nova-header-actions {
    margin-left: auto;
  }

  .header-design-buy {
    display: inline-flex;
    min-width: 118px;
    height: 40px;
    align-items: center;
    justify-content: center;
    gap: 9px;
    border: 1px solid rgba(209, 79, 255, 0.86);
    border-radius: 7px;
    background: linear-gradient(180deg, #dc54ff 0%, #8d19ea 54%, #5c0bc3 100%);
    color: #fff;
    font-size: 18px;
    font-weight: 800;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), 0 0 14px rgba(161, 40, 255, 0.58);
    transition: filter 160ms ease, transform 160ms ease;
  }

  .header-design-buy:hover {
    filter: brightness(1.1);
    transform: translateY(-1px);
  }

  .header-design-buy img {
    width: 23px;
    height: 23px;
    object-fit: contain;
  }
}

@media (min-width: 1001px) and (max-width: 1380px) {
  .header-design-tools {
    gap: 16px;
    margin-left: 34px;
  }

  .header-design-buy {
    min-width: 96px;
  }
}
.header-currency-bar {
  --currency-accent: #ff942e;
  display: flex;
  width: 280px;
  height: 36px;
  border: 1px solid var(--currency-accent);
  border-radius: 6px;
  background: #080c28;
  box-shadow: inset 0 0 4px var(--currency-accent), 0 0 5px rgba(255, 133, 40, 0.18);
}
.header-currency-bar--sc { --currency-accent: #70df65; box-shadow: inset 0 0 4px var(--currency-accent), 0 0 5px rgba(86, 224, 111, 0.18); }
.header-currency-tab {
  position: relative;
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 1px solid transparent;
  border-radius: 5px;
  padding: 0 10px;
  background: transparent;
  color: #9499bc;
  font: 600 13px/1 var(--font-body);
  font-variant-numeric: tabular-nums;
  transition: background 180ms ease, color 180ms ease;
}
.header-currency-tab--active {
  z-index: 1;
  margin: -1px 0;
  border-color: #ffe597;
  background: linear-gradient(180deg, #ffb429, #ff8638);
  color: #fff;
  font-size: 18px;
  box-shadow: inset 0 1px 3px rgba(255,255,255,0.5), 0 0 7px rgba(255,165,42,0.65);
}
.header-currency-bar--sc .header-currency-tab--active {
  border-color: #dbffa5;
  background: linear-gradient(180deg, #b6f344, #38cc83);
  box-shadow: inset 0 1px 3px rgba(255,255,255,0.5), 0 0 7px rgba(115,238,79,0.65);
}
.header-currency-tab img { width: 26px; height: 28px; flex: 0 0 26px; object-fit: contain; }
.header-currency-tab__amount { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.header-currency-tab:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
@media (min-width: 1001px) {
  .header-chip--vip-level { width: 36px; min-width: 36px; height: 36px; padding: 0; border: 0; background: none; box-shadow: none; }
  .header-chip__vip-icon {
    width: 36px;
    height: 36px;
    /* The 364px source canvas includes generous transparent margins. */
    transform: scale(1.35);
  }
  .header-chip--vip-level { overflow: visible; }
  .header-chip__vip-icon + .header-chip__vip-label { display: none; }
  .header-account-trigger__image { width: 20px; height: 20px; border-radius: 0; }
  .header-account-trigger,
  .header-design-tool { width: 36px; min-width: 36px; height: 36px; }
  .header-design-buy { min-width: 96px; height: 36px; padding: 0 12px; font-size: 16px; }
  .header-design-buy img { width: 20px; height: 20px; }
  .guest-action--login,
  .guest-action--register { width: 88px; min-width: 88px; flex-basis: 88px; height: 36px; font-size: 12px; }
  .nova-header-actions { gap: 14px; }
}
</style>
