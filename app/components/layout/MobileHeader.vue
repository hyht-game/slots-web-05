<script setup lang="ts">
import { DEFAULT_VIP_TIER_LIST } from '~/config/vip'
import type { HeaderWalletType } from '~/composables/useHeaderWallet'

const { authUserKey, user } = useAuth()
const brand = useBrand()
const { $openSupportChat } = useNuxtApp()
const { toast } = useToast()
const supportPending = ref(false)
async function openMobileSupport() {
  if (!user.value || supportPending.value) return
  supportPending.value = true
  try { await $openSupportChat() } catch (error) { toast(error instanceof Error ? error.message : 'Support is unavailable.', 'error') }
  finally { supportPending.value = false }
}
const { hasClaimedInstallReward, playerVip, playerVipLoadingUserKey, playerVipPending, playerVipUserKey } = usePlayerHall()
const { remoteConfig } = useRemoteConfig()
const { openAuthModal } = useAuthModal()
const { requestAuth } = useSignupAction()
const { activeWallet, currentWalletBalance, setActiveWallet, toggleWallet, walletBalances } = useHeaderWallet()
const { installApp } = useInstallAppAction()
const { isInstalled: isPwaInstalled, refreshInstalledState } = usePwaInstall()
const { packageConfig } = useGameConfig()
const route = useRoute()
const hasMounted = ref(false)
const isPageScrolled = useState<boolean>('mobile-header-scrolled', () => false)
// Avoid rendering persisted wallet state until hydration has finished.
const isWalletHeader = computed(() => hasMounted.value && Boolean(user.value))
const hasFirstPurchase = computed(() => {
  const purchaseCount = user.value?.purchaseCount ?? 0
  if (purchaseCount > 0) return true
  const firstPurchaseAt = user.value?.firstPurchaseAt?.trim()
  return Boolean(firstPurchaseAt && firstPurchaseAt !== '0')
})
const walletSwitchOptions = computed(() => ['SC', 'GC'] as const)
const visibleWalletType = computed(() => activeWallet.value)
const visibleWalletBalance = computed(() => currentWalletBalance.value)
const visibleWalletAccentColor = computed(() => getMobileWalletAccentColor(visibleWalletType.value))
// 余额越长字号越小，避免被 88px 的最小宽度裁掉有效数字。
const mobileWalletBalanceSizeClass = computed(() => {
  const digitLength = String(visibleWalletBalance.value).replace(/\D/g, '').length
  if (digitLength > 11) return 'mobile-header-single__amount--tiny'
  if (digitLength > 8) return 'mobile-header-single__amount--long'
  if (digitLength > 5) return 'mobile-header-single__amount--medium'
  return ''
})
const mobileBalanceReelDigits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
// 余额拆成单字符：数字走 0-9 两段滚轮滚到目标位，逗号/小数点保持静止。
// key 只带位置和目标字符，轮询里没变的数字不会重播动画。
const visibleWalletBalanceChars = computed(() => String(visibleWalletBalance.value).split('').map((char, index) => ({
  char,
  digitOffset: /\d/.test(char) ? Number(char) + 10 : 0,
  id: `${index}-${char}`,
  index,
  isDigit: /\d/.test(char),
  rollDelay: `${Math.min(index, 7) * 26}ms`,
})))
const vipTierList = computed(() => remoteConfig.value.vipTierList.length ? remoteConfig.value.vipTierList : DEFAULT_VIP_TIER_LIST)
const currentUserVipKey = computed(() => authUserKey.value)
const hasLoadedCurrentVipInfo = computed(() => Boolean(
  currentUserVipKey.value &&
  playerVipUserKey.value === currentUserVipKey.value &&
  typeof playerVip.value?.lv === 'number',
))
const isCurrentVipLoading = computed(() => Boolean(
  currentUserVipKey.value &&
  playerVipPending.value &&
  playerVipLoadingUserKey.value === currentUserVipKey.value,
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
const currentVipLabel = computed(() => currentVipLevel.value?.name || (isCurrentVipLoading.value ? 'Loading' : 'VIP'))
const showMobileInstallButton = computed(() => !hasMounted.value || !isPwaInstalled.value)
const useInstallHiddenWalletLayout = computed(() => isWalletHeader.value && !showMobileInstallButton.value)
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
const walletSwitchMotion = ref<'to-end' | 'to-start' | null>(null)
let walletSwitchMotionTimer: ReturnType<typeof setTimeout> | null = null
function handleLoginClick() {
  requestAuth(() => openAuthModal('login'))
}

function handleSignupClick() {
  requestAuth(() => openAuthModal('register'))
}

function getHexRgb(hex: string) {
  const normalized = hex.trim().replace('#', '')
  const value = normalized.length === 3
    ? normalized.split('').map(char => `${char}${char}`).join('')
    : normalized

  if (!/^[\da-f]{6}$/i.test(value)) return null

  const numberValue = Number.parseInt(value, 16)
  return {
    r: (numberValue >> 16) & 255,
    g: (numberValue >> 8) & 255,
    b: numberValue & 255,
  }
}

const mobileVipButtonStyle = computed(() => {
  const color = currentVipLevel.value?.titleColor ?? '#FFD269'
  const rgb = getHexRgb(color)
  if (!rgb) return {}

  return {
    '--mobile-vip-color': color,
    '--mobile-vip-border': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.2)`,
    '--mobile-vip-glow-soft': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.22)`,
    '--mobile-vip-glow-mid': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`,
    '--mobile-vip-glow-strong': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.28)`,
    '--mobile-vip-bg-start': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.34)`,
    '--mobile-vip-bg-mid': `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.18)`,
    '--mobile-vip-bg-end': `rgba(${Math.max(0, Math.round(rgb.r * 0.18))}, ${Math.max(0, Math.round(rgb.g * 0.18))}, ${Math.max(0, Math.round(rgb.b * 0.18))}, 0.94)`,
  }
})

const mobileWalletStyle = computed(() => ({
  '--mobile-wallet-accent': visibleWalletAccentColor.value,
  '--mobile-wallet-switch-glow': getMobileWalletSwitchGlowColor(activeWallet.value),
  '--mobile-wallet-balance-left-glow': getMobileWalletLeftGlowColor(visibleWalletType.value),
  '--mobile-wallet-balance-right-glow': getMobileWalletRightGlowColor(visibleWalletType.value),
}))

function getMobileWalletAccentColor(walletType: HeaderWalletType) {
  if (walletType === 'SC') return '#68EE4F'
  if (walletType === 'GC') return '#FDD015'
  return '#C774FF'
}

function getMobileWalletSwitchGlowColor(walletType: HeaderWalletType) {
  if (walletType === 'SC') return 'rgba(104, 238, 79, 0.12)'
  if (walletType === 'GC') return 'rgba(253, 208, 21, 0.12)'
  return 'rgba(199, 116, 255, 0.12)'
}

function getMobileWalletLeftGlowColor(walletType: HeaderWalletType) {
  if (walletType === 'SC') return 'rgba(104, 238, 79, 0.16)'
  if (walletType === 'GC') return 'rgba(253, 208, 21, 0.16)'
  return 'rgba(199, 116, 255, 0.14)'
}

function getMobileWalletRightGlowColor(walletType: HeaderWalletType) {
  if (walletType === 'SC') return 'rgba(104, 238, 79, 0.09)'
  if (walletType === 'GC') return 'rgba(253, 208, 21, 0.09)'
  return 'rgba(199, 116, 255, 0.08)'
}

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

let mobileHeaderScrollFrame = 0

function updateMobileHeaderScrollState() {
  if (mobileHeaderScrollFrame) return
  mobileHeaderScrollFrame = window.requestAnimationFrame(() => {
    mobileHeaderScrollFrame = 0
    const nextScrolled = window.scrollY > 4
    if (isPageScrolled.value !== nextScrolled) isPageScrolled.value = nextScrolled
  })
}

watch(walletSwitchOptions, options => {
  if ((options as readonly HeaderWalletType[]).includes(activeWallet.value)) return
  setActiveWallet(options[0])
}, { immediate: true })

onMounted(() => {
  hasMounted.value = true
  updateMobileHeaderScrollState()
  window.addEventListener('scroll', updateMobileHeaderScrollState, { passive: true })
  void refreshInstalledState()
})

onUnmounted(() => {
  if (mobileHeaderScrollFrame) window.cancelAnimationFrame(mobileHeaderScrollFrame)
  mobileHeaderScrollFrame = 0
  if (walletSwitchMotionTimer) clearTimeout(walletSwitchMotionTimer)
  walletSwitchMotionTimer = null
  window.removeEventListener('scroll', updateMobileHeaderScrollState)
})
</script>

<template>
  <header
    class="mobile-header-shell fixed left-0 right-0 top-0 z-40 min-[1001px]:hidden"
    :class="{
      'mobile-header-shell--scrolled': isPageScrolled,
    }"
  >
    <div class="mobile-header-panel">
      <div v-if="isWalletHeader" key="wallet" class="mobile-header-single">
        <NuxtLink to="/" class="mobile-header-single__brand" :aria-label="`${brand.name} home`"><img :src="brand.assets.logoWordmark" alt=""></NuxtLink>
        <button type="button" class="mobile-header-single__support" aria-label="Open support" :disabled="supportPending" @click="openMobileSupport"><img src="/images/header/support.webp" alt=""></button>
        <span v-if="showMobileInstallButton" class="mobile-header-single__install-wrap">
          <button type="button" class="mobile-download-button mobile-header-single__install" data-pwa-install-origin :aria-label="installRewardBadgeLabel ? `Install app and get ${installRewardBadgeLabel}` : 'Install app'" @click="installApp()">
            <img src="/icons/icon-download.svg" alt="" class="mobile-download-button__icon">
          </button>
          <span v-if="showInstallRewardBadge" class="mobile-download-button__reward" aria-hidden="true">{{ installRewardBadgeLabel }}</span>
        </span>
        <NuxtLink to="/vip" class="mobile-header-single__vip" data-vip-route-target aria-label="VIP"><img :src="currentLevelIcon || '/images/vip/level-icon/v1.webp'" alt=""></NuxtLink>
        <button
          type="button"
          class="mobile-header-single__wallet"
          :class="[`mobile-header-single__wallet--${visibleWalletType.toLowerCase()}`, { 'mobile-header-single__wallet--switching': walletSwitchMotion !== null }]"
          :aria-label="`Switch ${visibleWalletType} wallet, balance ${visibleWalletBalance}`" :data-wallet-fly-target="visibleWalletType" data-wallet-fly-tab="true" data-wallet-fly-value="true" :data-wallet-fly-options="walletSwitchOptions.join(',')" data-currency-tutorial-target="wallets" @click="toggleVisibleWallet">
          <span class="mobile-header-single__coin"><img
            v-for="currency in walletSwitchOptions"
            :key="currency"
            :src="getWalletIcon(currency)"
            alt=""
            :class="visibleWalletType === currency ? 'mobile-header-single__coin-image--active' : 'mobile-header-single__coin-image--idle'"
          ></span>
          <span :key="visibleWalletType" class="mobile-header-single__amount mobile-currency-amount-enter" :class="mobileWalletBalanceSizeClass">
            <span
              v-for="item in visibleWalletBalanceChars"
              :key="item.id"
              class="mobile-balance__char"
              :class="item.isDigit ? 'mobile-balance__char--digit' : 'mobile-balance__char--symbol'"
            >
              <span
                v-if="item.isDigit"
                class="mobile-balance__digit-reel"
                :style="{ '--mobile-digit-offset': String(item.digitOffset), '--mobile-roll-delay': item.rollDelay }"
              >
                <span v-for="(digit, digitIndex) in mobileBalanceReelDigits" :key="digitIndex" class="mobile-balance__digit">{{ digit }}</span>
              </span>
              <template v-else>{{ item.char }}</template>
            </span>
          </span>
          <span class="mobile-header-single__arrow" aria-hidden="true"></span>
        </button>
        <button type="button" class="mobile-header-single__buy" aria-label="Buy coins" @click="goToRecharge"><img src="/images/header/shop.webp" alt=""><span>BUY</span></button>
      </div>

      <div v-else key="guest" class="mobile-guest-header">
        <NuxtLink to="/" class="mobile-guest-brand" :aria-label="`${brand.name} home`">
          <picture class="mobile-guest-brand__picture">
            <source media="(min-width: 351px)" :srcset="brand.assets.logoWordmark" />
            <img :src="brand.assets.logoMark" alt="" class="mobile-guest-brand__badge" />
          </picture>
        </NuxtLink>
        <div class="mobile-guest-actions">
          <button type="button" class="mobile-guest-login" @click="handleLoginClick">Log In</button>
          <button type="button" class="mobile-guest-signup" @click="handleSignupClick">Sign Up</button>
        </div>
      </div>

    </div>
  </header>

</template>

<style scoped>
.mobile-wallet-coin {
  display: block;
  width: 25px;
  height: 25px;
  flex: 0 0 auto;
  object-fit: contain;
}

.mobile-header-shell {
  --mobile-header-control-size: clamp(27px, 8vw, 32px);
  position: fixed;
  top: 0;
  right: 0;
  left: 0;
  z-index: 40;
  width: auto;
  max-width: none;
  height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  overflow-anchor: none;
}

.mobile-header-shell--scrolled {
  background: transparent;
}

.mobile-header-shell::before {
  position: absolute;
  inset: 0 0 4px;
  z-index: 0;
  height: auto;
  background: linear-gradient(90deg, rgba(8, 24, 52, 0.96) 0%, rgba(25, 24, 65, 0.94) 55%, rgba(38, 13, 54, 0.95) 100%);
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  box-shadow: 0 6px 18px rgba(4, 15, 42, 0.26), inset 0 -1px 0 rgba(61, 213, 255, 0.1);
  content: '';
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease;
}

.mobile-header-shell--scrolled::before {
  opacity: 1;
}

.mobile-header-panel {
  position: relative;
  min-height: 44px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
}

.mobile-header-panel::before,
.mobile-header-panel::after {
  content: none;
}

:global(html.is-home-pinch-zoomed) .mobile-header-shell::before {
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
  box-shadow: none;
}

.nova-mobile-wallet-header {
  display: flex;
  width: 100%;
  height: 44px;
  min-width: 0;
  align-items: center;
  gap: 5px;
  padding: 0 13px;
}

.nova-mobile-brand {
  display: flex;
  min-width: var(--mobile-header-control-size);
  width: var(--mobile-header-control-size);
  flex: 0 0 var(--mobile-header-control-size);
  align-items: center;
  color: #fff;
}

.nova-mobile-brand__picture {
  display: flex;
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  align-items: center;
}

.nova-mobile-brand img {
  display: block;
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  object-fit: contain;
}

.nova-mobile-brand--icon-only img {
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  flex: 0 0 auto;
  object-fit: contain;
}

.nova-mobile-brand--icon-only {
  width: var(--mobile-header-control-size);
  flex: 0 0 var(--mobile-header-control-size);
}

.nova-mobile-wallets {
  display: flex;
  min-width: 0;
  flex: 1 1 0;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
}

.nova-mobile-wallet-switch {
  position: relative;
  isolation: isolate;
  overflow: visible;
  display: inline-flex;
  width: clamp(44px, 12.8vw, 50px);
  height: var(--mobile-header-control-size);
  min-width: clamp(44px, 12.8vw, 50px);
  flex: 0 0 clamp(44px, 12.8vw, 50px);
  align-items: center;
  padding: 0;
  border: 1px solid rgba(253, 208, 21, 0.72);
  border-radius: calc(var(--mobile-header-control-size) / 2);
  background: rgba(69, 47, 4, 0.92);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 0 10px var(--mobile-wallet-switch-glow);
}


.nova-mobile-wallet-switch--sc {
  border-color: rgba(104, 238, 79, 0.72);
  background: rgba(19, 58, 18, 0.92);
}

.nova-mobile-wallet-switch__coin {
  --wallet-switch-thumb-x: 0px;
  --wallet-switch-thumb-travel: calc(clamp(44px, 12.8vw, 50px) - var(--mobile-header-control-size) + 5px);
  position: absolute;
  top: 50%;
  left: -3px;
  z-index: 1;
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  max-width: none;
  object-fit: contain;
  transform: translate3d(var(--wallet-switch-thumb-x), -50%, 0);
  filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.28));
  transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.nova-mobile-wallet-switch__coin--end {
  --wallet-switch-thumb-x: var(--wallet-switch-thumb-travel);
}

.nova-mobile-balance,
.nova-mobile-locked-sc {
  position: relative;
  display: inline-flex;
  height: var(--mobile-header-control-size);
  min-width: 0;
  align-items: center;
  border-radius: calc(var(--mobile-header-control-size) / 2);
  color: #fff;
}

.nova-mobile-balance {
  width: 104px;
  min-width: 104px;
  max-width: 104px;
  flex: 0 0 104px;
  gap: 4px;
  border: 1px solid rgba(253, 208, 21, 0.5);
  padding: 0 3px 0 9px;
  background: linear-gradient(90deg, rgba(69, 47, 4, 0.96), rgba(38, 32, 16, 0.92));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04), 0 0 8px var(--mobile-wallet-balance-right-glow);
}


.nova-mobile-balance--sc {
  border-color: rgba(104, 238, 79, 0.5);
  background: linear-gradient(90deg, rgba(19, 58, 18, 0.96), rgba(14, 38, 19, 0.92));
}

.nova-mobile-locked-sc__coin {
  position: absolute;
  top: 50%;
  left: -3px;
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  max-width: none;
  object-fit: contain;
  transform: translateY(-50%);
  filter: drop-shadow(0 2px 5px rgba(0, 0, 0, 0.26));
}

.nova-mobile-balance__amount {
  display: inline-flex;
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  padding-left: 3px;
  font-size: clamp(9px, 2.9vw, 11px);
  font-weight: 700;
  line-height: 1;
  text-overflow: ellipsis;
  text-align: left;
  white-space: nowrap;
}

.mobile-header-single__amount {
  line-height: 1.1;
}

.mobile-header-single__amount--medium {
  font-size: 11.5px;
}

.mobile-header-single__amount--long {
  font-size: 10.5px;
}

.mobile-header-single__amount--tiny {
  font-size: 9.5px;
}

.mobile-balance__char {
  display: inline-block;
  height: 1.1em;
  line-height: 1.1;
  vertical-align: bottom;
  white-space: nowrap;
}

.mobile-balance__char--digit {
  position: relative;
  min-width: 0.57em;
  height: 1.1em;
  overflow: hidden;
  text-align: center;
  transform: translateZ(0);
}

.mobile-balance__char--symbol {
  opacity: 0.84;
}

.mobile-balance__digit-reel {
  display: flex;
  flex-direction: column;
  animation: mobile-balance-digit-reel 0.68s cubic-bezier(0.2, 0.76, 0.22, 1) both;
  animation-delay: var(--mobile-roll-delay);
  transform: translate3d(0, 0, 0);
  will-change: transform;
}

.mobile-balance__digit {
  display: block;
  height: 1.1em;
  line-height: 1.1;
}

@keyframes mobile-balance-digit-reel {
  to {
    transform: translate3d(0, calc(var(--mobile-digit-offset) * -1.1em), 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-balance__digit-reel {
    animation-duration: 1ms;
    animation-delay: 0ms;
  }
}

.nova-mobile-balance.mobile-wallet-balance--long .nova-mobile-balance__amount {
  font-size: 10px;
}

.nova-mobile-balance.mobile-wallet-balance--very-long .nova-mobile-balance__amount {
  font-size: 9px;
}

.nova-mobile-balance__add {
  display: inline-flex;
  width: 20px;
  height: 20px;
  flex: 0 0 20px;
  align-items: center;
  justify-content: center;
  border: 0;
  padding: 0;
  background: transparent;
}

.nova-mobile-balance__add img {
  width: 12px;
  height: 12px;
  object-fit: contain;
}

.nova-mobile-locked-sc {
  width: auto;
  min-width: 48px;
  flex: 1 1 56px;
  gap: 2px;
  border: 1px solid rgba(104, 238, 79, 0.34);
  padding: 0 3px 0 calc(var(--mobile-header-control-size) - 1px);
  background: rgba(17, 51, 17, 0.82);
  color: rgba(202, 255, 190, 0.86);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}

.nova-mobile-locked-sc__amount {
  color: #fff;
}

.nova-mobile-locked-sc__info {
  display: inline-flex;
  width: 11px;
  height: 11px;
  flex: 0 0 11px;
  align-items: center;
  justify-content: center;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 7px;
  font-weight: 800;
  line-height: 1;
}

.nova-mobile-wallet-header .mobile-download-button,
.nova-mobile-wallet-header .mobile-vip-button {
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  min-width: var(--mobile-header-control-size);
  flex: 0 0 var(--mobile-header-control-size);
  border: 1px solid rgba(38, 221, 255, 0.66);
  border-radius: 50%;
  background: linear-gradient(135deg, rgba(10, 90, 130, 0.68), rgba(42, 17, 88, 0.86));
  box-shadow: inset 0 1px 0 rgba(255,255,255,.13), 0 0 12px rgba(29, 215, 255, .14);
}

.nova-mobile-wallet-header .mobile-download-button__icon {
  width: 22px;
  height: 22px;
}

.nova-mobile-wallet-header .mobile-download-button.pwa-install-origin--feedback {
  animation: mobile-install-origin-feedback 720ms cubic-bezier(0.2, 0.88, 0.24, 1) both;
}

@keyframes mobile-install-origin-feedback {
  0% {
    filter: brightness(1.3) saturate(1.16);
    transform: scale(0.91);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.13), 0 0 0 0 rgba(45, 229, 255, 0.52);
  }

  38% {
    filter: brightness(1.14) saturate(1.08);
    transform: scale(1.09);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.13), 0 0 0 4px rgba(45, 229, 255, 0.1), 0 0 17px rgba(133, 84, 255, 0.4);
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
  .nova-mobile-wallet-header .mobile-download-button.pwa-install-origin--feedback {
    animation: none;
  }
}

.nova-mobile-wallet-header .mobile-vip-button {
  overflow: visible;
  border: 0;
  background: transparent;
}

.nova-mobile-wallet-header .mobile-vip-button::before {
  content: none;
}

.nova-mobile-wallet-header .mobile-vip-button__icon {
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  max-width: none;
  object-fit: contain;
  filter: drop-shadow(0 0 7px rgba(207, 75, 255, 0.3));
}

.mobile-guest-header {
  min-height: 44px;
  height: 44px;
  padding: 0 13px;
}

.mobile-guest-brand {
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  flex: 0 0 var(--mobile-header-control-size);
}

.mobile-guest-brand__picture {
  display: flex;
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  align-items: center;
}

.mobile-guest-brand__badge {
  display: block;
  width: var(--mobile-header-control-size);
  height: var(--mobile-header-control-size);
  object-fit: contain;
}

@media (min-width: 351px) {
  .mobile-guest-brand,
  .mobile-guest-brand__picture {
    width: clamp(78px, 24vw, 102px);
    flex-basis: clamp(78px, 24vw, 102px);
  }

  .mobile-guest-brand__badge {
    width: 100%;
    height: var(--mobile-header-control-size);
  }
}

@media (min-width: 351px) and (max-width: 1000px) {
  .nova-mobile-brand,
  .nova-mobile-brand__picture {
    width: 96px;
    flex-basis: 96px;
  }

  .nova-mobile-brand img {
    width: 96px;
    height: var(--mobile-header-control-size);
  }
}

.mobile-guest-login,
.mobile-guest-signup {
  min-width: 68px;
  height: var(--mobile-header-control-size);
  border-radius: calc(var(--mobile-header-control-size) / 2);
  padding: 0 10px;
  font-size: 11px;
  letter-spacing: 0;
}

.mobile-guest-signup {
  border: 0;
  background: linear-gradient(103.24deg, #00d9ff 0%, #635bff 52%, #a82bff 100%);
  color: #fff;
  font-weight: 800;
  box-shadow: 0 2px 12px rgba(99, 91, 255, 0.32);
}

.mobile-guest-login {
  border: 1px solid rgba(73, 207, 255, 0.7);
  background: rgba(12, 33, 86, 0.9);
  color: #d8f8ff;
  font-weight: 500;
  box-shadow: none;
}

@media (max-width: 350px) {
  .nova-mobile-wallet-header {
    gap: 3px;
    padding-inline: 9px;
  }

  .nova-mobile-brand {
    min-width: 30px;
    flex-basis: 30px;
  }

  .nova-mobile-brand__picture,
  .mobile-guest-brand__picture {
    width: 30px;
  }

  .nova-mobile-brand img,
  .mobile-guest-brand__badge {
    width: 30px;
    height: 30px;
  }

  .nova-mobile-wallets {
    gap: 3px;
  }

  .mobile-guest-login,
  .mobile-guest-signup {
    min-width: 64px;
    padding-inline: 8px;
  }

  .nova-mobile-locked-sc {
    min-width: 46px;
    flex-basis: 48px;
  }
}
</style>
