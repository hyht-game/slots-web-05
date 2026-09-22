<script setup lang="ts">
import BrowserCompatibilityModal from '~/components/layout/BrowserCompatibilityModal.vue'

const brand = useBrand()
const route = useRoute()
useHead(() => ({ htmlAttrs: { 'data-page-surface': route.path === '/' ? 'home' : 'inner' } }))
let escapeFocusResetTimer: number | null = null

useSeoMeta({
  description: brand.meta.description,
  themeColor: brand.meta.themeColor,
  title: brand.meta.title,
})

useHead({
  titleTemplate: () => brand.meta.title,
  link: [
    { rel: 'icon', type: brand.assets.faviconSvg.endsWith('.svg') ? 'image/svg+xml' : brand.assets.faviconSvg.endsWith('.webp') ? 'image/webp' : 'image/png', href: brand.assets.faviconSvg },
    { rel: 'manifest', href: brand.assets.manifest },
    { rel: 'apple-touch-icon', href: brand.assets.appleTouchIcon },
  ],
})

useServerHead({ htmlAttrs: { 'data-brand': brand.id } })

function handleGlobalEscapeFocusReset(event: KeyboardEvent) {
  if (event.key !== 'Escape') return

  document.documentElement.classList.add('is-esc-closing-modal')

  const activeElement = document.activeElement
  if (activeElement instanceof HTMLElement) {
    activeElement.blur()
  }

  if (escapeFocusResetTimer !== null) {
    window.clearTimeout(escapeFocusResetTimer)
  }

  escapeFocusResetTimer = window.setTimeout(() => {
    document.documentElement.classList.remove('is-esc-closing-modal')
    escapeFocusResetTimer = null
  }, 420)
}

onMounted(() => {
  window.addEventListener('keydown', handleGlobalEscapeFocusReset, true)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleGlobalEscapeFocusReset, true)

  if (escapeFocusResetTimer !== null) {
    window.clearTimeout(escapeFocusResetTimer)
    escapeFocusResetTimer = null
  }

  document.documentElement.classList.remove('is-esc-closing-modal')
})
</script>

<template>
  <div class="app-shell">

    <!-- 给屏幕阅读器播报路由切换，提升 Nuxt 应用的可访问性。 -->
    <NuxtRouteAnnouncer />
    <!-- 全站统一走布局容器，具体页面内容再由 NuxtPage 注入。 -->
    <div class="app-route-layer">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </div>
    <BrowserCompatibilityModal />
  </div>
</template>

<style>
.app-shell {
  position: relative;
  min-height: 100vh;
  isolation: isolate;
  background: var(--nova-bg);
}


.app-route-layer {
  position: relative;
  z-index: 1;
  min-height: 100vh;
}

.app-route-layer > :first-child,
.default-layout-main > :first-child,
.play-layout,
.play-layout > main,
.play-layout > main > :first-child {
  background: transparent !important;
}
</style>
