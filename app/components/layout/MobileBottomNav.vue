<script setup lang="ts">
import { MAIL_ENABLED } from '~/constants/mail'
const emit = defineEmits<{ openMenu: [] }>()
const route = useRoute()
const { user } = useAuth()
const { openAuthModal } = useAuthModal()
const supportUnreadCount = useState('support-chat-unread-count', () => 0)
const { counts: mailCounts } = usePlayerMail()
const profileNotificationCount = computed(() => Math.max(0, supportUnreadCount.value) + (MAIL_ENABLED ? Math.max(mailCounts.value.unread, mailCounts.value.claimable) : 0))
const profileNotificationLabel = computed(() => profileNotificationCount.value > 99 ? '99+' : String(profileNotificationCount.value))

const menuIconUrl = (path: string) => `${path}${path.includes('?') ? '&' : '?'}rev=20260911a`
const items = [
  { label: 'Promos', path: '/promotions', iconDefault: '/icons/mobile-menu/events-default.webp', iconSelected: '/icons/mobile-menu/events-selected.webp' },
  { label: 'Redeem', path: '/redeem', iconDefault: '/icons/mobile-menu/redeem-default.webp', iconSelected: '/icons/mobile-menu/redeem-selected.webp' },
  { label: 'Casino', path: '/', iconDefault: '/icons/mobile-menu/home-default.webp', iconSelected: '/icons/mobile-menu/home-selected.webp' },
  { label: 'Shop', path: '/recharge', iconDefault: '/icons/mobile-menu/buy-default.webp', iconSelected: '/icons/mobile-menu/buy-selected.webp' },
  { label: 'Profile', path: '/profile', iconDefault: '/icons/mobile-menu/profile-default.webp', iconSelected: '/icons/mobile-menu/profile-selected.webp' },
] as const

const activePath = computed(() => getActiveParentPath(route.path))

function isActive(path: string) {
  return activePath.value === path
}

function getActiveParentPath(path: string) {
  const normalizedPath = path.split('?')[0]?.split('#')[0] || '/'

  if (normalizedPath === '/recharge' || normalizedPath.startsWith('/recharge/') || normalizedPath === '/purchase-history') {
    return '/recharge'
  }

  if (normalizedPath === '/redeem' || normalizedPath.startsWith('/redeem/')) {
    return '/redeem'
  }

  if (normalizedPath === '/promotions' || normalizedPath.startsWith('/promotions/')) {
    return '/promotions'
  }

  if (normalizedPath === '/profile' || normalizedPath.startsWith('/profile/')) {
    return '/profile'
  }

  return '/'
}

async function handleItemClick(item: typeof items[number]) {
  if (route.path === item.path) return
  if (item.path === '/profile' && !user.value) {
    openAuthModal('register')
    return
  }

  await navigateTo(item.path)
}
</script>

<template>
  <nav class="mobile-bottom-nav fixed bottom-0 left-0 right-0 z-50 min-[1001px]:hidden">
    <div class="mobile-bottom-nav__track">
      <button
        v-for="item in items"
        :key="item.label"
        type="button"
        class="mobile-bottom-nav__item"
        :class="{ 'mobile-bottom-nav__item--active': isActive(item.path) }"
        :aria-current="isActive(item.path) ? 'page' : undefined"
        @click="handleItemClick(item)"
      >
        <img src="/icons/menu/active-background.webp" alt="" class="mobile-bottom-nav__selection" decoding="async" draggable="false">
        <span class="mobile-bottom-nav__icon-wrap">
          <img :src="menuIconUrl(item.iconDefault)" alt="" class="mobile-bottom-nav__icon-img mobile-bottom-nav__icon-img--idle" loading="eager" decoding="async" draggable="false" />
          <img :src="menuIconUrl(item.iconSelected)" alt="" class="mobile-bottom-nav__icon-img mobile-bottom-nav__icon-img--selected" loading="eager" decoding="async" draggable="false" />
          <span v-if="item.path === '/profile' && profileNotificationCount > 0" class="mobile-bottom-nav__badge">{{ profileNotificationLabel }}</span>
        </span>
        <span class="mobile-bottom-nav__label">{{ item.label }}</span>
      </button>
    </div>
  </nav>
</template>

<style scoped>
.mobile-bottom-nav {
  --nav-height: clamp(64px, 20vw, 82px);
  --nav-safe-bottom: min(env(safe-area-inset-bottom, 0px), 34px);
  --nav-bg: linear-gradient(90deg, rgb(15, 20, 51) 0%, rgb(31, 11, 56) 42%, rgb(20, 20, 61) 72%, rgb(8, 41, 64) 100%);
  --nav-muted: rgba(140, 133, 184, 0.82);
  position: fixed;
  right: 0;
  bottom: 0;
  left: 0;
  width: 100%;
  height: calc(var(--nav-height) + var(--nav-safe-bottom));
  overflow: visible;
  padding-bottom: var(--nav-safe-bottom);
  background: var(--nav-bg);
  border: 0;
  box-shadow: 0 -3px 12px rgba(5, 184, 255, 0.18), 0 -2px 12px rgba(255, 20, 173, 0.18);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  isolation: isolate;
}

.mobile-bottom-nav::before {
  position: absolute;
  z-index: 0;
  bottom: calc(var(--nav-height) + var(--nav-safe-bottom));
  left: clamp(-74px, -17.333333vw, -55px);
  width: clamp(444px, 138.666667vw, 568px);
  height: clamp(196px, 61.333333vw, 251px);
  background: radial-gradient(71.43% 71.43% at 50% 50%, rgba(112, 31, 255, 0.3) 0%, rgba(46, 71, 255, 0.11) 50%, rgba(13, 46, 140, 0) 100%);
  opacity: 0.55;
  mix-blend-mode: normal;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  pointer-events: none;
  content: '';
}

.mobile-bottom-nav::after {
  position: absolute;
  z-index: 3;
  top: 0;
  right: 0;
  left: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(13, 219, 255, 0.7) 0%, rgba(117, 51, 255, 0.5) 50%, rgba(255, 20, 173, 0.72) 100%);
  box-shadow: 0 0 4px rgba(102, 51, 255, 0.24);
  pointer-events: none;
  content: '';
}

.mobile-bottom-nav__track {
  position: relative;
  z-index: 1;
  display: flex;
  height: var(--nav-height);
  overflow: visible;
}

.mobile-bottom-nav__item {
  position: relative;
  z-index: 2;
  display: flex;
  min-width: 0;
  flex: 1 1 0;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 0;
  border: 0;
  background: transparent;
  color: var(--nav-muted);
  padding: 0;
  text-align: center;
}

.mobile-bottom-nav__item--active {
  background: transparent;
  color: #ff74d4;
}

.mobile-bottom-nav__icon-wrap {
  position: relative;
  display: inline-flex;
  width: 78px;
  height: 54px;
  flex: 0 0 54px;
  align-items: center;
  justify-content: center;
}

.mobile-bottom-nav__badge {
  position: absolute;
  right: 8px;
  top: 4px;
  z-index: 3;
  display: inline-flex;
  min-width: 18px;
  height: 18px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: #FF4444;
  padding: 0 4px;
  color: #fff;
  font-size: 10px;
  font-weight: 900;
  line-height: 1;
  transform-origin: 50% 80%;
  animation: mobile-profile-badge-attention 480ms cubic-bezier(0.34, 1.56, 0.64, 1) 400ms 3 both;
}

@keyframes mobile-profile-badge-attention {
  0%,
  100% {
    transform: translateY(0) rotate(0deg) scale(1);
  }

  35% {
    transform: translateY(-4px) rotate(-8deg) scale(1.16);
  }

  65% {
    transform: translateY(-1px) rotate(7deg) scale(1.08);
  }
}

.mobile-bottom-nav__icon-img {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  transition: opacity 180ms ease;
  display: block;
  width: 32px;
  min-width: 0;
  max-width: 32px;
  height: 32px;
  object-fit: contain;
  pointer-events: none;
}
.mobile-bottom-nav__icon-img--selected { opacity: 0; }
.mobile-bottom-nav__item--active .mobile-bottom-nav__icon-img--idle { opacity: 0; }
.mobile-bottom-nav__item--active .mobile-bottom-nav__icon-img--selected { opacity: 1; }
.mobile-bottom-nav__selection { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; opacity: 0; transition: opacity 180ms ease; }
.mobile-bottom-nav__item--active .mobile-bottom-nav__selection { opacity: 1; }

.mobile-bottom-nav__item--active .mobile-bottom-nav__icon-img { width: 36px; max-width: 36px; height: 36px; }

.mobile-bottom-nav__item--active .mobile-bottom-nav__label {
  color: #ff74d4;
}

.mobile-bottom-nav__label {
  position: relative;
  transition: color 180ms ease;
  margin-top: -3px;
  color: currentColor;
  font-family: var(--font-body);
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0;
}

@media (max-width: 1000px) {
  .mobile-bottom-nav__track,
  .mobile-bottom-nav__item { height: 60px; }
  .mobile-bottom-nav__icon-wrap { height: 34px; flex-basis: 34px; }
  .mobile-bottom-nav__icon-img,
  .mobile-bottom-nav__item--active .mobile-bottom-nav__icon-img { width: 36px; max-width: 36px; height: 36px; }
  .mobile-bottom-nav__label { margin-top: 2px; line-height: 14px; }
}

.mobile-bottom-nav__item:not(.mobile-bottom-nav__item--active) .mobile-bottom-nav__label {
  color: var(--nav-muted) !important;
}

@media (max-width: 390px) {
  .mobile-bottom-nav__icon-wrap,
  .mobile-bottom-nav__icon-img {
    width: 20vw;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-bottom-nav__icon-img, .mobile-bottom-nav__selection, .mobile-bottom-nav__label { transition: none; }
  .mobile-bottom-nav__badge {
    animation: none;
  }
}
</style>
