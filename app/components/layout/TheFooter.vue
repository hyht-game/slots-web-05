<script setup lang="ts">
const currentYear = new Date().getFullYear()
const brand = useBrand()
const { toast } = useToast()
const { authUserKey } = useAuth()
const { openAuthModal } = useAuthModal()
const { $openSupportChat } = useNuxtApp()
const supportChatPending = ref(false)
const { gameConfig } = useGameConfig()
const hasMounted = ref(false)
onMounted(() => { hasMounted.value = true })

const gameLinks = computed(() => {
  if (!hasMounted.value) return []

  const tags = gameConfig.value.tags.filter(tag => tag.gameCount > 0)
  // Follow the home page's New Game / All order and use its configured labels.
  const allIndex = tags.findIndex(tag => normalizeGameCategoryTag(tag.id).toUpperCase() === 'ALL')
  const newIndex = tags.findIndex(tag => normalizeGameCategoryTag(tag.id).toUpperCase() === 'NEWGAME')
  if (allIndex >= 0 && newIndex >= 0) {
    const allTag = tags[allIndex]!
    tags[allIndex] = tags[newIndex]!
    tags[newIndex] = allTag
  }

  return tags.map(tag => ({ label: tag.label, path: getGameTagPagePath(tag.id) }))
})

const footerLinks = {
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
        <div class="site-footer__brand col-span-2 lg:col-span-1">
          <div class="site-footer__brand-logo flex items-center gap-2 mb-4">
            <img :src="brand.assets.logoWordmark" :alt="brand.name" class="site-footer__logo" decoding="async" loading="lazy" />
          </div>
          <div class="site-footer__responsible">
            <p>Responsible gaming is a fundamental priority at {{ brand.name }}.</p>
            <p>For more information, visit our Responsible Gaming page.</p>
            <NuxtLink to="/responsible" class="site-footer__responsible-button">RESPONSIBLE GAMING</NuxtLink>
            <span class="site-footer__age" aria-label="18 years and over">18+</span>
          </div>
          <p class="site-footer__summary">
            {{ brand.copy.footer.description }}
          </p>
        </div>

        <div v-if="gameLinks.length">
          <h4 class="site-footer__heading">Games</h4>
          <ul class="space-y-2.5">
            <li v-for="link in gameLinks" :key="link.path">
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

        <div>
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
        <p class="site-footer__agreement">
          By accessing or using our services, you agree to our
          <NuxtLink to="/terms">Terms of Service</NuxtLink>,
          <NuxtLink to="/privacy">Privacy Policy</NuxtLink>, and
          <NuxtLink to="/sweepstakes-rules">Sweepstakes Rules</NuxtLink>.
        </p>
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

.site-footer__responsible,
.site-footer__agreement {
  display: none;
}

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

@media (max-width: 1000px) {
  .site-footer {
    margin-top: 24px;
  }

  .site-footer__inner {
    padding: 28px 20px calc(28px + clamp(64px, 20vw, 82px) + max(env(safe-area-inset-bottom), 8px));
  }

  .site-footer__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 28px 24px;
  }

  .site-footer__brand-logo {
    justify-content: center;
    margin-bottom: 28px;
  }

  .site-footer__logo {
    width: 170px;
    max-width: 100%;
  }

  .site-footer__responsible {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    text-align: center;
  }

  .site-footer__responsible p {
    color: #e4e8f3;
    font-size: 14px;
    line-height: 1.65;
  }

  .site-footer__responsible p + p {
    color: #b0b8cb;
    font-size: 12px;
  }

  .site-footer__responsible-button {
    display: flex;
    width: min(100%, 264px);
    min-height: 44px;
    align-items: center;
    justify-content: center;
    margin-top: 4px;
    border: 1px solid var(--pb-buy-border);
    border-radius: var(--pb-buy-radius);
    padding: 10px 18px;
    background: var(--pb-buy-background);
    box-shadow: var(--pb-buy-shadow);
    color: #fff;
    font-size: 12px;
    font-weight: var(--pb-buy-font-weight);
    line-height: 1.4;
  }

  .site-footer__responsible-button:focus-visible {
    outline: 2px solid #c9b4ee;
    outline-offset: 3px;
  }

  .site-footer__age {
    display: flex;
    width: 52px;
    height: 52px;
    align-items: center;
    justify-content: center;
    margin: 6px 0 10px;
    border: 2px solid #e4e8f3;
    border-radius: 50%;
    color: #e4e8f3;
    font-size: 20px;
  }

  .site-footer__summary {
    max-width: none;
    margin-top: 20px;
    color: #929caf;
    font-size: 13px;
    line-height: 1.8;
  }

  .site-footer__heading {
    margin-bottom: 12px;
    font-size: 14px;
  }

  .site-footer__link {
    display: inline-block;
    padding: 3px 0;
    color: #aeb8cc;
    font-size: 13px;
    overflow-wrap: anywhere;
  }

  .site-footer__bottom {
    flex-direction: column;
    gap: 16px;
    margin-top: 28px;
    padding-top: 24px;
    text-align: center;
  }

  .site-footer__bottom p {
    max-width: 440px;
    font-size: 11px;
    line-height: 1.8;
    text-align: center;
  }

  .site-footer__agreement {
    display: block;
  }

  .site-footer__agreement a {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
}
</style>
