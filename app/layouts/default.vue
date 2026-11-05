<script setup lang="ts">
import { MAIL_ENABLED } from '~/constants/mail'
import type { AuthModalTab } from '~/composables/useAuthModal'

const route = useRoute()
const hasManagedBottomSpacing = computed(() => ['/', '/recharge', '/games', '/vip', '/redeem', '/promotions'].includes(route.path.replace(/\/$/, '') || '/'))
const isDevBuild = import.meta.dev
const showDrawer = ref(false)
const showFooter = computed(() => !route.path.startsWith('/games/'))
const { openAuthModal } = useAuthModal()
const { sidebarCollapsed } = useSidebar()

function normalizeAuthQueryTab(value: unknown): AuthModalTab | null {
  const rawValue = Array.isArray(value) ? value[0] : value
  return rawValue === 'login' || rawValue === 'register' ? rawValue : null
}

async function openAuthFromQuery(authQuery: unknown) {
  const tab = normalizeAuthQueryTab(authQuery)
  if (!tab) return

  const from = typeof route.query.from === 'string' ? route.query.from : undefined
  const { auth: _auth, from: _from, ...query } = route.query
  await navigateTo({ path: route.path, query, hash: route.hash }, { replace: true })
  await nextTick()
  openAuthModal(tab, from)
}

onMounted(() => {
  watch(() => route.query.auth, openAuthFromQuery, { immediate: true })
})

watch(() => route.fullPath, () => {
  showDrawer.value = false
})

onMounted(() => {
  document.documentElement.classList.add('app-mounted')
})
</script>

<template>
  <div
    class="default-layout-shell min-h-screen"
    :class="{ 'default-layout-shell--sidebar-collapsed': sidebarCollapsed }"
  >
    <MobileDrawer v-if="showDrawer" @close="showDrawer = false" />

    <TheHeader />
    <MobileHeader />
    <TheSidebar />

    <main
      :data-profile-page="route.path.replace(/\/$/, '') === '/profile' || undefined"
      :class="{ 'default-layout-main--managed-bottom': hasManagedBottomSpacing, 'default-layout-main--home-footer': route.path === '/' }"
      class="default-layout-main relative z-[1] min-h-screen pt-[44px] pb-[calc(clamp(64px,20vw,82px)+max(env(safe-area-inset-bottom),8px))] min-[1001px]:pt-[88px] min-[1001px]:pb-0"
    >
      <slot />
    </main>

    <div v-if="showFooter" class="default-layout-footer relative z-[1]" :class="{ 'hidden min-[1001px]:block': route.path !== '/' }">
      <TheFooter />
    </div>

    <MobileBottomNav @open-menu="showDrawer = true" />
    <FortuneDayByDayGmTool v-if="isDevBuild" />

    <AuthModal />
    <SearchModal />
    <ClientOnly>
      <PlayerMailModal v-if="MAIL_ENABLED" />
      <NewUserOnboardingHost />
    </ClientOnly>
    <PostAuthPromptCoordinator />
    <DailyPwaInstallPromptModal />
    <PwaInstallGuideModal />
    <InstallRewardClaimedModal />
    <MobileLandscapeBlocker />
    <UiSonner />
  </div>
</template>

<style scoped>
.default-layout-shell {
  position: relative;
  isolation: isolate;
  background: transparent;
}

.default-layout-main {
  box-sizing: border-box;
  padding-bottom: calc(clamp(64px, 20vw, 82px) + max(env(safe-area-inset-bottom), 8px) + 24px);
  padding-right: max(6px, env(safe-area-inset-right));
  padding-left: max(6px, env(safe-area-inset-left));
}

.default-layout-main { background: var(--pb-bg, #080d28); }

@media (min-width: 1001px) {
  .default-layout-shell {
    --app-sidebar-width: 260px;
  }

  .default-layout-shell--sidebar-collapsed {
    --app-sidebar-width: 72px;
  }

  .default-layout-main,
  .default-layout-footer {
    margin-left: var(--app-sidebar-width);
    transition: margin-left 360ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .default-layout-main {
    padding-top: 60px;
    padding-bottom: 48px;
  }
}

@media (min-width: 1001px) and (max-width: 1280px) {
  .default-layout-shell {
    --app-sidebar-width: 220px;
  }

  .default-layout-shell--sidebar-collapsed {
    --app-sidebar-width: 72px;
  }
}

.default-layout-main--managed-bottom {
  padding-bottom: calc(60px + min(env(safe-area-inset-bottom, 0px), 34px) + 16px);
}

.default-layout-main--managed-bottom :deep(.coin-store),
.default-layout-main--managed-bottom :deep(.catalog-page),
.default-layout-main--managed-bottom :deep(.vip-page),
.default-layout-main--managed-bottom :deep(.cashout-page),
.default-layout-main--managed-bottom :deep(.promotions-page) {
  min-height: 0;
  padding-bottom: 0;
}

@media (min-width: 1001px) {
  .default-layout-main--managed-bottom { padding-bottom: 24px; }
}
@media (max-width: 1000px) {
  .default-layout-main[data-profile-page] { padding-bottom: calc(60px + min(env(safe-area-inset-bottom, 0px), 34px) + 16px); }
  .default-layout-main--home-footer { padding-bottom: 0; }
}
</style>
