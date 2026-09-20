<script setup lang="ts">
const currentYear = new Date().getFullYear()
const brand = useBrand()
const { toast } = useToast()
const { authUserKey } = useAuth()
const { openAuthModal } = useAuthModal()
const { $openSupportChat } = useNuxtApp()
const supportChatPending = ref(false)
const hasMounted = ref(false)
onMounted(() => { hasMounted.value = true })

const footerLinks = {
  games: [
    { label: 'Hot & Win', path: getGameTagPagePath('HOT_WIN') },
    { label: 'New Game', path: getGameTagPagePath('NewGame') },
    { label: 'All Games', path: '/games' },
    { label: 'Slots', path: getGameTagPagePath('SLOT') },
    { label: 'Mini Game', path: getGameTagPagePath('MINIGAME') },
  ],
  account: [
    { label: 'Buy Coins', path: '/recharge' },
    { label: 'Redeem', path: '/redeem' },
    { label: 'VIP Program', path: '/vip' },
    { label: 'Promotions', path: '/promotions' },
  ],
  legal: [
    { label: 'Terms of Service', path: '/terms' },
    { label: 'Privacy Policy', path: '/privacy' },
    { label: 'Responsible Gaming', path: '/responsible' },
    { label: 'Game Statement', path: '/game-statement' },
    { label: 'Sweepstakes Rules', path: '/sweepstakes-rules' },
  ],
}

async function openFooterSupportChat() {
  if (supportChatPending.value) return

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
</script>

<template>
  <footer class="site-footer">
    <div class="site-footer__inner app-content-shell px-4 lg:px-6 py-10">
      <div class="site-footer__grid grid grid-cols-2 gap-7 lg:grid-cols-[minmax(220px,1.25fr)_minmax(110px,0.7fr)_minmax(145px,0.85fr)_minmax(130px,0.8fr)_minmax(110px,0.7fr)] lg:gap-6">
        <!-- 品牌 -->
        <div class="col-span-2 lg:col-span-1">
          <div class="flex items-center gap-2 mb-4">
            <img :src="brand.assets.logoWordmark" :alt="brand.name" class="site-footer__logo" decoding="async" loading="lazy" />
          </div>
          <p class="site-footer__summary">
            {{ brand.copy.footer.description }}
          </p>
        </div>

        <div>
          <h4 class="site-footer__heading">Games</h4>
          <ul class="space-y-2.5">
            <li v-for="link in footerLinks.games" :key="link.path">
              <NuxtLink :to="link.path" class="site-footer__link">
                {{ link.label }}
              </NuxtLink>
            </li>
          </ul>
        </div>

        <div>
          <h4 class="site-footer__heading">Legal</h4>
          <ul class="space-y-2.5">
            <li v-for="link in footerLinks.legal" :key="link.path">
              <NuxtLink :to="link.path" class="site-footer__link">
                {{ link.label }}
              </NuxtLink>
            </li>
          </ul>
        </div>

        <div>
          <h4 class="site-footer__heading">Account</h4>
          <ul class="space-y-2.5">
            <li v-for="link in footerLinks.account" :key="link.path">
              <NuxtLink :to="link.path" class="site-footer__link">
                {{ link.label }}
              </NuxtLink>
            </li>
          </ul>
        </div>

        <div v-if="hasMounted && authUserKey">
          <h4 class="site-footer__heading">About</h4>
          <ul class="space-y-2.5">
            <li>
              <button
                type="button"
                class="site-footer__link"
                :disabled="supportChatPending"
                @click="openFooterSupportChat"
              >
                {{ supportChatPending ? 'Opening...' : 'Contact Us' }}
              </button>
            </li>
          </ul>
        </div>

      </div>

      <div class="site-footer__bottom mt-8 pt-5 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p class="text-xs text-center sm:text-left">
          &copy; {{ currentYear }} {{ brand.copy.footer.copyright }}
        </p>
        <p class="text-xs">18+ | Play Responsibly</p>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.site-footer {
  position: relative;
  color: #fff;
  background: #080d28;
  box-shadow: none;
}

.site-footer::before {
  position: absolute;
  inset: 0 0 auto;
  height: 1px;
  background: #24294f;
  content: '';
}

.site-footer__inner { padding-top: 28px; padding-bottom: 24px; }
.site-footer__grid { min-width: 0; gap: 22px; }
.site-footer__grid ul > li + li { margin-top: 7px; }

.site-footer__logo {
  display: block;
  width: 116px;
  height: auto;
  object-fit: contain;
}

.site-footer__summary {
  max-width: 300px;
  color: rgba(196, 207, 235, 0.62);
  font-size: 12px;
  line-height: 1.6;
}

.site-footer__heading {
  margin-bottom: 12px;
  color: #fff;
  font-family: var(--font-body);
  font-size: 13px;
  font-weight: 600;
}

.site-footer__link {
  color: rgba(196, 207, 235, 0.62);
  font-size: 12px;
  line-height: 1.45;
  transition: color 160ms ease, text-shadow 160ms ease;
}

.site-footer__link:hover,
.site-footer__link:focus-visible {
  color: #c9b4ee;
  text-shadow: none;
}

.site-footer__link:disabled { cursor: wait; opacity: 0.56; }

.site-footer__bottom {
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid #24294f;
  color: rgba(143, 155, 191, 0.72);
}

@media (max-width: 1023px) {
  .site-footer__summary { max-width: 440px; }
}
</style>
