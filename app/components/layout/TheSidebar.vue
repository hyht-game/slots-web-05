<script setup lang="ts">
type SidebarItem = {
  activeIcon: string
  icon: string
  id: string
  label: string
  path: string
}

const route = useRoute()
const { installApp } = useInstallAppAction()
const { isOpen: installGuideOpen } = useInstallGuide()
const { sidebarCollapsed } = useSidebar()
const menuIconUrl = (path: string) => `${path}${path.includes('?') ? '&' : '?'}rev=20260911a`

const sidebarItems: SidebarItem[] = [
  { id: 'casino', label: 'Casino', path: '/', icon: '/icons/menu/casino.webp', activeIcon: '/icons/menu/casino-active.webp' },
  { id: 'shop', label: 'Shop', path: '/recharge', icon: '/icons/menu/shop.webp', activeIcon: '/icons/menu/shop-active.webp' },
  { id: 'game', label: 'Game', path: '/games', icon: '/icons/menu/game.webp', activeIcon: '/icons/menu/game-active.webp' },
  { id: 'bronze', label: 'Bronze', path: '/vip', icon: '/icons/menu/bronze.webp', activeIcon: '/icons/menu/bronze-active.webp' },
  { id: 'redeem', label: 'Redeem', path: '/redeem', icon: '/icons/menu/redeem.webp', activeIcon: '/icons/menu/redeem-active.webp' },
  { id: 'promos', label: 'Promos', path: '/promotions', icon: '/icons/menu/promos.webp', activeIcon: '/icons/menu/promos-active.webp' },
]

function isItemActive(item: SidebarItem) {
  if (item.path === '/') return route.path === '/'
  if (item.id === 'shop') return route.path.startsWith('/recharge') || route.path.startsWith('/purchase-history')
  if (item.id === 'game') {
    return route.path.startsWith('/games') || route.path.startsWith('/providers') || route.path.startsWith('/play')
  }
  return route.path === item.path || route.path.startsWith(`${item.path}/`)
}

async function handleInstall() {
  await installApp()
}
</script>

<template>
  <aside class="phiboss-sidebar" :class="{ 'phiboss-sidebar--collapsed': sidebarCollapsed }" aria-label="Primary navigation">
    <nav class="phiboss-sidebar__nav">
      <NuxtLink
        v-for="item in sidebarItems"
        :key="item.id"
        :to="item.path"
        class="phiboss-sidebar__item"
        :class="{ 'phiboss-sidebar__item--active': isItemActive(item), 'phiboss-sidebar__item--casino': item.id === 'casino' }"
        :aria-current="isItemActive(item) ? 'page' : undefined"
      >
        <img
          src="/icons/menu/active-background.webp"
          alt=""
          class="phiboss-sidebar__active-bg"
          :class="{ 'phiboss-sidebar__active-bg--visible': isItemActive(item) }"
          aria-hidden="true"
        />
        <span class="phiboss-sidebar__icon-wrap">
          <img
            :src="menuIconUrl(item.icon)"
            alt=""
            class="phiboss-sidebar__icon phiboss-sidebar__icon--idle"
            draggable="false"
          />
          <img
            :src="menuIconUrl(item.activeIcon)"
            alt=""
            class="phiboss-sidebar__icon phiboss-sidebar__icon--active"
            draggable="false"
          />
        </span>
        <span class="phiboss-sidebar__label">{{ item.label }}</span>
        <span v-if="sidebarCollapsed" class="phiboss-sidebar__tooltip">{{ item.label }}</span>
      </NuxtLink>

      <button type="button" class="phiboss-sidebar__item" :class="{ 'phiboss-sidebar__item--active': installGuideOpen }" @click="handleInstall">
        <span class="phiboss-sidebar__icon-wrap">
          <img src="/icons/menu/install.webp" alt="" class="phiboss-sidebar__icon phiboss-sidebar__icon--idle" draggable="false" />
          <img src="/icons/menu/install-active.webp" alt="" class="phiboss-sidebar__icon phiboss-sidebar__icon--active" draggable="false" />
        </span>
        <span class="phiboss-sidebar__label">Install</span>
        <span v-if="sidebarCollapsed" class="phiboss-sidebar__tooltip">Install</span>
      </button>
    </nav>

  </aside>
</template>

<style scoped>
.phiboss-sidebar {
  position: fixed;
  z-index: 60;
  top: 60px;
  bottom: 0;
  left: 0;
  display: none;
  width: 260px;
  overflow: visible;
  border-right: 2px solid #161c54;
  background: linear-gradient(90deg, #0a0d30 0%, #0b0d31 50%, #0d1037 100%);
  box-shadow: 8px 0 28px rgba(2, 5, 25, 0.28);
  transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1);
}

.phiboss-sidebar::after {
  display: none;
}

.phiboss-sidebar--collapsed { width: 72px; }

.phiboss-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 10px;
}

.phiboss-sidebar__item {
  position: relative;
  isolation: isolate;
  display: flex;
  width: 100%;
  height: 60px;
  flex: 0 0 60px;
  align-items: center;
  gap: 16px;
  border: 0;
  border-radius: 14px;
  padding: 0 18px;
  background: transparent;
  color: #768ec5;
  cursor: pointer;
  text-align: left;
  transition: color 180ms ease, filter 180ms ease, transform 180ms ease;
}

.phiboss-sidebar__item:hover {
  color: #a9baff;
  filter: brightness(1.12);
  transform: translateX(2px);
}

.phiboss-sidebar__item--active {
  color: #fff;
  text-shadow: none;
}

.phiboss-sidebar__active-bg {
  position: absolute;
  z-index: -1;
  inset: 50% auto auto 50%;
  width: calc(100% + 18px);
  height: 68px;
  max-width: none;
  object-fit: fill;
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.96);
  pointer-events: none;
  transition: opacity 220ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.phiboss-sidebar__active-bg--visible {
  opacity: 0.92;
  transform: translate(-50%, -50%) scale(1);
}

.phiboss-sidebar__icon-wrap {
  position: relative;
  display: inline-flex;
  width: 40px;
  height: 44px;
  flex: 0 0 40px;
  align-items: center;
  justify-content: center;
}

.phiboss-sidebar__icon {
  position: absolute;
  inset: 50% auto auto 50%;
  display: block;
  width: 34px;
  height: 34px;
  max-width: none;
  object-fit: contain;
  filter: drop-shadow(0 0 9px rgba(72, 133, 255, 0.2));
  transform: translate(-50%, -50%);
  transition:
    opacity 200ms ease,
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
    filter 220ms ease;
  will-change: opacity, transform;
}

.phiboss-sidebar__icon--active {
  width: 40px;
  height: 40px;
  opacity: 0;
  filter: drop-shadow(0 0 12px rgba(182, 89, 255, 0.44));
  transform: translate(-50%, -50%) scale(0.86);
}

.phiboss-sidebar__item--active .phiboss-sidebar__icon--idle {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.9);
}

.phiboss-sidebar__item--active .phiboss-sidebar__icon--active {
  opacity: 1;
  transform: translate(-50%, -50%) scale(1);
}

.phiboss-sidebar__label {
  position: relative;
  isolation: isolate;
  min-width: 0;
  overflow: visible;
  font-family: var(--font-body);
  font-size: 18px;
  font-weight: 400;
  line-height: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: opacity 160ms ease, transform 220ms ease;
}

.phiboss-sidebar__label::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: -12px -20px;
  background: radial-gradient(ellipse, rgba(104, 116, 231, 0.27), rgba(116, 66, 200, 0.1) 45%, transparent 72%);
  pointer-events: none;
}

.phiboss-sidebar__item--active .phiboss-sidebar__label::before {
  display: none;
}

.phiboss-sidebar--collapsed .phiboss-sidebar__item { justify-content: center; gap: 0; padding: 0; }
.phiboss-sidebar--collapsed .phiboss-sidebar__label { position: absolute; opacity: 0; pointer-events: none; transform: translateX(-8px); }

.phiboss-sidebar__tooltip {
  position: absolute;
  top: 50%;
  left: calc(100% + 12px);
  z-index: 5;
  padding: 8px 12px;
  border: 1px solid rgba(98, 121, 255, 0.28);
  border-radius: 6px;
  background: rgba(8, 14, 52, 0.97);
  color: #fff;
  font-size: 13px;
  opacity: 0;
  pointer-events: none;
  transform: translate(-6px, -50%);
  transition: opacity 160ms ease, transform 160ms ease;
  white-space: nowrap;
}

.phiboss-sidebar__item:hover .phiboss-sidebar__tooltip { opacity: 1; transform: translate(0, -50%); }

@media (min-width: 1001px) { .phiboss-sidebar { display: block; } }

@media (min-width: 1001px) and (max-width: 1280px) {
  .phiboss-sidebar { width: 220px; }
  .phiboss-sidebar--collapsed { width: 72px; }
  .phiboss-sidebar__item { gap: 14px; padding: 0 12px; }
  .phiboss-sidebar__label { font-size: 18px; }
}

@media (prefers-reduced-motion: reduce) {
  .phiboss-sidebar,
  .phiboss-sidebar__item,
  .phiboss-sidebar__active-bg,
  .phiboss-sidebar__icon,
  .phiboss-sidebar__label,
  .phiboss-sidebar__tooltip { transition: none; }
}
</style>
