<script setup lang="ts">
const route = useRoute()
const emit = defineEmits<{ close: [] }>()
const { lockPageScroll, unlockPageScroll } = usePageScrollLock()
const brand = useBrand()
const drawerRef = ref<HTMLElement | null>(null)

// 抽屉本身就是一个弹层：支持 Esc、焦点陷阱与安卓返回键关闭。
useModalLayer({
  isOpen: () => true,
  panel: drawerRef,
  onClose: () => emit('close'),
})

const mainNav = [
  { label: 'Home', path: '/', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>` },
  { label: 'Latest Releases', path: getGameTagPagePath('NewGame'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>` },
  { label: 'History', path: '/games', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>` },
  { label: 'Challenges', path: '/challenges', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>` },
  { label: 'Promotions', path: '/promotions', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h7v7H3z"/><path d="M14 3h7v7h-7z"/><path d="M14 14h7v7h-7z"/><path d="M3 14h7v7H3z"/></svg>` },
]

const gameNav = [
  { label: 'Originals', path: getGameTagPagePath('ORIGINALS'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>` },
  { label: 'Slots', path: getGameTagPagePath('SLOT'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>` },
  { label: 'Live Dealers', path: getGameTagPagePath('LIVE'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m22 8-6 4 6 4V8Z"/><rect width="14" height="12" x="2" y="6" rx="2"/></svg>` },
  { label: `${brand.name} Picks`, path: getGameTagPagePath('ALL'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg>` },
  { label: 'Blackjack', path: getGameTagPagePath('BLACKJACK'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 9v6M9 12h6"/></svg>` },
  { label: 'Roulette', path: getGameTagPagePath('ROULETTE'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>` },
  { label: 'Game Shows', path: getGameTagPagePath('GAME_SHOW'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>` },
  { label: 'Baccarat', path: getGameTagPagePath('BACCARAT'), icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 4v16M2 12h20"/></svg>` },
  { label: 'Providers', path: '/games?category=ALL', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>` },
]

const bottomNav = [
  { label: 'VIP', path: '/vip', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>` },
  { label: 'Blog', path: '/blog', icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/></svg>` },
]

function isActive(path: string) {
  const basePath = path.split('?')[0] || ''
  const routePath = route.path.split('?')[0] || ''
  if (path.includes('?')) return route.fullPath === path
  if (basePath === '/games') return routePath === '/games'
  if (basePath.startsWith('/games/')) return routePath === basePath
  return basePath === routePath || (basePath !== '/' && routePath?.startsWith(basePath) || false)
}

onMounted(lockPageScroll)
onUnmounted(unlockPageScroll)
</script>

<template>
  <!-- 遮罩 -->
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[80] lg:hidden"
      @click="emit('close')"
    >
      <div class="absolute inset-0 bg-black/50 backdrop-blur-sm" ></div>

      <!-- 抽屉 -->
      <Transition name="slide-right">
        <div
          v-if="true"
          ref="drawerRef"
          class="absolute top-0 left-0 h-full w-[280px] flex flex-col overflow-hidden"
          style="background: #0f0f15; border-right: 1px solid rgba(255,255,255,0.06);"
          @click.stop
        >
          <!-- 头部 -->
          <div class="flex items-center justify-between h-14 px-4 shrink-0" style="border-bottom: 1px solid rgba(255,255,255,0.06);">
            <NuxtLink to="/" class="flex items-center gap-2" @click="emit('close')">
              <img :src="brand.assets.logoMark" alt="" class="h-8 w-8 object-contain">
              <span class="text-white font-bold">{{ brand.name }}</span>
            </NuxtLink>
            <button class="w-8 h-8 rounded-lg flex items-center justify-center" style="color: rgba(255,255,255,0.5);" @click="emit('close')">
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>

          <!-- 导航 -->
          <div class="flex-1 overflow-y-auto py-3 px-2">
            <template v-for="item in mainNav" :key="item.path">
              <NuxtLink
                :to="item.path"
                class="flex items-center gap-3 px-3 py-3 rounded-xl mb-0.5 transition-all duration-200"
                :style="isActive(item.path)
                  ? 'background: rgba(166,57,245,0.15); color: #A639F5;'
                  : 'color: rgba(255,255,255,0.5);'"
                @click="emit('close')"
              >
                <span v-html="item.icon" />
                <span class="text-sm font-medium">{{ item.label }}</span>
              </NuxtLink>
            </template>

            <div class="px-3 py-2 mt-2">
              <span class="text-[10px] font-semibold uppercase tracking-wider" style="color: rgba(255,255,255,0.2);">Games</span>
            </div>

            <template v-for="item in gameNav" :key="item.path">
              <NuxtLink
                :to="item.path"
                class="flex items-center gap-3 px-3 py-3 rounded-xl mb-0.5 transition-all duration-200"
                :style="isActive(item.path)
                  ? 'background: rgba(166,57,245,0.15); color: #A639F5;'
                  : 'color: rgba(255,255,255,0.5);'"
                @click="emit('close')"
              >
                <span v-html="item.icon" />
                <span class="text-sm font-medium">{{ item.label }}</span>
              </NuxtLink>
            </template>
          </div>

          <!-- 底部 -->
          <div class="px-2 py-3 shrink-0" style="border-top: 1px solid rgba(255,255,255,0.06);">
            <template v-for="item in bottomNav" :key="item.path">
              <NuxtLink
                :to="item.path"
                class="flex items-center gap-3 px-3 py-3 rounded-xl mb-0.5 transition-all duration-200"
                :style="isActive(item.path)
                  ? 'background: rgba(166,57,245,0.15); color: #A639F5;'
                  : 'color: rgba(255,255,255,0.5);'"
                @click="emit('close')"
              >
                <span v-html="item.icon" />
                <span class="text-sm font-medium">{{ item.label }}</span>
              </NuxtLink>
            </template>
          </div>
        </div>
      </Transition>
    </div>
  </Teleport>
</template>

<style scoped>
.scrollbar-hide::-webkit-scrollbar { display: none; }
.scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
.slide-right-enter-active, .slide-right-leave-active { transition: transform 0.25s ease; }
.slide-right-enter-from, .slide-right-leave-to { transform: translateX(-100%); }
</style>
